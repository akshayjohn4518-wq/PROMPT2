# The Lost & Found Detective

An AI-powered Lost & Found investigation console. Reports of lost and found items are
analysed with Google Gemini, compared for likely matches, verified through AI-generated
ownership questions, and coordinated through recovery.

Current state:
- **Task 01 — Foundation:** FastAPI backend with health and integration checks, and a dark
  React dashboard shell with live system status.
- **Task 02 — Item reporting:** lost/found reports with photo upload to private Supabase
  Storage, private ownership clues, a searchable reports list, report detail pages, and live
  dashboard statistics.
- **Task 03 — AI investigation and matching:** Gemini Vision analysis of report photos,
  a transparent lost-vs-found matching engine, Gemini match explanations, an AI Detective
  page, a Matches board and matching statistics on the dashboard.
- **Task 04 — Ownership verification:** claimants answer questions generated from the lost
  report's private clues; the backend evaluates the answers (exact checks for identifiers,
  Gemini for descriptions) and decides verified, rejected or manual review. Includes a
  Verification page, a claim page and a minimal reviewer screen.

Not built yet: notifications, physical handover confirmation.

```
.
├── backend/                 FastAPI service (all Gemini + Supabase access)
│   ├── app/
│   │   ├── main.py          App factory, CORS, error handling, root route
│   │   ├── core/config.py   Environment settings (pydantic-settings)
│   │   ├── api/routes/      HTTP routes (health, ai, reports)
│   │   ├── services/        Gemini, Supabase, image storage, reports
│   │   └── schemas/         Pydantic response/request models
│   ├── requirements.txt
│   └── .env.example
├── frontend/                React + Vite + Tailwind CSS 4
│   └── src/
│       ├── components/      layout/, ui/, dashboard/, report/ (form), reports/ (list)
│       ├── config/          env + navigation
│       ├── context/, hooks/ backend status polling
│       ├── pages/           Overview, Report Item, Reports, Report detail, 404
│       └── services/        Axios API layer
└── supabase/migrations/     SQL migrations (bucket, tables, grants)
```

## Prerequisites

- Python 3.11+ (tested on 3.13)
- Node.js 20.19+ (tested on 24)
- A Google Gemini API key — <https://aistudio.google.com/apikey>
- A Supabase project — <https://supabase.com/dashboard>

## 1. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                # macOS/Linux: cp .env.example .env
```

Fill in `backend/.env`:

| Variable | Required | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | yes | Server-side only. |
| `GEMINI_MODEL` | no | Defaults to `gemini-3.5-flash`. (`gemini-2.5-flash` is closed to new API keys.) |
| `SUPABASE_URL` | yes | `https://<ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | The **secret** key (`sb_secret_…`, or legacy `service_role`), not the publishable/anon key. Backend only. |
| `SUPABASE_STORAGE_BUCKET` | no | Defaults to `item-images`. |
| `CORS_ORIGINS` | no | Comma-separated; defaults to the Vite dev server. |
| `CORS_ORIGIN_REGEX` | no | Extra allowed origins; defaults to any `localhost` port. Set empty in production. |
| `GEMINI_TIMEOUT_SECONDS` | no | Per-call timeout (default 90). |
| `GEMINI_MAX_CONCURRENCY` | no | Parallel Gemini calls during a run (default 2; free tiers have low rate limits). |
| `AI_ANALYZE_HEIC` | no | Default `false`: HEIC/HEIF photos are marked `unsupported` instead of being sent to Gemini (not yet verified with a real file). |
| `AI_MAX_ANALYSIS_ATTEMPTS` | no | Retries for a failed photo analysis across runs (default 3). |
| `MATCH_MIN_SCORE` / `MATCH_STRONG_SCORE` | no | Save threshold (60) and strong-candidate threshold (80). |
| `MATCH_PRESCREEN_SCORE` | no | Deterministic pre-score needed for a Gemini comparison (default 45). |
| `MATCH_MAX_IMAGES_PER_RUN` / `MATCH_MAX_AI_COMPARISONS_PER_RUN` / `MATCH_MAX_PAIRS_PER_RUN` | no | Per-run limits (20 / 10 / 5000). Deferred work is picked up by the next run. |
| `REVIEWER_TOKEN` | no | Shared secret for the manual-review screen (`X-Reviewer-Token`). Empty disables reviewing. Generate a long random value; never commit it. |
| `CLAIM_MAX_ATTEMPTS` / `CLAIM_MAX_PER_MATCH` / `CLAIM_RATE_LIMIT_PER_MINUTE` | no | Answer submissions per claim (2), total claims per match (3), start/submit requests per client per minute (12). |

