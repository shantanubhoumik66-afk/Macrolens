import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
h=urllib.request.urlopen(urllib.request.Request("https://tradingeconomics.com/india/calendar",headers={"User-Agent":UA}),timeout=30).read().decode("utf-8","ignore")
trs=re.findall(r'(<tr[^>]*data-event="[^"]+"[^>]*>.*?</tr>)',h,re.S)
print("N",len(trs))
if trs: print("RAW",re.sub(r"\s+"," ",trs[0])[:2500])
for r in trs[:40]:
    tag=re.match(r"<tr([^>]*)>",r).group(1)
    t=re.sub(r"\s+"," ",re.sub(r"<[^>]+>|&nbsp;"," ",r)).strip()
    print("R",re.sub(r"\s+"," ",tag)[:160],"|",t[:140])
for m in list(re.finditer(r'<thead.*?</thead>',h,re.S))[:3]: print("H",re.sub(r"\s+"," ",re.sub(r"<[^>]+>"," ",m.group(0)))[:200])
m=re.search(r'(UTC[^<"]{0,20}|GMT[^<"]{0,20})',h); print("TZ",m and m.group(0))
