import urllib.request,json
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
H={"User-Agent":UA,"Origin":"https://www.tradingview.com","Referer":"https://www.tradingview.com/"}
for t in ["GOLD","CRUDEOIL","SILVER","COPPER","NATURALGAS","SPOT"]:
    for ex in ["MCX","NCDEX","IBJA",""]:
        u=f"https://symbol-search.tradingview.com/symbol_search/v3/?text={t}%20spot&exchange={ex}&lang=en&domain=production"
        try:
            r=json.loads(urllib.request.urlopen(urllib.request.Request(u,headers=H),timeout=20).read())
            sy=r.get("symbols",r) if isinstance(r,dict) else r
            print("SS",t,ex,[ (x.get("exchange"),x.get("symbol"),x.get("description"),x.get("type")) for x in sy[:12]])
        except Exception as e: print("SSFAIL",t,ex,e)
tick=["MCX:GOLDSPOT","MCX:SILVERSPOT","MCX:CRUDEOILSPOT","MCX:MCXGOLDEX","MCX:MCXBULLDEX","MCX:MCXCRUDEX","MCX:MCXMETLDEX","MCX:MCXCOMPDEX","NSE:GOLDBEES","IBJA:GOLD","MCX:GOLDSPOT1!"]
body=json.dumps({"symbols":{"tickers":tick,"query":{"types":[]}},"columns":["name","description","close"]}).encode()
try: print("SCAN",urllib.request.urlopen(urllib.request.Request("https://scanner.tradingview.com/global/scan",data=body,headers=dict(H,**{"Content-Type":"application/json"})),timeout=30).read()[:2000])
except Exception as e: print("SCANFAIL",e)
for u in ["https://ibjarates.com/","https://www.mcxindia.com/market-data/spot-market-price"]:
    try: b=urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA}),timeout=20).read(); print("PAGE",u,len(b))
    except Exception as e: print("PAGEFAIL",u,e)