Run it:

```powershell
uvicorn app.main:app --reload --port 8000
```

Interactive API docs: <http://localhost:8000/docs>

## 2. Frontend

```powershell
cd frontend
npm install
copy .env.example .env                # sets VITE_API_BASE_URL=http://localhost:8000
npm run dev
```

Open <http://localhost:5173>. The top bar shows **API online/offline**; the Overview page
shows Gemini and Supabase status and has a Gemini prompt test.

Other scripts: `npm run build`, `npm run preview`, `npm run lint`.

> Only `VITE_*` variables reach the browser. Never put keys there.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Service name and version. |
| GET | `/api/health` | Liveness check (no external calls). |
| GET | `/api/health/integrations` | Gemini and Supabase status: `configured`, `reachable`, `status` (`connected` / `not_configured` / `error`), latency, and a secret-free detail. Overall `status` is `ok` or `degraded`. |
| POST | `/api/ai/test` | Sends `{ "prompt": "..." }` (optional, ≤500 chars) to Gemini and returns the reply. 503 if Gemini isn't configured, 502 if the provider call fails. |
| POST | `/api/reports` | Create a report (multipart form, see below). 201 with the public report; 422 with field errors. |
| GET | `/api/reports` | List reports, newest first. Query: `page`, `page_size` (≤50), `report_type`, `category`, `status`, `q` (item-name search). |
| GET | `/api/reports/stats` | Counts: `total`, `lost`, `found`, `open`. |
| GET | `/api/reports/{id}` | One public report. 404 if it doesn't exist. |
| GET | `/api/reports/{id}/image` | Streams the report's photo from the private bucket. 404 if none. |
| GET | `/api/reports/{id}/analysis` | Gemini visual analysis of the photo and its status (`pending`, `processing`, `completed`, `failed`, `unsupported`, `no_image`). Visible traits only. |
| POST | `/api/matches/run` | Start an investigation run: analyse photos that still need it, compare lost vs found reports, save matches. 202 with progress (poll `GET /api/matches/run`); `?wait=true` blocks and returns the summary (200); 409 if a run is already in progress. |
| GET | `/api/matches/run` | Progress of the current run or summary of the last one. 404 before the first run. |
| GET | `/api/matches` | Saved matches with public summaries of both reports. Query: `page`, `page_size` (≤50), `min_score`, `status`, `report_id`, `sort` (`newest` default, or `score`). |
| GET | `/api/matches/stats` | Match counts (total, strong, possible) and analysis counts (analysed, awaiting, failed, unsupported, without photo, investigated). |
| GET | `/api/matches/{id}` | One match: report summaries, component scores, evidence, conflicts, Gemini explanation, status. |
| POST | `/api/claims/{match_id}/questions` | Start ownership verification for a match (`claimant_name`, `claimant_email`). 201 with the claim and its questions. If the match already has an active claim it is returned unchanged (200): questions are not regenerated and attempts are not reset. 404 unknown match, 409 match not claimable or already verified, 429 per-match claim cap or rate limit. |
| POST | `/api/claims/{match_id}` | Submit answers (`claim_id`, `claimant_name`, `claimant_email`, `answers[{question_id, answer}]`). The backend evaluates and decides. Extra fields such as scores are rejected (422). 403 wrong email, 409 already decided / awaiting review, 429 no attempts left. |
| GET | `/api/claims/{claim_id}` | Safe claim view: status, questions, attempts, overall outcome. Never clues, expected answers, per-question results or the reporter's contacts. |
| GET | `/api/claims` | Recent claims with item summaries. Query: `status`, `limit` (≤50). |
| GET | `/api/claims/stats` | Claim counts: pending, verified, rejected, manual review, total. |
| GET | `/api/claims/review` | Reviewer queue (header `X-Reviewer-Token`). Answers and per-question classifications, never clue text. |
| POST | `/api/claims/{claim_id}/review` | Reviewer decision (`decision` approve/reject, `reason`, `reviewer_name`) for a claim in manual review. Recorded with a timestamp. |

### Creating a report

`POST /api/reports` takes `multipart/form-data`:

