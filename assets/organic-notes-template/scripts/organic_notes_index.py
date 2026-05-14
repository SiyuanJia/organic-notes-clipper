import json
import re
from pathlib import Path


BLOCK_RE = re.compile(
    r"<!-- organic-notes-index:(?P<id>.*?) -->(?P<body>.*?)<!-- /organic-notes-index:\1 -->",
    re.S,
)


def parse_markdown_entry(local_id, body):
    title_match = re.search(r"^##\s+(?P<title>.+)$", body, re.M)
    fields = {}
    for line in body.splitlines():
        if line.startswith("- ") and "：" in line:
            key, value = line[2:].split("：", 1)
            fields[key.strip()] = value.strip()

    def section(name):
        marker = f"\n### {name}\n\n"
        start = body.find(marker)
        if start < 0:
            return ""
        rest = body[start + len(marker):]
        stops = [pos for pos in [rest.find("\n### "), rest.find("\n<!-- /organic-notes-index:")] if pos >= 0]
        end = min(stops) if stops else len(rest)
        return rest[:end].strip()

    categories = [item.strip() for item in re.split(r"[、,，/|]", section("文章分类")) if item.strip()]
    entry = {
        "localArticleId": local_id.strip(),
        "title": title_match.group("title").strip() if title_match else "",
        "recordId": fields.get("飞书记录 ID", ""),
        "url": section("原文链接"),
        "sourcePlatform": fields.get("来源平台", ""),
        "categories": categories,
        "highlightNote": section("Highlight 笔记"),
        "fullSummary": section("全文摘要"),
        "deepInsights": section("深度洞察"),
        "syncedAt": fields.get("同步时间", ""),
    }
    entry["searchText"] = " ".join(
        str(value) if not isinstance(value, list) else " ".join(value)
        for value in entry.values()
    )
    return entry


def load_entries(project):
    project_path = Path(project).expanduser().resolve()
    json_path = project_path / ".organic-notes-index.json"
    if json_path.exists():
        payload = json.loads(json_path.read_text(encoding="utf-8"))
        return payload if isinstance(payload, list) else payload.get("entries", [])

    index_path = project_path / "index.md"
    if not index_path.exists():
        return []
    text = index_path.read_text(encoding="utf-8")
    return [parse_markdown_entry(match.group("id"), match.group("body")) for match in BLOCK_RE.finditer(text)]
