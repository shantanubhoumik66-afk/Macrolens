import sys;sys.path.insert(0,"scripts")
import fetch
for p in ("united-states/crude-oil-stocks-change","united-states/natural-gas-stocks-change"):
    try: print("R",p,fetch.te_rel(p))
    except Exception as e: print("E",p,e)
