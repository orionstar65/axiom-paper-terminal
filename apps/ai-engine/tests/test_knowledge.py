import sqlite3
import tempfile
import unittest
from pathlib import Path
from app.knowledge import rebuild_index

class KnowledgeIndexTest(unittest.TestCase):
    def test_builds_markdown_chunks(self):
        with tempfile.TemporaryDirectory() as folder:
            path=Path(folder)/"knowledge.sqlite"
            count=rebuild_index(path)
            self.assertGreater(count,3)
            with sqlite3.connect(path) as db:
                rows=db.execute("SELECT source FROM knowledge_fts WHERE knowledge_fts MATCH ? LIMIT 4",("probability",)).fetchall()
                self.assertTrue(rows)
                self.assertTrue(any(".md" in row[0] for row in rows))
