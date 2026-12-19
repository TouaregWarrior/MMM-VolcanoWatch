Module.register("MMM-VolcanoWatch", {
  defaults: {
    width: "450px", showElevation: true, useMetric: true, updateInterval: 3600000, rotationInterval: 15000,
    showUpdateTime: true, showSummary: true, useColour: true,
    maxReportAgeDays: 14, showAgeWarning: true, hideExpiredReports: false
  },
  // The panel draws its own header with the rotation counter.
  getHeader() { return null; },
  getStyles() { return ["MMM-VolcanoWatch.css"]; },
  start() { this.index = 0; this.resume(); },
  suspend() {
    clearInterval(this.poll);
    clearInterval(this.rotate);
  },
  resume() {
    this.suspend();
    const refresh = () => this.sendSocketNotification("VW_FETCH",{});
    refresh();
    this.poll = setInterval(refresh,Math.max(900000,Number(this.config.updateInterval)||3600000));
    this.rotate = setInterval(() => {
      if (this.visibleRows().length > 1) {
        this.index = (this.index+1)%this.visibleRows().length;
        this.updateDom(250);
      }
    },Math.max(5000,Number(this.config.rotationInterval)||15000));
  },
  socketNotificationReceived(type,data) {
    if (type === "VW_DATA") {
      if (data.rows[0]?.name !== this.report?.rows[0]?.name) this.index = 0;
      this.report = data;
      this.index %= Math.max(1,this.visibleRows().length);
      this.failed = false;
    } else if (type === "VW_ERROR") this.failed = true;
    else return;
    this.updateDom();
  },
  age(row) {
    return Math.max(0,Math.floor((Date.now()-row.published)/86400000));
  },
  expired(row) {
    const limit = this.config.maxReportAgeDays;
    return this.age(row) > (Number.isInteger(limit) && limit >= 0 ? limit : 14);
  },
  visibleRows() {
    return (this.report?.rows || []).filter(r=>!this.config.hideExpiredReports || !this.expired(r));
  },
  getDom() {
    const root = document.createElement("div");
    root.className = "vw-panel"+(this.config.useColour ? " vw-colour" : "");
    root.style.width = this.config.width;
    function add(parent,cls,value="",tag="div") {
      const el = document.createElement(tag);
      el.className = cls;
      el.textContent = value;
      parent.appendChild(el);
      return el;
    }
    const report = this.report;
    const head = add(root,"vw-line","","header");
    const title = add(head,"",this.data.header || "Volcano Watch");
    if (!report) {
      add(root,"",this.failed ? "Reports unavailable · will retry" : "Loading reports…");
      return root;
    }
    const time = new Date(report.checked).toTimeString().slice(0,8);
    if (this.config.showUpdateTime) title.textContent += " ("+time+")";
    const rows = this.visibleRows();
    if (!rows.length) {
      add(root,"","No recent reports");
      if (this.config.showAgeWarning && report.rows.length)
        add(root,"vw-warning","Newest report · "+this.age(report.rows[0])+" days old");
      if (this.failed) add(root,"vw-warning","Refresh failed · will retry");
      return root;
    }
    const index = this.index % rows.length;
    const row = rows[index];
    const age = this.age(row);
    const expired = this.expired(row);
    const warning = (row.periodEnd ? "Report period ended " : row.aviation ? "Notice received " : "Report published ")+age+(age === 1 ? " day ago" : " days ago");
    add(head,"vw-meta",(index+1)+"/"+rows.length);
    const line = add(root,"vw-line");
    const location = add(line,"");
    add(location,"vw-name",row.name);
    const metric = this.config.useMetric;
    const number = n=>Math.round(n).toLocaleString("en-GB");
    const summit = this.config.showElevation && row.elevation ?
      " · "+(metric ? number(row.elevation)+" m" : number(row.elevation/0.3048)+" ft") : "";
    add(location,"vw-country",row.country+summit);
    const level = add(line,"vw-level");
    add(level,"vw-label","Local alert");
    add(level,"vw-value" + (row.colour ? " vw-"+row.colour : ""),row.alert || "—");
    add(root,"vw-activity",row.activity);
    const detail = row.detail && !this.expired(row.detail) && this.config.showSummary ? row.detail : null;
    let summary = row.summary;
    if (detail) {
      // Keep the latest ash height. Only add complementary details from Tokyo.
      const extra = detail.summary.match(/(?:Possible eruption|Reported eruption) at [\d:]+ UTC\./)?.[0];
      const motion = detail.summary.match(/moving [NSEW]+ at \d+ knots/)?.[0];
      const satellite = detail.summary.match(/Satellite: Himawari-\d+\./)?.[0];
      if (motion && !summary.includes("moving ")) summary=summary.replace(/\.$/,", "+motion+".");
      summary=[extra,summary,satellite].filter(Boolean).join(" ");
    }
    if (metric && row.aviation) summary=summary
      .replace(/([\d,]+) ft\b/g,(_,v)=>number(Math.round(Number(v.replace(/,/g,""))*0.3048/10)*10)+" m")
      .replace(/(\d+) knots\b/g,(_,v)=>number(Number(v)*1.852)+" km/h");
    if (this.config.showSummary) add(root,"vw-summary",summary);
    const sources=[row.source,row.alertSource];
    if (detail || (summit && row.source!=="Tokyo VAAC")) sources.push("Tokyo VAAC");
    add(root,"vw-source",sources.filter(Boolean).join(" + ")+" · "+row.period);
    if (expired && this.config.showAgeWarning) add(root,"vw-warning",warning);
    if (this.failed || row.saved) add(root,"vw-warning","Refresh failed · showing saved report");
    return root;
  }
});
