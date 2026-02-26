import { useState, useRef, useEffect, useCallback } from "react";

// ===== Config =====
// 本番環境: Firebase Functions のURL（デプロイ後に設定）
// ローカル/簡易版: null にするとAPIキー入力モードになる
const PROXY_URL =  "https://us-central1-cookpad-shioda.cloudfunctions.net/api"; // 例: "https://us-central1-your-project.cloudfunctions.net/api"

// ===== API abstraction =====
const callClaude = async (apiKey, { system, messages, tools, max_tokens = 1000 }) => {
  const headers = { "Content-Type": "application/json" };
  let url = "https://api.anthropic.com/v1/messages";
  const body = {
    model: "claude-sonnet-4-20250514",
    max_tokens,
    messages,
  };
  if (system) body.system = system;
  if (tools) body.tools = tools;

  if (PROXY_URL) {
    // Firebase Functions 経由
    url = PROXY_URL;
  } else {
    // 直接APIコール（APIキー入力モード）
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    headers["anthropic-dangerous-direct-browser-access"] = "true";
  }

  const resp = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`API Error ${resp.status}: ${err}`);
  }
  return resp.json();
};

const extractText = (data) => {
  return (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
};

const extractJson = (text, type = "array") => {
  const pattern = type === "array" ? /\[[\s\S]*\]/ : /\{[\s\S]*\}/;
  const match = text.match(pattern);
  if (match) return JSON.parse(match[0].replace(/```json|```/g, "").trim());
  return null;
};

// ===== Helpers =====
const getCurrentMonth = () => new Date().getMonth() + 1;
const getCurrentSeason = () => {
  const m = getCurrentMonth();
  if (m >= 3 && m <= 5) return "春";
  if (m >= 6 && m <= 8) return "夏";
  if (m >= 9 && m <= 11) return "秋";
  return "冬";
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
};

// ===== Fetch dish image via AI web search =====
const fetchDishImage = async (apiKey, dishName) => {
  try {
    const data = await callClaude(apiKey, {
      system: `あなたは料理画像を探すアシスタントです。Web検索を使って、指定された料理の美味しそうな写真のURLを1つ見つけてください。
必ず以下のJSON形式のみで回答してください（前後に余分なテキストやバッククォートは不要）:
{"image_url": "画像のURL", "source": "出典サイト名"}
画像が見つからない場合は:
{"image_url": null, "source": null}`,
      messages: [{ role: "user", content: `「${dishName}」の完成写真を探してください。家庭料理として美味しそうに見える写真が理想です。` }],
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      max_tokens: 500,
    });
    const parsed = extractJson(extractText(data), "object");
    return parsed?.image_url || null;
  } catch {
    return null;
  }
};

// ===== Sub Components =====
const IngredientTag = ({ name, onRemove }) => (
  <span
    style={{
      display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 14px",
      background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)",
      borderRadius: 20, fontSize: 14, color: "#e8e0d8", backdropFilter: "blur(4px)",
    }}
  >
    {name}
    <span onClick={onRemove} style={{ cursor: "pointer", opacity: 0.5, fontSize: 12, marginLeft: 2 }}>✕</span>
  </span>
);

