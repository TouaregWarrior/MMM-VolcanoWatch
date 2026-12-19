const test = require("node:test");
const assert = require("node:assert/strict");
const {parse} = require("./feed");
function example(body) {
  return parse(`<pubDate>2 Dec 2026 00:00 GMT</pubDate><item>
  <title>Aira (Japan) - Report for 26 November-2 December 2026 - Continuing Eruptive Activity</title>
  <description>&lt;p&gt;${body}&lt;/p&gt;</description></item>`).rows[0];
}
test("local alert",()=>assert.equal(example("The Alert Level remained at 3.").alert,"3"));
test("ambiguous",()=>assert.equal(example("The Alert Level was Green. The Alert Level was Red.").alert,""));
test("ignore aviation codes",()=>assert.equal(example("The Aviation Color Code was Orange.").alert,""));
test("reject invalid response",()=>assert.throws(()=>parse("offline")));
test("reported numeric scales",()=>{
  assert.equal(example("The Alert Level remained at 3 (on a scale of 0-5).").colour,"orange");
  assert.equal(example("The Alert Level remained at 4 (on a scale of 1-4).").colour,"red");
  assert.equal(example("The Alert Level remained at 3.").colour,"");
  assert.equal(example("The Alert Level remained at 5 (on a scale of 1-4).").colour,"");
});
test("named alert and conflicting reports",()=>{
  assert.equal(example("The Alert Level was Yellow.").colour,"yellow");
  assert.equal(example("The Alert Level was Yellow. The Alert Level was Red.").colour,"");
});
const {download,parsePage} = require("./feed");
const page = '<h5><a>Aira</a> (Japan) | 10 December-16 December 2026 | Continuing Eruptive Activity <a>Cite this Report</a></h5><table><tr><td>Aira</td><td><p>Activity continued throughout the reporting period. The Alert Level remained at 3 (on a 5-level scale).</p>Source: JMA</td></tr></table>';
const old = '<pubDate>2 Dec 2020 00:00 GMT</pubDate><item><title>Aira (Japan) - Report for 26 November-2 December 2020 - Continuing Eruptive Activity</title><description>Old report.</description></item>';
test("newer web edition replaces old RSS",async()=>{
  const r=await download(null,url=>url.endsWith(".xml")?old:page);
  assert.equal(r.published,Date.UTC(2026,11,16));
  assert.equal(r.rows[0].activity,"Continuing Eruptive Activity");
  assert.equal(r.rows[0].alert,"3");
  assert.equal(r.periodEnd,true);
});
test("reject outage page and prevent rollback",async()=>{
  assert.throws(()=>parsePage("<title>temporarily unavailable</title>"));
  await assert.rejects(download({published:Date.UTC(2026,11,18)},url=>url.endsWith(".xml")?old:page));
});
