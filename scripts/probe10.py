import urllib.request,time
for f in ("app.js","sw.js","index.html"):
    t=urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/{f}?x={time.time()}",timeout=30)
    b=t.read().decode(); print("F",f,len(b),"isTB" in b, b[:40].replace("\n"," "), t.headers.get("Cache-Control"), t.headers.get("Last-Modified"))
