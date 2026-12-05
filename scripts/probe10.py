import sys,json;sys.path.insert(0,"scripts")
import fetch
for p in ["world/manufacturing-pmi","euro-area/manufacturing-pmi","japan/manufacturing-pmi","united-states/ism-manufacturing-pmi","united-states/manufacturing-pmi","china/business-confidence","china/manufacturing-pmi","india/manufacturing-pmi","china/fixed-asset-investment","china/industrial-production","commodity/lithium","commodity/cobalt","commodity/iron-ore","commodity/steel","commodity/copper","commodity/aluminum","china/housing-index"]:
    try:
        r=fetch.te_page(p); print("OK",p,r["value"],r.get("prev"),r.get("ref"),"rows",[(x["d"],x["a"]) for x in r.get("rows",[])][-6:],"|",r["text"][:110])
    except Exception as e: print("FAIL",p,e)
for s in ["PCOPPUSDM","PALUMUSDM","PZINCUSDM","PNICKUSDM","PLEADUSDM","PTINUSDM","PIORECRUSDM","HOUST","TTLCONS"]:
    try: x=fetch._fred_m(s); print("F",s,len(x),x[-2:])
    except Exception as e: print("FF",s,e)
import urllib.request
try:
    d=json.loads(fetch.get("https://www.imf.org/external/datamapper/api/v1/NGDP_RPCH/WEOWORLD",ua="Mozilla/5.0 (compatible; MacroLensBot/1.0)"))
    print("W",{k:v for k,v in d["values"]["NGDP_RPCH"]["WEOWORLD"].items() if k>="2022"})
except Exception as e: print("WF",e)
