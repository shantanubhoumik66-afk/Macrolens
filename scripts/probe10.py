import json,urllib.request,time
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/keyrel.json?x={time.time()}",timeout=30).read())
print("U",d["updated"],{c:len(r) for c,r in d["c"].items()})
for c in ("IN","US"):
  for k in ("gdp","cars","infl_yoy"): r=d["c"][c].get(k,{}); print("K",c,k,r.get("vt") or r.get("v"),r.get("per"),r.get("next"),r.get("nest"))
