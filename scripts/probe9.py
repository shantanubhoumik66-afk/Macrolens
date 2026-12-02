import urllib.request,json,io,zipfile,http.cookiejar
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
def g(u,data=None,hdr=None,op=None):
    h={"User-Agent":UA,"Accept":"*/*","Referer":"https://www.nseindia.com/"};h.update(hdr or {})
    r=(op or urllib.request.build_opener()).open(urllib.request.Request(u,data=data,headers=h),timeout=40);return r.read()
for d in ["20261202","20261201"]:
    for kind,u in [("FO",f"https://nsearchives.nseindia.com/content/fo/BhavCopy_NSE_FO_0_0_0_{d}_F_0000.csv.zip"),("CM",f"https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_{d}_F_0000.csv.zip")]:
        try:
            b=g(u);z=zipfile.ZipFile(io.BytesIO(b));n=z.namelist()[0];t=z.read(n).decode();L=t.splitlines()
            print("OK",kind,d,len(L),"rows");print(L[0][:600]);[print(x[:400]) for x in L[1:4]]
            if kind=="FO": [print("STF",x[:300]) for x in L if ",STF," in x][:0]; print([x[:300] for x in L if "RELIANCE" in x][:4])
        except Exception as e: print("FAIL",kind,d,e)
# MCX
cj=http.cookiejar.CookieJar();op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
try:
    b=g("https://www.mcxindia.com/market-data/bhavcopy",op=op,hdr={"Referer":"https://www.mcxindia.com/"});print("MCX page",len(b))
except Exception as e: print("MCX page FAIL",e)
for d in ["20261202","20261201"]:
    try:
        b=g("https://www.mcxindia.com/backpage.aspx/GetDateWiseBhavCopy",data=json.dumps({"Date":d,"InstrumentName":"ALL"}).encode(),op=op,hdr={"Content-Type":"application/json","Referer":"https://www.mcxindia.com/market-data/bhavcopy","X-Requested-With":"XMLHttpRequest","Origin":"https://www.mcxindia.com"})
        print("MCX",d,len(b),b[:1500])
    except Exception as e: print("MCX FAIL",d,e)
for u in ["https://www.mcxindia.com/backpage.aspx/GetMarketWatch","https://www.mcxindia.com/BackPage.aspx/GetSpotMarketPrice"]:
    try:
        b=g(u,data=b"{}",op=op,hdr={"Content-Type":"application/json","Referer":"https://www.mcxindia.com/market-data/market-watch","X-Requested-With":"XMLHttpRequest","Origin":"https://www.mcxindia.com"});print("MCXMW",u,len(b),b[:1200])
    except Exception as e: print("MCXMW FAIL",u,e)
