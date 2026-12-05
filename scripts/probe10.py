import json,urllib.request
d=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/futures.json?x=1",timeout=30).read())
st=[x for x in d["items"] if x["t"]!="com"]
print("LOT",d.get("nse_date"),sum(1 for x in st if x.get("lot")),len(st),[(x["s"],x.get("lot")) for x in st if x["s"] in ("RELIANCE","NIFTY","BANKNIFTY","SBIN","TCS")])
s=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/status.json?x=1",timeout=30).read())
print("ST",[x for x in json.dumps(s).split("},") if "futures" in x][:3])
