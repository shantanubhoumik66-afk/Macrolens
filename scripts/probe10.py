import sys,traceback;sys.path.insert(0,"scripts")
import fetch
for s,r,i in (("^NSEI","1d","5m"),("GC=F","6mo","1d")):
    try: d=fetch._yahoo_chart(s,r,i); print("OK",s,r,len(d["rows"]),d["prev"],d["rows"][-1])
    except Exception: print("ERR",s,traceback.format_exc()[-600:].replace("\n"," | "))
