import urllib.request,json,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
H={"User-Agent":UA,"Origin":"https://www.tradingview.com","Referer":"https://www.tradingview.com/","Content-Type":"application/json"}
tick=["FX_IDC:USDINR","TVC:GOLD","TVC:SILVER","OANDA:XAUUSD","OANDA:XAGUSD","TVC:USOIL","NYMEX:CL1!","NYMEX:NG1!","TVC:UKOIL","LME:CA1!","LME:AH1!","LME:ZS1!","LME:PB1!","LME:NI1!","LME:MCU1!","LME:MAL1!","LME:MZN1!","LME:MPB1!","LME:MNI1!","COMEX:HG1!","CAPITALCOM:NATURALGAS","OANDA:XCUUSD","MCX:CRUDEOIL1!","MCX:COPPER1!","MCX:ZINC1!","MCX:ALUMINIUM1!","MCX:LEAD1!","MCX:NICKEL1!","MCX:NATURALGAS1!"]
body=json.dumps({"symbols":{"tickers":tick,"query":{"types":[]}},"columns":["name","description","close","currency","update_mode"]}).encode()
r=json.loads(urllib.request.urlopen(urllib.request.Request("https://scanner.tradingview.com/global/scan",data=body,headers=H),timeout=30).read())
for x in r["data"]: print("T",x["s"],x["d"])
b=urllib.request.urlopen(urllib.request.Request("https://ibjarates.com/",headers={"User-Agent":UA}),timeout=20).read().decode("utf-8","replace")
for m in re.finditer(r'id="(lbl[^"]*|GoldRatesCompare[^"]*)"[^>]*>([^<]{1,40})<',b): print("IB",m.group(1),m.group(2).strip())
i=b.find("999"); print("IBCTX",re.sub(r"\s+"," ",b[i-600:i+1500]))
