-- Stable key for the hand-checked quiz bank (#11).
--
-- Questions are seeded from supabase/seed/quiz-questions.json by `npm run quiz:seed`, which
-- upserts on `slug`. That way a question can be reworded without getting a new id, so the
-- quiz_attempts pointing at it keep their meaning. The table is still empty, so the column can be
-- NOT NULL straight away. No new grants needed: anon/authenticated can already read active rows.

alter table public.quiz_questions
  add column slug text not null
    constraint quiz_questions_slug_key unique
    constraint quiz_questions_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
