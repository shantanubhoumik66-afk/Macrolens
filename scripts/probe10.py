import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
h=urllib.request.urlopen(urllib.request.Request("https://tradingeconomics.com/india/calendar",headers={"User-Agent":UA}),timeout=30).read().decode("utf-8","ignore")
i=h.find("calendar-table"); print("CTX",re.sub(r"\s+"," ",h[i-300:i+3500]))
