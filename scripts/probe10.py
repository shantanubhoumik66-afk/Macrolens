import urllib.request,json
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
def g(u): return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA}),timeout=90).read()
for fl in ["BOP","IRFCL"]:
    try:
        d=json.loads(g(f"https://api.imf.org/external/sdmx/3.0/structure/dataflow/IMF.STA/{fl}/+?references=datastructure"))
        ds=d["data"]["dataStructures"][0]["dataStructureComponents"]["dimensionList"]["dimensions"]
        print("DIMS",fl,[x["id"] for x in ds])
    except Exception as e: print("SFAIL",fl,e)
for fl,key in [("BOP","IND.*.*.*.Q"),("BOP","IND.*.*.*.*"),("IRFCL","IND.*.*.*.M"),("IRFCL","IND.*.*.*")]:
    try:
        d=json.loads(g(f"https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/{fl}/+/{key}?c%5BTIME_PERIOD%5D=ge:2026-01&dimensionAtObservation=TIME_PERIOD&attributes=none&measures=all"))["data"]
        st=d["structures"][0]["dimensions"]["series"]; ser=d["dataSets"][0]["series"]
        print("OK",fl,key,len(ser))
        n=0
        for k,v in ser.items():
            ids=[st[i]["values"][int(x)]["id"] for i,x in enumerate(k.split(":"))]
            nm=[st[i]["values"][int(x)].get("name","") for i,x in enumerate(k.split(":"))]
            obs=list(v["observations"].values())[-1:]
            if any(t in " ".join(ids) for t in ["CA","CAB","RA","TOTAL","RAFA","IRFCLDT1"]) and n<25: print("  S",ids,[x[:40] for x in nm[1:]],obs); n+=1
    except Exception as e: print("FAIL",fl,key,str(e)[:150])
