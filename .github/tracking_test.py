"""Run: python3 .github/tracking_test.py"""
import xml.etree.ElementTree as ET

from tracking import parse


def tags(title="T", abstract="", author="A", comment=""):
    paper, _ = parse(ET.fromstring(
        '<entry xmlns="http://www.w3.org/2005/Atom" xmlns:x="http://arxiv.org/schemas/atom">'
        f"<id>http://arxiv.org/abs/math/0601001v2</id><published>2016-06-10T00:00:00Z</published><title>{title}</title>"
        f"<summary>{abstract}</summary><author><name>{author}</name></author><x:comment>{comment}</x:comment></entry>"))
    assert paper["id"] == "math/0601001" and paper["date"] == "2016-06-10"
    return paper["tags"]


assert tags() == []
assert tags(title="Causal Bandits: Learning Good Interventions") == ["decision", "keyword"]  # phrase only in the title
assert tags(abstract="We study causal\n decision-making.") == ["decision"]
assert tags(author="Eric J. Tchetgen Tchetgen") == ["author"]
assert tags(comment="Accepted at NIPS 2016") == ["neurips"]
assert tags(comment="NeurIPS 2025 Workshop on X") == tags(comment="Submitted to ICML") == []
print("ok")
