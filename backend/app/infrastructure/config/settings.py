"""Környezeti beállítások betöltése és validálása (pydantic-settings).

Minden érték felülírható `QM_` előtagú környezeti változóval, például
`QM_RESULTS_DIR`. A gyökér `.env` fájlját is beolvassa (pl. GEMINI_API_KEY).
"""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.infrastructure.config.paths import BUNDLE_ROOT, ENV_FILE, REPO_ROOT, USER_HOME  # noqa: F401 (REPO_ROOT: visszafelé kompatibilitás)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="QM_",
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    app_name: str = "QuantiMate API"
    # program fájljai (telepítve: csak olvasható) · felhasználói adatok (telepítve: AppData)
    results_dir: Path = BUNDLE_ROOT / "results"
    quantimate_dir: Path = BUNDLE_ROOT / "quantimate"
    frontend_dir: Path | None = None  # a lefordított felület; None = nem szolgálja ki (fejlesztéskor a Vite teszi)
    data_dir: Path = USER_HOME / "data"
    storage_dir: Path = USER_HOME / "storage"
    database_file: Path | None = None  # alapértelmezés: storage_dir / db / quantimate.sqlite
    ledger_dir: Path | None = None  # alapértelmezés: storage_dir / ledger
    # A napi feladat ezeket követi (felülírható: QM_TICKERS='["NVDA","AMD"]'). Az első az alapértelmezett.
    tickers: list[str] = Field(default_factory=lambda: ["NVDA", "AMD", "MSFT"])
    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:5173"])
    # Hírkörnyezet: külön, hash-láncolt napló és a Gemini-modell (felülírható: QM_NEWS_MODEL)
    news_dir: Path | None = None  # alapértelmezés: storage_dir / news
    news_model: str = "gemini-2.5-flash"

    @property
    def ledger_path(self) -> Path:
        return self.ledger_dir or self.storage_dir / "ledger"

    @property
    def news_path(self) -> Path:
        return self.news_dir or self.storage_dir / "news"

    @property
    def database_path(self) -> Path:
        return self.database_file or self.storage_dir / "db" / "quantimate.sqlite"

    # Külső szolgáltatások kulcsai — a kutatási mag is ezeket a neveket használja,
    # ezért előtag nélkül olvassuk be őket.
    gemini_api_key: str | None = Field(default=None, validation_alias="GEMINI_API_KEY")
    sec_contact_email: str | None = Field(default=None, validation_alias="SEC_CONTACT_EMAIL")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
