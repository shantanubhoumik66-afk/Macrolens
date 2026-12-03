import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
def g(u,h=None):
    return urllib.request.urlopen(urllib.request.Request(u,headers=dict({"User-Agent":UA,"Referer":"https://tradingeconomics.com/","Origin":"https://tradingeconomics.com"},**(h or {}))),timeout=25).read()
h=g("https://tradingeconomics.com/india/gdp-growth-annual").decode("utf-8","ignore")
js=re.findall(r'<script[^>]+src="([^"]+)"',h); print("JS",js[:25])
for u in js:
    if "tradingeconomics" in u or u.startswith("/") or "cloudfront" in u:
        uu=u if u.startswith("http") else "https://tradingeconomics.com"+u
        try:
            t=g(uu).decode("utf-8","ignore")
            for m in list(re.finditer(r"TEChartsDatasource|charts-api|securify|/chart\?",t))[:6]: print("USE",uu[-60:],re.sub(r"\s+"," ",t[max(0,m.start()-200):m.start()+300]))
        except Exception as e: print("JSFAIL",uu,e)
for u in ["https://charts-api.tradingeconomics.com/chart?s=ingdpy&span=10y","https://charts-api.tradingeconomics.com/chart?s=ingdpy:ind&span=10y&securify=new","https://d3fy-markets.tradingeconomics.com/chart?s=ingdpy:ind&span=10y&securify=new"]:
    try: b=g(u); print("API OK",u,len(b),b[:300])
    except Exception as e: print("API FAIL",u,e)
