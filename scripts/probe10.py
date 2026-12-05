import json,urllib.request
d=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/metals.json?x=2",timeout=30).read())
from collections import Counter
n=d.get("news",[]); print("NEWS",d.get("news_ts"),len(n),Counter(m for x in n for m in x["m"]),Counter((m,x["d"]) for x in n for m in x["m"] if m=="al"))
s=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/status.json?x=2",timeout=30).read())
print("ST",{k:v for k,v in s.get("sources",s).items() if "metals" in k} if isinstance(s,dict) else s)
