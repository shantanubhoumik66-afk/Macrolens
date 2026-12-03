import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
t=urllib.request.urlopen(urllib.request.Request("https://d2xewprs6ejfae.cloudfront.net/production/ec.min.js?v=20261014b",headers={"User-Agent":UA}),timeout=25).read().decode("utf-8","ignore")
for m in list(re.finditer(r"TEChartsDatasource\s*\+|\+\s*TEChartsDatasource|\$\{TEChartsDatasource\}|/series\?|/chart\?|span=|key=|TESecurify|TEAuthorization|decrypt|atob|AES|crypto",t))[:25]:
    print("U",m.group(0),re.sub(r"\s+"," ",t[max(0,m.start()-250):m.start()+250]))
