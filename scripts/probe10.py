import urllib.request,json
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
tick=[f"MCX:{s}{n}!" for s in ["CRUDEOIL","NATURALGAS","GOLD","SILVER","COPPER","ZINC","ALUMINIUM","LEAD","NICKEL","GOLDM","SILVERM","CRUDEOILM","NATGASMINI"] for n in (1,2,3)]
for url in ["https://scanner.tradingview.com/global/scan","https://scanner.tradingview.com/india/scan","https://scanner.tradingview.com/futures/scan"]:
    body=json.dumps({"symbols":{"tickers":tick,"query":{"types":[]}},"columns":["name","description","close","change","volume","expiration","open_interest"]}).encode()
    try:
        r=urllib.request.urlopen(urllib.request.Request(url,data=body,headers={"User-Agent":UA,"Content-Type":"application/json","Origin":"https://www.tradingview.com","Referer":"https://www.tradingview.com/"}),timeout=30).read()
        print("OK",url,r[:3500])
    except Exception as e: print("FAIL",url,e)
