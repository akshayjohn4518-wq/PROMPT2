from pydantic import BaseModel, Field


class GeminiTestRequest(BaseModel):
    prompt: str = Field(
        default="Reply with one short sentence confirming you are online as the Lost & Found Detective assistant.",
        min_length=1,
        max_length=500,
    )


class GeminiTestResponse(BaseModel):
    model: str
    prompt: str
    response: str
    latency_ms: int
