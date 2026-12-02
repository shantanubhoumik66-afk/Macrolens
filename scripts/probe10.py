import urllib.request,json
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
codes=["Z2026","F2027","G2027","H2027"]
tick=[f"MCX:{s}{c}" for s in ["CRUDEOIL","NATURALGAS","GOLD","SILVER","COPPER","ZINC"] for c in codes]
tick+=["MCX:CRUDEOIL2!","FX_IDC:XAUINR","TVC:GOLD","TVC:USOIL","FX_IDC:USDINR"]
body=json.dumps({"symbols":{"tickers":tick,"query":{"types":[]}},"columns":["name","description","close","volume","expiration","open_interest"]}).encode()
for url in ["https://scanner.tradingview.com/global/scan"]:
    try:
        r=urllib.request.urlopen(urllib.request.Request(url,data=body,headers={"User-Agent":UA,"Content-Type":"application/json","Origin":"https://www.tradingview.com","Referer":"https://www.tradingview.com/"}),timeout=30).read()
        print("OK",r[:5000])
    except Exception as e: print("FAIL",url,e)
