import sys,json,base64,gzip;sys.path.insert(0,"scripts")
import fetch
M={}
fetch.fetch_metal_news(M)
print("ST",json.dumps(fetch.STATUS)[:600])
from collections import Counter
print("CNT",Counter(m for x in M["news"] for m in x["m"]))
for x in M["news"][:60]: print("N",x["m"],x["st"],x["ca"],x["d"],x["cc"],x["co"],"|",x["t"][:110],"|",x["s"],x["ts"][:10])
b=base64.b64encode(gzip.compress(json.dumps(M).encode())).decode()
for i in range(0,len(b),3000): print("B64",b[i:i+3000])
