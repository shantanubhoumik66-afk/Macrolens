import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
b=urllib.request.urlopen(urllib.request.Request("https://ibjarates.com/",headers={"User-Agent":UA}),timeout=20).read().decode("utf-8","replace")
for m in re.finditer(r'id="([^"]+)"[^>]*>\s*([0-9][0-9,.]{2,12})\s*<',b): print("IB",m.group(1),m.group(2))
for m in re.finditer(r'(?i)silver.{0,200}',b): print("SV",re.sub(r"\s+"," ",m.group(0))[:200]); 
for m in re.finditer(r'(?i)(\d{1,2}[ /-][A-Za-z]{3,9}[ /-]\d{4}|\d{2}/\d{2}/\d{4})',b): print("DT",m.group(0))
