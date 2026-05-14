import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path


DEFAULT_ENDPOINT = "https://api.302.ai/v1/chat/completions"
DEFAULT_MODEL = "gemini-3.1-pro-preview"


def load_config(project):
    path = Path(project).expanduser().resolve() / "lark.config.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def resolve_ai_config(project):
    config = load_config(project)
    ai = config.get("aiExtraction") or {}
    api_key = (
        ai.get("apiKey")
        or os.environ.get("THIRTY_TWO_AI_API_KEY")
        or os.environ.get("ORGANIC_NOTES_302_API_KEY")
    )
    if not api_key:
        raise RuntimeError(
            "302.ai API key is not configured. Set aiExtraction.apiKey in lark.config.json "
            "or THIRTY_TWO_AI_API_KEY in the environment."
        )
    return {
        "endpoint": ai.get("endpoint") or DEFAULT_ENDPOINT,
        "apiKey": api_key,
        "model": ai.get("model") or DEFAULT_MODEL,
        "temperature": float(ai.get("temperature", 0.2)),
        "timeout": int(ai.get("timeoutMs", 180000)) / 1000,
    }


def post_json(url, payload, api_key, timeout):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Accept": "application/json",
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        text = exc.read().decode("utf-8", errors="replace")
        error = RuntimeError(f"302.ai request failed with HTTP {exc.code}: {text}")
        error.status_code = exc.code
        raise error


def extract_chat_content(result):
    choices = result.get("choices") or (result.get("data") or {}).get("choices") or []
    if choices:
        message = choices[0].get("message") or {}
        return (message.get("content") or choices[0].get("text") or "").strip()
    return str(result.get("content") or result.get("text") or result.get("result") or "").strip()


def chat(project, messages, json_mode=False):
    cfg = resolve_ai_config(project)
    payload = {
        "model": cfg["model"],
        "messages": messages,
        "temperature": cfg["temperature"],
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    try:
        result = post_json(cfg["endpoint"], payload, cfg["apiKey"], cfg["timeout"])
    except Exception:
        if not json_mode:
            raise
        payload.pop("response_format", None)
        result = post_json(cfg["endpoint"], payload, cfg["apiKey"], cfg["timeout"])

    content = extract_chat_content(result)
    if not content:
        raise RuntimeError("Model returned empty content.")
    return content


def extract_json_object(text):
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.I)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if not match:
            raise
        return json.loads(match.group(0))
