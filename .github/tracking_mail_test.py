"""Run: python3 .github/tracking_mail_test.py"""
import tempfile
from pathlib import Path

from tracking_mail import AUTHORS, KEYWORDS, TOPICS, digest, picks


def feed(folder, topic, *ids, title=KEYWORDS[0].upper(), author="A"):
    entries = "".join(
        f"<entry><id>http://arxiv.org/abs/{i}</id><title>{title}</title><published>2026-01-01T00:00:00Z</published>"
        f"<author><name>{author}</name></author></entry>" for i in ids)
    (Path(folder) / f"{topic['id']}.xml").write_text(f'<feed xmlns="http://www.w3.org/2005/Atom">{entries}</feed>')


with tempfile.TemporaryDirectory() as old, tempfile.TemporaryDirectory() as new:
    a, b = TOPICS[:2]
    feed(new, a, "2601.00001v2", "2601.00002v1")
    feed(new, b, "2601.00002v1", "math/0601001v1")
    assert digest(new, old)[0] == 3  # no previous feeds: everything, but 00002 only once
    feed(old, a, "2601.00001v1")
    count, body = digest(new, old)
    assert count == 2 and "2601.00001" not in body  # v1 -> v2 is not new
    assert digest(new, new) == (0, "")

    feed(new, a, "2601.00003v1", title="T")
    feed(new, b, "2601.00004v1", title="T", author=sorted(AUTHORS)[0].replace(" ", " J. ", 1))
    assert list(picks(new)) == ["2601.00004"] and digest(new, old)[0] == 1  # neither keyword nor author: not picked
print("ok")
