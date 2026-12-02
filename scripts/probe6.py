import urllib.request,json
c=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/calendar.json?x=1").read())
for e in c["events"][:12]: print("CAL",{k:e.get(k) for k in ("id","prev","prev_exact","actual","act_exact","fc")})
print("VER",urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/version.json").read())
