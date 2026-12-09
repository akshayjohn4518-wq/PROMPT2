class IntegrationNotConfiguredError(RuntimeError):
    """Raised when an integration is used without its required environment variables."""


class IntegrationRequestError(RuntimeError):
    """Raised when a provider request fails. Messages must never contain secrets."""


class GeminiInputRejectedError(IntegrationRequestError):
    """Gemini refused the input itself (e.g. an image it cannot decode). Retrying will not help."""


class GeminiQuotaError(IntegrationRequestError):
    """Gemini rate limit or quota reached. Retrying later may succeed."""
