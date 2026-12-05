import json,urllib.request
UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36"
t=["NSE:RELIANCE","NSE:RELIANCEZ2026","NSE:RELIANCEF2027","NSE:NIFTY","NSE:NIFTYZ2026","NSE:M_M","MCX:COPPERZ2026","MCX:COPPERF2027","LME:CA1!","FX_IDC:USDINR","NYMEX:CL1!","MCX:CRUDEOILZ2026","MCX:GOLDF2027","NSE:CNXFINANCE"]
body=json.dumps({"symbols":{"tickers":t,"query":{"types":[]}},"columns":["close","change","update_mode","open_interest","volume","high","low","description"]}).encode()
req=urllib.request.Request("https://scanner.tradingview.com/global/scan",data=body,headers={"User-Agent":UA,"Content-Type":"application/json","Origin":"https://www.tradingview.com","Referer":"https://www.tradingview.com/"})
r=urllib.request.urlopen(req,timeout=30); print("HDR",dict(r.headers).get("Access-Control-Allow-Origin"))
for x in json.loads(r.read())["data"]: print("Q",x["s"],x["d"])
