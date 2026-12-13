import json,urllib.request,time
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/charts.json?x={time.time()}",timeout=30).read())
print("C",d["updated"],{k:len(v["rows"]) for k,v in d["c"].items()})
