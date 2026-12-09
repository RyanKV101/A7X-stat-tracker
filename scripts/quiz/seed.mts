/**
 * Loads `supabase/seed/quiz-questions.json` (the hand-checked quiz bank) into `quiz_questions`.
 *
 *   npm run quiz:seed              # insert new questions, update changed ones
 *   npm run quiz:seed -- --dry-run # only validate and show what would change
 *   npm run quiz:seed -- --prune   # delete questions that are no longer in the JSON
 *
 * Safe to re-run: questions are matched on `slug`, so their ids (and the quiz_attempts pointing at
 * them) stay the same when a question is reworded. Questions removed from the JSON are set to
 * `is_active = false` (hidden from the quiz, attempts kept) unless --prune is passed.
 *
 * Since #35 the database leads: questions added or changed in the dev panel (`panel_edited_at` set)
 * are never updated, deactivated or deleted by this script. It only fills in what's missing.
 * Uses the service role (SUPABASE_SECRET_KEY) because quiz_questions is read-only for everyone else.
 *
 * Self-contained on purpose: Node runs this file directly (type stripping), so no local imports.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = resolve(import.meta.dirname, "../..");
const DATA_PATH = resolve(ROOT, "supabase/seed/quiz-questions.json");

const DIFFICULTIES = ["easy", "medium", "hard"] as const;
const CATEGORIES = ["songs", "albums", "members", "history", "fun_facts"] as const;
type Difficulty = (typeof DIFFICULTIES)[number];
type Category = (typeof CATEGORIES)[number];

type SeedQuestion = {
  slug: string;
  category: Category;
  difficulty: Difficulty;
  question: string;
  answers: string[];
  correctAnswer: string;
  explanation: string;
  source: string;
};
type SeedFile = { questions: SeedQuestion[] };

type Values = {
  slug: string;
  question: string;
  answers: string[];
  correct_answer: string;
  difficulty: Difficulty;
  category: Category;
  explanation: string;
  source: string;
  is_active: boolean;
};
type Row = Values & { id: number; panel_edited_at: string | null };

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const prune = args.has("--prune");

function fail(message: string): never {
  console.error(`\n✖ ${message}`);
  process.exit(1);
}

const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

/** Catches mistakes in the JSON before anything is written. */
function validate(data: SeedFile): string[] {
  const errors: string[] = [];
  if (!Array.isArray(data.questions)) return ["`questions` must be an array"];
  const slugs = new Set<string>();
  const texts = new Set<string>();
  for (const [i, q] of data.questions.entries()) {
    const at = `#${i + 1} (${q.slug ?? "no slug"})`;
    if (typeof q.slug !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(q.slug)) {
      errors.push(`${at}: slug must be lowercase-kebab-case`);
    }
    if (slugs.has(q.slug)) errors.push(`${at}: duplicate slug`);
    slugs.add(q.slug);
    if (!CATEGORIES.includes(q.category)) errors.push(`${at}: unknown category "${q.category}"`);
    if (!DIFFICULTIES.includes(q.difficulty)) {
      errors.push(`${at}: unknown difficulty "${q.difficulty}"`);
    }
    if (typeof q.question !== "string" || !q.question.trim()) errors.push(`${at}: empty question`);
    else if (texts.has(normalize(q.question))) errors.push(`${at}: duplicate question text`);
    else texts.add(normalize(q.question));
    if (!Array.isArray(q.answers) || q.answers.length !== 4) {
      errors.push(`${at}: needs exactly 4 answers`);
    } else {
      if (q.answers.some((a) => typeof a !== "string" || !a.trim())) {
        errors.push(`${at}: empty answer`);
      }
      if (new Set(q.answers.map(normalize)).size !== 4) errors.push(`${at}: answers must differ`);
      if (!q.answers.includes(q.correctAnswer)) {
        errors.push(`${at}: correctAnswer is not one of the answers`);
      }
    }
    if (typeof q.explanation !== "string" || !q.explanation.trim()) {
      errors.push(`${at}: missing explanation`);
    }
    if (typeof q.source !== "string" || !/https?:\/\//.test(q.source)) {
      errors.push(`${at}: source note needs at least one URL`);
    }
  }
  return errors;
}

function toValues(q: SeedQuestion): Values {
  return {
    slug: q.slug,
    question: q.question.trim(),
    answers: q.answers.map((a) => a.trim()),
    correct_answer: q.correctAnswer.trim(),
    difficulty: q.difficulty,
    category: q.category,
    explanation: q.explanation.trim(),
    source: q.source.trim(),
    is_active: true,
  };
}

