import type { createAdminClient } from "@/lib/supabase/admin";

import { PROFILE_IMAGES_BUCKET } from "./images";

/*
 * Storage cleanup for deleted accounts (#18, shared with the dev panel's delete in #34). Storage
 * files don't cascade from auth.users, so a delete empties the user's folder first. Server only,
 * with the secret-key client; callers check who may do this.
 */

/** Empties the user's folder in the profile images bucket. True when it's empty afterwards. */
export async function removeAllProfileImages(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<boolean> {
  const bucket = admin.storage.from(PROFILE_IMAGES_BUCKET);
  // Each round removes what `list` returned, so the next round starts from the top again.
  for (let round = 0; round < 20; round++) {
    const { data: files, error } = await bucket.list(userId, { limit: 100 });
    if (error) return false;
    if (!files.length) return true;
    const { error: removeError } = await bucket.remove(
      files.map((file) => `${userId}/${file.name}`),
    );
    if (removeError) return false;
  }
  return false;
}
