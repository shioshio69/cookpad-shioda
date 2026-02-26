// functions/index.js
// Firebase Functions で Anthropic API をプロキシする
// APIキーをサーバーサイドに隠蔽できる

const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");

// Firebase の Secret Manager でAPIキーを管理
// 設定方法: firebase functions:secrets:set ANTHROPIC_API_KEY
const anthropicKey = defineSecret("ANTHROPIC_API_KEY");

exports.api = onRequest(
  {
    cors: true, // GitHub Pages からのリクエストを許可
    secrets: [anthropicKey],
    region: "us-central1",
    // レート制限（任意）
    maxInstances: 10,
  },
  async (req, res) => {
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed" });
    }

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey.value(),
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify(req.body),
      });

      const data = await response.json();
      return res.status(response.status).json(data);
    } catch (error) {
      console.error("Proxy error:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  }
);
