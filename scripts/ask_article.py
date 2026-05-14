#!/usr/bin/env python3
import argparse
import json
from pathlib import Path

from organic_notes_ai import chat, extract_json_object


def ask_article(project, question, article_md, title="", url="", max_chars=100000):
    article_path = Path(article_md).expanduser().resolve()
    if not article_path.exists():
        raise FileNotFoundError(f"Article Markdown not found: {article_path}")

    content = article_path.read_text(encoding="utf-8")
    if len(content) > max_chars:
        head = content[: int(max_chars * 0.7)]
        tail = content[-int(max_chars * 0.3):]
        content = f"{head}\n\n[中间内容因长度限制已省略]\n\n{tail}"

    prompt = f"""你是 Organic Notes 的单篇文章检索助手。

请只基于下面这篇 Markdown 原文回答用户问题，不要引入原文以外的信息。
如果原文没有足够依据，请明确说明。

输出必须是合法 JSON，不要使用 Markdown 代码块：
{{
  "answer": "基于原文的回答",
  "evidence": ["相关原文证据或段落摘要"],
  "reference": {{
    "title": "文章标题",
    "url": "原文链接",
    "file": "Markdown 文件路径"
  }}
}}

用户问题：
{question}

文章标题：
{title}

原文链接：
{url}

Markdown 原文：
{content}
"""
    result = chat(project, [{"role": "user", "content": prompt}], json_mode=True)
    parsed = extract_json_object(result)
    parsed.setdefault("reference", {})
    parsed["reference"].setdefault("title", title)
    parsed["reference"].setdefault("url", url)
    parsed["reference"]["file"] = str(article_path)
    return parsed


def main():
    parser = argparse.ArgumentParser(description="Ask a single Organic Notes article Markdown file with an LLM.")
    parser.add_argument("question", help="Natural language question")
    parser.add_argument("--project", default=".", help="Organic Notes project directory for model config")
    parser.add_argument("--article-md", required=True, help="Path to the article Markdown file")
    parser.add_argument("--title", default="")
    parser.add_argument("--url", default="")
    parser.add_argument("--max-chars", type=int, default=100000)
    args = parser.parse_args()

    project = Path(args.project).expanduser().resolve()
    try:
        result = ask_article(project, args.question, args.article_md, args.title, args.url, args.max_chars)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0
    except Exception as exc:
        print(json.dumps({
            "ok": False,
            "error": str(exc),
            "hint": "Check the Markdown path and lark.config.json aiExtraction settings."
        }, ensure_ascii=False, indent=2))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
