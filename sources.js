const {download} = require("./feed");
const ashURL = "https://aviationweather.gov/api/data/isigmet?format=json";
const locations = new Map(Object.entries({
  REVENTADOR:"Ecuador", SANGAY:"Ecuador", SEMERU:"Indonesia", IBU:"Indonesia",
  DUKONO:"Indonesia", SHEVELUCH:"Russia", SHIVELUCH:"Russia", PURACE:"Colombia",
  FUEGO:"Guatemala", "SANTA MARIA":"Guatemala", SANTIAGUITO:"Guatemala",
  POPOCATEPETL:"Mexico", SABANCAYA:"Peru", KILAUEA:"United States",
  ETNA:"Italy", STROMBOLI:"Italy", SAKURAJIMA:"Japan", KANLAON:"Philippines",
  BAGANA:"Papua New Guinea", "LEWOTOBI LAKI LAKI":"Indonesia", MERAPI:"Indonesia"
}));
function key(name) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase()
    .replace(/^EL /,"").replace(/^SHIVELUCH$/,"SHEVELUCH");
}
function latest(rows) {
  const seen = new Set();
  return rows.sort((a,b)=>b.published-a.published).filter(row=>{
    const id = key(row.name)+"|"+row.country;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
function parseAsh(data, now=Date.now()) {
  if (!Array.isArray(data)) throw Error("Unexpected aviation response");
  const rows = [];
  for (const item of data) {
    if (item?.hazard !== "VA") continue;
    const raw = String(item.rawSigmet || "").replace(/\s+/g," ");
    if (/\bCNL\b/.test(raw)) continue;
    const published = Date.parse(item.receiptTime);
    if (!Number.isFinite(published) || published > now+300000) continue;
    const label = String(item.qualifier || "").trim().toUpperCase()
      .replace(/^(?:(?:ERUPTION|MT\.?|VOLCAN|VOLCANO)\s+)+/,"").trim();
    if (!/^[A-Z][A-Z '-]{1,48}$/.test(label) || /\b(?:CLD|UNKNOWN|ERUPTION|UNNAMED|PSN|ASH)\b/.test(label)) continue;
    const name = label.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
    const country = locations.get(label) || (item.firId ? "Flight region "+item.firId : "Region unspecified");
    const observed = /VA CLD OBS/.test(raw);
    const parts = [observed ? "An ash cloud was observed" : "Volcanic ash was reported"];
    if (Number.isFinite(item.top) && item.top>0) parts.push("up to "+item.top.toLocaleString("en-GB")+" ft");
    if (/^[NSEW]{1,3}$/.test(item.dir) && Number.isFinite(item.spd) && item.spd>0)
      parts.push("moving "+item.dir+" at "+item.spd+" knots");
    const period = new Date(published).toLocaleString("en-GB",{day:"numeric",month:"short",year:"numeric",
      hour:"2-digit",minute:"2-digit",timeZone:"UTC"})+" UTC";
    rows.push({name,country,published,period,source:"NOAA AWC · SIGMET",
      activity:observed ? "Volcanic ash observed" : "Volcanic ash advisory",
      summary:parts.join(" ")+".",alert:"",colour:"",aviation:true});
  }
  return latest(rows);
}
async function getAsh() {
  const res = await fetch(ashURL,{signal:AbortSignal.timeout(15000),
    headers:{"User-Agent":"MMM-VolcanoWatch/1.0.0 (MagicMirror)"}});
  if (!res.ok) throw Error("HTTP "+res.status);
  return res.status===204 ? [] : parseAsh(await res.json());
}
async function collect(cache, weeklyFetch=download, ashFetch=getAsh) {
  const [weekly,ash] = await Promise.allSettled([weeklyFetch(cache.weekly),ashFetch()]);
  for (const [name,result] of [["Smithsonian",weekly],["NOAA",ash]]) {
    if (result.status==="rejected") console.warn("[MMM-VolcanoWatch]",name,result.reason.message);
  }
  if (weekly.status==="fulfilled") cache.weekly=weekly.value;
  const now=Date.now();
  if (ash.status==="fulfilled") cache.ash=latest([...ash.value,...(cache.ash || [])])
    .filter(row=>now-row.published<7*86400000).slice(0,150);
  const w=cache.weekly;
  const rows=latest([
    ...(cache.ash || []).map(r=>({...r,saved:ash.status==="rejected"})),
    ...(w ? w.rows.map(r=>({...r,source:"Smithsonian / USGS",published:w.published,
      periodEnd:w.periodEnd,saved:weekly.status==="rejected"})) : [])
  ]);
  if (!rows.length && weekly.status==="rejected") throw Error("No reports available");
  if (weekly.status==="rejected" && ash.status==="rejected") throw Error("Refresh failed");
  return {rows,checked:now};
}
module.exports={parseAsh,collect,latest,key};
