"""Small, dependency-free Markdown retrieval baseline. Not vector RAG."""
import os
import re
from pathlib import Path

DEFAULT_KNOWLEDGE = Path(__file__).resolve().parents[3] / "knowledge"

def search_knowledge(question: str, limit: int = 3) -> list[dict]:
    root = Path(os.environ.get("KNOWLEDGE_DIR", str(DEFAULT_KNOWLEDGE))).resolve()
    if not root.exists():
        return []
    words = set(re.findall(r"[a-z0-9]{3,}", question.lower()))
    if not words:
        return []
    matches = []
    for path in root.rglob("*.md"):
        if not path.is_file() or len(path.parts) - len(root.parts) > 8:
            continue
        if path.stat().st_size > 100_000:
            continue
        content = path.read_text(encoding="utf-8")
        haystack = (path.stem + " " + content).lower()
        score = sum(min(haystack.count(w), 8) for w in words)
        if score:
            matches.append({"source": str(path.relative_to(root)), "excerpt": content[:1800], "score": score})
    matches.sort(key=lambda item: (-item["score"], item["source"]))
    return matches[:max(1, min(limit, 5))]
