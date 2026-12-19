const test=require("node:test");
const assert=require("node:assert/strict");
const {merge,tokyo,magma,vmgd,geonet}=require("./regional");
const bulletin="DTG: 20261219/1821Z<BR>VOLCANO: SHEVELUCH 300270<BR>AREA: RUSSIA<BR>SOURCE ELEV: 3283M AMSL<BR>ERUPTION DETAILS: POSS ERUPTION OBS AT 20261219/1710Z<BR>OBS VA CLD: SFC/FL270 MOV W 25KT<BR>FCST VA CLD +6 HR: FL300";
test("observed and forecast heights remain separate",()=>{
 const r=tokyo(bulletin);
 assert.match(r.summary,/27,000 ft/);
 assert.doesNotMatch(r.summary,/30,000/);
 assert.equal(r.activity,"Possible eruption");
 assert.equal(r.elevation,3283);
});
test("stale Tokyo motion excluded, elevation retained",()=>{
 const r=tokyo(bulletin);
 const newer={name:"Shiveluch",country:"Russia",source:"NOAA",published:r.published+7200000};
 const [m]=merge([newer,r],[]);
 assert.equal(m.detail,undefined);
 assert.equal(m.elevation,3283);
});
test("local status never refreshes an old event or creates activity",()=>{
 const alerts=magma('<a>Level III (Siaga)</a>\nSemeru - Jawa Timur <a href="https://magma.esdm.go.id/v1/gunung-api/laporan/1">');
 const event={name:"Semeru",country:"Indonesia",published:1,source:"NOAA"};
 assert.equal(merge([],alerts).length,0);
 const [r]=merge([event],alerts);
 assert.equal(r.alert,"3");
 assert.equal(r.published,1);
 assert.equal(merge([{...event,country:"Other"}],alerts)[0].alert,undefined);
});
test("Vanuatu alias and GeoNet zero",()=>{
 assert.equal(vmgd('"name":"Benbow and Marum","alertLevel":3,"island":"Ambrym"')[1].name,"Ambrym");
 assert.equal(geonet('{"features":[{"properties":{"volcanoTitle":"Taupo","level":0}}]}')[0].alert,"0");
});
