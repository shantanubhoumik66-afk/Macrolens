import urllib.request,time,re
b=urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/app.js?x={time.time()}",timeout=30).read().decode()
print("F",re.search(r'const BUILD_V = "[^"]*"',b).group(0),"isTB" in b)
print("V",urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/version.json?x={time.time()}",timeout=30).read().decode())
