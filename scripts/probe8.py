import urllib.request,json
d=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/data.json?x=3").read())
for i in d["items"]:
    if i["id"] in ("eia_crude",): print("EIA",i["value"],i["prev"],i["date"],i.get("rows",[])[-2:])
c=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/calendar.json?x=3").read())
for e in c["events"]:
    if e["id"]=="eia_crude": print("CAL",e)
