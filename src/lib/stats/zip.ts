/**
 * Minimal ZIP reader for the Spotify export (#20), so the upload needs no extra dependency.
 * Reads only the central directory and the entries you ask for, straight from the `Blob`
 * (a picked `File`), so a large export never has to fit in memory as a whole. Supports the two
 * methods Spotify's ZIPs use, "stored" and "deflate" (via the browser's `DecompressionStream`),
 * plus ZIP64 sizes/offsets. Encrypted entries are refused.
 */

export type ZipEntry = {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  encrypted: boolean;
};

export class ZipError extends Error {}

const EOCD_SIGNATURE = 0x06054b50;
const ZIP64_EOCD_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_EOCD_SIGNATURE = 0x06064b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const MAX_32 = 0xffffffff;
const MAX_16 = 0xffff;
/** End of central directory record (22 bytes) + max comment (65535 bytes). */
const EOCD_SEARCH = 22 + 0xffff;

async function readBytes(blob: Blob, start: number, end: number): Promise<DataView> {
  if (start < 0 || end > blob.size || start > end) throw new ZipError("Unexpected end of file");
  const buffer = await blob.slice(start, end).arrayBuffer();
  return new DataView(buffer);
}

function u64(view: DataView, offset: number): number {
  const value = view.getBigUint64(offset, true);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new ZipError("File too large");
  return Number(value);
}

/** True when the blob starts like a ZIP file ("PK\x03\x04" or an empty ZIP). */
export async function looksLikeZip(blob: Blob): Promise<boolean> {
  if (blob.size < 4) return false;
  const view = await readBytes(blob, 0, 4);
  const signature = view.getUint32(0, true);
  return signature === LOCAL_SIGNATURE || signature === EOCD_SIGNATURE;
}

/** Lists the files in the ZIP (directories left out). Throws `ZipError` when it isn't a valid ZIP. */
export async function listZipEntries(blob: Blob): Promise<ZipEntry[]> {
  const tailStart = Math.max(0, blob.size - EOCD_SEARCH);
  const tail = await readBytes(blob, tailStart, blob.size);

  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError("Not a ZIP file");

  let count = tail.getUint16(eocd + 10, true);
  let directorySize = tail.getUint32(eocd + 12, true);
  let directoryOffset = tail.getUint32(eocd + 16, true);

  if (count === MAX_16 || directorySize === MAX_32 || directoryOffset === MAX_32) {
    // ZIP64: the locator sits right before the classic record.
    const locatorAt = eocd - 20;
    if (locatorAt < 0 || tail.getUint32(locatorAt, true) !== ZIP64_EOCD_LOCATOR_SIGNATURE) {
      throw new ZipError("Broken ZIP64 file");
    }
    const recordOffset = u64(tail, locatorAt + 8);
    const record = await readBytes(blob, recordOffset, recordOffset + 56);
    if (record.getUint32(0, true) !== ZIP64_EOCD_SIGNATURE) throw new ZipError("Broken ZIP64 file");
    count = u64(record, 32);
    directorySize = u64(record, 40);
    directoryOffset = u64(record, 48);
  }

  const directory = await readBytes(blob, directoryOffset, directoryOffset + directorySize);
  const decoder = new TextDecoder();
  const entries: ZipEntry[] = [];
  let at = 0;

  for (let index = 0; index < count; index++) {
    if (at + 46 > directory.byteLength || directory.getUint32(at, true) !== CENTRAL_SIGNATURE) {
      throw new ZipError("Broken central directory");
    }
    const flags = directory.getUint16(at + 8, true);
    const method = directory.getUint16(at + 10, true);
    let compressedSize = directory.getUint32(at + 20, true);
    let uncompressedSize = directory.getUint32(at + 24, true);
    const nameLength = directory.getUint16(at + 28, true);
    const extraLength = directory.getUint16(at + 30, true);
    const commentLength = directory.getUint16(at + 32, true);
    let localHeaderOffset = directory.getUint32(at + 42, true);

    const nameStart = at + 46;
    const nameBytes = new Uint8Array(
      directory.buffer,
      directory.byteOffset + nameStart,
      nameLength,
    );
    const name = decoder.decode(nameBytes);

    // ZIP64 extra field: only the values that overflowed are present, in this order.
    let extraAt = nameStart + nameLength;
    const extraEnd = extraAt + extraLength;
    while (extraAt + 4 <= extraEnd) {
      const id = directory.getUint16(extraAt, true);
      const size = directory.getUint16(extraAt + 2, true);
      if (id === 0x0001) {
        let field = extraAt + 4;
        if (uncompressedSize === MAX_32) {
          uncompressedSize = u64(directory, field);
          field += 8;
        }
        if (compressedSize === MAX_32) {
          compressedSize = u64(directory, field);
          field += 8;
        }
        if (localHeaderOffset === MAX_32) localHeaderOffset = u64(directory, field);
      }
      extraAt += 4 + size;
    }

    if (!name.endsWith("/")) {
      entries.push({
        name,
        method,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
        encrypted: (flags & 0x1) === 0x1,
      });
    }
    at = nameStart + nameLength + extraLength + commentLength;
  }

  return entries;
}

/** Reads one entry as text (UTF-8). */
export async function readZipEntryText(blob: Blob, entry: ZipEntry): Promise<string> {
  if (entry.encrypted) throw new ZipError("Encrypted ZIP entries aren't supported");

  const header = await readBytes(blob, entry.localHeaderOffset, entry.localHeaderOffset + 30);
  if (header.getUint32(0, true) !== LOCAL_SIGNATURE) throw new ZipError("Broken local header");
  const dataStart =
    entry.localHeaderOffset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  const data = blob.slice(dataStart, dataStart + entry.compressedSize);
  if (data.size !== entry.compressedSize) throw new ZipError("Unexpected end of file");

  if (entry.method === 0) return data.text();
  if (entry.method === 8) {
    const stream = data.stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(stream).text();
  }
  throw new ZipError(`Unsupported compression method ${entry.method}`);
}
