"""A SEC EDGAR-adapter hálózat nélkül (httpx.MockTransport)."""

from datetime import date, datetime, timezone

import httpx
import pytest

from app.domain.entities.news_context import NewsSource
from app.domain.exceptions import DataUnavailableError
from app.infrastructure.news.sec_filings import SecFilingsProvider, filing_title

CONTACT = "kontakt@example.org"  # teszt-cím, nem valódi
TICKERS = {"0": {"cik_str": 1045810, "ticker": "NVDA", "title": "NVIDIA CORP"}, "1": {"cik_str": 2488, "ticker": "AMD", "title": "AMD"}}
SUBMISSIONS = {
    "filings": {
        "recent": {
            "form": ["8-K", "4", "10-Q", "8-K", "8-K"],
            "filingDate": ["2026-12-11", "2026-12-11", "2026-12-08", "2026-11-20", "2026-12-09"],
            "accessionNumber": ["0001045810-26-000101", "x", "0001045810-26-000099", "old", "0001045810-26-000100"],
            "primaryDocument": ["nvda-8k.htm", "f4.xml", "nvda-10q.htm", "o.htm", "nvda-8k2.htm"],
            "items": ["2.02,9.01", "", "", "8.01", "5.02"],
            "primaryDocDescription": ["8-K", "4", "10-Q", "8-K", "8-K"],
            "acceptanceDateTime": ["2026-12-11T16:05:12.000Z", "", "2026-12-08T20:00:00.000Z", "", ""],
        }
    }
}


class Recorder:
    def __init__(self):
        self.requests = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if request.url.path.endswith("company_tickers.json"):
            return httpx.Response(200, json=TICKERS)
        if request.url.path == "/submissions/CIK0001045810.json":
            return httpx.Response(200, json=SUBMISSIONS)
        return httpx.Response(404)


def _provider(tmp_path, recorder, contact=CONTACT, clock=lambda: 1e12):
    client = httpx.Client(transport=httpx.MockTransport(recorder), headers={"User-Agent": f"QuantiMate {contact}"})
    return SecFilingsProvider(contact, tmp_path / "cache", client=client, clock=clock)


def test_recent_filings_are_listed_newest_first(tmp_path):
    recorder = Recorder()
    items = _provider(tmp_path, recorder, clock=lambda: datetime(2026, 12, 12).timestamp()).filings("nvda", date(2026, 12, 4))
    assert [i.title for i in items] == [
        "8-K: Results of Operations and Financial Condition",
        "8-K: Departure or Appointment of Directors or Officers",
        "10-Q",
    ]
    assert all(i.source is NewsSource.SEC for i in items)
    assert items[0].published_at == datetime(2026, 12, 11, 16, 5, 12, tzinfo=timezone.utc)
    assert items[1].published_at == datetime(2026, 12, 9, tzinfo=timezone.utc)
    assert items[0].url == "https://www.sec.gov/Archives/edgar/data/1045810/000104581026000101/nvda-8k.htm"


def test_cik_list_is_cached(tmp_path):
    recorder = Recorder()
    now = datetime(2026, 12, 12).timestamp()
    provider = _provider(tmp_path, recorder, clock=lambda: now)
    provider.filings("NVDA", date(2026, 12, 4))
    provider.filings("NVDA", date(2026, 12, 4))
    assert sum(r.url.path.endswith("company_tickers.json") for r in recorder.requests) == 1
    # egy másik példány is a fájlból olvas, amíg friss
    _provider(tmp_path, recorder, clock=lambda: now).filings("NVDA", date(2026, 12, 4))
    assert sum(r.url.path.endswith("company_tickers.json") for r in recorder.requests) == 1


def test_missing_contact_email_means_no_request(tmp_path):
    recorder = Recorder()
    for contact in (None, "", "   "):
        with pytest.raises(DataUnavailableError, match="SEC_CONTACT_EMAIL"):
            SecFilingsProvider(contact, tmp_path, client=httpx.Client(transport=httpx.MockTransport(recorder))).filings("NVDA", date(2026, 12, 4))
    assert recorder.requests == []


def test_unknown_ticker_is_reported(tmp_path):
    with pytest.raises(DataUnavailableError, match="TSLA"):
        _provider(tmp_path, Recorder()).filings("TSLA", date(2026, 12, 4))


def test_filing_title_fallbacks():
    assert filing_title("8-K", "9.01", "Current report") == "8-K: Current report"
    assert filing_title("8-K", "6.99", "") == "8-K: Item 6.99"
    assert filing_title("10-K", "", "") == "10-K"
