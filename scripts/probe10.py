import sys,json,gzip,base64,os;sys.path.insert(0,"scripts")
os.environ["LIVE_URL"]="https://shantanubhoumik66-afk.github.io/Macrolens"
import fetch
fetch.load_prev=lambda fn: {}  # force a fresh build
fetch.fetch_economy(); print("STATUS",{k:v for k,v in fetch.STATUS.items()})
d=json.load(open("site/data/economy.json"))
for c,x in d["countries"].items():
    print("TE",c,{k:sorted(v.items())[-2:] for k,v in x.get("te",{}).items()})
    print("G",c,x["q"].get("gdp",[])[-3:],x["src"].get("gdp"))
print("B64",base64.b64encode(gzip.compress(json.dumps(d).encode())).decode())
