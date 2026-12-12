"""A lefordított React-felület kiszolgálása ugyanarról a helyi szerverről (telepített program).

* az API-útvonalak (`/api/...`) érintetlenek, ott a 404 marad 404;
* létező statikus fájl (pl. `/assets/index-xyz.js`, `/favicon.svg`) közvetlenül megy;
* minden más útvonal az `index.html`-t kapja — a kliensoldali útválasztó dönt.
"""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse


def mount_frontend(app: FastAPI, directory: Path) -> bool:
    root = directory.resolve()
    index = root / "index.html"
    if not index.is_file():
        return False

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Nincs ilyen API-végpont.")
        candidate = (root / path).resolve()
        if path and candidate.is_file() and candidate.is_relative_to(root):
            return FileResponse(candidate)
        return FileResponse(index)

    return True
