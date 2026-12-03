import urllib.request,json
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
def g(u): return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA}),timeout=90).read()
def q(fl,key,start="2025-01"):
    d=json.loads(g(f"https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/{fl}/+/{key}?c%5BTIME_PERIOD%5D=ge:{start}&dimensionAtObservation=TIME_PERIOD&attributes=none&measures=all"))["data"]
    st=d["structures"][0]["dimensions"]; tv=st["observation"][0]["values"]
    for k,v in d["dataSets"][0]["series"].items():
        ids=[st["series"][i]["values"][int(x)]["id"] for i,x in enumerate(k.split(":"))]
        ob=v.get("observations") or {}
        yield ids,[(tv[int(i)].get("value") or tv[int(i)].get("id"),o[0]) for i,o in ob.items()]
for ids,ob in q("IRFCL","IND.*.*.M","2026-01"):
    if ob and any(x in ids[1] for x in ["IRFCL65","IRFCL1_","RAF","TOTAL","IRFCL11"]): print("IR",ids,ob[-2:])
for ids,ob in q("BOP","IND.*.*.*.Q"):
    if ob and ("CAB" in ids[2] or ids[2].startswith("CA") or "GS" in ids[2][:3]): print("BOP",ids,ob[-2:])
