require("dotenv").config();
const express = require("express");
const path = require("path");
const { GoogleGenAI } = require("@google/genai");

// ─── Config ──────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 8080;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY || GEMINI_API_KEY === "YOUR_API_KEY_HERE") {
  console.error("❌  Set a valid GEMINI_API_KEY in your .env file.");
  process.exit(1);
}

// ─── Gemini client ───────────────────────────────────────────────────────────
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// ─── In-memory store for the latest signal ───────────────────────────────────
let latestSignal = {
  asset: null,
  price: null,
  setup: null,
  trend: null,
  action: null,      // "BUY" | "SELL" | "WAIT"
  analysis: "Waiting for the first TradingView alert…",
  timestamp: null,
};

// ─── Express app ─────────────────────────────────────────────────────────────
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ─── POST /tv-alert  –  TradingView webhook receiver ────────────────────────
app.post("/tv-alert", async (req, res) => {
  try {
    const { asset, price, setup, trend } = req.body;

    // Basic validation
    if (!asset || price == null || !setup || !trend) {
      return res.status(400).json({ error: "Missing required fields: asset, price, setup, trend" });
    }

    console.log(`\n📩  Alert received — ${asset} @ ${price} | ${setup} | Trend: ${trend}`);

    // Build the prompt
    const prompt =
      `You are a smart money concepts analyst. ` +
      `The asset is ${asset}, the current price is ${price}, ` +
      `the setup is ${setup}, and the 1-hour trend is ${trend}. ` +
      `Should I buy, sell, or wait? Give a short reason.`;

    console.log(`🧠  Sending prompt to Gemini…`);

    // Call Gemini 1.5 Flash
    const result = await ai.models.generateContent({
      model: "gemini-1.5-flash",
      contents: prompt,
    });

    const analysisText = result.text ?? "⚠️ No response received from Gemini.";

    // Determine action keyword from the response
    const upper = analysisText.toUpperCase();
    let action = "WAIT";
    if (upper.includes("BUY"))  action = "BUY";
    if (upper.includes("SELL")) action = "SELL";

    // Save to in-memory store
    latestSignal = {
      asset,
      price,
      setup,
      trend,
      action,
      analysis: analysisText,
      timestamp: new Date().toISOString(),
    };

    // Print to console
    console.log(`\n${"═".repeat(60)}`);
    console.log(`  🤖  GEMINI ANALYSIS  —  ${asset} @ ${price}`);
    console.log(`${"═".repeat(60)}`);
    console.log(analysisText);
    console.log(`${"═".repeat(60)}\n`);

    res.json({ status: "success", signal: latestSignal });
  } catch (err) {
    console.error("❌  Error processing alert:", err.message);
    res.status(500).json({ error: "Internal server error", details: err.message });
  }
});

// ─── GET /latest-signal  –  Dashboard polling endpoint ──────────────────────
app.get("/latest-signal", (_req, res) => {
  res.json(latestSignal);
});

// ─── Start ───────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🟢  TradingBot server running → http://localhost:${PORT}`);
  console.log(`    Dashboard  → http://localhost:${PORT}`);
  console.log(`    Webhook    → POST http://localhost:${PORT}/tv-alert\n`);
});
