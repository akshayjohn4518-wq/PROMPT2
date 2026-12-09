from fastapi import Request

from app.services.analysis_service import AnalysisService
from app.services.claims.service import ClaimService
from app.services.gemini_service import GeminiService
from app.services.matching.service import MatchService
from app.services.report_service import ReportService
from app.services.supabase_service import SupabaseService


def get_gemini_service(request: Request) -> GeminiService:
    return request.app.state.gemini


def get_supabase_service(request: Request) -> SupabaseService:
    return request.app.state.supabase


def get_report_service(request: Request) -> ReportService:
    return request.app.state.reports


def get_analysis_service(request: Request) -> AnalysisService:
    return request.app.state.analysis


def get_match_service(request: Request) -> MatchService:
    return request.app.state.matches


def get_claim_service(request: Request) -> ClaimService:
    return request.app.state.claims
