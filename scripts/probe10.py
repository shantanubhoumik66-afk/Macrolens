import urllib.request,re,time
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
C=["loan-growth","deposit-growth","interbank-rate","reverse-repo-rate","cash-reserve-ratio","bank-lending-rate","money-supply-m3","government-bond-yield","services-pmi","composite-pmi","car-registrations","total-vehicle-sales","electricity-production","steel-production","construction-output","capacity-utilization","business-confidence","consumer-confidence","retail-sales-annual","producer-prices-change","wpi-fuel-yoy","wpi-food-index-yoy","wholesale-price-index-yoy","food-inflation","inflation-expectations","foreign-direct-investment","capital-flows","remittances","external-debt","gold-reserves","government-budget-value","government-revenues","fiscal-expenditure","government-debt-to-gdp","manufacturing-pmi"]
for c in C:
    try:
        h=urllib.request.urlopen(urllib.request.Request("https://tradingeconomics.com/india/"+c,headers={"User-Agent":UA}),timeout=25).read().decode("utf-8","ignore")
        m=re.search(r'<meta id="metaDesc" name="description" content="([^"]+)"',h); print("OK",c,"|",(m.group(1)[:150] if m else ""))
    except Exception as e: print("NO",c,e)
    time.sleep(.5)
