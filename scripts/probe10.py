import sys,json,gzip,base64;sys.path.insert(0,"scripts")
import fetch
fetch.fetch_economy()
print("STATUS",fetch.STATUS)
d=json.load(open("site/data/economy.json"))
for c,x in d["countries"].items():
    for f in "mqa":
        for k,v in x[f].items(): print("S",c,f,k,len(v),v[0],v[-3:])
print("B64",base64.b64encode(gzip.compress(json.dumps(d).encode())).decode())
