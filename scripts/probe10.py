import sys,json,gzip,base64,os;sys.path.insert(0,"scripts")
import fetch
fetch.load_prev=lambda fn: {}
fetch.fetch_trade(); print("STATUS",{k:v for k,v in fetch.STATUS.items()})
d=json.load(open("site/data/trade.json"))
for f in "mqw":
    for k,v in d[f].items(): print("S",f,k,len(v),v[:1],v[-4:])
print("TE",d.get("te")); print("BD",{k:(v["total"],v["year"],v["rows"][:3]) for k,v in d["bd"].items()})
print("B64",base64.b64encode(gzip.compress(json.dumps(d).encode())).decode())
