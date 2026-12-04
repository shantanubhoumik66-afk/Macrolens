import subprocess
js=r'''
import w from "./worker.mjs";
const store={};
const env={LIVE:{get:async k=>store[k]??null, put:async (k,v)=>{store[k]=v; console.log("PUT",k,v.length)}}};
const t0=performance.now();
const res=await w.fetch(new Request("https://x/init"),env);
console.log("INIT",await res.text(),"ms",Math.round(performance.now()-t0));
const s=JSON.parse(store.latest); for(const c in s.countries){console.log("C",c,Object.keys(s.countries[c]).length,JSON.stringify(s.countries[c]["Inflation Rate"]),JSON.stringify(s.countries[c]["Interest Rate"]))}
// CPU estimate of parsing one page
const h=await (await fetch("https://tradingeconomics.com/india/indicators",{headers:{"User-Agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"}})).text();
const re=/<tr[^>]*>([\s\S]*?)<\/tr>/g; let n=0; const t1=performance.now(); let m; while((m=re.exec(h))){ if(m[1].indexOf("<td")<0)continue; m[1].split(/<td[^>]*>/).slice(1).map(x=>x.split("</td>")[0].replace(/<[^>]+>|&nbsp;/g," ").replace(/\s+/g," ").trim()); n++;}
console.log("PARSE rows",n,"ms",(performance.now()-t1).toFixed(2),"size",h.length);
const r2=await w.fetch(new Request("https://x/latest"),env); const j=JSON.parse(await r2.text()); console.log("LATEST keys",Object.keys(j), j.checked);
'''
open("scripts/t.mjs","w").write(js)
r=subprocess.run(["node","scripts/t.mjs"],capture_output=True,text=True); print(r.stdout[-3000:], r.stderr[-1500:])
