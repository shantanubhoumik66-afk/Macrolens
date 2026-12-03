import os,sys,json,subprocess
os.environ.update(FUT_ONLY="1",LIVE_URL="https://shantanubhoumik66-afk.github.io/Macrolens")
r=subprocess.run([sys.executable,"scripts/fetch.py"],capture_output=True,text=True,env=os.environ); print("OUT",r.stdout[-300:].replace("\n"," | "),"ERR",r.stderr[-400:].replace("\n"," | "))
d=json.load(open("site/data/futures.json")); print("LT",d.get("live_ts"),d.get("live_nse"),d.get("live_mcx"))
for x in d["items"]:
    if x["s"] in ("RELIANCE","NIFTY","CRUDEOIL","GOLD","M&M"): print("I",x["s"],x.get("spot"),[(c["x"],c["p"]) for c in x["c"]],x["b"],x.get("lt"),x.get("lm"))
print("NOLIVE",[x["s"] for x in d["items"] if not x.get("lt")][:40], sum(1 for x in d["items"] if not x.get("lt")))
print("FILES",sorted(os.listdir("site/data")))
