const url = "https://volcano.si.edu/news/WeeklyVolcanoRSS.xml";

function clean(s) {
  return s.replace(/([a-z])\?s\b/gi, "$1’s").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, n) => String.fromCodePoint(Number(n.replace(/^x/i,"0x"))))
    .replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/\s+/g, " ").trim();
}

// Display palette only. Never infer an aviation code from a ground alert.
function alertColour(country, value, context) {
  const key = value.toLowerCase();
  if (["green","yellow","orange","red"].includes(key)) return key;
  if (country === "United States" && /^[a-z]+$/.test(key)) {
    return new Map([["normal","green"],["advisory","yellow"],["watch","orange"],["warning","red"]]).get(key) || "";
  }
  if (!/^[0-5]$/.test(key)) return "";
  const scale = context.match(/^\s*\(on a (?:scale of (0-5|1-4)|(0-5|1-4) scale|(5)-level scale)\)/i);
  if (!scale) return "";
  const range = scale[1] || scale[2] || scale[3];
  if (range === "5" && country !== "Japan") return "";
  const palettes = {
    "0-5": ["green","lime","yellow","orange","red","crimson"],
    "1-4": ["","green","yellow","orange","red"],
    "5": ["","green","yellow","orange","red","crimson"]
  };
  return palettes[range][Number(key)] || "";
}

function parse(xml) {
  const rows = [];
  for (const [item] of xml.matchAll(/<item>[\s\S]*?<\/item>/gi)) {
    const title = clean(item.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "");
    const parts = title.match(/^(.+?) \((.+)\) - Report for (.+?) - (.+)$/i);
    if (!parts) continue;
    const [,name,country,period,activity] = parts;
    const detail = clean(item.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "");
    rows.push(makeRow(name,country,period,activity,detail));
  }
  const published = Date.parse(xml.match(/<pubDate>([^<]+)/i)?.[1]);
  if (!rows.length || !Number.isFinite(published)) throw Error("Unexpected weekly feed format");
  return {rows,published};
}

function makeRow(name,country,period,activity,detail) {
    const alerts = [...detail.matchAll(/\b(?:the (?:volcano |volcanic )?|volcano |volcanic )alert level (?:remained at|was (?:raised to|lowered to|at)|was|stayed at|is) (\d+|I{1,3}|IV|Normal|Advisory|Watch|Warning|Green|Yellow|Orange|Red)\b/gi)];
    const values = new Set(alerts.map(m => m[1]));
    const alert = values.size === 1 ? [...values][0] : "";
    const colours = new Set(alerts.map(m =>
      alertColour(country, alert, detail.slice(m.index + m[0].length))));
    const colour = colours.size === 1 ? [...colours][0] : "";
    const summary = detail.split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
    return {name,country,period,activity,alert,colour,summary:summary.length>155 ?
      summary.slice(0,155).replace(/\s+\S*$/, "")+"…" : summary};
}

async function read(url) {
  const res = await fetch(url,{signal:AbortSignal.timeout(20000)});
  if (!res.ok) throw Error("HTTP "+res.status);
  const bytes = await res.arrayBuffer();
  let xml;
  try { xml = new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
  catch { xml = new TextDecoder("windows-1252").decode(bytes); }
  return xml;
}

// The weekly page supplies a reporting period rather than a publication timestamp.
function parsePage(html) {
  const text = s => clean(s.replace(/&nbsp;|&#160;/gi," ").replace(/&[nm]dash;/gi,"-"))
    .replace(/\s+/g," ").trim();
  const sections = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,"")
    .split(/<h5\b[^>]*>/i).slice(1);
  const rows = [];
  for (const section of sections) {
    const [heading,body] = section.split(/<\/h5>/i);
    const match = text(heading).match(/^(.+?)\s*\((.+?)\)\s*\|\s*(.+?\d{4})\s*\|\s*(.+?)(?:\s*Cite this Report.*)?$/i);
    if (!match || !body) continue;
    const [,name,country,period,activity] = match;
    const cells = [...body.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>text(m[1]));
    const detail = cells.find(v=>v.length>60 && /\bSources?:/i.test(v)) ||
      cells.find(v=>v.length>90 && /[.]/.test(v));
    if (!detail) throw Error("Incomplete weekly report");
    rows.push(makeRow(name,country,period,activity,detail.split(/\bSources?:/i)[0].trim()));
  }
  const end = rows[0]?.period.match(/(\d{1,2} [A-Za-z]+ \d{4})$/);
  const published = end ? Date.parse(end[1]+" 00:00:00 UTC") : NaN;
  if (!Number.isFinite(published) || rows.some(r=>r.period!==rows[0].period))
    throw Error("Weekly page unavailable or unrecognised");
  return {rows,published,periodEnd:true};
}

async function download(previous, load=read) {
  const candidates = [];
  try { candidates.push(parse(await load(url))); }
  catch (error) { console.warn("[MMM-VolcanoWatch] RSS:",error.message); }
  if (!candidates.length || Date.now()-candidates[0].published >= 7*86400000 ||
      previous?.published > candidates[0].published) {
    try { candidates.push(parsePage(await load("https://volcano.si.edu/reports_weekly.cfm?vtab=reports"))); }
    catch (error) { console.warn("[MMM-VolcanoWatch] Weekly page:",error.message); }
  }
  const best = candidates.sort((a,b)=>b.published-a.published)[0];
  if (!best || previous?.published > best.published) throw Error("No valid update available");
  return {...best,checked:Date.now()};
}
module.exports = {parse,parsePage,download};