| Field | Rules |
| --- | --- |
| `report_type` | `lost` or `found` |
| `item_name` | 2–120 chars |
| `category` | Electronics, Bags, Clothing, Accessories, Documents, Keys, Books, Other |
| `description` | 10–2000 chars |
| `location_name` | 2–200 chars |
| `latitude`, `longitude` | Optional; both or neither; valid ranges |
| `incident_date` | ISO 8601; not in the future |
| `contact_name`, `contact_email` | Required |
| `contact_phone` | Optional |
| `identifying_details` | JSON `{"clues":[{"type":"serial_number","detail":"..."}]}`; up to 10 clues; at least one required for `lost` |
| `image` | Optional; JPEG, PNG, WebP, HEIC or HEIF; ≤10 MB |

Example:

```powershell
curl -X POST http://localhost:8000/api/reports `
  -F report_type=lost -F "item_name=Black backpack" -F category=Bags `
  -F "description=Black backpack with a red zip pull" -F "location_name=Central Library" `
  -F incident_date=2026-12-08T10:00:00Z -F "contact_name=Asha" -F contact_email=asha@example.com `
  -F 'identifying_details={"clues":[{"type":"contents","detail":"Blue notebook inside"}]}' `
  -F "image=@photo.jpg"
```

Errors use one shape: `{"detail": "...", "errors": [{"field": "...", "message": "..."}]}` for 422,
and `{"detail": "..."}` otherwise.

### Privacy and the temporary access model

Authentication isn't built yet, so for now:

- **The browser never talks to Supabase.** All reads and writes go through FastAPI using the
  service role key.
- **The tables are locked to the public API roles.** RLS is on with no policies, and `anon` /
  `authenticated` have no table privileges, so the publishable key can't read or write them.
  Only `service_role` has access.
- **Public responses use an allow-list of columns.** `identifying_details` (ownership clues),
  `contact_name`, `contact_email`, `contact_phone` and `image_path` are never returned. The
  create response only says how many clues were stored.
- **Images stay private.** Files go to the private `item-images` bucket under server-generated
  names (`reports/<report id>/<random>.<ext>`). The type is detected from the file's bytes;
  the client's filename and MIME type are ignored. Images are served only through
  `/api/reports/{id}/image`.
- **Uploads can't leave partial data.** The image is uploaded first. If that fails, no report
  is saved; if saving the report fails afterwards, the uploaded image is deleted.
- **Anyone can submit and list reports**, because there are no accounts yet. Add Supabase Auth
  and `reporter_id`-based policies before a public launch.

HEIC/HEIF files are accepted and stored as-is. Most browsers other than Safari can't display
them, so the app shows a "preview unavailable" placeholder. Whether Gemini can analyse them
hasn't been tested yet.

How the probes work:
- **Gemini** — runs `count_tokens` against the configured model; free, and it fails if the key can't use that model.
- **Supabase** — lists Storage buckets with the service role key. This needs no tables and
  validates both the URL and the key. It also reports whether `SUPABASE_STORAGE_BUCKET` exists.

Quick checks:

```powershell
curl http://localhost:8000/api/health
curl http://localhost:8000/api/health/integrations
curl -X POST http://localhost:8000/api/ai/test -H "Content-Type: application/json" -d '{}'
```

## AI investigation and matching

**Photo analysis.** Each photo is sent once to Gemini (`GEMINI_MODEL`) with the report's
public item name and category as a hint for *which* object to examine. Gemini returns JSON
validated by Pydantic: object type, category, colors, brand/model (only if legible), visible
text (only if fully legible), material, shape, distinctive features, damage, uncertain
observations, image quality, confidence and a summary. Results are stored in
`reports.ai_analysis`. A report is claimed atomically (`pending`/`failed` → `processing`)
so two runs never analyse it at the same time; completed analyses are never redone. A failed
call records a safe message in `ai_analysis_error` and leaves the report itself untouched.

**Matching.** Only lost × found pairs are compared, and only when the categories are the
same, related (e.g. Bags/Accessories), confirmed by the photo analysis, or one side is
`Other`. Each component is 0–100:

    compatibility = visual × 0.35 + description × 0.30 + location × 0.20 + time × 0.15

- **Visual:** photo traits compared field by field. Distinctive features, damage and legible
  text weigh most; different object types cap the score at 15; contradicting colors or
  brands are penalised; color-only overlap is capped at 30; unclear or low-confidence photos
  are weighted down. With one photo, its traits are compared with the other report's text.
- **Description:** token overlap with synonyms, item-name agreement and color
  contradictions; for promising pairs, blended 40/60 with Gemini's semantic score.
- **Location:** distance from coordinates (halves every 2 km), otherwise conservative
  location-name comparison. Different names never rule a match out.
- **Time:** found after lost decays with a 7-day half-life; found shortly *before* the
  reported loss is allowed with a penalty (owners notice late).

Pairs scoring ≥ `MATCH_MIN_SCORE` (60) are saved: 80+ is a *strong candidate*, 60–79 a
*possible candidate*. Scores are compatibility heuristics, **not probabilities**. Pairs whose
deterministic pre-score reaches 45 get a Gemini comparison (summary, matching and conflicting
evidence, missing information, recommendation). If that call fails, the deterministic scores
are kept and the explanation is marked unavailable. Unchanged pairs reuse their cached
explanation; only reports that are new or newly analysed are re-compared.

**Privacy.** The analyser and matcher read an explicit column list that excludes
`identifying_details` and contact fields, so private clues never reach Gemini, the scorer
or any API response.

## Ownership verification

A match score is not proof of ownership. To claim an item, a person answers questions about
the private clues the owner recorded on the **lost** report.

1. **Questions.** The backend reads the lost report's clues and drops any clue whose content
   is already in the public description or photo analysis. Gemini phrases one question per
   remaining clue (at most 5) without the answer. Every question is checked against all clue
   words and identifiers; a question that reveals anything is replaced by a fixed template
   for that clue type. If Gemini is unavailable, templates are used. With no usable clue the
   claim goes straight to manual review.
2. **Answers.** Identifiers (serial numbers, IMEIs) are compared exactly, ignoring spaces,
   dashes and labels. "I don't know" and empty answers count as insufficient without asking
   Gemini. Descriptive answers are judged by Gemini as correct, partially correct, incorrect or
   insufficient; different wording is accepted. The backend then downgrades answers that only
   repeat public information or list several guesses, and flags identical answers.
3. **Decision (backend rules, conservative).**
   - *Verified:* at least 2 correct answers on at least 2 usable clues, none wrong, score
     ≥ 75 (correct = 1, partial = 0.5), and no flags.
   - *Rejected:* nothing right, or 2+ wrong answers, or a wrong answer with none correct.
     The claimant may retry with the same questions until attempts run out (default 2),
     then the claim is rejected.
   - *Manual review:* everything else, and whenever any answer could not be evaluated (for
     example Gemini failed). Gemini never sets a status.
4. **Status changes.** Starting a claim moves the match to `reviewing` (so the matcher does not
   prune it). Verified: match and both reports become `verified`, never `recovered`;
   handover is a separate step that is not built yet. Rejected: the match goes back to
   `pending` and the reports are untouched.

Abuse limits: one active claim per match (unique index), at most `CLAIM_MAX_PER_MATCH`
claims per match in total, `CLAIM_MAX_ATTEMPTS` submissions per claim, a per-client rate
limit on start/submit, and responses never say which answer was wrong.

The reviewer screen (on the Verification page) needs `REVIEWER_TOKEN` from `backend/.env`.
The token is kept only in page memory. This is a minimal shared-secret control for the demo,
not real reviewer accounts.

## Database setup

1. Create a Supabase project.
2. Copy **Project URL** and the **service_role** key (Project Settings → API) into `backend/.env`.
3. Create a Storage bucket named `item-images` (private) for item photos — Storage → New bucket.
   The integration check works without it but flags it as missing.
   (Already created for this project via `supabase/migrations/20261209060000_create_item_images_bucket.sql`.)
4. Apply the migrations in `supabase/migrations/` in filename order:
   - `20261209060000_create_item_images_bucket.sql`: private bucket (10 MB, image types only)
   - `20261209120000_create_profiles_and_reports.sql`: `profiles` and `reports` tables,
     constraints, indexes, `updated_at` triggers, RLS on
   - `20261209120100_grant_backend_access.sql`: table access for `service_role` only
   - `20261209180000_ai_analysis_and_matches.sql`: analysis columns on `reports`, the
     `matches` table (unique pair, 0–100 score checks, lost/found type trigger, indexes),
     RLS on, `service_role` access only
   - `20261209210000_create_claims.sql`: `claims` table (status, questions, backend-only
     clue map and evaluation, attempts, reviewer fields), one active claim per match, adds
     `verified` to match statuses, RLS on, `service_role` access only

   With the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`;
   otherwise paste each file into the dashboard's SQL Editor.

## Security

- Gemini and Supabase are only called from the backend; the frontend only talks to FastAPI.
- Secrets are read from environment variables, held as `SecretStr`, and never returned,
  logged, or included in error messages. Unhandled errors return a generic 500.
- `.env` files are git-ignored; only `.env.example` templates are committed.
