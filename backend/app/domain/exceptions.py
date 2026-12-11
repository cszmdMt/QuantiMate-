"""A domain kivétel-hierarchiája.

A presentation réteg ezeket egységes HTTP hibaválasszá alakítja; a domain
maga nem tud a HTTP-ről, csak a hiba *jellegét* írja le.
"""


class DomainError(Exception):
    """Minden üzleti hiba közös őse."""

    code = "domain_error"

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class NotFoundError(DomainError):
    """A kért entitás nem létezik."""

    code = "not_found"


class ValidationError(DomainError):
    """A bemenet üzletileg érvénytelen (pl. ismeretlen horizont)."""

    code = "validation_error"


class DataUnavailableError(DomainError):
    """A szükséges adatforrás nem olvasható vagy sérült."""

    code = "data_unavailable"
