import urllib.request,re,csv,io
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
BOT="Mozilla/5.0 (compatible; MacroLensBot/1.0; +https://github.com/shantanubhoumik66-afk/Macrolens)"
def g(u,ua=UA): return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":ua}),timeout=30).read().decode("utf-8","ignore")
for p in ["india/exports-by-category","india/exports-by-country","india/imports-by-category","india/imports-by-country","india/balance-of-trade","india/current-account","india/foreign-exchange-reserves","india/imports"]:
    try:
        h=g("https://tradingeconomics.com/"+p); m=re.search(r'<meta id="metaDesc" name="description" content="([^"]+)"',h)
        print("P",p,len(h),"|",(m.group(1)[:260] if m else ""))
        n=0
        for r in re.findall(r"<tr[^>]*>(.*?)</tr>",h,re.S):
            t=re.sub(r"\s+"," ",re.sub(r"<[^>]+>|&nbsp;"," ",r)).strip()
            if t and n<14: print("   R",t[:150]); n+=1
    except Exception as e: print("PF",p,e)
for s in ["XTIMVA01INM667S","TRESEGINM052N","INDBCAGDPBP6"]:
    try:
        r=list(csv.reader(io.StringIO(g(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}",BOT))))[1:]; r=[x for x in r if x[1] not in (".","")]
        print("F",s,len(r),r[-2:])
    except Exception as e: print("FF",s,e)
