import urllib.request,json,csv,io,concurrent.futures as cf
UA="Mozilla/5.0 (compatible; MacroLensBot/1.0; +https://github.com/shantanubhoumik66-afk/Macrolens)"
def g(u,t=30):
    return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA,"Accept":"*/*"}),timeout=t).read()
FRED="CPIAUCSL CPILFESL UNRATE FEDFUNDS GS10 INDPRO GDPC1 PAYEMS RSAFS EXJPUS EXCHUS EXINUS JPNCPIALLMINMEI CHNCPIALLMINMEI INDCPIALLMINMEI LRUN64TTJPM156S IRLTLT01JPM156N IRLTLT01INM156N JPNPROINDMISMEI CHNPROINDMISMEI INDPROINDMISMEI JPNRGDPEXP NGDPRSAXDCINQ NGDPRSAXDCCNQ CHNGDPNQDSMEI INTDSRJPM193N INTDSRINM193N IRSTCI01JPM156N XTEXVA01CNM667S XTEXVA01INM667S XTEXVA01JPM667S CPGRLE01JPM659N CPALTT01CNM659N CPALTT01INM659N CPALTT01JPM659N".split()
def fred(s):
    try:
        b=g(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}").decode()
        r=[x for x in csv.reader(io.StringIO(b))][1:]; r=[x for x in r if x[1] not in(".","")]
        return f"FRED {s} n={len(r)} last={r[-1] if r else None}"
    except Exception as e: return f"FRED {s} FAIL {e}"
with cf.ThreadPoolExecutor(8) as ex:
    for x in ex.map(fred,FRED): print(x)
DB=["BIS/WS_CBPOL/M.IN","BIS/WS_CBPOL/M.US","BIS/WS_CBPOL/M.CN","BIS/WS_CBPOL/M.JP","IMF/IFS/M.IN.PCPI_PC_CP_A_PT","IMF/CPI/M.IN.CPI._T.YOY_PCH_PA_PT","NBS/M_A01/A01010101","OECD/DSD_STES@DF_CLI/IND.M.LI...AA...H"]
for s in DB:
    try:
        d=json.loads(g(f"https://api.db.nomics.org/v22/series/{s}?observations=1&format=json"))
        docs=d["series"]["docs"]; x=docs[0] if docs else {}
        print("DBN",s,len(docs),x.get("series_name","")[:80],list(zip(x.get("period",[])[-2:],x.get("value",[])[-2:])))
    except Exception as e: print("DBN",s,"FAIL",str(e)[:120])
try:
    d=json.loads(g("https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH/IND/USA/CHN/JPN"))
    print("IMF",{k:{y:v for y,v in d["values"]["NGDP_RPCH"][k].items() if y>="2023"} for k in d["values"]["NGDP_RPCH"]})
except Exception as e: print("IMF FAIL",e)
try:
    d=json.loads(g("https://api.worldbank.org/v2/country/IND;USA;CHN;JPN/indicator/NY.GDP.MKTP.KD.ZG?format=json&date=2020:2026&per_page=100"))
    print("WB",[(x["countryiso3code"],x["date"],x["value"]) for x in d[1][:8]])
except Exception as e: print("WB FAIL",e)
