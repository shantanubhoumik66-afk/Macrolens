import json,urllib.request,time
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/data.json?x={time.time()}",timeout=30).read())
for x in (d if isinstance(d,list) else d.get("items",[])):
    if x["id"] in ("eia_crude","eia_gas"): print("D",x["id"],x.get("value"),x.get("prev"),x.get("date"),x.get("src"),x.get("url"),(x.get("rows") or [])[-2:])
c=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/calendar.json?x={time.time()}",timeout=30).read())
for e in (c if isinstance(c,list) else c.get("events",[])):
    if e.get("id")=="eia_crude" and "2026-12-0" in e.get("ts",""): print("C",e)
