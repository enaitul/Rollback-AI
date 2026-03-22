const express = require("express");
const app = express();

app.use((req, res) => {
  res.json({
    backend: "test",
    message: "Test server response",
  });
});

app.listen(5002, () => {
  console.log("🧪 Test server running on http://localhost:5002");
});