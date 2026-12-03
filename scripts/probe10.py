import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
b=urllib.request.urlopen(urllib.request.Request("https://ibjarates.com/",headers={"User-Agent":UA}),timeout=20).read().decode("utf-8","replace")
i=b.find('Silver 999">'); print("CTX",re.sub(r"\s+"," ",b[i-1500:i+200]))
j=b.find('Silver 999">',i+20); j=b.find('Silver 999">',j+20); j=b.find('Silver 999">',j+20);j=b.find('Silver 999">',j+20); print("CTX2",re.sub(r"\s+"," ",b[j-1300:j+100]))
