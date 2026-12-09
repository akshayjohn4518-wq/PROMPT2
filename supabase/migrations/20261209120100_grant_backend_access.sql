-- This project does not auto-grant privileges on new tables.
-- Only the backend's service_role may touch these tables; the public API roles get nothing.
revoke all on table public.profiles, public.reports from anon, authenticated;
grant select, insert, update, delete on table public.profiles, public.reports to service_role;