function changedKeys(values: Values, row: Row): (keyof Values)[] {
  return (Object.keys(values) as (keyof Values)[]).filter((k) =>
    Array.isArray(values[k])
      ? JSON.stringify(values[k]) !== JSON.stringify(row[k])
      : values[k] !== row[k],
  );
}

function summary(questions: SeedQuestion[]): string {
  const count = (key: "category" | "difficulty", value: string) =>
    questions.filter((q) => q[key] === value).length;
  return [
    CATEGORIES.map((c) => `${c} ${count("category", c)}`).join(", "),
    DIFFICULTIES.map((d) => `${d} ${count("difficulty", d)}`).join(", "),
  ].join("\n  ");
}

async function main() {
  const data = JSON.parse(readFileSync(DATA_PATH, "utf8")) as SeedFile;
  const errors = validate(data);
  if (errors.length) fail(`quiz-questions.json is invalid:\n  - ${errors.join("\n  - ")}`);
  console.log(`${data.questions.length} questions in the JSON:\n  ${summary(data.questions)}\n`);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set.");
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  console.log(`${dryRun ? "[dry run] " : ""}Seeding quiz questions into ${url}`);

  const { data: rows, error: readError } = await supabase
    .from("quiz_questions")
    .select(
      "id, slug, question, answers, correct_answer, difficulty, category, explanation, source, is_active, panel_edited_at",
    );
  if (readError) fail(`Reading quiz_questions failed: ${readError.message}`);
  const existing = new Map((rows as Row[]).map((r) => [r.slug, r]));

  const inserts: Values[] = [];
  const updates: { id: number; slug: string; values: Partial<Values> }[] = [];
  const kept: Row[] = [];
  let unchanged = 0;
  for (const q of data.questions) {
    const values = toValues(q);
    const row = existing.get(q.slug);
    if (!row) {
      inserts.push(values);
      continue;
    }
    if (row.panel_edited_at) {
      if (changedKeys(values, row).length) kept.push(row);
      else unchanged++;
      continue;
    }
    const changed = changedKeys(values, row);
    if (changed.length === 0) unchanged++;
    else {
      updates.push({
        id: row.id,
        slug: q.slug,
        values: Object.fromEntries(changed.map((k) => [k, values[k]])),
      });
    }
  }
  const inJson = new Set(data.questions.map((q) => q.slug));
  // Questions made in the panel aren't in the JSON; they're not stale.
  const stale = [...existing.values()].filter((r) => !inJson.has(r.slug) && !r.panel_edited_at);
  const toDeactivate = prune ? [] : stale.filter((r) => r.is_active);

  for (const u of updates) console.log(`  ~ ${u.slug}: ${Object.keys(u.values).join(", ")}`);
  for (const r of kept) console.log(`  = ${r.slug}: changed in the dev panel, kept as it is`);
  for (const r of stale) {
    console.log(
      `  - ${r.slug}: no longer in the JSON${prune ? " (delete)" : r.is_active ? " (deactivate)" : " (already inactive)"}`,
    );
  }

  if (!dryRun) {
    if (inserts.length) {
      const { error } = await supabase.from("quiz_questions").insert(inserts);
      if (error) fail(`Inserting questions failed: ${error.message}`);
    }
    for (const u of updates) {
      const { error } = await supabase.from("quiz_questions").update(u.values).eq("id", u.id);
      if (error) fail(`Updating ${u.slug} failed: ${error.message}`);
    }
    if (toDeactivate.length) {
      const { error } = await supabase
        .from("quiz_questions")
        .update({ is_active: false })
        .in(
          "id",
          toDeactivate.map((r) => r.id),
        );
      if (error) fail(`Deactivating questions failed: ${error.message}`);
    }
    if (prune && stale.length) {
      const { error } = await supabase
        .from("quiz_questions")
        .delete()
        .in(
          "id",
          stale.map((r) => r.id),
        );
      if (error) fail(`Deleting questions failed: ${error.message}`);
    }
  }

  const verb = (now: string, later: string) => (dryRun ? later : now);
  console.log(
    `\n${verb("Added", "Would add")} ${inserts.length}, ${verb("updated", "update")} ${updates.length}, ` +
      `${unchanged} unchanged, ${kept.length} kept from the dev panel, ` +
      (prune
        ? `${verb("deleted", "delete")} ${stale.length}.`
        : `${verb("deactivated", "deactivate")} ${toDeactivate.length}.`),
  );
}

await main();
