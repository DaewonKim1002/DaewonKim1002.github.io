"""Writes FEEDS_DIR/picks.json (arXiv id -> why it is notable) for /tracking/. Usage: tracking_picks.py FEEDS_DIR

Notable: a keyword from _data/tracking.json is in the title, or an author listed there wrote it.
"""
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ATOM = "{http://www.w3.org/2005/Atom}"
TOPICS = json.loads((Path(__file__).parent.parent / "_data/tracking.json").read_text("utf-8"))
KEYWORDS = [k for t in TOPICS for k in t.get("keywords", [])]
AUTHORS = {a for t in TOPICS for a in t.get("authors", [])}


def plain_name(name):
    """Drops middle initials: arXiv has both "Eric Tchetgen Tchetgen" and "Eric J. Tchetgen Tchetgen"."""
    return re.sub(r" \w\.?(?= )", "", name)


def picks(feeds_dir):
    found = {}
    for topic in TOPICS:
        for entry in ET.parse(Path(feeds_dir) / f"{topic['id']}.xml").iter(f"{ATOM}entry"):
            title = " ".join(entry.findtext(f"{ATOM}title").split()).lower()
            names = [a.findtext(f"{ATOM}name") for a in entry.iter(f"{ATOM}author")]
            why = [n for n in names if plain_name(n) in AUTHORS] + [k for k in KEYWORDS if k.lower() in title]
            if why:
                found[entry.findtext(f"{ATOM}id").split("/abs/")[1]] = why
    return found


if __name__ == "__main__":
    (Path(sys.argv[1]) / "picks.json").write_text(json.dumps(picks(sys.argv[1]), ensure_ascii=False), "utf-8")
