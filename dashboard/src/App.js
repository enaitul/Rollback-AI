import { useEffect, useState } from "react";
import Dashboard from "./Dashboard";
import "./App.css";

function App() {
  const [logs, setLogs] = useState([]);
  const [prompt, setPrompt] = useState("");
  const [aiResult, setAiResult] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("http://localhost:4000/api/logs")
      .then((res) => res.json())
      .then((data) => setLogs(data.logs || []))
      .catch((err) => console.error("Error fetching logs:", err));
  }, []);

  // 🔥 Format logs for AI
  const formatLogsForAI = (logs) => {
    return logs.map((log) => {
      if (typeof log === "string") return log;

      return `[${log.timestamp || "N/A"}] ${log.method} ${log.path} | ${log.statusCode} | ${log.duration_ms}ms | ${log.target}`;
    });
  };

  // 🔥 Smart parsing of AI output
  const formatAIResponse = (text) => {
    if (!text) return [];

    return text
      .replace(/\*\*/g, "")
      .replace(/\*/g, "")
      .replace(/`/g, "")
      .split("\n")
      .map(line => line.trim())
      .filter(line => line.length > 0);
  };

  const analyzeLogs = async () => {
    if (!prompt.trim()) return;

    setLoading(true);
    setAiResult(["Analyzing system..."]);

    try {
      const res = await fetch("http://localhost:4000/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          logs: formatLogsForAI(logs),
          prompt,
        }),
      });

      const data = await res.json();

      if (data.error) {
        setAiResult([`❌ ${data.error}`]);
      } else {
        setAiResult(formatAIResponse(data.result));
      }
    } catch (err) {
      setAiResult(["❌ AI failed"]);
    }

    setLoading(false);
  };

  // 🎨 Smart styling
  const getLineClass = (line) => {
    const lower = line.toLowerCase();

    if (lower.includes("high")) return "ai-line critical";
    if (lower.includes("medium")) return "ai-line warn";
    if (lower.includes("low")) return "ai-line info";
    if (lower.includes("error")) return "ai-line error";

    return "ai-line";
  };

  return (
    <div>
      <Dashboard />

     </div>
  );
}

export default App;