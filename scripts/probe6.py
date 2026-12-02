import urllib.request,json
d=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/data.json?x=2").read())
for i in d["items"]:
    if i["id"] in ("api_crude","eia_crude"): print("ROWS",i["id"],json.dumps(i.get("rows",[])[-6:]))
