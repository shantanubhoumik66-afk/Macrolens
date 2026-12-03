import urllib.request,json,time,http.cookiejar
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
H={"User-Agent":UA,"Origin":"https://www.tradingview.com","Referer":"https://www.tradingview.com/","Content-Type":"application/json"}
tick=[f"NSE:{s}{c}" for s in ["RELIANCE","M_M","TCS","NIFTY","BANKNIFTY","NIFTYNXT50","BAJAJ_AUTO"] for c in ["Z2026","F2027","G2027"]]+["NSE:NIFTYNXT501!","NSE:M_M","NSE:BAJAJ_AUTO1!"]
body=json.dumps({"symbols":{"tickers":tick,"query":{"types":[]}},"columns":["close","update_mode","expiration","open_interest","volume"]}).encode()
r=json.loads(urllib.request.urlopen(urllib.request.Request("https://scanner.tradingview.com/global/scan",data=body,headers=H),timeout=60).read())
got={x["s"]:x["d"] for x in r["data"]}
for t in tick: print("V",t,got.get(t))
cj=http.cookiejar.CookieJar(); op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
hh=[("User-Agent",UA),("Accept","application/json,text/html,*/*"),("Accept-Language","en-US,en;q=0.9"),("Referer","https://www.nseindia.com/")]
op.addheaders=hh
for u in ["https://www.nseindia.com/","https://www.nseindia.com/api/quote-derivative?symbol=RELIANCE","https://www.nseindia.com/api/liveEquity-derivatives?index=stock_fut"]:
    try: b=op.open(u,timeout=20).read(); print("NSE OK",u,len(b),b[:300])
    except Exception as e: print("NSE FAIL",u,e)
