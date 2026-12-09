import sys,json,base64,gzip;sys.path.insert(0,"scripts")
import fetch
fetch.FORCE=True
fetch.fetch_keyrel()
d=json.load(open("site/data/keyrel.json"))
for c,rows in d["c"].items():
    for k,r in rows.items(): print("K",c,k,r.get("na"),r.get("vt") or r.get("v"),r.get("pt") or r.get("p"),r.get("per"),r.get("rel"),r.get("next"),r.get("nest"),r.get("fc"))
print("ST",[x for x in json.dumps(fetch.STATUS).split("},") if "keyrel" in x])
b=base64.b64encode(gzip.compress(json.dumps(d).encode())).decode()
for i in range(0,len(b),3000): print("B64",b[i:i+3000])
