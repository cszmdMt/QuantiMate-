"""`DomainError` → egységes JSON hibaválasz (`{"error": {"code", "message"}}`)."""

import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.domain.exceptions import DataUnavailableError, DomainError, NotFoundError, ValidationError

logger = logging.getLogger("quantimate.api")

STATUS_BY_ERROR: dict[type[DomainError], int] = {
    NotFoundError: 404,
    ValidationError: 422,
    DataUnavailableError: 503,
}


def _status_for(error: DomainError) -> int:
    for error_type, status in STATUS_BY_ERROR.items():
        if isinstance(error, error_type):
            return status
    return 400


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(DomainError)
    async def handle_domain_error(_: Request, error: DomainError) -> JSONResponse:
        status = _status_for(error)
        if status >= 500:
            logger.warning("Domain hiba (%s): %s", error.code, error.message)
        return JSONResponse(status_code=status, content={"error": {"code": error.code, "message": error.message}})
