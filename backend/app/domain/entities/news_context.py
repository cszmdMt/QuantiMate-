"""A „Hírkörnyezet” réteg entitásai: friss hírek, SEC-bejelentések és közelgő események
alapján készült, magyar nyelvű KOCKÁZATI értékelés.

Az értékelés a várható kilengésről (bizonytalanságról) szól, soha nem az ár irányáról,
és a napi előrejelzést nem módosítja. Ha nincs adat, nincs kulcs vagy hiba történt,
az állapot ezt mondja ki — kitalált, „semleges” értéket nem töltünk ki.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime
from enum import Enum

MAX_DRIVERS = 8
MAX_SUMMARY_CHARS = 600       # kb. 3 mondat
MAX_IMPLICATION_CHARS = 400
MAX_SUMMARY_SENTENCES = 3
MAX_TITLE_CHARS = 300
STALE_AFTER_DAYS = 4          # ennél régebbi értékelés: `stale`

DISCLAIMER_HU = "A modell ezeket a híreket nem látta. Ez tájékoztatás, nem befektetési tanács."


class AssessmentStatus(str, Enum):
    OK = "ok"
    UNAVAILABLE = "unavailable"   # még nincs értékelés
    NO_API_KEY = "no_api_key"     # nincs Gemini-kulcs; a hírek és események ettől még megvannak
    ERROR = "error"               # a legutóbbi futás hibázott
    STALE = "stale"               # a legfrissebb értékelés túl régi (csak olvasáskor számolt)


class RiskLevel(str, Enum):
    """A várható KILENGÉS mértéke a szokásoshoz képest — nem irány."""

    LOW = "low"
    NORMAL = "normal"
    ELEVATED = "elevated"
    HIGH = "high"


class NewsTone(str, Enum):
    NEGATIVE = "negative"
    NEUTRAL = "neutral"
    POSITIVE = "positive"
    MIXED = "mixed"


class NewsImpact(str, Enum):
    NEGATIVE = "negative"
    NEUTRAL = "neutral"
    POSITIVE = "positive"


class NewsSource(str, Enum):
    YAHOO = "yahoo"
    SEC = "sec"


def _enum_or_none(enum_type: type[Enum], value: object) -> Enum | None:
    """Ismert érték → enum; minden más (ismeretlen, rossz típus) → None."""
    if isinstance(value, enum_type):
        return value
    if not isinstance(value, str):
        return None
    try:
        return enum_type(value.strip().lower())
    except ValueError:
        return None


def truncate(text: str, limit: int) -> str:
    """Szóhatáron vágott szöveg „…” jellel, ha hosszabb a megengedettnél."""
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    cut = text[: limit - 1].rsplit(" ", 1)[0].rstrip(",;:–- ")
    return cut + "…"


_SENTENCE_END = re.compile(r"(?<=[.!?…])\s+")


def limit_sentences(text: str, count: int) -> str:
    sentences = [s for s in _SENTENCE_END.split(text.strip()) if s]
    return " ".join(sentences[:count])


@dataclass(frozen=True, slots=True)
class NewsItem:
    """Egy hírcím vagy hivatalos bejelentés úgy, ahogy a forrás adta (impact = az értékelés címkéje)."""

    title: str
    source: NewsSource
    published_at: datetime | None
    url: str | None = None
    impact: NewsImpact | None = None   # None: nincs értékelés (pl. nincs kulcs vagy hiba)

    def __post_init__(self) -> None:
        title = " ".join((self.title or "").split())
        if not title:
            raise ValueError("Üres hírcím.")
        object.__setattr__(self, "title", truncate(title, MAX_TITLE_CHARS))
        if self.published_at is not None and self.published_at.tzinfo is None:
            raise ValueError("A megjelenés időpontja időzóna nélküli.")
        if self.url is not None and not self.url.startswith(("https://", "http://")):
            object.__setattr__(self, "url", None)

    def with_impact(self, impact: NewsImpact | None) -> "NewsItem":
        return NewsItem(self.title, self.source, self.published_at, self.url, impact)


@dataclass(frozen=True, slots=True)
class UpcomingEvent:
    type: str
    day: date
    days_until: int   # naptári nap az `as_of`-tól

    def __post_init__(self) -> None:
        if self.type != "earnings":
            raise ValueError(f"Ismeretlen eseménytípus: {self.type!r}")
        if self.days_until < 0:
            raise ValueError("Múltbeli esemény nem lehet közelgő.")


@dataclass(frozen=True, slots=True)
class LlmVerdict:
    """A nyelvi modell validált válasza (a hírek indexekkel hivatkozva, sosem kitalálva)."""

    risk_level: RiskLevel
    tone: NewsTone
    summary_hu: str
    implication_hu: str
    impacts: dict[int, NewsImpact] = field(default_factory=dict)   # a megadott hírlista indexe → hatás


@dataclass(frozen=True, slots=True)
class NewsAssessment:
    ticker: str
    as_of: date
    generated_at: datetime
    status: AssessmentStatus
    risk_level: RiskLevel | None = None
    tone: NewsTone | None = None
    summary_hu: str | None = None
    implication_hu: str | None = None
    drivers: tuple[NewsItem, ...] = ()
    upcoming_events: tuple[UpcomingEvent, ...] = ()
    model: str | None = None
    error: str | None = None   # csak a naplóba; a végpont nem adja ki

    def __post_init__(self) -> None:
        object.__setattr__(self, "ticker", self.ticker.upper())
        if self.generated_at.tzinfo is None:
            raise ValueError("A `generated_at` időzóna nélküli.")
        if self.status in (AssessmentStatus.UNAVAILABLE, AssessmentStatus.STALE):
            raise ValueError(f"A(z) {self.status.value} állapotot nem lehet naplózni, csak olvasáskor jön létre.")
        object.__setattr__(self, "drivers", tuple(self.drivers)[:MAX_DRIVERS])
        object.__setattr__(self, "upcoming_events", tuple(self.upcoming_events))
        if self.summary_hu is not None:
            object.__setattr__(self, "summary_hu", truncate(limit_sentences(self.summary_hu, MAX_SUMMARY_SENTENCES), MAX_SUMMARY_CHARS))
        if self.implication_hu is not None:
            object.__setattr__(self, "implication_hu", truncate(self.implication_hu, MAX_IMPLICATION_CHARS))
        if self.status is AssessmentStatus.OK:
            missing = [
                name
                for name in ("risk_level", "tone", "summary_hu", "implication_hu", "model")
                if not getattr(self, name)
            ]
            if missing:
                raise ValueError(f"Az `ok` értékelésből hiányzik: {', '.join(missing)}")
        else:
            # Hiba vagy kulcs hiánya esetén nincs (kitalált) értékelés.
            for name in ("risk_level", "tone", "summary_hu", "implication_hu"):
                if getattr(self, name) is not None:
                    raise ValueError(f"A(z) {self.status.value} állapotú értékelésben nem lehet `{name}`.")


# -- a nyelvi modell válaszának ellenőrzése ------------------------------------------

# Irányt, árcélt vagy kereskedési javaslatot jelző kifejezések. A prompt ezeket tiltja;
# ha mégis megjelennek, a választ nem fogadjuk el.
DIRECTIONAL_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\bvegy(él|ünk)\b",
        r"\bvásárol(j|jon|junk)\b",
        r"\badj(on|unk)? el\b",
        r"\b(vételi|eladási) (javaslat|jelzés|ajánlás|lehetőség)",
        r"\bárcél",
        r"\b(esni|zuhanni|szárnyalni) fog\b",
        # „emelkedni/csökkenni fog” önmagában a kilengésre is mondható, csak az árra tiltott
        r"\b(az )?(ár|árfolyam|részvény)(a|e)? (emelkedni|csökkenni|nőni) fog\b",
    )
)


def contains_direction(text: str) -> bool:
    return any(pattern.search(text) for pattern in DIRECTIONAL_PATTERNS)


class InvalidLlmResponse(ValueError):
    """A modell válasza hiányos vagy nem elfogadható — az értékelés `error` lesz."""


def verdict_from_llm(raw: object, candidate_count: int) -> LlmVerdict:
    """A nyers (JSON-ból olvasott) válasz validálása.

    * ismeretlen `impact` → None (a hír címke nélkül marad);
    * ismeretlen vagy hiányzó `risk_level` / `tone`, hiányzó szöveg → `InvalidLlmResponse`
      (a szerződés szerint ilyenkor `status: "error"`, nem semleges kamuérték);
    * túl hosszú szöveg → levágás (a `NewsAssessment` végzi);
    * irányt / javaslatot tartalmazó szöveg → `InvalidLlmResponse`;
    * a hírekre csak a kapott lista indexével hivatkozhat — kitalált hír nem kerülhet be.
    """
    if not isinstance(raw, dict):
        raise InvalidLlmResponse("A válasz nem JSON-objektum.")
    risk = _enum_or_none(RiskLevel, raw.get("risk_level"))
    tone = _enum_or_none(NewsTone, raw.get("tone"))
    summary = raw.get("summary_hu")
    implication = raw.get("implication_hu")
    missing = [
        name
        for name, value in (("risk_level", risk), ("tone", tone), ("summary_hu", summary), ("implication_hu", implication))
        if value is None or (isinstance(value, str) and not value.strip())
    ]
    if missing:
        raise InvalidLlmResponse(f"Hiányzó vagy érvénytelen mező: {', '.join(missing)}")
    if not isinstance(summary, str) or not isinstance(implication, str):
        raise InvalidLlmResponse("A szöveges mezők nem szövegek.")
    if contains_direction(summary) or contains_direction(implication):
        raise InvalidLlmResponse("A válasz irányt vagy kereskedési javaslatot tartalmaz.")

    impacts: dict[int, NewsImpact] = {}
    drivers = raw.get("drivers") if isinstance(raw.get("drivers"), list) else []
    for driver in drivers:
        if not isinstance(driver, dict):
            continue
        index = driver.get("index")
        if not isinstance(index, int) or isinstance(index, bool) or not 0 <= index < candidate_count:
            continue  # nem létező hírre hivatkozik → eldobjuk
        impact = _enum_or_none(NewsImpact, driver.get("impact"))
        if impact is not None and index not in impacts and len(impacts) < MAX_DRIVERS:
            impacts[index] = impact
    return LlmVerdict(risk, tone, summary, implication, impacts)
