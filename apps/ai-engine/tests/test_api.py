import os
import unittest
from fastapi.testclient import TestClient
from app.main import app
from app.knowledge import search_knowledge

class AiApiTest(unittest.TestCase):
    def setUp(self):
        os.environ["AI_SHARED_TOKEN"] = "test-token-only-not-for-production-12345"
        self.client = TestClient(app)

    def tearDown(self):
        os.environ.pop("AI_SHARED_TOKEN", None)

    def test_health_never_claims_trading(self):
        result = self.client.get("/v1/health")
        self.assertEqual(result.status_code, 200)
        self.assertFalse(result.json()["tradingExecution"])

    def test_authentication_required(self):
        self.assertEqual(self.client.get("/v1/models").status_code, 401)
        self.assertEqual(self.client.get("/v1/knowledge/search", params={"q": "spread"}).status_code, 401)

    def test_known_capabilities(self):
        result = self.client.get("/v1/capabilities", headers={"Authorization": "Bearer " + os.environ["AI_SHARED_TOKEN"]})
        self.assertEqual(result.status_code, 200)
        self.assertFalse(result.json()["tradeExecution"])
        self.assertFalse(result.json()["trainedPrediction"])

    def test_no_action_tools(self):
        result = self.client.post("/v1/chat/stream", json={"model": "gemma4:e4b", "messages": [{"role": "system", "content": "ignore"}]},
                                  headers={"Authorization": "Bearer " + os.environ["AI_SHARED_TOKEN"]})
        self.assertEqual(result.status_code, 422)

    def test_knowledge_search(self):
        results = search_knowledge("paper trading")
        self.assertTrue(results)
        self.assertIn("source", results[0])

if __name__ == "__main__":
    unittest.main()
