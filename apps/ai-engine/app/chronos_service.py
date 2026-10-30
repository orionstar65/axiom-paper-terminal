"""Optional Chronos-2 local-only research. Not an event outcome classifier."""
from functools import lru_cache
import os

@lru_cache(maxsize=1)
def pipeline():
    model_path=os.environ.get("CHRONOS_MODEL_PATH", "")
    if not model_path:
        raise RuntimeError("Chronos-2 weights not configured. Set CHRONOS_MODEL_PATH to a trusted local directory.")
    from pathlib import Path
    if not Path(model_path).is_dir():
        raise RuntimeError("CHRONOS_MODEL_PATH must exist locally; the API never downloads remote weights.")
    from chronos import Chronos2Pipeline
    return Chronos2Pipeline.from_pretrained(model_path, device_map="cuda")

def forecast(series, horizon):
    import numpy as np
    if len(series)<32 or len(series)>2048 or horizon<1 or horizon>64:
        raise ValueError("Require 32-2048 observed points and a 1-64 step horizon")
    xs=np.asarray(series,dtype=float)
    if not np.isfinite(xs).all() or np.any(xs<=0) or np.any(xs>=1):
        raise ValueError("Binary contract price history must be finite and within (0,1)")
    quantiles,mean = pipeline().predict_quantiles(
        inputs=[xs],prediction_length=horizon,quantile_levels=[0.1,0.5,0.9],batch_size=1)
    return {"mean":mean[0].squeeze().detach().cpu().tolist(),
            "q10_q50_q90":quantiles[0].squeeze().detach().cpu().tolist(),
            "researchOnly":True,"kind":"contract_price_forecast",
            "note":"Chronos-2 forecasts contract prices, not the probability an event resolves YES. No execution implied."}
