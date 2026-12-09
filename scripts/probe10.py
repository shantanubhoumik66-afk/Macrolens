import sys,re;sys.path.insert(0,"scripts")
import fetch
h=fetch.get("https://tradingeconomics.com/united-states/core-inflation-rate-mom",timeout=25).decode("utf-8","ignore")
rows=[r for r in re.findall(r"<tr[^>]*>(.*?)</tr>", h, re.S) if 'id="actual"' in r]
for r in rows[-3:]: print("ROW",re.sub(r"\s+"," ",r)[:700])
C={"united-states":["manufacturing-pmi","services-pmi","non-farm-payrolls","consumer-price-index-cpi","core-inflation-rate-mom","core-inflation-rate","inflation-rate-mom","inflation-cpi","gdp-growth","interest-rate","total-vehicle-sales","car-registrations"],
 "india":["manufacturing-pmi","services-pmi","unemployment-rate","consumer-price-index-cpi","core-inflation-rate-mom","core-inflation-rate","inflation-rate-mom","inflation-cpi","gdp-growth","gdp-growth-annual","interest-rate","car-sales","car-registrations","passenger-vehicle-sales"],
 "china":["manufacturing-pmi","services-pmi","unemployment-rate","consumer-price-index-cpi","core-inflation-rate-mom","core-inflation-rate","inflation-rate-mom","inflation-cpi","gdp-growth","interest-rate","car-registrations","car-sales"],
 "japan":["manufacturing-pmi","services-pmi","unemployment-rate","consumer-price-index-cpi","core-inflation-rate-mom","core-inflation-rate","inflation-rate-mom","inflation-cpi","gdp-growth","interest-rate","car-registrations"]}
import time
for c,ps in C.items():
    for p in ps:
        try: r=fetch.te_rel(c+"/"+p); print("OK",c,p,r["value_txt"],r["prev_txt"],r["date"],r["fc_next"])
        except Exception as e: print("NO",c,p,str(e)[:80])
        time.sleep(.7)
