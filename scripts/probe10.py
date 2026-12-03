import urllib.request,json,time
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
H={"User-Agent":UA,"Origin":"https://www.tradingview.com","Referer":"https://www.tradingview.com/","Content-Type":"application/json"}
d=json.loads(urllib.request.urlopen(f"https://shantanubhoumik66-afk.github.io/Macrolens/data/futures.json?t={int(time.time())}",timeout=20).read())
syms=[x["s"] for x in d["items"] if x["t"]!="com"]
tv=lambda s:s.replace("&","_").replace("-","_")
tick=[]
for s in syms: tick+= [f"NSE:{tv(s)}"]+[f"NSE:{tv(s)}{n}!" for n in (1,2,3)]
tick+=["NSE:CNXFINANCE","NSE:NIFTY_MID_SELECT","NSE:NIFTYJR","NSE:NIFTY_NEXT_50","MCX:CRUDEOIL1!"]
t0=time.time()
body=json.dumps({"symbols":{"tickers":tick,"query":{"types":[]}},"columns":["close","update_mode","expiration","open_interest","volume"]}).encode()
r=json.loads(urllib.request.urlopen(urllib.request.Request("https://scanner.tradingview.com/global/scan",data=body,headers=H),timeout=60).read())
print("TIME",round(time.time()-t0,1),"asked",len(tick),"got",r.get("totalCount"))
got={x["s"]:x["d"] for x in r["data"]}
miss=[t for t in tick if t not in got]; print("MISS",len(miss),miss[:60])
for k in ["NSE:RELIANCE","NSE:RELIANCE1!","NSE:RELIANCE2!","NSE:RELIANCE3!","NSE:NIFTY","NSE:NIFTY1!","NSE:BANKNIFTY1!","NSE:M_M1!","NSE:CNXFINANCE","NSE:FINNIFTY1!","NSE:NIFTY_MID_SELECT","NSE:MIDCPNIFTY1!","NSE:NIFTYJR","NSE:NIFTY_NEXT_50","NSE:NIFTYNXT501!","MCX:CRUDEOIL1!"]: print("V",k,got.get(k))
from collections import Counter; print("MODES",Counter(v[1] for v in got.values()))
