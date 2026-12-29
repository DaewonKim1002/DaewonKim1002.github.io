"""Mails the papers in NEW_DIR that are not in OLD_DIR. Usage: tracking_mail.py NEW_DIR OLD_DIR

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


def papers(path):
    """arXiv id without its version (a revision is not a new paper) -> text for the mail."""
    found = {}
    for entry in ET.parse(path).iter(f"{ATOM}entry") if path.exists() else ():
        get = lambda tag: " ".join(entry.findtext(ATOM + tag).split())
        arxiv_id = re.sub(r"v\d+$", "", get("id").split("/abs/")[1])
        names = [a.findtext(f"{ATOM}name") for a in entry.iter(f"{ATOM}author")]
        authors = ", ".join(names[:3]) + (" et al." if len(names) > 3 else "")
        found[arxiv_id] = f"- {get('title')}\n  {authors} ({get('published')[:10]})\n  https://arxiv.org/abs/{arxiv_id}"
    return found


def digest(new_dir, old_dir):
    """Returns (number of new papers, mail body). A paper in several topics is listed once."""
    seen = {i for t in TOPICS for i in papers(Path(old_dir) / f"{t['id']}.xml")}
    count, sections = 0, []
    for t in TOPICS:
        fresh = {i: text for i, text in papers(Path(new_dir) / f"{t['id']}.xml").items() if i not in seen}
        seen.update(fresh)
        count += len(fresh)
        if fresh:
            sections.append(f"## {t['title']} ({len(fresh)})\n\n" + "\n\n".join(fresh.values()))
    return count, "\n\n\n".join(sections)


def main():
    count, body = digest(*sys.argv[1:3])
    if not count:
        return print("No new papers; no mail.")
    password = "".join(os.environ.get("MAIL_PASSWORD", "").split())  # Google shows app passwords with spaces
    if not password:
        return print(f"::warning::MAIL_PASSWORD is not set, so this mail was not sent.\n{body}")
    msg = EmailMessage()
    msg["Subject"] = f"[Tracking] 새 논문 {count}편"
    msg["From"] = msg["To"] = os.environ["MAIL_USER"]
    msg.set_content(body + "\n\n\nhttps://daewonkim1002.github.io/tracking/\n")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=60) as smtp:
        smtp.login(os.environ["MAIL_USER"], password)
        smtp.send_message(msg)
    print(f"Mailed {count} papers.")


if __name__ == "__main__":
    main()
