-- Task 03: Gemini image analysis on reports, and the matches table.
-- Forward-only. Follows the existing access model: RLS on, no policies,
-- backend (service_role) access only.

-- ---------------------------------------------------------------- reports: analysis
alter table public.reports
  add column ai_analysis jsonb,
  add column ai_analysis_status text not null default 'pending',
  add column ai_analysis_error text,
  add column ai_analyzed_at timestamptz,
  add column ai_analysis_started_at timestamptz,
  add column ai_analysis_attempts integer not null default 0,
  add column last_matched_at timestamptz;

-- Reports without a photo have nothing to analyse.
update public.reports set ai_analysis_status = 'no_image' where image_path is null;

alter table public.reports
  add constraint reports_ai_analysis_status_check
    check (ai_analysis_status in ('pending', 'processing', 'completed', 'failed', 'unsupported', 'no_image')),
  add constraint reports_ai_analysis_object_check
    check (ai_analysis is null or jsonb_typeof(ai_analysis) = 'object'),
  add constraint reports_ai_analysis_completed_check
    check (ai_analysis_status <> 'completed' or ai_analysis is not null),
  add constraint reports_ai_analysis_error_length_check
    check (ai_analysis_error is null or char_length(ai_analysis_error) <= 300),
  add constraint reports_ai_analysis_attempts_check
    check (ai_analysis_attempts >= 0);

create index reports_ai_analysis_status_idx on public.reports (ai_analysis_status);

-- ---------------------------------------------------------------- matches
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  lost_report_id uuid not null references public.reports (id) on delete cascade,
  found_report_id uuid not null references public.reports (id) on delete cascade,
  compatibility_score numeric(5, 1) not null,
  visual_score numeric(5, 1) not null,
  description_score numeric(5, 1) not null,
  location_score numeric(5, 1) not null,
  time_score numeric(5, 1) not null,
  match_reasons jsonb not null default '[]'::jsonb,
  conflicting_evidence jsonb not null default '[]'::jsonb,
  ai_explanation jsonb,
  explanation_status text not null default 'pending',
  score_details jsonb not null default '{}'::jsonb,
  algorithm_version text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint matches_pair_unique unique (lost_report_id, found_report_id),
  constraint matches_distinct_reports_check check (lost_report_id <> found_report_id),
  constraint matches_compatibility_score_range check (compatibility_score between 0 and 100),
  constraint matches_visual_score_range check (visual_score between 0 and 100),
  constraint matches_description_score_range check (description_score between 0 and 100),
  constraint matches_location_score_range check (location_score between 0 and 100),
  constraint matches_time_score_range check (time_score between 0 and 100),
  constraint matches_reasons_array_check check (jsonb_typeof(match_reasons) = 'array'),
  constraint matches_conflicts_array_check check (jsonb_typeof(conflicting_evidence) = 'array'),
  constraint matches_explanation_object_check
    check (ai_explanation is null or jsonb_typeof(ai_explanation) = 'object'),
  constraint matches_explanation_status_check
    check (explanation_status in ('pending', 'completed', 'unavailable')),
  constraint matches_status_check
    check (status in ('pending', 'reviewing', 'confirmed', 'rejected'))
);

create index matches_compatibility_score_idx on public.matches (compatibility_score desc);
create index matches_status_idx on public.matches (status);
create index matches_created_at_idx on public.matches (created_at desc);
create index matches_found_report_id_idx on public.matches (found_report_id);
-- lost_report_id is covered by the leading column of matches_pair_unique.

-- A match must always pair a lost report with a found report.
create or replace function public.enforce_match_report_types()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select report_type from public.reports where id = new.lost_report_id) is distinct from 'lost' then
    raise exception 'lost_report_id must reference a lost report';
  end if;
  if (select report_type from public.reports where id = new.found_report_id) is distinct from 'found' then
    raise exception 'found_report_id must reference a found report';
  end if;
  return new;
end;
$$;

create trigger matches_enforce_report_types
  before insert or update of lost_report_id, found_report_id on public.matches
  for each row execute function public.enforce_match_report_types();

create trigger matches_set_updated_at
  before update on public.matches
  for each row execute function public.set_updated_at();

alter table public.matches enable row level security;

revoke all on table public.matches from anon, authenticated;
grant select, insert, update, delete on table public.matches to service_role;
revoke execute on function public.enforce_match_report_types() from public, anon, authenticated;
