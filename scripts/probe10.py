import sys,re,time;sys.path.insert(0,"scripts")
import fetch
L=["united-states/manufacturing-pmi","united-states/services-pmi","united-states/ism-manufacturing-pmi","united-states/non-manufacturing-pmi","india/manufacturing-pmi","india/services-pmi","india/consumer-price-index-cpi","india/core-inflation-rate","india/core-inflation-rate-mom","india/gdp-growth","india/car-sales","india/car-registrations","india/vehicle-sales","china/manufacturing-pmi","china/services-pmi","china/non-manufacturing-pmi","china/business-confidence","china/consumer-price-index-cpi","china/core-inflation-rate","china/core-inflation-rate-mom","china/car-sales","china/car-registrations","china/vehicle-sales","japan/manufacturing-pmi","japan/services-pmi","japan/consumer-price-index-cpi","japan/core-inflation-rate-mom","japan/car-registrations","japan/car-sales","japan/vehicle-sales","united-states/car-registrations"]
for p in L:
    try:
        r=fetch.te_page(p); print("OK",p,r["value"],r.get("prev"),r.get("ref"),"|",r["text"][:140])
    except Exception as e: print("NO",p,str(e)[:90])
    time.sleep(.7)
h=fetch.get("https://tradingeconomics.com/united-states/manufacturing-pmi",timeout=25).decode("utf-8","ignore")
i=h.find("Next Release"); print("NX",re.sub(r"\s+"," ",re.sub(r"<[^>]+>"," ",h[i-200:i+600]))[:500] if i>0 else "none")
print("TBL",len(re.findall(r"<tr",h)), 'id="actual"' in h, re.sub(r"\s+"," ",h[h.find("calendar"):h.find("calendar")+300]) )
