# 🍳 今日なに作る？ - AI レシピ提案アプリ

冷蔵庫の余り物からAIがレシピを提案してくれるWebアプリです。

## 🚀 デプロイ方法

### 方法A: 簡易版（APIキー入力モード）

個人利用・友人限定向け。ユーザーが自分のAPIキーを入力して使います。

```bash
# 1. リポジトリをクローン
git clone https://github.com/YOUR_USERNAME/recipe-finder.git
cd recipe-finder

# 2. 依存関係インストール
npm install

# 3. ローカルで確認
npm run dev

# 4. GitHub Pages にデプロイ
npm run deploy
```

**GitHub側の設定:**
1. リポジトリの Settings → Pages
2. Source: `Deploy from a branch`
3. Branch: `gh-pages` / `/ (root)`
4. Save

**vite.config.js の `base` を変更:**
```js
// リポジトリ名に合わせる
base: '/recipe-finder/',
// もしくは username.github.io の場合
base: '/',
```

アクセスURL: `https://YOUR_USERNAME.github.io/recipe-finder/`

---

### 方法B: 本番版（Firebase Functions でAPIキーを隠蔽）

不特定多数に公開する場合はこちら。

```bash
# 1. Firebase CLIインストール（未インストールの場合）
npm install -g firebase-tools
firebase login

# 2. プロジェクト初期化
firebase init
# → Functions を選択
# → 既存プロジェクトを選択 or 新規作成
# → JavaScript を選択
# → functions/ ディレクトリは既にあるのでそのまま

# 3. Anthropic APIキーを Secret として設定
firebase functions:secrets:set ANTHROPIC_API_KEY
# → プロンプトで sk-ant-... を入力

# 4. Functions をデプロイ
cd functions && npm install && cd ..
firebase deploy --only functions

# 5. デプロイ後に表示されるURLをメモ
# 例: https://us-central1-your-project.cloudfunctions.net/api
```

**src/App.jsx の PROXY_URL を更新:**
```js
const PROXY_URL = "https://us-central1-your-project.cloudfunctions.net/api";
```

```bash
# 6. フロントをビルド & デプロイ
npm run deploy
```

---

## 📁 プロジェクト構成

```
recipe-finder/
├── index.html          # エントリHTML
├── src/
│   ├── main.jsx        # Reactマウント
│   └── App.jsx         # メインアプリ（全機能）
├── functions/
│   ├── index.js        # Firebase Functions（APIプロキシ）
│   └── package.json
├── vite.config.js      # Vite設定（base pathに注意）
├── package.json
└── .gitignore
```

## 🔧 開発

```bash
npm install
npm run dev    # localhost:5173 で起動
```

## ⚠️ 注意事項

- **APIキー入力モード（方法A）**: キーは `sessionStorage` に保存されるため、タブを閉じると消えます。サーバーには送信されません。
- **Firebase Functions（方法B）**: APIキーは Firebase の Secret Manager で管理されるため、フロントに露出しません。
- **API料金**: Anthropic APIの利用料金がかかります。Web検索ツール使用時は追加料金が発生する場合があります。
