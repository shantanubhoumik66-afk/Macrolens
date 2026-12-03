import urllib.request,json,time
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/economy.json?t={int(time.time())}",timeout=20).read())
print("LIVE",d["updated"],{c:sorted(list(x["m"])+list(x["q"])) for c,x in d["countries"].items()})
