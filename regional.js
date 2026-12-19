const {collect,key} = require("./sources");
const base = "https://www.data.jma.go.jp/vaac/data/";
const day = 86400000;
const title = s=>s.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
const identity = r=>key(r.name)+"|"+key(r.country);
function level(name,country,n,source) {
  const scale=country==="Indonesia" ? ["","green","yellow","orange","red"] :
    ["green","lime","yellow","orange","red","crimson"];
  if (!name || !Number.isInteger(n) || !scale[n]) throw Error("Unexpected alert");
  return {name,country,alert:String(n),colour:scale[n],source};
}
function magma(html) {
  const rows=[];
  let n;
  for(const m of html.matchAll(/<a\b[^>]*>\s*Level (IV|III|II|I) \(|^\s*([^<>\r\n]+?) - [^<>\r\n]+?<a href="https:\/\/magma\.esdm\.go\.id\/v1\/gunung-api\/laporan\//gm)) {
    if(m[1]) n=["","I","II","III","IV"].indexOf(m[1]);
    else if(n) rows.push(level(m[2].trim(),"Indonesia",n,"MAGMA"));
  }
  return rows;
}
function geonet(text) {
  return JSON.parse(text).features.map(({properties:p})=>
    level(p.volcanoTitle,"New Zealand",p.level,"GeoNet"));
}
function vmgd(html) {
  const rows=[];
  const aliases={"Benbow and Marum":"Ambrym","Manaro Voui":"Ambae","Mount Garet":"Gaua"};
  for(const m of html.matchAll(/"name":"([^"]+)","alertLevel":(\d+),"island":/g)) {
    for(const name of new Set([m[1],aliases[m[1]] || m[1]]))
      rows.push(level(name,"Vanuatu",Number(m[2]),"VMGD"));
  }
  return rows;
}
function tokyo(html) {
  const s=html.replace(/<br\s*\/?>/gi,"\n");
  const field=label=>s.match(new RegExp("^"+label+":\\s*([^\\n<]+)","m"))?.[1]?.trim();
  const stamp=field("DTG")?.match(/^(\d{4})(\d\d)(\d\d)\/(\d\d)(\d\d)Z$/);
  const volcano=field("VOLCANO")?.match(/^(.+?)\s+\d{6}$/);
  if(!stamp || !volcano || !field("AREA")) throw Error("Invalid Tokyo notice");
  const published=Date.parse(stamp[1]+"-"+stamp[2]+"-"+stamp[3]+"T"+stamp[4]+":"+stamp[5]+":00Z");
  const name=title(volcano[1].replace(" (AIRA CALDERA)",""));
  const country=title(field("AREA"));
  const elevation=Number(field("SOURCE ELEV")?.match(/^(\d+)M\b/)?.[1]) || null;
  const detail=field("ERUPTION DETAILS") || "";
  const obs=s.match(/OBS VA CLD:([\s\S]*?)(?:FCST VA CLD|RMK:|NXT ADVISORY)/)?.[1] || "";
  const move=obs.match(/\bMOV ([NSEW]{1,3}) (\d+)KT/);
  const flight=obs.match(/\/FL(\d{3})/);
  const time=detail.match(/\d{8}\/(\d\d)(\d\d)Z/);
  const event=/^(POSS )?ERUPTION|^EXPLODED/.test(detail);
  const activity=/^POSS ERUPTION/.test(detail)?"Possible eruption":event?"Reported eruption":"Volcanic ash advisory";
  const notes=[];
  if(time && event) notes.push(activity+" at "+time[1]+":"+time[2]+" UTC.");
  if(flight) notes.push("Ash reported up to "+(Number(flight[1])*100).toLocaleString("en-GB")+" ft"+
    (move?", moving "+move[1]+" at "+move[2]+" knots":"")+".");
  if(/NOT IDENTIFIABLE/.test(obs)) notes.push("Ash could not be identified in satellite imagery.");
  const satellite=field("INFO SOURCE")?.match(/HIMAWARI-\d+/)?.[0];
  if(satellite) notes.push("Satellite: "+title(satellite)+".");
  return {name,country,published,elevation,activity,summary:notes.join(" ")||"Tokyo issued a volcanic ash advisory.",
    source:"Tokyo VAAC",aviation:true,period:new Date(published).toLocaleString("en-GB",
    {timeZone:"UTC",day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"})+" UTC"};
}
async function read(url) {
  const res=await fetch(url,{signal:AbortSignal.timeout(10000)});
  if(!res.ok) throw Error("HTTP "+res.status);
  return res.text();
}
async function japan(load,cache) {
  const html=await load(base+"vaac_list.html");
  const links=new Map();
  for(const m of html.matchAll(/href="(TextData\/\d{4}\/(\d{4})(\d\d)(\d\d)_(\d{8})_\d+_Text\.html)"/g)) {
    if(Date.now()-Date.UTC(+m[2],+m[3]-1,+m[4])<31*day && !links.has(m[5])) links.set(m[5],m[1]);
  }
  if(!links.size) throw Error("No recent Tokyo links");
  const next=new Map();
  await Promise.all([...links.values()].slice(0,8).map(async path=>{
    try {
      const row=cache.pages?.get(path) || tokyo(await load(base+path));
      if(row.published<=Date.now()+300000) next.set(path,row);
    } catch(e) { console.warn("[MMM-VolcanoWatch] Tokyo:",e.message); }
  }));
  if(!next.size) throw Error("Tokyo reports unavailable");
  cache.pages=next;
  return [...next.values()];
}
function merge(reports,alerts) {
  const levels=new Map(alerts.map(a=>[identity(a),a]));
  const combined=new Map();
  for(const r of [...reports].sort((a,b)=>b.published-a.published)) {
    const id=identity(r);
    if(!combined.has(id)) combined.set(id,{...r});
    const out=combined.get(id);
    if(r.elevation) out.elevation=r.elevation;
    if(r.source==="Tokyo VAAC" && out.source.startsWith("NOAA") &&
       out.published-r.published<=3600000 && !r.saved) out.detail=r;
  }
  for(const [id,r] of combined) {
    const a=levels.get(id);
    if(a) Object.assign(r,{alert:a.alert,colour:a.colour,alertSource:a.source});
  }
  return [...combined.values()];
}
async function refresh(cache,load=read,original=collect) {
  const jobs=[
    ["Core",original(cache)],["Tokyo",japan(load,cache)],
    ["MAGMA",load("https://magma.esdm.go.id/v1/gunung-api/tingkat-aktivitas").then(magma)],
    ["GeoNet",load("https://api.geonet.org.nz/volcano/val").then(geonet)],
    ["VMGD",load("https://www.vmgd.gov.vu/geohazards/volcanoes").then(vmgd)]
  ];
  const results=await Promise.allSettled(jobs.map(j=>j[1]));
  const [core,jp,...local]=results.map((r,i)=>{
    if(r.status==="fulfilled" && (i===0 || r.value.length)) return r.value;
    console.warn("[MMM-VolcanoWatch]",jobs[i][0],r.reason?.message || "No data");
    return null;
  });
  if(!core && !jp) throw Error("No activity feeds available");
  if(core) cache.core=core.rows;
  if(jp) cache.jp=jp;
  const saved=rows=>(rows||[]).map(r=>({...r,saved:true}));
  const reports=[...(core?.rows || saved(cache.core)),...(jp || saved(cache.jp))];
  return {rows:merge(reports,local.filter(Boolean).flat()),checked:Date.now()};
}
module.exports={refresh,merge,tokyo,magma,geonet,vmgd};
