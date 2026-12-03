import urllib.request,json
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
def g(u,t=40,h=None):
    return urllib.request.urlopen(urllib.request.Request(u,headers=dict({"User-Agent":UA,"Accept":"*/*"},**(h or {}))),timeout=t).read()
T=[
("BIS","https://stats.bis.org/api/v2/data/dataflow/BIS/WS_CBPOL/1.0/M.IN+US+CN+JP?startPeriod=2025-06&format=csv"),
("OECDCPI","https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/JPN+IND+CHN+USA.M.N.CPI.PA._T.N.GY?startPeriod=2026-01&format=csvfile"),
("OECDGDP","https://sdmx.oecd.org/public/rest/data/OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_G20,1.0/Q..IND+CHN+JPN+USA.S1..B1GQ......GY.?startPeriod=2025-Q1&format=csvfile"),
("OECDUR","https://sdmx.oecd.org/public/rest/data/OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,1.0/JPN+USA..._Z.Y._T.Y_GE15..M?startPeriod=2026-01&format=csvfile"),
("MOSPI","https://api.mospi.gov.in/api/cpi/getCPIIndex?base_year=2012&series=Current&year=2026&month_code=10&sector_code=3&group_code=0&format=json"),
("NBS","https://data.stats.gov.cn/english/easyquery.htm?m=QueryData&dbcode=hgyd&rowcode=zb&colcode=sj&wds=%5B%5D&dfwds=%5B%7B%22wdcode%22%3A%22zb%22%2C%22valuecode%22%3A%22A01010G%22%7D%5D"),
("BOJ","https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=FM01&code=STRDCLUCON&startDate=202601"),
("IMFSDMX","https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.STA/CPI/+/IND+CHN+JPN.CPI._T.IX.M?c%5BTIME_PERIOD%5D=ge:2026-01"),
]
for n,u in T:
    try: b=g(u); print("OK",n,len(b),b[:900].decode("utf-8","replace").replace("\n"," | "))
    except Exception as e: print("FAIL",n,str(e)[:200])
