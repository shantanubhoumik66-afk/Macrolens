import urllib.request,re
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
h=urllib.request.urlopen(urllib.request.Request("https://tradingeconomics.com/india/indicators",headers={"User-Agent":UA}),timeout=30).read().decode("utf-8","ignore")
seen=set()
for r in re.findall(r"<tr[^>]*>(.*?)</tr>",h,re.S):
    href=re.search(r'href="(/india/[^"]+)"',r)
    c=[re.sub(r"\s+"," ",re.sub(r"<[^>]+>|&nbsp;"," ",x)).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>",r,re.S)]
    if len(c)>=4 and c[0] not in seen: seen.add(c[0]); print("R",(href.group(1) if href else "-"),"|"," | ".join(c)[:140])
