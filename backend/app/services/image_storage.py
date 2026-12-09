"""Validation and storage of report images in the private Supabase bucket."""

import logging
import uuid
from dataclasses import dataclass

from app.services.errors import IntegrationRequestError
from app.services.supabase_service import SupabaseService

logger = logging.getLogger(__name__)

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB, matches the bucket limit

# ISO-BMFF "ftyp" major/compatible brands used by HEIC / HEIF files.
_HEIC_BRANDS = {b"heic", b"heix", b"hevc", b"hevx", b"heim", b"heis", b"hevm", b"hevs"}
_HEIF_BRANDS = {b"mif1", b"msf1", b"heif"}

CONTENT_TYPES = {
    "jpg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "heic": "image/heic",
    "heif": "image/heif",
}


class ImageValidationError(ValueError):
    """The uploaded file is not an accepted image."""


@dataclass(frozen=True)
class DetectedImage:
    extension: str
    content_type: str


def detect_image_type(data: bytes) -> DetectedImage:
    """Identify the image format from its bytes. The client's filename and MIME type are ignored."""
    if data.startswith(b"\xff\xd8\xff"):
        ext = "jpg"
    elif data.startswith(b"\x89PNG\r\n\x1a\n"):
        ext = "png"
    elif len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        ext = "webp"
    elif len(data) >= 12 and data[4:8] == b"ftyp":
        box_size = int.from_bytes(data[0:4], "big")
        brands = {data[8:12]}
        end = min(max(box_size, 16), len(data), 64)
        brands.update(data[i : i + 4] for i in range(16, end - 3, 4))
        if brands & _HEIC_BRANDS:
            ext = "heic"
        elif brands & _HEIF_BRANDS:
            ext = "heif"
        else:
            raise ImageValidationError("Unsupported file type. Use JPEG, PNG, WebP, HEIC or HEIF.")
    else:
        raise ImageValidationError("Unsupported file type. Use JPEG, PNG, WebP, HEIC or HEIF.")
    return DetectedImage(ext, CONTENT_TYPES[ext])


def validate_image(data: bytes) -> DetectedImage:
    if not data:
        raise ImageValidationError("The image file is empty.")
    if len(data) > MAX_IMAGE_BYTES:
        raise ImageValidationError("The image is larger than 10 MB.")
    return detect_image_type(data)


def content_type_for_path(path: str) -> str:
    return CONTENT_TYPES.get(path.rsplit(".", 1)[-1].lower(), "application/octet-stream")


class ImageStorage:
    def __init__(self, supabase: SupabaseService, bucket: str) -> None:
        self._supabase = supabase
        self._bucket = bucket

    def _files(self):
        return self._supabase.client.storage.from_(self._bucket)

    def upload(self, report_id: uuid.UUID, data: bytes, image: DetectedImage) -> str:
        """Upload under a server-generated name and return the storage path."""
        path = f"reports/{report_id}/{uuid.uuid4().hex}.{image.extension}"
        try:
            self._files().upload(
                path,
                data,
                {"content-type": image.content_type, "upsert": "false", "cache-control": "3600"},
            )
        except Exception as exc:
            logger.warning("Image upload failed: %s", type(exc).__name__)
            raise IntegrationRequestError("Image upload to storage failed.") from exc
        return path

    def remove(self, path: str) -> bool:
        """Best-effort delete, used to roll back an upload. Returns True on success."""
        try:
            self._files().remove([path])
            return True
        except Exception as exc:
            logger.error("Could not remove orphaned image %s: %s", path, type(exc).__name__)
            return False

    def download(self, path: str) -> bytes:
        try:
            return self._files().download(path)
        except Exception as exc:
            logger.warning("Image download failed: %s", type(exc).__name__)
            raise IntegrationRequestError("Could not load the image from storage.") from exc
