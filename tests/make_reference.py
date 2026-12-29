"""Independent reference numbers. Needs numpy. Use: python3 tests/make_reference.py"""
import json
import numpy as np
from pathlib import Path
W = 4.345
D = dict(patients=300, sites=40, enrolMonths=14, rampMonths=5, treatWeeks=48, visitWeeks=4,
         dropout=.15, arms=[dict(share=.5, kits=2), dict(share=.5, kits=2)])
vw = list(range(0, D["treatWeeks"] + 1, D["visitWeeks"]))
stay = [(1 - D["dropout"]) ** (w / 52) for w in vw]
out = {"visitWeeks": vw, "staying": stay}
out["kitsPerPatient"] = sum(stay) * 2
out["expectedKits"] = sum(D["patients"] * a["share"] * sum(stay) * a["kits"] for a in D["arms"])
# Ramp: weekly starts
weeks = round(D["enrolMonths"] * W); ramp = round(D["rampMonths"] * W)
wts = [min(1, (i + .5) / ramp) for i in range(weeks)]
s = sum(wts); starts = [D["patients"] * v / s for v in wts]
out["starts"] = dict(weeks=weeks, first=starts[0], last=starts[-1], total=sum(starts))
# A patient-level simulation of demand with unlimited stock: how many kits, and when
R = np.random.default_rng(11); N = 400000
pw = (1 - D["dropout"]) ** (D["visitWeeks"] / 52)   # chance of leaving before each later visit
kits = np.zeros(N); demand_week = np.zeros(weeks + D["treatWeeks"] + 10)
startw = R.choice(len(starts), N, p=np.array(starts) / sum(starts))
alive = np.ones(N, dtype=bool)
for j, w in enumerate(vw):
    if j: alive &= R.random(N) < pw
    kits += alive * 2
    idx = startw + w
    np.add.at(demand_week, idx[alive], 2)
out["simKitsPerPatient"] = float(kits.mean()); out["simSe"] = float(kits.std() / np.sqrt(N))
dw = demand_week / N * D["patients"]
out["demandPeakWeek"] = int(dw.argmax()); out["demandTotal"] = float(dw.sum())
out["demandProfile"] = [float(x) for x in dw[:120]]
# Poisson and binomial moments
out["pois"] = [[mu, mu, mu] for mu in (0.7, 3.5, 12.0)]
Path(__file__).with_name("reference.json").write_text(json.dumps(out, indent=1))
print({k: v for k, v in out.items() if k not in ("demandProfile", "staying", "visitWeeks", "pois")})