const DishImage = ({ dishName, imageUrl, loading: imgLoading }) => {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const colors = { bg: "rgba(255,255,255,0.03)", text: "rgba(255,255,255,0.2)" };

  // Emoji fallback based on dish name
  const getEmoji = (name) => {
    if (/カレー/.test(name)) return "🍛";
    if (/パスタ|スパゲ/.test(name)) return "🍝";
    if (/丼|ご飯|チャーハン/.test(name)) return "🍚";
    if (/スープ|汁|鍋/.test(name)) return "🍲";
    if (/サラダ/.test(name)) return "🥗";
    if (/炒め|焼/.test(name)) return "🍳";
    if (/煮/.test(name)) return "🫕";
    if (/揚げ|フライ|天ぷら/.test(name)) return "🍤";
    if (/魚|鮭|サバ/.test(name)) return "🐟";
    if (/肉/.test(name)) return "🥩";
    return "🍽";
  };

  if (imgLoading) {
    return (
      <div style={{
        width: "100%", height: 180, borderRadius: "12px 12px 0 0",
        background: "rgba(255,255,255,0.03)", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", gap: 8,
      }}>
        <div style={{
          width: 28, height: 28, border: "2px solid rgba(255,255,255,0.1)",
          borderTopColor: "#e8a87c", borderRadius: "50%", animation: "spin 0.8s linear infinite",
        }} />
        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>完成イメージを検索中...</span>
      </div>
    );
  }

  if (!imageUrl || errored) {
    return (
      <div style={{
        width: "100%", height: 140, borderRadius: "12px 12px 0 0",
        background: "linear-gradient(135deg, rgba(232,168,124,0.08), rgba(207,159,255,0.08))",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <span style={{ fontSize: 56 }}>{getEmoji(dishName)}</span>
      </div>
    );
  }

  return (
    <div style={{
      width: "100%", height: 180, borderRadius: "12px 12px 0 0",
      overflow: "hidden", position: "relative", background: colors.bg,
    }}>
      {!loaded && (
        <div style={{
          position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <div style={{
            width: 24, height: 24, border: "2px solid rgba(255,255,255,0.1)",
            borderTopColor: "#e8a87c", borderRadius: "50%", animation: "spin 0.8s linear infinite",
          }} />
        </div>
      )}
      <img
        src={imageUrl}
        alt={dishName}
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        style={{
          width: "100%", height: "100%", objectFit: "cover",
          opacity: loaded ? 1 : 0, transition: "opacity 0.5s ease",
        }}
      />
      {loaded && (
        <div style={{
          position: "absolute", bottom: 0, left: 0, right: 0, height: 60,
          background: "linear-gradient(transparent, rgba(26,26,46,0.9))",
        }} />
      )}
    </div>
  );
};

const RecipeCard = ({ recipe, index, imageUrl, imageLoading }) => {
  const [open, setOpen] = useState(false);
  const colors = ["#e8a87c", "#85dcb0", "#cf9fff"];
  const accent = colors[index % 3];

  return (
    <div
      style={{
        background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)",
        borderRadius: 16, overflow: "hidden",
        animation: `fadeSlideUp 0.5s ease ${index * 0.15}s both`,
      }}
    >
      {/* Dish Image */}
      <DishImage dishName={recipe.name} imageUrl={imageUrl} loading={imageLoading} />

      <div
        onClick={() => setOpen(!open)}
        style={{ padding: "16px 24px 20px", cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}
      >
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <span
              style={{
                width: 28, height: 28, borderRadius: "50%", background: accent,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 13, fontWeight: 700, color: "#1a1a2e",
              }}
            >
              {index + 1}
            </span>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "#f0e8e0", fontFamily: "'Noto Serif JP', serif" }}>
              {recipe.name}
            </h3>
          </div>
          <div style={{ display: "flex", gap: 16, fontSize: 13, color: "rgba(255,255,255,0.5)", marginLeft: 38, flexWrap: "wrap" }}>
            <span>⏱ {recipe.time}</span>
            <span>💰 {recipe.cost}</span>
            {recipe.servings && <span>🍽 {recipe.servings}</span>}
            <span style={{ padding: "1px 8px", background: `${accent}22`, color: accent, borderRadius: 8, fontSize: 11 }}>
              {recipe.difficulty}
            </span>
          </div>
        </div>
        <span style={{
          color: "rgba(255,255,255,0.4)", transform: open ? "rotate(180deg)" : "rotate(0)",
          transition: "transform 0.3s", fontSize: 18,
        }}>▾</span>
      </div>
      {open && (
        <div style={{ padding: "0 24px 20px 24px", borderTop: "1px solid rgba(255,255,255,0.06)", animation: "fadeIn 0.3s ease" }}>
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 12, color: accent, fontWeight: 600, marginBottom: 8, letterSpacing: 1 }}>材料</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
              {recipe.ingredients.map((ing, i) => (
                <span key={i} style={{ padding: "4px 10px", background: "rgba(255,255,255,0.06)", borderRadius: 12, fontSize: 13, color: "#d0c8c0" }}>{ing}</span>
              ))}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: accent, fontWeight: 600, marginBottom: 8, letterSpacing: 1 }}>作り方</div>
            <ol style={{ margin: 0, paddingLeft: 18, color: "#c0b8b0", fontSize: 14, lineHeight: 1.8 }}>
              {recipe.steps.map((step, i) => (
                <li key={i} style={{ marginBottom: 4 }}>{step}</li>
              ))}
            </ol>
          </div>
          {recipe.storage && (
            <div style={{
              marginTop: 14, padding: "10px 14px",
              background: "rgba(207,159,255,0.06)", border: "1px solid rgba(207,159,255,0.15)",
              borderRadius: 10, fontSize: 13, color: "#c0b0d8",
              display: "flex", alignItems: "center", gap: 8,
            }}>
              <span style={{ fontSize: 16 }}>📦</span>
              <div>
                <div style={{ fontSize: 11, color: "#cf9fff", fontWeight: 600, marginBottom: 2 }}>保存方法</div>
                {recipe.storage}
              </div>
            </div>
          )}
          {recipe.tip && (
            <div style={{ marginTop: 14, padding: "10px 14px", background: `${accent}0a`, border: `1px solid ${accent}22`, borderRadius: 10, fontSize: 13, color: "#b0a8a0" }}>
              💡 {recipe.tip}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const BudgetItem = ({ item, selected, onToggle }) => (
  <div
    onClick={onToggle}
    style={{
      padding: "10px 14px",
      background: selected ? "rgba(133,220,176,0.12)" : "rgba(255,255,255,0.04)",
      border: selected ? "1px solid rgba(133,220,176,0.4)" : "1px solid rgba(255,255,255,0.08)",
      borderRadius: 12, cursor: "pointer", transition: "all 0.2s",
      display: "flex", justifyContent: "space-between", alignItems: "center",
    }}
  >
    <div>
      <span style={{ fontSize: 14, color: "#e8e0d8" }}>{item.name}</span>
      {item.reason && (
        <span style={{ marginLeft: 6, fontSize: 10, padding: "1px 6px", background: "rgba(232,168,124,0.2)", color: "#e8a87c", borderRadius: 6 }}>
          {item.reason}
        </span>
      )}
    </div>
    <span style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>{item.price}</span>
  </div>
);

const Loader = ({ message }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "48px 0", gap: 20 }}>
    <div style={{
      width: 48, height: 48, border: "3px solid rgba(255,255,255,0.1)",
      borderTopColor: "#e8a87c", borderRadius: "50%", animation: "spin 0.8s linear infinite",
    }} />
    <p style={{ color: "rgba(255,255,255,0.5)", fontSize: 14, margin: 0 }}>{message || "AIがレシピを考え中..."}</p>
  </div>
);

// ===== Main App =====
export default function RecipeFinder() {
  const [apiKey, setApiKey] = useState(() => {
    // APIキーをsessionStorageから復元（タブ閉じたら消える）
    if (PROXY_URL) return "proxy";
    try { return sessionStorage.getItem("recipe_api_key") || ""; } catch { return ""; }
  });
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [mode, setMode] = useState(null);
  const [ingredients, setIngredients] = useState([]);
  const [inputText, setInputText] = useState("");
  const [imagePreview, setImagePreview] = useState(null);
  const [imageAnalyzing, setImageAnalyzing] = useState(false);
  const [shoppingItems, setShoppingItems] = useState([]);
  const [budgetItems, setBudgetItems] = useState([]);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetLoaded, setBudgetLoaded] = useState(false);
  const [recipes, setRecipes] = useState(null);
  const [recipeImages, setRecipeImages] = useState({});
  const [imagesLoading, setImagesLoading] = useState({});
  const [servingMode, setServingMode] = useState("single"); // "single" | "mealprep"
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const addIngredient = () => {
    if (!inputText.trim()) return;
    const items = inputText.split(/[,、，\s]+/).map((s) => s.trim()).filter((s) => s && !ingredients.includes(s));
    setIngredients([...ingredients, ...items]);
    setInputText("");
  };

  const removeIngredient = (name) => setIngredients(ingredients.filter((i) => i !== name));

  const handleImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const base64Full = ev.target.result;
      setImagePreview(base64Full);
      setImageAnalyzing(true);
      setError(null);
      try {
        const base64Data = base64Full.split(",")[1];
        const mediaType = file.type || "image/jpeg";
        const data = await callClaude(apiKey, {
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: mediaType, data: base64Data } },
              { type: "text", text: "この冷蔵庫の写真に写っている食材をすべて日本語で列挙してください。食材名のみをカンマ区切りで出力してください。例: キャベツ,にんじん,卵,豚肉" },
            ],
          }],
        });
        const text = data.content?.[0]?.text || "";
        const parsed = text.split(/[,、，\n]+/).map((s) => s.trim()).filter((s) => s.length > 0 && s.length < 20);
        if (parsed.length > 0) {
          setIngredients((prev) => [...prev, ...parsed.filter((p) => !prev.includes(p))]);
        }
      } catch (err) {
        setError("画像の解析に失敗しました。テキストで入力してください。");
      }
      setImageAnalyzing(false);
    };
    reader.readAsDataURL(file);
  };

  const toggleShoppingItem = (name) =>
    setShoppingItems((prev) => prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]);

  // ===== Fetch budget items via AI + web search =====
  const fetchBudgetItems = async () => {
    setBudgetLoading(true);
    setError(null);
    try {
      const data = await callClaude(apiKey, {
        system: `あなたはスーパーの食材価格に詳しいアシスタントです。
Web検索を使って、現在日本のスーパーでお得に買える食材を調べてください。
旬の野菜、特売になりやすいもの、コスパの良い食材を中心に選んでください。

必ず以下のJSON形式のみで回答してください（前後に余分なテキストやバッククォートは不要）:
[
  { "name": "食材名", "price": "相場価格（例: 約150円/1玉）", "reason": "お得な理由（2-4文字、例: 旬, 特売, 安定安）" }
]
8〜10品を選んでください。`,
        messages: [{ role: "user", content: `今日は${today()}です。現在の季節は${getCurrentSeason()}です。今スーパーでお得に買える食材を教えてください。野菜、肉、魚、その他をバランスよく含めてください。` }],
        tools: [{ type: "web_search_20250305", name: "web_search" }],
      });
      const parsed = extractJson(extractText(data), "array");
      if (parsed) {
        setBudgetItems(parsed);
        setBudgetLoaded(true);
      } else {
        throw new Error("No JSON found");
      }
    } catch (err) {
      console.error("Budget fetch error:", err);
      setBudgetItems([
        { name: "もやし", price: "約30円/1袋", reason: "安定安" },
        { name: "キャベツ", price: "約150円/1玉", reason: "旬" },
        { name: "にんじん", price: "約80円/3本", reason: "安定安" },
        { name: "玉ねぎ", price: "約200円/3個", reason: "安定安" },
        { name: "鶏むね肉", price: "約70円/100g", reason: "コスパ◎" },
        { name: "豆腐", price: "約40円/1丁", reason: "安定安" },
        { name: "卵", price: "約250円/10個", reason: "万能" },
        { name: "豚こま切れ", price: "約120円/100g", reason: "コスパ◎" },
      ]);
      setBudgetLoaded(true);
      setError("最新相場の取得に失敗したため、一般的なお得食材を表示しています");
    }
    setBudgetLoading(false);
  };

  useEffect(() => {
    if (mode === "shopping" && !budgetLoaded && !budgetLoading) fetchBudgetItems();
  }, [mode]);

  // ===== Fetch images for recipes (parallel, after recipes are set) =====
  const fetchRecipeImages = async (recipeList) => {
    const loadingState = {};
    recipeList.forEach((_, i) => { loadingState[i] = true; });
    setImagesLoading(loadingState);

    // Fetch all images in parallel
    const promises = recipeList.map(async (recipe, i) => {
      const url = await fetchDishImage(apiKey, recipe.name);
      setRecipeImages((prev) => ({ ...prev, [i]: url }));
      setImagesLoading((prev) => ({ ...prev, [i]: false }));
    });
    await Promise.all(promises);
  };

  // ===== Generate Recipes =====
  const generateRecipes = async () => {
    setLoading(true);
    setError(null);
    setRecipes(null);
    setRecipeImages({});
    setImagesLoading({});

    const allIngredients = [...ingredients, ...shoppingItems];
    const season = getCurrentSeason();
    const isMealPrep = servingMode === "mealprep";
    const servingLabel = isMealPrep ? "作り置き（約5日分）" : "今日の1食分（1〜2人前）";

    const servingInstruction = isMealPrep
      ? "作り置き向け（約5日分）のレシピにしてください。冷蔵保存で日持ちする料理を選び、保存方法と保存期間の目安も教えてください。分量は5日分（5食分程度）でお願いします。"
      : "今日の1食分（1〜2人前）のレシピにしてください。";

    const modePrompt = mode === "leftover"
      ? `以下の余り物食材だけで作れる簡単な料理を3つ提案してください。\n${servingInstruction}\n余り物: ${allIngredients.join("、")}`
      : `以下の余り物食材に加えて、買い出し食材も使って作れる簡単でお得な料理を3つ提案してください。
${servingInstruction}
余り物: ${ingredients.join("、")}
買い出し食材: ${shoppingItems.join("、")}
現在の季節は${season}、日付は${today()}です。旬の食材を活かしたコスパの良いレシピを優先してください。`;

    const systemPrompt = `あなたは家庭料理の達人です。以下の条件でレシピを提案してください:
- 簡単に作れる（${isMealPrep ? "まとめて調理で60分以内" : "30分以内"}目安）
- 材料は最小限で
- おおよそのコスト感も教えて（現在のスーパーの相場を考慮）
- 料理名は一般的な日本の家庭料理名にしてください（画像検索しやすいように）
${isMealPrep ? "- 冷蔵で3〜5日保存できるものを選んでください\n- 保存方法と日持ちの目安をtipに含めてください" : ""}

必ず以下のJSON形式のみで回答してください（前後に余分なテキストやバッククォートは不要）:
[
  {
    "name": "料理名",
    "time": "調理時間（例: 15分）",
    "cost": "概算コスト（例: 約300円）",
    "difficulty": "難易度（簡単/普通/やや手間）",
    "servings": "${isMealPrep ? "約5食分" : "1〜2人前"}",
    ${isMealPrep ? '"storage": "保存方法と日持ちの目安（例: 冷蔵で4〜5日）",' : ""}
    "ingredients": ["材料1 分量", "材料2 分量"],
    "steps": ["手順1", "手順2", "手順3"],
    "tip": "ワンポイントアドバイス"
  }
]`;

    const claudeOpts = {
      system: systemPrompt,
      messages: [{ role: "user", content: modePrompt }],
    };
    if (mode === "shopping") {
      claudeOpts.tools = [{ type: "web_search_20250305", name: "web_search" }];
    }

    try {
      const data = await callClaude(apiKey, claudeOpts);
      const parsed = extractJson(extractText(data), "array");
      if (parsed) {
        setRecipes(parsed);
        setLoading(false);
        fetchRecipeImages(parsed);
      } else {
        throw new Error("No recipes JSON found");
      }
    } catch (err) {
      setError("レシピの生成に失敗しました。もう一度お試しください。");
      setLoading(false);
    }
  };

  const reset = () => {
    setMode(null);
    setIngredients([]);
    setInputText("");
    setImagePreview(null);
    setShoppingItems([]);
    setBudgetItems([]);
    setBudgetLoaded(false);
    setRecipes(null);
    setRecipeImages({});
    setImagesLoading({});
    setServingMode("single");
    setError(null);
  };

  // ===== Render =====
  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(160deg, #1a1a2e 0%, #16213e 40%, #1a1a2e 100%)",
      color: "#e8e0d8", fontFamily: "'Noto Sans JP', 'Helvetica Neue', sans-serif",
      position: "relative", overflow: "hidden",
    }}>
      <div style={{
        position: "fixed", inset: 0,
        backgroundImage: "radial-gradient(circle at 20% 80%, rgba(232,168,124,0.04) 0%, transparent 50%), radial-gradient(circle at 80% 20%, rgba(133,220,176,0.04) 0%, transparent 50%)",
        pointerEvents: "none",
      }} />

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@300;400;500;600;700&family=Noto+Serif+JP:wght@400;600;700&display=swap');
        @keyframes fadeSlideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        @keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
        @keyframes shimmer {
          0% { background-position: -200% 0; }
          100% { background-position: 200% 0; }
        }
        input::placeholder { color: rgba(255,255,255,0.3); }
        * { box-sizing: border-box; }
      `}</style>

      <div style={{ maxWidth: 520, margin: "0 auto", padding: "40px 20px 60px", position: "relative", zIndex: 1 }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{ fontSize: 42, marginBottom: 8, animation: "float 3s ease-in-out infinite" }}>🍳</div>
          <h1 style={{
            fontSize: 28, fontWeight: 700, margin: "0 0 6px", fontFamily: "'Noto Serif JP', serif",
            background: "linear-gradient(135deg, #f0e8e0, #e8a87c)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          }}>
            今日なに作る？
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: "rgba(255,255,255,0.4)", letterSpacing: 2 }}>AI レシピ提案</p>
        </div>

        {/* API Key Input (only when no proxy configured) */}
        {!PROXY_URL && !apiKey && (
          <div style={{ animation: "fadeSlideUp 0.5s ease" }}>
            <div style={{
              padding: "24px", background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(255,255,255,0.1)", borderRadius: 16,
            }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, color: "#e8a87c" }}>🔑 APIキーを入力</div>
              <p style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", margin: "0 0 16px", lineHeight: 1.6 }}>
                Anthropic APIキーを入力してください。キーはこのタブを閉じると自動で消えます（サーバーには送信されません）。
              </p>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && apiKeyInput.startsWith("sk-")) {
                      setApiKey(apiKeyInput);
                      try { sessionStorage.setItem("recipe_api_key", apiKeyInput); } catch {}
                    }
                  }}
                  placeholder="sk-ant-..."
                  style={{
                    flex: 1, padding: "12px 16px", background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
                    color: "#e8e0d8", fontSize: 14, outline: "none", fontFamily: "monospace",
                  }}
                />
                <button
                  onClick={() => {
                    if (apiKeyInput.startsWith("sk-")) {
                      setApiKey(apiKeyInput);
                      try { sessionStorage.setItem("recipe_api_key", apiKeyInput); } catch {}
                    }
                  }}
                  disabled={!apiKeyInput.startsWith("sk-")}
                  style={{
                    padding: "12px 20px", background: apiKeyInput.startsWith("sk-") ? "rgba(133,220,176,0.2)" : "rgba(255,255,255,0.05)",
                    border: apiKeyInput.startsWith("sk-") ? "1px solid rgba(133,220,176,0.3)" : "1px solid rgba(255,255,255,0.08)",
                    borderRadius: 12, color: apiKeyInput.startsWith("sk-") ? "#85dcb0" : "rgba(255,255,255,0.2)",
                    fontSize: 14, fontWeight: 600, cursor: apiKeyInput.startsWith("sk-") ? "pointer" : "not-allowed",
                  }}
                >
                  設定
                </button>
              </div>
              <p style={{ fontSize: 11, color: "rgba(255,255,255,0.25)", margin: "12px 0 0", lineHeight: 1.5 }}>
                💡 APIキーは <a href="https://console.anthropic.com/" target="_blank" rel="noopener" style={{ color: "#e8a87c" }}>console.anthropic.com</a> で取得できます
              </p>
            </div>
          </div>
        )}

        {/* Mode Select */}
        {(PROXY_URL || apiKey) && !mode && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, animation: "fadeSlideUp 0.5s ease" }}>
            {[
              { key: "leftover", emoji: "🥕", title: "余り物で作る", desc: "冷蔵庫にあるものだけで" },
              { key: "shopping", emoji: "🛒", title: "余り物＋買い出し", desc: "お得な食材もAIが検索して提案" },
            ].map((m) => (
              <div
                key={m.key} onClick={() => setMode(m.key)}
                style={{
                  padding: "22px 24px", background: "rgba(255,255,255,0.04)",
                  border: "1px solid rgba(255,255,255,0.1)", borderRadius: 16,
                  cursor: "pointer", display: "flex", alignItems: "center", gap: 16, transition: "all 0.25s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.borderColor = "rgba(232,168,124,0.3)"; e.currentTarget.style.transform = "translateX(4px)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)"; e.currentTarget.style.transform = "translateX(0)"; }}
              >
                <span style={{ fontSize: 32 }}>{m.emoji}</span>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>{m.title}</div>
                  <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>{m.desc}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Input Section */}
        {mode && !recipes && !loading && (
          <div style={{ animation: "fadeSlideUp 0.4s ease" }}>
            <button onClick={reset} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", fontSize: 13, cursor: "pointer", padding: "4px 0", marginBottom: 20 }}>
              ← モード選択に戻る
            </button>

            <h2 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 6px", fontFamily: "'Noto Serif JP', serif" }}>
              {mode === "leftover" ? "🥕 余り物を入力" : "🛒 余り物＋買い出し"}
            </h2>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", margin: "0 0 20px" }}>テキストか写真で食材を追加</p>

            {/* Text input */}
            <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
              <input
                type="text" value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addIngredient()}
                placeholder="例: キャベツ、にんじん、卵"
                style={{
                  flex: 1, padding: "12px 16px", background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12,
                  color: "#e8e0d8", fontSize: 14, outline: "none",
                }}
              />
              <button onClick={addIngredient} style={{
                padding: "12px 18px", background: "rgba(232,168,124,0.2)",
                border: "1px solid rgba(232,168,124,0.3)", borderRadius: 12,
                color: "#e8a87c", fontSize: 14, fontWeight: 600, cursor: "pointer",
              }}>追加</button>
            </div>

            {/* Image upload */}
            <input type="file" accept="image/*" ref={fileRef} onChange={handleImage} style={{ display: "none" }} />
            <button
              onClick={() => fileRef.current?.click()} disabled={imageAnalyzing}
              style={{
                width: "100%", padding: "14px", background: "rgba(255,255,255,0.04)",
                border: "1px dashed rgba(255,255,255,0.15)", borderRadius: 12,
                color: "rgba(255,255,255,0.5)", fontSize: 13,
                cursor: imageAnalyzing ? "wait" : "pointer", marginBottom: 16, transition: "all 0.2s",
              }}
            >
              {imageAnalyzing ? "🔍 画像を解析中..." : "📷 冷蔵庫の写真をアップロード"}
            </button>

            {imagePreview && (
              <div style={{ marginBottom: 16 }}>
                <img src={imagePreview} alt="uploaded" style={{
                  width: "100%", borderRadius: 12, opacity: imageAnalyzing ? 0.5 : 1,
                  transition: "opacity 0.3s", maxHeight: 200, objectFit: "cover",
                }} />
              </div>
            )}

            {/* Ingredient tags */}
            {ingredients.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 20, padding: 16, background: "rgba(255,255,255,0.03)", borderRadius: 12 }}>
                <div style={{ width: "100%", fontSize: 11, color: "rgba(255,255,255,0.35)", marginBottom: 4, letterSpacing: 1 }}>
                  冷蔵庫の中身 ({ingredients.length}品)
                </div>
                {ingredients.map((ing) => (
                  <IngredientTag key={ing} name={ing} onRemove={() => removeIngredient(ing)} />
                ))}
              </div>
            )}

            {/* Shopping mode budget items */}
            {mode === "shopping" && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#85dcb0" }}>🏷 今お得な食材</div>
                  {budgetLoaded && (
                    <button onClick={() => { setBudgetLoaded(false); setBudgetItems([]); setShoppingItems([]); fetchBudgetItems(); }}
                      style={{ background: "none", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, color: "rgba(255,255,255,0.4)", fontSize: 11, padding: "3px 10px", cursor: "pointer" }}>
                      🔄 再検索
                    </button>
                  )}
                </div>
                <p style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", margin: "0 0 12px" }}>
                  {budgetLoading ? "AIがWebで最新の相場を検索しています..." : "AIがWebから取得した最新相場 — タップで追加"}
                </p>
                {budgetLoading ? (
                  <div style={{ padding: "28px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, background: "rgba(255,255,255,0.02)", borderRadius: 12 }}>
                    <div style={{ width: 32, height: 32, border: "2px solid rgba(255,255,255,0.1)", borderTopColor: "#85dcb0", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>🌐 最新の食材相場を検索中...</div>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    {budgetItems.map((item) => (
                      <BudgetItem key={item.name} item={item} selected={shoppingItems.includes(item.name)} onToggle={() => toggleShoppingItem(item.name)} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Error */}
            {error && (
              <div style={{ padding: "12px 16px", background: "rgba(255,100,100,0.1)", border: "1px solid rgba(255,100,100,0.2)", borderRadius: 12, fontSize: 13, color: "#ff9090", marginBottom: 16 }}>
                {error}
              </div>
            )}

            {/* Serving Mode Selector */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, color: "#cf9fff" }}>
                🍱 分量モード
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {[
                  { key: "single", emoji: "🍽", title: "1食分", desc: "今日のごはん" },
                  { key: "mealprep", emoji: "📦", title: "作り置き", desc: "約5日分まとめて" },
                ].map((s) => (
                  <div
                    key={s.key}
                    onClick={() => setServingMode(s.key)}
                    style={{
                      padding: "14px 16px",
                      background: servingMode === s.key ? "rgba(207,159,255,0.12)" : "rgba(255,255,255,0.04)",
                      border: servingMode === s.key ? "1px solid rgba(207,159,255,0.4)" : "1px solid rgba(255,255,255,0.08)",
                      borderRadius: 12, cursor: "pointer", transition: "all 0.2s",
                      textAlign: "center",
                    }}
                  >
                    <div style={{ fontSize: 24, marginBottom: 4 }}>{s.emoji}</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: servingMode === s.key ? "#cf9fff" : "#e8e0d8" }}>{s.title}</div>
                    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginTop: 2 }}>{s.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Generate button */}
            <button
              onClick={generateRecipes}
              disabled={ingredients.length === 0 && shoppingItems.length === 0}
              style={{
                width: "100%", padding: "16px",
                background: (ingredients.length === 0 && shoppingItems.length === 0) ? "rgba(255,255,255,0.05)" : "linear-gradient(135deg, #e8a87c, #cf9fff)",
                border: "none", borderRadius: 14,
                color: (ingredients.length === 0 && shoppingItems.length === 0) ? "rgba(255,255,255,0.2)" : "#1a1a2e",
                fontSize: 16, fontWeight: 700,
                cursor: (ingredients.length === 0 && shoppingItems.length === 0) ? "not-allowed" : "pointer",
                transition: "all 0.3s", fontFamily: "'Noto Sans JP', sans-serif",
              }}
            >
              🍳 レシピを提案してもらう
            </button>
          </div>
        )}

        {/* Loading */}
        {loading && <Loader message="AIがレシピを考え中..." />}

        {/* Results */}
        {recipes && (
          <div style={{ animation: "fadeSlideUp 0.5s ease" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0, fontFamily: "'Noto Serif JP', serif" }}>おすすめレシピ 🎉</h2>
                <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", marginTop: 4 }}>
                  {servingMode === "mealprep" ? "📦 作り置き（約5日分）" : "🍽 1食分"}
                </div>
              </div>
              <button onClick={reset} style={{
                background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 10, color: "rgba(255,255,255,0.5)", fontSize: 13, padding: "8px 14px", cursor: "pointer",
              }}>最初から</button>
            </div>

            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.35)", marginBottom: 16, padding: "10px 14px", background: "rgba(255,255,255,0.03)", borderRadius: 10 }}>
              使用食材: {[...ingredients, ...shoppingItems].join("、")}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {recipes.map((recipe, i) => (
                <RecipeCard
                  key={i}
                  recipe={recipe}
                  index={i}
                  imageUrl={recipeImages[i] || null}
                  imageLoading={!!imagesLoading[i]}
                />
              ))}
            </div>

            {error && (
              <div style={{ padding: "12px 16px", background: "rgba(255,100,100,0.1)", border: "1px solid rgba(255,100,100,0.2)", borderRadius: 12, fontSize: 13, color: "#ff9090", marginTop: 16 }}>
                {error}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
