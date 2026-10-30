"""Train a LightGBM binary event predictor only on point-in-time, verified event labels.
Usage: python -m app.train /data/axiom-training.csv /models/axiom-lightgbm.joblib
Requires pip install -e '.[ml]'. Does NOT fetch training data or place orders.
"""
import csv
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from .predictor import FEATURES

def parse_time(s):
    return datetime.fromisoformat(str(s).replace("Z","+00:00")).astimezone(timezone.utc)

def load_rows(filename):
    snapshots = {}
    with open(filename,encoding="utf-8",newline="") as handle:
        for r in csv.DictReader(handle):
            try:
                market_id=str(r["market_id"])
                observed=parse_time(r["observed_at"])
                resolved=parse_time(r["resolved_at"])
                if observed >= resolved or (resolved-observed).total_seconds() < 86400:
                    continue  # Never train from a post-resolution or within-last-day snapshot.
                y=int(r["resolved_yes"])
                if y not in (0,1): continue
                vals=[float(r[k]) for k in FEATURES]
                if not all(math.isfinite(v) for v in vals) or not (0<vals[0]<1) or vals[1]<0 or vals[4]<24:
                    continue
                # One observation per event. Prefer the latest snapshot at least 24h before outcome.
                old=snapshots.get(market_id)
                if old is None or observed>old[0]:
                    snapshots[market_id]=(observed,resolved,y,vals,market_id)
            except (ValueError,TypeError,KeyError,OverflowError): continue
    return sorted(snapshots.values(),key=lambda x:(x[1],x[4]))

def train(source,destination):
    import numpy as np
    import joblib
    from lightgbm import LGBMClassifier
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import brier_score_loss,log_loss
    rows=load_rows(source)
    if len(rows)<90: raise ValueError("Need at least 90 distinct verified events with pre-resolution snapshots")
    n=len(rows);tr=int(n*0.6);ca=int(n*0.8)
    train_rows,cal_rows,test_rows=rows[:tr],rows[tr:ca],rows[ca:]
    for block in (train_rows,cal_rows,test_rows):
        if len({r[2] for r in block})<2:raise ValueError("Each time-split needs both YES and NO outcomes")
    X=lambda data:np.array([r[3] for r in data],dtype=float)
    y=lambda data:np.array([r[2] for r in data],dtype=int)
    model=LGBMClassifier(n_estimators=160,learning_rate=0.035,num_leaves=9,max_depth=4,
                         min_child_samples=12,random_state=42,verbosity=-1,n_jobs=2)
    model.fit(X(train_rows),y(train_rows))
    def logits(features):
        raw=np.clip(model.predict_proba(features)[:,1],1e-6,1-1e-6)
        return np.log(raw/(1-raw)).reshape(-1,1)
    calibrator=LogisticRegression(random_state=42,max_iter=2000)
    calibrator.fit(logits(X(cal_rows)),y(cal_rows))
    p=np.clip(calibrator.predict_proba(logits(X(test_rows)))[:,1],1e-6,1-1e-6)
    baseline=np.clip(X(test_rows)[:,0],1e-6,1-1e-6)
    metrics={
      "holdoutEvents":len(test_rows),"trainEvents":len(train_rows),"calibrationEvents":len(cal_rows),
      "brier":float(brier_score_loss(y(test_rows),p)),
      "baselineBrier":float(brier_score_loss(y(test_rows),baseline)),
      "logLoss":float(log_loss(y(test_rows),p)),
      "baselineLogLoss":float(log_loss(y(test_rows),baseline)),
      "timeSplit":True,"eventDisjoint":True,
      "warning":"Selected events are not representative of all markets; 24-hour buffer is not sufficient to rule out every form of lookahead bias."
    }
    version=datetime.now(timezone.utc).strftime("lightgbm-%Y%m%dT%H%M%SZ")
    Path(destination).parent.mkdir(parents=True,exist_ok=True)
    joblib.dump({"version":version,"features":FEATURES,"model":model,"calibrator":calibrator,"metrics":metrics},destination)
    print(json.dumps({"version":version,"artifact":destination,"metrics":metrics},indent=2))
    return metrics

if __name__=="__main__":
    if len(sys.argv)!=3:
        raise SystemExit("Usage: python -m app.train /data/training.csv /models/model.joblib")
    train(sys.argv[1],sys.argv[2])
