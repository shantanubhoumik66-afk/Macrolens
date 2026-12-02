import sys,os,json,gzip,base64;sys.path.insert(0,"scripts")
import fetch
fetch.fetch_futures()
print("STATUS",fetch.STATUS)
d=json.load(open("site/data/futures.json"))
it=d["items"];print("N",len(it),"back",sum(x["st"]=="back" for x in it))
for x in it[:3]+[x for x in it if x["t"]!="stk"][:6]: print("S",json.dumps(x)[:400])
print("B64",base64.b64encode(gzip.compress(json.dumps(d).encode())).decode())
