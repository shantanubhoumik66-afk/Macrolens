import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
for c in ["india","china"]:
    h=urllib.request.urlopen(urllib.request.Request(f"https://tradingeconomics.com/{c}/indicators",headers={"User-Agent":UA}),timeout=25).read().decode("utf-8","ignore")
    print("LEN",c,len(h))
    rows=re.findall(r"<tr[^>]*>(.*?)</tr>",h,re.S)
    for r in rows[:400]:
        href=re.search(r'href="([^"]+)"',r)
        t=re.sub(r"<[^>]+>|&nbsp;"," ",r); t=re.sub(r"\s+"," ",t).strip()
        if any(k in t for k in ["GDP Annual","Inflation Rate","Core Inflation","Interest Rate","Unemployment Rate","Industrial Production","Government Bond","Currency","Exports","Manufacturing PMI","Business Confidence","Retail Sales"]): print("R",c,href.group(1) if href else "",'|',t[:150])
