import sys;sys.path.insert(0,"scripts")
import fetch
for k,p in fetch.TE_US.items():
    try: print("T",k,fetch.te_rel(p))
    except Exception as e: print("F",k,e)
