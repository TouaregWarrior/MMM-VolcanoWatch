const NodeHelper = require("node_helper");
const {refresh} = require("./regional");

module.exports = NodeHelper.create({
  async socketNotificationReceived(notification) {
    if (notification !== "VW_FETCH" || this.busy) return;
    this.busy = true;
    try {
      if (!this.cache || Date.now()-this.cache.checked >= 60000) this.cache = await refresh(this.sources ||= {});
      this.sendSocketNotification("VW_DATA",this.cache);
    } catch (error) {
      console.warn("[MMM-VolcanoWatch]",error.message);
      this.sendSocketNotification("VW_ERROR",{});
    } finally {
      this.busy = false;
    }
  }
});
