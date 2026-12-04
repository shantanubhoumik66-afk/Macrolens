import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
h=urllib.request.urlopen(urllib.request.Request("https://tradingeconomics.com/india/calendar",headers={"User-Agent":UA}),timeout=30).read().decode("utf-8","ignore")
i=h.find("Inflation Rate YoY"); print("I",i)
for k in ["calendar-table","id=\"calendar\"","calendar-item","calendar-date"]:
    j=h.find(k); print("K",k,j)
j=h.find('id="calendar"'); print("CTX",re.sub(r"\s+"," ",h[j:j+3500]))
