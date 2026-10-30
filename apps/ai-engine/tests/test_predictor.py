import unittest
from app.predictor import FEATURES,model_state,event_prediction
from app.train import load_rows

class PredictorTests(unittest.TestCase):
    def test_feature_count(self):
        self.assertEqual(len(FEATURES),7)
    def test_no_trained_model_is_not_a_prediction(self):
        status=model_state()
        if not status["ready"]:
            with self.assertRaises(RuntimeError):
                event_prediction({x:0.5 for x in FEATURES})
    def test_empty_training_rows(self):
        from tempfile import NamedTemporaryFile
        with NamedTemporaryFile(mode="w+",suffix=".csv") as f:
            f.write("market_id,observed_at,resolved_at,resolved_yes,"+",".join(FEATURES)+"\n")
            f.flush()
            self.assertEqual(load_rows(f.name),[])

if __name__=="__main__":
    unittest.main()
