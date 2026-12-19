const test=require("node:test");
const assert=require("node:assert/strict");
const {parseAsh,collect}=require("./sources");
const entry={hazard:"VA",qualifier:"ERUPTION MT SEMERU",rawSigmet:"VA CLD OBS",receiptTime:new Date().toISOString()};
const now=Date.parse(entry.receiptTime);
const rows=parseAsh([entry],now);
const down=async()=>{throw Error("test outage");};
test("newest distinct ash notices only",()=>{
  assert.deepEqual(parseAsh([entry,entry,{...entry,hazard:"TS"},{...entry,rawSigmet:"CNL"},{...entry,receiptTime:"bad"}],now),rows);
  assert.equal(rows[0].alert,"");
  assert.equal(rows[0].name,"Semeru");
});
test("NOAA alone during Smithsonian outage",async()=>{
  const r=await collect({},down,async()=>rows);
  assert.equal(r.rows[0].name,"Semeru");
});
test("weekly alone during NOAA outage",async()=>{
  const r=await collect({},async()=>({published:now,rows:[{name:"Aira",country:"Japan"}]}),down);
  assert.equal(r.rows[0].name,"Aira");
});
test("newest source wins without transferring a stale alert",async()=>{
  const r=await collect({},async()=>({published:now-1,rows:[{name:"Semeru",country:"Indonesia",alert:"3"}]}),async()=>rows);
  assert.equal(r.rows.length,1);
  assert.equal(r.rows[0].alert,"");
});
test("both unavailable",async()=>assert.rejects(collect({},down,down)));
