-- Task 04: ownership verification claims.
-- Forward-only. Same access model as the other tables: RLS on, no policies,
-- backend (service_role) access only.

-- A verified claim moves its match to 'verified'.
alter table public.matches drop constraint matches_status_check;
alter table public.matches
  add constraint matches_status_check
    check (status in ('pending', 'reviewing', 'confirmed', 'rejected', 'verified'));

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  -- The lost report whose ownership is being claimed.
  claimant_report_id uuid not null references public.reports (id) on delete cascade,
  claimant_name text not null,
  claimant_email text not null,
  status text not null default 'pending',
  -- Public question text only. Expected answers are never stored here.
  questions jsonb not null default '[]'::jsonb,
  -- Backend-only: which private clue (by index) each question checks. No clue text.
  question_clue_map jsonb not null default '{}'::jsonb,
  question_source text,
  answers jsonb not null default '[]'::jsonb,
  -- Backend-only detailed evaluation (per-question results, flags).
  evaluation jsonb,
  verification_score numeric(5, 1),
  attempt_count integer not null default 0,
  max_attempts integer not null default 2,
  decision_source text,
  decision_reason text,
  reviewer_name text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint claims_status_check
    check (status in ('pending', 'questions_generated', 'submitted', 'verified', 'rejected', 'manual_review')),
  constraint claims_claimant_name_length check (char_length(claimant_name) between 2 and 120),
  constraint claims_claimant_email_length check (char_length(claimant_email) between 3 and 254),
  constraint claims_questions_array_check check (jsonb_typeof(questions) = 'array'),
  constraint claims_answers_array_check check (jsonb_typeof(answers) = 'array'),
  constraint claims_map_object_check check (jsonb_typeof(question_clue_map) = 'object'),
  constraint claims_evaluation_object_check check (evaluation is null or jsonb_typeof(evaluation) = 'object'),
  constraint claims_score_range check (verification_score is null or verification_score between 0 and 100),
  constraint claims_attempts_check check (attempt_count >= 0 and attempt_count <= max_attempts),
  constraint claims_max_attempts_check check (max_attempts between 1 and 10),
  constraint claims_question_source_check
    check (question_source is null or question_source in ('gemini', 'template', 'none')),
  constraint claims_decision_source_check
    check (decision_source is null or decision_source in ('automatic', 'reviewer')),
  constraint claims_decision_reason_length check (decision_reason is null or char_length(decision_reason) <= 500),
  constraint claims_reviewer_name_length check (reviewer_name is null or char_length(reviewer_name) <= 120),
  -- A reviewer decision must record who decided, why, and when.
  constraint claims_reviewer_decision_check
    check (decision_source is distinct from 'reviewer'
           or (reviewer_name is not null and decision_reason is not null and reviewed_at is not null))
);

-- At most one active claim per match at a time.
create unique index claims_one_active_per_match
  on public.claims (match_id)
  where status in ('pending', 'questions_generated', 'submitted', 'manual_review');

create index claims_match_id_idx on public.claims (match_id);
create index claims_claimant_report_id_idx on public.claims (claimant_report_id);
create index claims_status_idx on public.claims (status);
create index claims_created_at_idx on public.claims (created_at desc);

create trigger claims_set_updated_at
  before update on public.claims
  for each row execute function public.set_updated_at();

alter table public.claims enable row level security;

revoke all on table public.claims from anon, authenticated;
grant select, insert, update, delete on table public.claims to service_role;
