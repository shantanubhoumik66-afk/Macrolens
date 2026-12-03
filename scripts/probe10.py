import urllib.request,json,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
def g(u,t=60):
    return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA,"Accept":"*/*"}),timeout=t).read()
try:
    d=json.loads(g("https://api.imf.org/external/sdmx/3.0/structure/dataflow/IMF.STA/*/+"))
    for f in d["data"]["dataflows"]: print("FLOW",f["id"],"|",f.get("name",""))
except Exception as e: print("FAIL flows",e)
for n,u in [("CPIYOY","https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/CPI/+/IND+CHN+JPN.CPI._T.YOY_PCH_PA_PT.M?c%5BTIME_PERIOD%5D=ge:2026-06"),
 ("OQNA","https://sdmx.oecd.org/public/rest/data/OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_G20,/all?startPeriod=2026-Q1&format=csvfile"),
 ("OCPI","https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,/JPN+IND+CHN.M......?startPeriod=2026-08&format=csvfile")]:
    try:
        b=g(u).decode("utf-8","replace")
        if n=="CPIYOY": print("OK",n,b[:1500])
        else:
            L=b.splitlines(); print("OK",n,len(L),L[0][:300]); 
            for l in L[1:]:
                if any(c in l for c in (",IND,",",CHN,",",JPN,",",USA,")): print("  ",l[:260])
    except Exception as e: print("FAIL",n,str(e)[:200])
