"""Collects every arXiv paper on the topics of _data/tracking.json for /tracking/. Usage: tracking.py OUT_DIR

Writes papers.json (newest first) and abstracts/YYYY-MM.json, which the page loads when an abstract is opened.
- topic: one of its phrases is in the title or abstract
- venue: its pattern is in the arXiv comment or journal reference, which the authors fill in
- author, keyword: a listed author wrote it, or a listed keyword is in the title
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

ATOM = "{http://www.w3.org/2005/Atom}"
ARXIV = "{http://arxiv.org/schemas/atom}"
TOTAL = "{http://a9.com/-/spec/opensearch/1.1/}totalResults"
PAGE = 1000
CONFIG = json.loads((Path(__file__).parent.parent / "_data/tracking.json").read_text("utf-8"))
TOPICS = [t for t in CONFIG if "phrases" in t]
VENUES = [t for t in CONFIG if "venue" in t]
KEYWORDS = [k for t in TOPICS for k in t["keywords"]]
AUTHORS = {a for t in TOPICS for a in t["authors"]}


def fetch_page(query, start):
    """One page of results. arXiv sometimes answers with too few entries, so a short page is retried."""
    url = "https://export.arxiv.org/api/query?" + urllib.parse.urlencode({
        "search_query": query, "start": start, "max_results": PAGE, "sortBy": "submittedDate", "sortOrder": "descending"})
    for attempt in range(5):
        time.sleep(3 if attempt == 0 else 30)  # arXiv asks for at most one request every 3 seconds
        try:
            with urllib.request.urlopen(url, timeout=90) as res:
                feed = ET.fromstring(res.read())
        except (OSError, ET.ParseError) as e:
            print(f"start={start}: {e}")
            continue
        total, entries = int(feed.findtext(TOTAL)), feed.findall(f"{ATOM}entry")
        if entries and len(entries) >= min(PAGE, total - start):
            return total, entries
        print(f"start={start}: {len(entries)} entries of {total}")
    raise SystemExit("arXiv did not return a full page; the previous data stays up.")


def fetch(query):
    total, entries = fetch_page(query, 0)
    for start in range(PAGE, total, PAGE):
        entries += fetch_page(query, start)[1]
    return entries


def plain(text):
    return " ".join(text.lower().replace("-", " ").split())


def plain_name(name):
    """Drops middle initials: arXiv has both "Eric Tchetgen Tchetgen" and "Eric J. Tchetgen Tchetgen"."""
    return re.sub(r" \w\.?(?= )", "", name)


def parse(entry):
    get = lambda tag, ns=ATOM: " ".join(entry.findtext(ns + tag, "").split())
    title, abstract = get("title"), get("summary")
    names = [a.findtext(f"{ATOM}name") for a in entry.iter(f"{ATOM}author")]
    why = {"author": [n for n in names if plain_name(n) in AUTHORS],
           "keyword": [k for k in KEYWORDS if plain(k) in plain(title)]}
    text = plain(f"{title} . {abstract}")
    source = f"{get('comment', ARXIV)} . {get('journal_ref', ARXIV)}"
    accepted = not re.search("workshop|submitted", source, re.I)
    tags = [t["id"] for t in TOPICS if any(plain(p) in text for p in t["phrases"])]
    tags += [v["id"] for v in VENUES if accepted and re.search(rf"\b({v['venue']})\b", source)]
    return {
        "id": re.sub(r"v\d+$", "", get("id").split("/abs/")[1]),
        "date": get("published")[:10],
        "title": title,
        "authors": ", ".join(names[:3]) + (" et al." if len(names) > 3 else ""),
        "tags": tags + [k for k in why if why[k]],
        "why": why["author"] + why["keyword"],
    }, abstract


def main(out):
    phrases = [p for t in TOPICS for p in t["phrases"]]
    by_topic = " OR ".join(f'ti:"{p}" OR abs:"{p}"' for p in phrases)
    by_author = " OR ".join(f'au:"{a}"' for a in sorted(AUTHORS))
    entries = fetch(by_topic) + fetch(
        f'({by_author}) AND (abs:causal OR abs:counterfactual OR abs:"treatment effect" OR abs:"treatment effects")')
    papers, abstracts = {}, defaultdict(dict)
    for paper, abstract in map(parse, entries):
        papers[paper["id"]] = paper
        abstracts[paper["date"][:7]][paper["id"]] = abstract
    (out / "abstracts").mkdir(parents=True)
    dump = lambda path, data: (out / path).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    dump("papers.json", sorted(papers.values(), key=lambda p: (p["date"], p["id"]), reverse=True))
    for month, texts in abstracts.items():
        dump(f"abstracts/{month}.json", texts)
    print(f"{len(papers)} papers")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
