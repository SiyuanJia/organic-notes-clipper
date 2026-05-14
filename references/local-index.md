# Local Index

Organic Notes writes two local index files after successful sync:

- `index.md`: human-readable article entries.
- `.organic-notes-index.json`: hidden search index used by scripts.

Both files are local generated state and must not be copied into a skill template.

The dedupe key is `localArticleId`. Re-syncing the same article updates the existing entry.

`organic_notes_index.py` reads `.organic-notes-index.json` first and falls back to parsing `index.md`. It is a shared loader, not a user-facing keyword search command.

## Lightweight Model Q&A

Use `ask_index.py` when the user asks a natural-language question about the clipping library, for example:

```bash
python3 scripts/ask_index.py "agentic coding 方面现在有什么进展" --project <project_dir>
```

This does not do query expansion, embeddings, or full-article retrieval. It sends the lightweight index to the configured 302.ai chat model and asks for:

- a concise answer based only on the index
- related article citations
- original URLs and Feishu record IDs
- a follow-up prompt asking whether the user wants to inspect one article in depth

Use `ask_index.py` for natural-language answers from the lightweight index.

### Context Budget Policy

`ask_index.py` uses dynamic compression instead of truncating every entry up front:

1. Build the context with complete `highlightNote`, `fullSummary`, and `deepInsights` for the newest entries.
2. If the context fits under `--max-chars`, send it as-is.
3. If it is too large, compress fields in this order:
   - `deepInsights` to 600 characters per entry.
   - `fullSummary` to 400 characters per entry.
   - `highlightNote` to 1200 characters per entry.
4. If the context is still too large, remove the oldest entries until it fits.

Priority: titles, URLs, IDs, categories, and record IDs are always preserved; user-written or user-selected `highlightNote` is protected longer than AI-generated summary and insight fields.

## Single Article Q&A

Use `ask_article.py` only after the user chooses a specific article and a Markdown file is available:

```bash
python3 scripts/ask_article.py "这篇文章的关键论点是什么" --project <project_dir> --article-md <article.md>
```

Current scope: `ask_article.py` reads a local Markdown file. Fetching a Markdown attachment from Feishu by `recordId` is a later workflow.
