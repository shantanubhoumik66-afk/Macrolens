import urllib.request,json,time
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/futures.json?t={int(time.time())}",timeout=20).read())
for x in d["items"]:
    if x["t"]=="com": print("C",x["s"],x.get("spot"),x.get("ssrc"),"near",x["c"][0]["p"],"next",x["c"][1]["p"],"sb",x.get("sb"),"b",x["b"])
