"""Axiom educational Knowledge RAG: local Markdown -> SQLite FTS5 chunks.
No LLM/market-data claims are generated here. Sources remain versioned in Git.
"""
import os
import re
import sqlite3
from pathlib import Path

DEFAULT_KNOWLEDGE = Path(__file__).resolve().parents[3] / "knowledge"
INDEX_PATH = Path(os.environ.get("KNOWLEDGE_INDEX_PATH", "/tmp/axiom-knowledge.sqlite3"))

def iterate_chunks():
    root=Path(os.environ.get("KNOWLEDGE_DIR", str(DEFAULT_KNOWLEDGE))).resolve()
    if not root.is_dir(): return
    for path in sorted(root.rglob("*.md")):
        if not path.is_file() or path.stat().st_size>100000:continue
        content=path.read_text(encoding="utf-8")
        sections=re.split(r"(?=^#{1,3} )",content,flags=re.MULTILINE)
        for section in sections:
            for offset in range(0,len(section),1400):
                text=section[offset:offset+1600].strip()
                if text:yield str(path.relative_to(root)),text

def rebuild_index(db_path=INDEX_PATH):
    db_path=Path(db_path);db_path.parent.mkdir(parents=True,exist_ok=True)
    with sqlite3.connect(db_path) as db:
        db.execute("CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(source UNINDEXED, excerpt)")
        db.execute("DELETE FROM knowledge_fts")
        rows=list(iterate_chunks() or [])
        db.executemany("INSERT INTO knowledge_fts(source,excerpt) VALUES(?,?)",rows)
        db.commit()
    return len(rows)

def search_knowledge(question: str, limit: int=3) -> list[dict]:
    tokens=list(dict.fromkeys(re.findall(r"[A-Za-z0-9]{3,}",str(question).lower())))[:12]
    if not tokens:return []
    try:
        if not INDEX_PATH.is_file():rebuild_index()
        expression=" OR ".join('"'+token+'"' for token in tokens)
        with sqlite3.connect(INDEX_PATH) as db:
            db.row_factory=sqlite3.Row
            found=db.execute("SELECT source,excerpt,bm25(knowledge_fts) AS rank FROM knowledge_fts WHERE knowledge_fts MATCH ? ORDER BY rank LIMIT ?",
              (expression,max(1,min(limit,5)))).fetchall()
            return [{"source":r["source"],"excerpt":r["excerpt"],"score":round(-r["rank"],4)} for r in found]
    except (sqlite3.Error,OSError):
        # Safe fallback with no vectors or SQL execution from user input.
        root=Path(os.environ.get("KNOWLEDGE_DIR",str(DEFAULT_KNOWLEDGE))).resolve()
        if not root.is_dir():return []
        found=[]
        for source,excerpt in iterate_chunks() or []:
            score=sum(excerpt.lower().count(x) for x in tokens)
            if score:found.append({"source":source,"excerpt":excerpt,"score":score})
        return sorted(found,key=lambda row:-row["score"])[:max(1,min(limit,5))]

if __name__=="__main__":
    print("Indexed",rebuild_index(),"Markdown chunks")
