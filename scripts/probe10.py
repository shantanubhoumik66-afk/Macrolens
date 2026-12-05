import sys,json,base64,gzip;sys.path.insert(0,"scripts")
import fetch
fetch.fetch_metals()
print("ST",json.dumps(fetch.STATUS)[:1500])
d=open("site/data/metals.json","rb").read()
print("PX",json.dumps(json.loads(d)["px"])[:1500])
b=base64.b64encode(gzip.compress(d)).decode()
for i in range(0,len(b),3000): print("B64",b[i:i+3000])
