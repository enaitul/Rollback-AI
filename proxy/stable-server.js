const express = require("express");
const app = express();

app.use((req, res) => {
  res.json({
    backend: "stable",
    message: "Stable server response",
  });
});

app.listen(5001, () => {
  console.log("✅ Stable server running on http://localhost:5001");
});