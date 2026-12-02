import importlib.util,json,sys
sys.path.insert(0,"scripts")
spec=importlib.util.spec_from_file_location("f","scripts/fetch.py");f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
for k in ["api_crude","rig_count","india_gdp","china_nbs_pmi","ism_svc","india_svc_pmi","india_cpi_te"]:
    try: print("TE",k,json.dumps(f.te_page(f.TE[k])))
    except Exception as e: print("TE",k,"ERR",e)
import urllib.request
c=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/calendar.json").read())
for e in c["events"][:10]: print("CAL",json.dumps(e))
d=json.loads(urllib.request.urlopen("https://shantanubhoumik66-afk.github.io/Macrolens/data/data.json").read())
for i in d["items"]:
    if i["id"] in ("api_crude","rig_count","india_gdp","eia_crude"): print("DATA",json.dumps(i)[:400])
