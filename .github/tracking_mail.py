"""Mails the notable papers in NEW_DIR that are not in OLD_DIR. Usage: tracking_mail.py NEW_DIR OLD_DIR

Notable: a keyword from _data/tracking.json is in the title, or an author listed there wrote it.
The picks also go to NEW_DIR/picks.json, which /tracking/ reads.
Without the MAIL_PASSWORD secret it prints the mail instead of sending it.
"""
import json
import os
import re
import smtplib
import sys
import xml.etree.ElementTree as ET
from email.message import EmailMessage
from pathlib import Path

ATOM = "{http://www.w3.org/2005/Atom}"
TOPICS = json.loads((Path(__file__).parent.parent / "_data/tracking.json").read_text("utf-8"))


def plain_name(name):
    """Drops middle initials: arXiv has both "Eric Tchetgen Tchetgen" and "Eric J. Tchetgen Tchetgen"."""
    return re.sub(r" \w\.?(?= )", "", name)


KEYWORDS = [k for t in TOPICS for k in t.get("keywords", [])]
AUTHORS = {a for t in TOPICS for a in t.get("authors", [])}


def papers(path):
    """arXiv id without its version (a revision is not a new paper) -> (why it is notable, text for the mail)."""
    found = {}
    for entry in ET.parse(path).iter(f"{ATOM}entry") if path.exists() else ():
        get = lambda tag: " ".join(entry.findtext(ATOM + tag).split())
        arxiv_id = re.sub(r"v\d+$", "", get("id").split("/abs/")[1])
        title = get("title")
        names = [a.findtext(f"{ATOM}name") for a in entry.iter(f"{ATOM}author")]
        why = [n for n in names if plain_name(n) in AUTHORS] + [k for k in KEYWORDS if k.lower() in title.lower()]
        authors = ", ".join(names[:3]) + (" et al." if len(names) > 3 else "")
        text = f"- {title}\n  {authors} ({get('published')[:10]})\n  ★ {', '.join(why)}\n  https://arxiv.org/abs/{arxiv_id}"
        found[arxiv_id] = why, text
    return found


def picks(new_dir):
    """arXiv id -> why, for the notable papers of all feeds."""
    return {i: why for t in TOPICS for i, (why, _) in papers(Path(new_dir) / f"{t['id']}.xml").items() if why}


def digest(new_dir, old_dir):
    """Returns (number of new notable papers, mail body). A paper in several topics is listed once."""
    seen = {i for t in TOPICS for i in papers(Path(old_dir) / f"{t['id']}.xml")}
    count, sections = 0, []
    for t in TOPICS:
        found = papers(Path(new_dir) / f"{t['id']}.xml")
        fresh = [text for i, (why, text) in found.items() if why and i not in seen]
        seen.update(found)
        count += len(fresh)
        if fresh:
            sections.append(f"## {t['title']} ({len(fresh)})\n\n" + "\n\n".join(fresh))
    return count, "\n\n\n".join(sections)


def main():
    new_dir, old_dir = sys.argv[1:3]
    (Path(new_dir) / "picks.json").write_text(json.dumps(picks(new_dir), ensure_ascii=False), "utf-8")
    count, body = digest(new_dir, old_dir)
    if not count:
        return print("No new notable papers; no mail.")
    password = "".join(os.environ.get("MAIL_PASSWORD", "").split())  # Google shows app passwords with spaces
    if not password:
        return print(f"::warning::MAIL_PASSWORD is not set, so this mail was not sent.\n{body}")
    msg = EmailMessage()
    msg["Subject"] = f"[Tracking] 주목할 새 논문 {count}편"
    msg["From"] = msg["To"] = os.environ["MAIL_USER"]
    msg.set_content(body + "\n\n\n전체 목록: https://daewonkim1002.github.io/tracking/\n")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=60) as smtp:
        smtp.login(os.environ["MAIL_USER"], password)
        smtp.send_message(msg)
    print(f"Mailed {count} papers.")


if __name__ == "__main__":
    main()
