#!/usr/bin/env python3
import argparse
import json
from pathlib import Path

from organic_notes_index import load_entries
from organic_notes_ai import chat, extract_json_object


def json_size(value):
    return len(json.dumps(value, ensure_ascii=False))


def truncate(value, limit):
    text = str(value or "")
    return text if len(text) <= limit else text[:limit] + "..."


def compact_entry(entry, index):
    return {
        "ref": index,
        "localArticleId": entry.get("localArticleId", ""),
        "recordId": entry.get("recordId", ""),
        "title": entry.get("title", ""),
        "url": entry.get("url", ""),
        "sourcePlatform": entry.get("sourcePlatform", ""),
        "categories": entry.get("categories", []),
        "highlightNote": entry.get("highlightNote", ""),
        "fullSummary": entry.get("fullSummary", ""),
        "deepInsights": entry.get("deepInsights", ""),
        "syncedAt": entry.get("syncedAt", ""),
    }


def compress_field(context, field, limit):
    return [
        {
            **entry,
            field: truncate(entry.get(field, ""), limit),
        }
        for entry in context
    ]


def fit_context(context, max_chars):
    if json_size(context) <= max_chars:
        return context

    compressed = compress_field(context, "deepInsights", 600)
    if json_size(compressed) <= max_chars:
        return compressed

    compressed = compress_field(compressed, "fullSummary", 400)
    if json_size(compressed) <= max_chars:
        return compressed

    compressed = compress_field(compressed, "highlightNote", 1200)
    while len(compressed) > 1 and json_size(compressed) > max_chars:
        compressed.pop()
    return compressed


def build_context(entries, max_entries, max_chars):
    ordered = sorted(entries, key=lambda item: item.get("syncedAt", ""), reverse=True)
    context = [compact_entry(entry, index) for index, entry in enumerate(ordered[:max_entries], start=1)]
    return fit_context(context, max_chars)


def ask_index(project, question, max_entries, max_chars):
    entries = load_entries(project)
    if not entries:
        return {
            "answer": "当前项目还没有本地索引记录。请先同步文章到飞书，生成 .organic-notes-index.json 后再检索。",
            "references": [],
            "followUp": "",
        }

    context = build_context(entries, max_entries, max_chars)
    prompt = f"""你是 Organic Notes 的本地剪藏库检索助手。

请只基于给定的轻量索引回答用户问题，不要编造索引之外的信息。
如果索引里没有足够相关内容，请明确说明“当前剪藏库没有足够依据”。
回答要简洁，偏向给用户判断和线索，而不是长篇综述。

输出必须是合法 JSON，不要使用 Markdown 代码块：
{{
  "answer": "基于索引的简短回答",
  "references": [
    {{
      "title": "文章标题",
      "url": "原文链接",
      "recordId": "飞书记录 ID",
      "localArticleId": "本地文章 ID",
      "reason": "为什么引用这篇"
    }}
  ],
  "followUp": "是否需要基于某一篇文章全文继续检索？"
}}

用户问题：
{question}

轻量索引：
{json.dumps(context, ensure_ascii=False, indent=2)}
"""
    content = chat(project, [{"role": "user", "content": prompt}], json_mode=True)
    return extract_json_object(content)


def main():
    parser = argparse.ArgumentParser(description="Ask Organic Notes local index with an LLM.")
    parser.add_argument("question", help="Natural language question")
    parser.add_argument("--project", default=".", help="Organic Notes project directory")
    parser.add_argument("--max-entries", type=int, default=8)
    parser.add_argument("--max-chars", type=int, default=20000)
    args = parser.parse_args()

    project = Path(args.project).expanduser().resolve()
    try:
        result = ask_index(project, args.question, args.max_entries, args.max_chars)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        print(json.dumps({
            "ok": False,
            "error": str(exc),
            "hint": "Check lark.config.json aiExtraction.apiKey / endpoint or THIRTY_TWO_AI_API_KEY."
        }, ensure_ascii=False, indent=2))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
