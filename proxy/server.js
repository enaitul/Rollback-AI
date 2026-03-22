const express = require("express");
const httpProxy = require("http-proxy");
const fs = require("fs");
const cors = require("cors");
const axios = require("axios");

const EnhancedLogger = require("./enhanced-logger");
const ErrorTracker = require("./error-tracker");
const AutoRollback = require("./auto-rollback");

const app = express();
const proxy = httpProxy.createProxyServer({});

const logger = new EnhancedLogger();
const errorTracker = new ErrorTracker(100);
const autoRollback = new AutoRollback(20);

app.use(express.json());
app.use(cors());

// Track request start time
app.use((req, res, next) => {
  req.startTime = Date.now();
  next();
});

// ===== CONFIG =====
const getConfig = () => {
  try {
    const data = fs.readFileSync("./config.json", "utf8");
    return JSON.parse(data);
  } catch (err) {
    console.error("[ERROR] Reading config:", err.message);
    return {
      mode: "stable",
      stable_url: "http://127.0.0.1:5001",
      test_url: "http://127.0.0.1:5002",
      canary_percent: 10,
    };
  }
};

const saveConfig = (config) => {
  fs.writeFileSync("./config.json", JSON.stringify(config, null, 2), "utf8");
};

// ===== API ROUTES =====

// Stats
app.get("/api/stats", (req, res) => {
  res.json(errorTracker.getStats());
});

// Logs
app.get("/api/logs", (req, res) => {
  const logs = logger.getTodayLogs();
  res.json({
    date: new Date().toISOString().split("T")[0],
    logs: logs,
    logCount: logs ? logs.length : 0,
  });
});

// Config GET
app.get("/api/config", (req, res) => {
  res.json(getConfig());
});

// Config POST (mode change)
app.post("/api/config", (req, res) => {
  const { mode } = req.body;

  if (!["stable", "test", "canary"].includes(mode)) {
    return res.status(400).json({ error: "Invalid mode" });
  }

  try {
    const config = getConfig();
    config.mode = mode;
    saveConfig(config);

    console.log("[INFO] Mode changed to:", mode);

    res.json({ success: true, mode });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rollback history
app.get("/api/rollback-history", (req, res) => {
  res.json(autoRollback.getStats());
});

// Manual rollback
app.post("/api/rollback", (req, res) => {
  const result = autoRollback.manualRollback();
  res.json(result);
});

// Health check
app.get("/api/health", (req, res) => {
  const stats = errorTracker.getStats();
  const config = getConfig();

  res.json({
    status: "ok",
    mode: config.mode,
    errorRate: parseFloat(stats.errorRatePercent),
    uptime: stats.uptime,
    totalRequests: stats.totalRequests,
  });
});

// Reset stats
app.post("/api/reset-stats", (req, res) => {
  errorTracker.reset();
  res.json({ success: true });
});

// ===== 🤖 AI ANALYZE ROUTE =====
app.post("/api/analyze", async (req, res) => {
  const logs = logger.getTodayLogs();

  // 🔥 filter only errors
  const errorLogs = logs.filter(log => log.statusCode >= 400).slice(-50);

  const formattedLogs = errorLogs.map(log => {
    return `${log.statusCode} | ${log.method} ${log.path} | ${log.message}`;
  }).join("\n");

  try {
    const response = await axios.post(
      "http://localhost:11434/api/generate",
      {
        model: "llama3",
        prompt: `
You are a production monitoring AI.

Rules:
- Focus on critical issues (500 errors)
- Ignore minor repeated 404 unless excessive
- Detect patterns

Format:
SEVERITY | ISSUE

Logs:
${formattedLogs}
        `,
        stream: false,
      }
    );

    res.json({ result: response.data.response });

  } catch (err) {
    res.status(500).json({ error: "AI failed" });
  }
});
// Capture response body (VERY IMPORTANT)
proxy.on("proxyRes", function (proxyRes, req, res) {
  let body = [];

  proxyRes.on("data", function (chunk) {
    body.push(chunk);
  });

  proxyRes.on("end", function () {
    body = Buffer.concat(body).toString();

    try {
      req.responseBody = JSON.parse(body);
    } catch {
      req.responseBody = body;
    }
  });
});

// ===== PROXY LOGIC (IMPORTANT: KEEP LAST) =====
app.use((req, res) => {
  const config = getConfig();
  let target;

  if (config.mode === "stable") {
    target = config.stable_url;
  } else if (config.mode === "test") {
    target = config.test_url;
  } else if (config.mode === "canary") {
    const random = Math.random() * 100;
    target =
      random < config.canary_percent
        ? config.test_url
        : config.stable_url;
  } else {
    target = config.stable_url;
  }

  res.on("finish", () => {
    const duration = Date.now() - req.startTime;

   logger.logRequest(
  req,
  res,
  duration,
  target,
  res.statusCode,
  req.responseBody
);
    errorTracker.addRequest(res.statusCode);

    const stats = errorTracker.getStats();
    autoRollback.checkAndRollback(stats.errorRatePercent);
  });

  proxy.web(req, res, { target }, (err) => {
    console.error("[PROXY ERROR]", err.message);
    res.status(502).json({ error: "Proxy error" });
  });
});

// Proxy error handler
proxy.on("error", (err, req, res) => {
  console.error("[PROXY CONNECTION ERROR]", err.message);
  if (!res.headersSent) {
    res.status(502).json({ error: "Bad Gateway" });
  }
});

// ===== START SERVER =====
app.listen(4000, () => {
  console.log("\n🚀 Proxy running on http://localhost:4000");
  console.log("📊 Dashboard APIs ready");
  console.log("🤖 AI Analyze enabled");
});