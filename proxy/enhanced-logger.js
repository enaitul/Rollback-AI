const fs = require("fs");
const path = require("path");

class EnhancedLogger {
  constructor() {
    this.logsDir = "./logs";
    this.initLogsDirectory();
  }

  initLogsDirectory() {
    if (!fs.existsSync(this.logsDir)) {
      fs.mkdirSync(this.logsDir, { recursive: true });
      console.log("[INFO] Created logs directory");
    }
  }

  getLogFilename() {
    const today = new Date().toISOString().split("T")[0];
    return path.join(this.logsDir, `requests-${today}.json`);
  }

logRequest(req, res, duration, target, statusCode, responseBody) {
  const log = {
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.url,
    statusCode,
    duration_ms: duration,
    target,
    message: responseBody?.error || responseBody?.message || null,
    isError: statusCode >= 400
  };

  const logFile = this.getLogFilename();

  try {
    fs.appendFileSync(logFile, JSON.stringify(log) + "\n", "utf8");
  } catch (err) {
    console.error("[ERROR] Failed to write log:", err.message);
  }
}
  getLogsForDate(dateString) {
    const logFile = path.join(this.logsDir, `requests-${dateString}.json`);

    if (!fs.existsSync(logFile)) {
      return null;
    }

    try {
      const content = fs.readFileSync(logFile, "utf8");
      const logs = content
        .split("\n")
        .filter((line) => line.trim())
        .map((line) => JSON.parse(line));

      return logs;
    } catch (err) {
      console.error("[ERROR] Error reading logs:", err.message);
      return null;
    }
  }

  getTodayLogs() {
    const today = new Date().toISOString().split("T")[0];
    return this.getLogsForDate(today);
  }

  calculateErrorRate(logs) {
    if (!logs || logs.length === 0) return 0;

    const errors = logs.filter((log) => log.statusCode >= 400).length;
    return ((errors / logs.length) * 100).toFixed(2);
  }
}

module.exports = EnhancedLogger;