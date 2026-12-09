"""Claim lifecycle: start, answer, decide, review.

Status changes are made only here, by backend rules. Private clues are read from the LOST
report on demand and never written to the claims table or any response.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import UTC, datetime

from app.core.config import Settings
from app.schemas.claims import (
    ACTIVE_STATUSES,
    AnswerResult,
    ClaimDecision,
    ClaimListItem,
    ClaimListResponse,
    ClaimMatchSummary,
    ClaimPublic,
    ClaimReview,
    ClaimStats,
    ClaimStatus,
    PublicQuestion,
    ReviewDecisionRequest,
    ReviewQuestionResult,
    StartClaimRequest,
    SubmitClaimRequest,
)
from app.services.claims import verification as v
from app.services.errors import IntegrationRequestError
from app.services.gemini_service import GeminiService
from app.services.supabase_service import SupabaseService

logger = logging.getLogger(__name__)

CLAIM_COLUMNS = (
    "id,match_id,claimant_report_id,claimant_name,claimant_email,status,questions,question_clue_map,"
    "question_source,answers,evaluation,verification_score,attempt_count,max_attempts,decision_source,"
    "decision_reason,reviewer_name,reviewed_at,created_at,updated_at"
)
MATCH_COLUMNS = "id,lost_report_id,found_report_id,compatibility_score,status"
REPORT_PUBLIC = "id,item_name,category,description,status,report_type"
ELIGIBLE_MATCH_STATUSES = {"pending", "reviewing"}
ELIGIBLE_REPORT_STATUSES = {"open", "matched"}


class ClaimError(Exception):
    """Expected, user-facing claim errors. `status_code` maps to HTTP."""

    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code


def _now() -> str:
    return datetime.now(UTC).isoformat()


STALE_SUBMITTED_SECONDS = 600


def _age_seconds(ts: str) -> float:
    return (datetime.now(UTC) - datetime.fromisoformat(ts)).total_seconds()


class ClaimService:
    def __init__(self, settings: Settings, supabase: SupabaseService, gemini: GeminiService) -> None:
        self._s = settings
        self._sb = supabase
        self._gemini = gemini
        # Serialise work per match inside this process; the DB unique index and conditional
        # updates protect against races across processes.
        self._locks: dict[str, asyncio.Lock] = {}

    def _t(self, name: str):
        return self._sb.client.table(name)

    def _lock(self, key: str) -> asyncio.Lock:
        return self._locks.setdefault(key, asyncio.Lock())

    async def _db(self, fn, *args):
        try:
            return await asyncio.to_thread(fn, *args)
        except ClaimError:
            raise
        except Exception as exc:
            logger.warning("Claim database operation failed: %s", type(exc).__name__)
            raise IntegrationRequestError("A database request for this claim failed.") from exc

    # ------------------------------------------------------------------ loaders
    def _match(self, match_id: str) -> dict:
        rows = self._t("matches").select(MATCH_COLUMNS).eq("id", match_id).limit(1).execute().data
        if not rows:
            raise ClaimError(404, "Match not found.")
        return rows[0]

    def _report(self, report_id: str, private: bool = False) -> dict:
        cols = REPORT_PUBLIC + (",identifying_details,ai_analysis" if private else "")
        rows = self._t("reports").select(cols).eq("id", report_id).limit(1).execute().data
        if not rows:
            raise ClaimError(404, "Report not found.")
        return rows[0]

    def _claim(self, claim_id: str) -> dict:
        rows = self._t("claims").select(CLAIM_COLUMNS).eq("id", claim_id).limit(1).execute().data
        if not rows:
            raise ClaimError(404, "Claim not found.")
        return rows[0]

    def _summary(self, match: dict) -> ClaimMatchSummary:
        lost = self._report(match["lost_report_id"])
        found = self._report(match["found_report_id"])
        return ClaimMatchSummary(
            match_id=match["id"],
            lost_item_name=lost["item_name"],
            found_item_name=found["item_name"],
            category=lost["category"],
            lost_report_id=lost["id"],
            found_report_id=found["id"],
            compatibility_score=float(match["compatibility_score"]),
        )

    # ------------------------------------------------------------------ views
    def _decision(self, row: dict) -> ClaimDecision | None:
        ev = row.get("evaluation") or {}
        status = row["status"]
        if status == "verified":
            outcome = "verified"
        elif status == "rejected":
            outcome = "rejected"
        elif status == "manual_review":
            outcome = "manual_review"
        elif status == "questions_generated" and row["attempt_count"] > 0:
            outcome = "retry"
        else:
            return None
        if row.get("decision_source") == "reviewer":
            assessment = (
                "A reviewer verified this claim." if status == "verified" else "A reviewer rejected this claim."
            )
            recommendation = (
                "Arrange the handover separately; it is not authorised automatically."
                if status == "verified" else "Ownership was not established."
            )
        elif outcome == "retry":
            left = row["max_attempts"] - row["attempt_count"]
            assessment = "The answers did not match the details recorded by the owner."
            recommendation = f"You can try again: {left} attempt{'s' if left != 1 else ''} left."
        else:
            assessment = ev.get("assessment") or "Awaiting a reviewer."
            recommendation = ev.get("recommendation") or "A reviewer will decide this claim."
        return ClaimDecision(
            outcome=outcome, assessment=assessment, recommendation=recommendation,
            decided_by=row.get("decision_source"),
        )

    def _public(self, row: dict, summary: ClaimMatchSummary) -> ClaimPublic:
        return ClaimPublic(
            id=row["id"],
            status=row["status"],
            match=summary,
            claimant_name=row["claimant_name"],
            questions=[PublicQuestion(**q) for q in row.get("questions") or []],
            attempts_used=row["attempt_count"],
            attempts_remaining=max(0, row["max_attempts"] - row["attempt_count"]),
            decision=self._decision(row),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    async def get(self, claim_id: uuid.UUID) -> ClaimPublic:
        def load():
            row = self._claim(str(claim_id))
            return row, self._summary(self._match(row["match_id"]))
        row, summary = await self._db(load)
        return self._public(row, summary)

    # ------------------------------------------------------------------ start
    async def start(self, match_id: uuid.UUID, req: StartClaimRequest) -> tuple[ClaimPublic, bool]:
        """Start (or resume) the verification session for a match. Returns (claim, created).

        An active claim is returned unchanged: questions are not regenerated and its attempt
        counter is never reset."""
        mid = str(match_id)
        async with self._lock(mid):
            match = await self._db(self._match, mid)
            claims = await self._db(
                lambda: self._t("claims").select(CLAIM_COLUMNS).eq("match_id", mid).order("created_at").execute().data
            )
            if any(c["status"] == "verified" for c in claims):
                raise ClaimError(409, "Ownership of this item has already been verified.")
            active = next((c for c in claims if c["status"] in ACTIVE_STATUSES), None)
            if active and active["status"] == "submitted" and _age_seconds(active["updated_at"]) > STALE_SUBMITTED_SECONDS:
                # Evaluation crashed mid-way: hand it to a reviewer rather than leaving the match blocked.
                await self._db(lambda: self._t("claims").update({"status": "manual_review"})
                               .eq("id", active["id"]).eq("status", "submitted").execute())
                active["status"] = "manual_review"
            if active:
                if active["claimant_email"] != req.claimant_email:
                    raise ClaimError(409, "Another verification for this item is already in progress.")
                return self._public(active, await self._db(self._summary, match)), False
            if len(claims) >= self._s.claim_max_per_match:
                raise ClaimError(429, "This item has reached the maximum number of verification attempts.")
            if match["status"] not in ELIGIBLE_MATCH_STATUSES:
                raise ClaimError(409, "This match is not open for claims.")
            lost = await self._db(self._report, match["lost_report_id"], True)
            found = await self._db(self._report, match["found_report_id"])
            if lost["status"] not in ELIGIBLE_REPORT_STATUSES or found["status"] not in ELIGIBLE_REPORT_STATUSES:
                raise ClaimError(409, "One of the reports in this match is no longer open.")

            clues = (lost.get("identifying_details") or {}).get("clues") or []
            qs = await v.generate_questions(self._gemini, lost, lost.get("ai_analysis"), clues)
            status = ClaimStatus.questions_generated if qs.questions else ClaimStatus.manual_review
            evaluation = {
                "usable_clue_count": qs.usable_clue_count,
                "generation_notes": qs.notes,
                "results": [],
                "flags": [],
            }
            if not qs.questions:
                evaluation.update(
                    assessment="There are not enough private details recorded to verify ownership automatically.",
                    recommendation="A reviewer will decide this claim.",
                )
            row = {
                "match_id": mid,
                "claimant_report_id": lost["id"],
                "claimant_name": req.claimant_name,
                "claimant_email": req.claimant_email,
                "status": status.value,
                "questions": [q.model_dump() for q in qs.questions],
                "question_clue_map": qs.clue_map,
                "question_source": qs.source,
                "evaluation": evaluation,
                "max_attempts": self._s.claim_max_attempts,
            }

            def insert():
                saved = self._t("claims").insert(row, returning="representation").execute().data[0]
                # Protect the match from being pruned by the matcher while a claim is open.
                self._t("matches").update({"status": "reviewing"}).eq("id", mid).eq("status", "pending").execute()
                return saved

            try:
                saved = await self._db(insert)
            except IntegrationRequestError:
                # Lost a race with another starter: return the claim that won.
                existing = await self._db(
                    lambda: self._t("claims").select(CLAIM_COLUMNS).eq("match_id", mid)
                    .in_("status", ACTIVE_STATUSES).limit(1).execute().data
                )
                if existing:
                    return self._public(existing[0], await self._db(self._summary, match)), False
                raise
            return self._public(saved, await self._db(self._summary, match)), True

    # ------------------------------------------------------------------ submit
    async def submit(self, match_id: uuid.UUID, req: SubmitClaimRequest) -> ClaimPublic:
        mid, cid = str(match_id), str(req.claim_id)
        async with self._lock(mid):
            claim = await self._db(self._claim, cid)
            if claim["match_id"] != mid:
                raise ClaimError(404, "Claim not found for this match.")
            if claim["status"] in ("verified", "rejected"):
                raise ClaimError(409, f"This claim is already {claim['status']}.")
            if claim["status"] == "manual_review":
                raise ClaimError(409, "This claim is waiting for a reviewer.")
            if claim["status"] != "questions_generated" or not claim["questions"]:
                raise ClaimError(409, "Questions have not been generated for this claim.")
            if claim["attempt_count"] >= claim["max_attempts"]:
                raise ClaimError(429, "No attempts remaining for this claim.")
            if req.claimant_email != claim["claimant_email"]:
                raise ClaimError(403, "The email does not match the one used to start this claim.")

            question_ids = [q["id"] for q in claim["questions"]]
            given = {a.question_id: a.answer for a in req.answers}
            if len(given) != len(req.answers):
                raise ClaimError(422, "Each question may be answered only once.")
            unknown = set(given) - set(question_ids)
            if unknown:
                raise ClaimError(422, "Answers refer to questions that are not part of this claim.")
            missing = [q for q in question_ids if not given.get(q, "").strip()]
            if missing:
                raise ClaimError(422, "Answer every question (write \"I don't know\" if you cannot).")

            attempt = claim["attempt_count"] + 1

            # Atomically take the attempt: only succeeds if nobody else submitted meanwhile.
            def take():
                return (
                    self._t("claims")
                    .update({"status": "submitted", "attempt_count": attempt,
                             "answers": [{"question_id": q, "answer": given[q]} for q in question_ids]},
                            returning="representation")
                    .eq("id", cid).eq("status", "questions_generated").eq("attempt_count", claim["attempt_count"])
                    .execute().data
                )
            if not await self._db(take):
                raise ClaimError(409, "This claim was updated by another request; reload it.")

            match = await self._db(self._match, mid)
            lost = await self._db(self._report, match["lost_report_id"], True)
            clues = (lost.get("identifying_details") or {}).get("clues") or []
            usable = int((claim.get("evaluation") or {}).get("usable_clue_count") or 0)
            try:
                ev = await v.evaluate_answers(
                    self._gemini, claim["questions"], claim["question_clue_map"], given, clues,
                    lost, lost.get("ai_analysis"),
                )
                decision = v.decide(ev, usable)
            except Exception as exc:  # never approve on an unexpected failure
                logger.exception("Claim evaluation crashed")
                ev = v.Evaluation([], [f"Evaluation error ({type(exc).__name__})."], str(type(exc).__name__))
                decision = v.Decision("manual_review", 0.0, "The answers could not be evaluated automatically.",
                                      "A reviewer must check this claim.", "Evaluation error.")

            if decision.outcome == "verified":
                status = "verified"
            elif decision.outcome == "manual_review":
                status = "manual_review"
            elif attempt < claim["max_attempts"]:
                status = "questions_generated"  # retry with the same questions; attempt consumed
            else:
                status = "rejected"

            evaluation = {
                **(claim.get("evaluation") or {}),
                "assessment": decision.assessment,
                "recommendation": decision.recommendation,
                "reason": decision.reason,
                "results": [
                    {"question_id": r.question_id, "result": r.result.value, "method": r.method,
                     "note": r.note, "contradiction": r.contradiction}
                    for r in ev.results
                ],
                "flags": ev.flags,
                "semantic_error": ev.semantic_error,
                "attempt": attempt,
                "evaluated_at": _now(),
            }
            history = list((claim.get("evaluation") or {}).get("history") or [])
            history.append({"attempt": attempt, "outcome": decision.outcome, "score": decision.score,
                            "reason": decision.reason, "at": _now()})
            evaluation["history"] = history
            update = {
                "status": status,
                "evaluation": evaluation,
                "verification_score": decision.score,
                "decision_source": "automatic" if status in ("verified", "rejected") else None,
                "decision_reason": decision.reason if status in ("verified", "rejected") else None,
            }

            def finish():
                saved = (self._t("claims").update(update, returning="representation")
                         .eq("id", cid).eq("status", "submitted").execute().data)
                if not saved:
                    raise ClaimError(409, "This claim changed while it was being evaluated.")
                self._apply_outcome(match, status)
                return saved[0]

            saved = await self._db(finish)
            return self._public(saved, await self._db(self._summary, match))

    def _apply_outcome(self, match: dict, status: str) -> None:
        """Status integration. Verification never marks anything recovered: handover is separate."""
        if status == "verified":
            self._t("matches").update({"status": "verified"}).eq("id", match["id"]).execute()
            self._t("reports").update({"status": "verified"}).in_(
                "id", [match["lost_report_id"], match["found_report_id"]]
            ).in_("status", list(ELIGIBLE_REPORT_STATUSES)).execute()
        elif status == "rejected":
            # Rejected claims leave the reports untouched; the match becomes claimable again.
            self._t("matches").update({"status": "pending"}).eq("id", match["id"]).eq("status", "reviewing").execute()

    # ------------------------------------------------------------------ lists
    async def list(self, status: ClaimStatus | None, limit: int) -> ClaimListResponse:
        def load():
            q = self._t("claims").select("id,match_id,status,attempt_count,created_at,updated_at", count="exact")
            if status:
                q = q.eq("status", status.value)
            res = q.order("created_at", desc=True).limit(limit).execute()
            items = []
            for r in res.data:
                items.append(ClaimListItem(
                    id=r["id"], status=r["status"], match=self._summary(self._match(r["match_id"])),
                    attempts_used=r["attempt_count"], created_at=r["created_at"], updated_at=r["updated_at"],
                ))
            return ClaimListResponse(items=items, total=res.count or 0)
        return await self._db(load)

    async def stats(self) -> ClaimStats:
        def count(*statuses):
            q = self._t("claims").select("id", count="exact", head=True)
            if statuses:
                q = q.in_("status", list(statuses))
            return q.execute().count or 0
        pending, verified, rejected, review, total = await asyncio.gather(
            self._db(count, "pending", "questions_generated", "submitted"),
            self._db(count, "verified"), self._db(count, "rejected"),
            self._db(count, "manual_review"), self._db(count),
        )
        return ClaimStats(pending=pending, verified=verified, rejected=rejected, manual_review=review, total=total)

    # ------------------------------------------------------------------ review
    def _review_view(self, row: dict) -> ClaimReview:
        summary = self._summary(self._match(row["match_id"]))
        ev = row.get("evaluation") or {}
        answers = {a["question_id"]: a["answer"] for a in row.get("answers") or []}
        results = {r["question_id"]: r for r in ev.get("results") or []}
        qr = []
        for q in row.get("questions") or []:
            r = results.get(q["id"]) or {}
            qr.append(ReviewQuestionResult(
                question=q["text"], answer=answers.get(q["id"], ""),
                result=AnswerResult(r.get("result", "unavailable")) if r else AnswerResult.unavailable,
                method=r.get("method", "none") if r else "none", note=r.get("note", "Not evaluated.") if r else "Not evaluated.",
            ))
        return ClaimReview(
            claim=self._public(row, summary),
            claimant_email=row["claimant_email"],
            verification_score=float(row["verification_score"]) if row.get("verification_score") is not None else None,
            usable_clue_count=int(ev.get("usable_clue_count") or 0),
            question_results=qr,
            flags=(ev.get("flags") or []) + ([f"Evaluation note: {ev['reason']}"] if ev.get("reason") else []),
            decision_reason=row.get("decision_reason"),
            reviewer_name=row.get("reviewer_name"),
            reviewed_at=row.get("reviewed_at"),
        )

    async def review_queue(self) -> list[ClaimReview]:
        def load():
            rows = (self._t("claims").select(CLAIM_COLUMNS).in_("status", ["manual_review", "verified", "rejected"])
                    .order("updated_at", desc=True).limit(50).execute().data)
            return [self._review_view(r) for r in rows]
        return await self._db(load)

    async def review(self, claim_id: uuid.UUID, req: ReviewDecisionRequest) -> ClaimReview:
        cid = str(claim_id)
        claim = await self._db(self._claim, cid)
        async with self._lock(claim["match_id"]):
            if claim["status"] != "manual_review":
                raise ClaimError(409, "Only claims awaiting manual review can be decided by a reviewer.")
            status = "verified" if req.decision == "approve" else "rejected"

            def apply():
                saved = (self._t("claims").update({
                    "status": status, "decision_source": "reviewer", "decision_reason": req.reason,
                    "reviewer_name": req.reviewer_name, "reviewed_at": _now(),
                }, returning="representation").eq("id", cid).eq("status", "manual_review").execute().data)
                if not saved:
                    raise ClaimError(409, "This claim was already decided.")
                self._apply_outcome(self._match(claim["match_id"]), status)
                return saved[0]

            saved = await self._db(apply)
            return await self._db(self._review_view, saved)

