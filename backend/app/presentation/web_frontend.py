"""A lefordított React-felület kiszolgálása ugyanarról a helyi szerverről (telepített program).

* az API-útvonalak (`/api/...`) érintetlenek, ott a 404 marad 404;
* keményített (`.exe`) módban a titkosított `frontend.pak` archívumból, kizárólag
  memóriából szolgálja ki az eszközöket (lemezre semmit nem ír);
* fejlesztéskor / hagyományos módban a `directory` statikus fájljait szolgálja ki;
* minden más útvonal az `index.html`-t kapja — a kliensoldali útválasztó dönt.
"""

from __future__ import annotations

import importlib
import json
import zlib
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, Response

PAK_AAD = b"QuantiMate-VFS-v1"
BLOCKED_DOCS_PATHS = {"docs", "redoc", "openapi.json"}


def _load_pak_vfs(pak_file: Path, key: bytes | None = None) -> dict[str, tuple[bytes, str]]:
    """Titkosított (AES-256-GCM + zlib) frontend archívum kibontása kizárólag a RAM-ba."""
    if key is None:
        vault = importlib.import_module("app._vault")
        key = vault.vfs_key()
    aead = importlib.import_module("cryptography.hazmat.primitives.ciphers.aead")
    raw = pak_file.read_bytes()
    nonce, ciphertext = raw[:12], raw[12:]
    plaintext = aead.AESGCM(key).decrypt(nonce, ciphertext, PAK_AAD)
    entries = json.loads(zlib.decompress(plaintext).decode("utf-8"))
    return {
        rel: (bytes.fromhex(item["hex"]), item.get("mime", "application/octet-stream"))
        for rel, item in entries.items()
    }


def _reject_reserved(path: str, block_docs: bool) -> None:
    if path == "api" or path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Nincs ilyen API-végpont.")
    if block_docs and path.rstrip("/") in BLOCKED_DOCS_PATHS:
        raise HTTPException(status_code=404, detail="Nem elérhető.")


def mount_frontend(
    app: FastAPI,
    directory: Path | None = None,
    *,
    pak_file: Path | None = None,
    pak_key: bytes | None = None,
    block_docs: bool = False,
) -> bool:
    if pak_file is not None and pak_file.is_file():
        vfs = _load_pak_vfs(pak_file, key=pak_key)
        index_entry = vfs.get("/index.html")
        if index_entry is None:
            return False

        @app.get("/{path:path}", include_in_schema=False)
        def frontend_pak(path: str) -> Response:
            _reject_reserved(path, block_docs)
            normalized = "/" + path.lstrip("/")
            if path and normalized in vfs:
                blob, mime = vfs[normalized]
                return Response(content=blob, media_type=mime)
            blob, mime = index_entry
            return Response(content=blob, media_type=mime)

        return True

    if directory is None:
        return False
    root = directory.resolve()
    index = root / "index.html"
    if not index.is_file():
        return False

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        _reject_reserved(path, block_docs)
        candidate = (root / path).resolve()
        if path and candidate.is_file() and candidate.is_relative_to(root):
            return FileResponse(candidate)
        return FileResponse(index)

    return True
