import urllib.request
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
for u in ["https://nsearchives.nseindia.com/content/fo/fo_mktlots.csv","https://archives.nseindia.com/content/fo/fo_mktlots.csv"]:
    try:
        b=urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA,"Referer":"https://www.nseindia.com/"}),timeout=30).read().decode("utf-8","ignore")
        print("OK",u,len(b));print("CSV>>>");print(b);print("<<<CSV");break
    except Exception as e: print("FAIL",u,e)
