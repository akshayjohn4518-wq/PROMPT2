-- Task 02: profiles + reports.
--
-- Temporary access model (no authentication yet):
--   * RLS is enabled on both tables with NO policies, so the public `anon` and
--     `authenticated` API roles can neither read nor write them.
--   * Only the FastAPI backend, using the service role key (which bypasses RLS),
--     touches these tables. The backend decides which columns are public and
--     never returns identifying_details or contact details.
--   * When Supabase Auth is added, policies keyed on auth.uid() = reporter_id
--     can be added in a new migration.

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (full_name is null or char_length(full_name) <= 120),
  email       text check (email is null or char_length(email) <= 254),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- reports
create table public.reports (
  id                   uuid primary key default gen_random_uuid(),
  -- Nullable until authentication exists; submissions do not require a login.
  reporter_id          uuid references public.profiles (id) on delete set null,
  report_type          text not null
                         constraint reports_report_type_check
                         check (report_type in ('lost', 'found')),
  item_name            text not null
                         check (char_length(item_name) between 2 and 120),
  category             text not null
                         constraint reports_category_check
                         check (category in ('Electronics', 'Bags', 'Clothing', 'Accessories',
                                             'Documents', 'Keys', 'Books', 'Other')),
  description          text not null
                         check (char_length(description) between 10 and 2000),
  location_name        text not null
                         check (char_length(location_name) between 2 and 200),
  latitude             double precision check (latitude is null or latitude between -90 and 90),
  longitude            double precision check (longitude is null or longitude between -180 and 180),
  incident_date        timestamptz not null,
  image_path           text check (image_path is null or char_length(image_path) <= 300),
  -- PRIVATE: ownership clues. Never returned by public API responses.
  identifying_details  jsonb not null default '{"clues": []}'::jsonb
                         check (jsonb_typeof(identifying_details) = 'object'),
  status               text not null default 'open'
                         constraint reports_status_check
                         check (status in ('open', 'matched', 'verified', 'recovered', 'closed')),
  contact_name         text not null check (char_length(contact_name) between 2 and 120),
  contact_email        text not null check (char_length(contact_email) between 3 and 254),
  contact_phone        text check (contact_phone is null or char_length(contact_phone) <= 32),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint reports_coordinates_pair_check
    check ((latitude is null) = (longitude is null))
);

alter table public.reports enable row level security;

create trigger reports_set_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

create index reports_report_type_idx   on public.reports (report_type);
create index reports_category_idx      on public.reports (category);
create index reports_status_idx        on public.reports (status);
create index reports_incident_date_idx on public.reports (incident_date desc);
create index reports_created_at_idx    on public.reports (created_at desc);
create index reports_reporter_id_idx   on public.reports (reporter_id);

comment on column public.reports.identifying_details is
  'PRIVATE ownership clues ({"clues":[{"type","detail"}]}). Backend-only; never exposed publicly.';
