"""Run: python3 .github/tracking_picks_test.py"""
import tempfile
from pathlib import Path

from tracking_picks import AUTHORS, KEYWORDS, TOPICS, picks

author = sorted(AUTHORS)[0]
PAPERS = [  # id, title, author
    ("2601.00001v2", f"On {KEYWORDS[0].upper()}", "A"),
    ("2601.00002v1", "T", author.replace(" ", " J. ", 1)),
    ("2601.00003v1", "T", "A"),
]
entries = "".join(
    f"<entry><id>http://arxiv.org/abs/{i}</id><title>{t}</title><author><name>{a}</name></author></entry>"
    for i, t, a in PAPERS)
with tempfile.TemporaryDirectory() as feeds:
    for topic in TOPICS:
        (Path(feeds) / f"{topic['id']}.xml").write_text(f'<feed xmlns="http://www.w3.org/2005/Atom">{entries}</feed>')
    assert picks(feeds) == {
        "2601.00001v2": {"author": [], "keyword": [KEYWORDS[0]]},
        "2601.00002v1": {"author": [PAPERS[1][2]], "keyword": []},
    }
print("ok")
