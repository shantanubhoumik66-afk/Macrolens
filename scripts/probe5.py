import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
for p in ["united-states/api-crude-oil-stock-change","united-states/crude-oil-rigs","india/manufacturing-pmi"]:
    h=urllib.request.urlopen(urllib.request.Request("https://tradingeconomics.com/"+p,headers={"User-Agent":UA}),timeout=25).read().decode("utf-8","ignore")
    i=h.find('id="calendar"'); j=h.find("Actual")
    print("=====",p,len(h),i,j)
    k=h.find("<table",max(i,0))
    t=re.sub(r"\s+"," ",h[k:k+5000])
    print("TABLE",t[:3000])
    for m in re.finditer(r"0\.126|1\.186|-1\.19|0\.13\b",h): print("HIT",m.group(0),re.sub(r"\s+"," ",h[max(0,m.start()-200):m.end()+80]))
