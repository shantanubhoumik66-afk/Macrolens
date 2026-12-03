import sys,json,gzip,base64;sys.path.insert(0,"scripts")
import fetch
fetch.load_prev=lambda fn: {}
fetch.fetch_economy(); print("STATUS",fetch.STATUS.get("economy:Trading Economics"))
d=json.load(open("site/data/economy.json"))
for k,x in d["countries"]["IN"].get("pulse",{}).items(): print("P",k,x["n"],x["v"],x["p"],x["u"],x["r"])
print("B64",base64.b64encode(gzip.compress(json.dumps(d).encode())).decode())
