import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
h=urllib.request.urlopen(urllib.request.Request("https://tradingeconomics.com/india/gdp-growth-annual",headers={"User-Agent":UA}),timeout=25).read().decode("utf-8","ignore")
print("LEN",len(h))
m=re.search(r'<meta id="metaDesc" name="description" content="([^"]+)"',h); print("DESC",m.group(1)[:400] if m else None)
for k in ["TESymbol","TEChart","symbol","chartData","series","d3","historical","TEObSymbol","data-symbol","markets.tradingeconomics","ws.tradingeconomics","api.tradingeconomics","TEForecast","TELastUpdate","TEPeriod","TEUnit"]:
    for mm in list(re.finditer(re.escape(k),h))[:2]: print("K",k,re.sub(r"\s+"," ",h[max(0,mm.start()-80):mm.start()+220]))
for r in re.findall(r"<tr[^>]*>(.*?)</tr>",h,re.S)[:30]:
    t=re.sub(r"<[^>]+>|&nbsp;"," ",r); t=re.sub(r"\s+"," ",t).strip()
    if t: print("ROW",t[:160])
