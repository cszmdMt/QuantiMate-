"""Hivatalos SEC EDGAR-bejelentések tickerenként (`IFilingsProvider`).

* ticker → CIK: a SEC `company_tickers.json` listája, helyben gyorsítótárazva (7 nap);
* bejelentések: `data.sec.gov/submissions/CIK##########.json` → a friss 8-K (és 10-Q / 10-K).

A SEC azonosítható User-Agentet kér: ebbe a `.env` `SEC_CONTACT_EMAIL` értéke kerül.
Az e-mail-cím csak a fejlécben szerepel — naplóba, hibaüzenetbe nem.
"""

from __future__ import annotations

import json
import time
from datetime import date, datetime, timezone
from pathlib import Path

import httpx

from app.domain.entities.news_context import NewsItem, NewsSource
from app.domain.exceptions import DataUnavailableError
from app.domain.ports.news import IFilingsProvider

TICKERS_URL = "https://www.sec.gov/files/company_tickers.json"
SUBMISSIONS_URL = "https://data.sec.gov/submissions/CIK{cik:010d}.json"
ARCHIVE_URL = "https://www.sec.gov/Archives/edgar/data/{cik}/{accession}/{document}"
CIK_CACHE_SECONDS = 7 * 24 * 3600
TIMEOUT_SECONDS = 20.0
FORMS = ("8-K", "8-K/A", "10-Q", "10-K")
MAX_FILINGS = 10

# A 8-K tételek hivatalos megnevezése (rövidítve) — a cím csak ezekből és a formából áll.
ITEM_TITLES = {
    "1.01": "Entry into a Material Definitive Agreement",
    "1.02": "Termination of a Material Definitive Agreement",
    "1.05": "Material Cybersecurity Incidents",
    "2.01": "Completion of Acquisition or Disposition of Assets",
    "2.02": "Results of Operations and Financial Condition",
    "2.03": "Creation of a Direct Financial Obligation",
    "2.05": "Costs Associated with Exit or Disposal Activities",
    "2.06": "Material Impairments",
    "3.01": "Notice of Delisting or Failure to Satisfy a Listing Rule",
    "4.02": "Non-Reliance on Previously Issued Financial Statements",
    "5.02": "Departure or Appointment of Directors or Officers",
    "5.03": "Amendments to Articles of Incorporation or Bylaws",
    "5.07": "Submission of Matters to a Vote of Security Holders",
    "7.01": "Regulation FD Disclosure",
    "8.01": "Other Events",
}
IGNORED_ITEMS = {"9.01"}  # csak mellékletek felsorolása


def filing_title(form: str, items: str, description: str) -> str:
    codes = [code.strip() for code in (items or "").split(",") if code.strip() and code.strip() not in IGNORED_ITEMS]
    names = [ITEM_TITLES.get(code, f"Item {code}") for code in codes]
    if names:
        return f"{form}: {'; '.join(names)}"
    text = (description or "").strip()
    return f"{form}: {text}" if text and text.upper() != form.upper() else form


class SecFilingsProvider(IFilingsProvider):
    def __init__(
        self,
        contact_email: str | None,
        cache_dir: Path,
        client: httpx.Client | None = None,
        clock=time.time,
    ) -> None:
        self._contact = (contact_email or "").strip()
        self._cache_file = cache_dir / "sec_company_tickers.json"
        self._client = client
        self._clock = clock

    def _http(self) -> httpx.Client:
        if not self._contact or "@" not in self._contact:
            raise DataUnavailableError("A SEC-lekérdezéshez a .env SEC_CONTACT_EMAIL értéke szükséges.")
        if self._client is None:
            self._client = httpx.Client(
                timeout=TIMEOUT_SECONDS, headers={"User-Agent": f"QuantiMate {self._contact}", "Accept-Encoding": "gzip"}
            )
        return self._client

    def _ticker_map(self) -> dict[str, int]:
        if self._cache_file.exists() and self._clock() - self._cache_file.stat().st_mtime < CIK_CACHE_SECONDS:
            try:
                return json.loads(self._cache_file.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                pass  # sérült gyorsítótár: újratöltjük
        response = self._http().get(TICKERS_URL)
        response.raise_for_status()
        mapping = {
            str(row["ticker"]).upper(): int(row["cik_str"])
            for row in response.json().values()
            if isinstance(row, dict) and "ticker" in row and "cik_str" in row
        }
        if not mapping:
            raise DataUnavailableError("A SEC ticker-listája üres.")
        self._cache_file.parent.mkdir(parents=True, exist_ok=True)
        temp = self._cache_file.with_suffix(".tmp")
        temp.write_text(json.dumps(mapping), encoding="utf-8")
        temp.replace(self._cache_file)
        return mapping

    def filings(self, ticker: str, since: date) -> list[NewsItem]:
        http = self._http()
        cik = self._ticker_map().get(ticker.upper())
        if cik is None:
            raise DataUnavailableError(f"{ticker.upper()}: a SEC listájában nincs ilyen ticker.")
        response = http.get(SUBMISSIONS_URL.format(cik=cik))
        response.raise_for_status()
        recent = (response.json().get("filings") or {}).get("recent") or {}
        columns = ("form", "filingDate", "accessionNumber", "primaryDocument", "items", "primaryDocDescription", "acceptanceDateTime")
        rows = zip(*(recent.get(name) or [None] * len(recent.get("form") or []) for name in columns))
        items: list[NewsItem] = []
        for form, filed, accession, document, codes, description, accepted in rows:
            if form not in FORMS or not filed:
                continue
            try:
                filed_day = date.fromisoformat(filed)
            except ValueError:
                continue
            if filed_day < since:
                continue
            items.append(
                NewsItem(
                    title=filing_title(form, codes or "", description or ""),
                    source=NewsSource.SEC,
                    published_at=self._published(accepted, filed_day),
                    url=(
                        ARCHIVE_URL.format(cik=cik, accession=accession.replace("-", ""), document=document)
                        if accession and document
                        else None
                    ),
                )
            )
        items.sort(key=lambda i: i.published_at, reverse=True)
        return items[:MAX_FILINGS]

    @staticmethod
    def _published(accepted: str | None, filed_day: date) -> datetime:
        if accepted:
            try:
                value = datetime.fromisoformat(accepted.replace("Z", "+00:00"))
                return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
            except ValueError:
                pass
        return datetime(filed_day.year, filed_day.month, filed_day.day, tzinfo=timezone.utc)
