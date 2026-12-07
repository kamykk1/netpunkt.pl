#!/usr/bin/env python3
"""Ujednolica ALLOWED_ORIGINS w deploy/stack/.env (CORS edge)."""
from __future__ import annotations

import sys
from urllib.parse import urlparse


def norm(origin: str) -> str:
    return (origin or "").strip().rstrip("/")


def host_variants(origin: str) -> list[str]:
    o = norm(origin)
    if not o:
        return []
    out = [o]
    try:
        p = urlparse(o)
        if not p.scheme or not p.netloc:
            return out
        host = p.hostname or ""
        if host.startswith("www."):
            bare = host[4:]
            out.append(f"{p.scheme}://{bare}")
        elif host and "." in host:
            out.append(f"{p.scheme}://www.{host}")
        alt_scheme = "https" if p.scheme == "http" else "http"
        out.append(f"{alt_scheme}://{p.netloc}")
        if host.startswith("www."):
            out.append(f"{alt_scheme}://{host[4:]}")
        elif host:
            out.append(f"{alt_scheme}://www.{host}")
    except Exception:
        pass
    seen: set[str] = set()
    deduped: list[str] = []
    for item in out:
        n = norm(item)
        if n and n not in seen:
            seen.add(n)
            deduped.append(n)
    return deduped


def merge_env(path: str) -> str:
    lines = open(path, encoding="utf-8").read().splitlines()
    kv: dict[str, str] = {}
    for line in lines:
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            kv[k] = v

    parts: list[str] = []
    seen: set[str] = set()

    def add(origin: str) -> None:
        for v in host_variants(origin):
            if v not in seen:
                seen.add(v)
                parts.append(v)

    for chunk in (kv.get("ALLOWED_ORIGINS", ""), kv.get("PUBLISH_APP_ORIGINS", "")):
        for piece in chunk.split(","):
            add(piece)

    for key in ("SITE_URL", "PUBLIC_ORIGIN", "API_EXTERNAL_URL"):
        add(kv.get(key, ""))

    add("https://netpunkt-podglad.apps.grok.bot")

    merged = ",".join(parts)

    out: list[str] = []
    replaced = False
    for line in lines:
        if "=" in line and not line.strip().startswith("#"):
            k = line.split("=", 1)[0]
            if k == "ALLOWED_ORIGINS":
                out.append(f"ALLOWED_ORIGINS={merged}")
                replaced = True
                continue
        out.append(line)
    if not replaced:
        out.append(f"ALLOWED_ORIGINS={merged}")

    open(path, "w", encoding="utf-8").write("\n".join(out) + "\n")
    return merged


def main() -> None:
    if len(sys.argv) < 2:
        print("Użycie: merge-allowed-origins.py ścieżka/do/.env", file=sys.stderr)
        sys.exit(1)
    merged = merge_env(sys.argv[1])
    print("ALLOWED_ORIGINS:", merged)


if __name__ == "__main__":
    main()