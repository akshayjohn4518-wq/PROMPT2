# Supabase migrations

SQL migrations for the Lost & Found Detective database live here.

| File | What it does |
| --- | --- |
| `20261209060000_create_item_images_bucket.sql` | Private `item-images` bucket |
| `20261209120000_create_profiles_and_reports.sql` | `profiles` + `reports` tables, constraints, indexes, triggers, RLS |
| `20261209120100_grant_backend_access.sql` | Grants table access to `service_role` only |
| `20261209180000_ai_analysis_and_matches.sql` | Analysis columns on `reports`; `matches` table with constraints, trigger, indexes, RLS, `service_role`-only access |
| `20261209210000_create_claims.sql` | `claims` table for ownership verification (one active claim per match, attempt and reviewer constraints, indexes, RLS, `service_role`-only access); adds `verified` to match statuses |

Schema for matches and verification arrives with those features.

## Conventions

- One file per change, named `YYYYMMDDHHMMSS_short_description.sql`
  (the Supabase CLI format, e.g. `20261210090000_create_reports.sql`).
- Migrations are forward-only; never edit a migration that has already been applied.
- Enable Row Level Security on every new table. The backend uses the service role key
  (which bypasses RLS); the browser never talks to Supabase directly.

## Applying migrations

Either:

- **Supabase CLI**: `supabase link --project-ref <ref>` then `supabase db push`, or
- **Dashboard**: paste each file, in order, into *SQL Editor* and run it.
