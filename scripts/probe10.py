import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
h=urllib.request.urlopen(urllib.request.Request("https://tradingeconomics.com/india/calendar",headers={"User-Agent":UA}),timeout=30).read().decode("utf-8","ignore")
print("LEN",len(h)); i=h.find('data-event'); print("CTX",re.sub(r"\s+"," ",h[i-1500:i+2500]))
for m in re.finditer(r'TimeZone|timezone|UTC|GMT',h[:200000]):
    print("TZ",re.sub(r"\s+"," ",h[max(0,m.start()-100):m.start()+100])); break
n=0
for r in re.findall(r"<tr[^>]*data-[^>]*>(.*?)</tr>",h,re.S):
    t=re.sub(r"\s+"," ",re.sub(r"<[^>]+>|&nbsp;"," ",r)).strip()
    if t and n<25: print("R",t[:170]); n+=1
