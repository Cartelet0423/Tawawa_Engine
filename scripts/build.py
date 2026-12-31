#!/usr/bin/env python3
"""Assemble the unchanged classic-script application into one Pages HTML."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def assemble():
    order = json.loads((ROOT / "scripts/source-order.json").read_text(encoding="utf-8"))
    shell = (ROOT / "src/app-shell.html").read_bytes()
    css = (ROOT / "src/style.css").read_bytes()
    js = b"".join((ROOT / name).read_bytes() for name in order)
    for token, payload in ((b"<!-- TAWAWA_CSS -->\n", css), (b"<!-- TAWAWA_JS -->\n", js)):
        if shell.count(token) != 1:
            raise ValueError(f"Expected exactly one template marker: {token!r}")
        shell = shell.replace(token, payload, 1)
    return shell

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="fail if index.html is stale")
    args = parser.parse_args()
    target = ROOT / "index.html"
    data = assemble()
    if args.check:
        if not target.exists() or target.read_bytes() != data:
            raise SystemExit("index.html is stale; run python3 scripts/build.py")
        print("index.html matches source files")
    else:
        target.write_bytes(data)
        print(f"Built {target.name} ({len(data):,} bytes)")

if __name__ == "__main__":
    main()
