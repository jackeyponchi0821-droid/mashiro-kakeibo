# マシロ複数AI対応版 セットアップ

## この版で変わったこと
- ブラウザからGemini/OpenAIへ直接APIキーを送る方式をやめ、サーバー中継（Cloudflare Worker）経由に変更。
- 「抽出」タブにAI接続URL・クライアントトークン・優先AIの設定欄を追加。
- Geminiを通常利用し、429/5xxのときだけOpenAIへ切り替える `auto` モードを追加。
- 会話履歴は直近8件に制限し、出力上限も小さめに設定。
- APIエラーの内容をトーストとコンソールに表示。

## 重要：まだWorkerの公開設定が必要
このZIPだけでAPIが動き始めるわけではありません。Cloudflare Workerをデプロイし、APIキーをWorkerのSecretとして登録してからアプリにURLを設定してください。

### 1. Cloudflare Workerを作成
`cloudflare-worker/worker.js` をWorkerのコードとして配置。`wrangler.toml.example` は設定例です。KV namespaceを作り、`USAGE_KV` bindingを設定します。

### 2. Secretを登録
CloudflareのWorker Settings > Variables and Secrets で以下を登録（Secret扱い）：
- `MASHIRO_CLIENT_TOKEN`：十分に長いランダム文字列。アプリ側にも同じ値を入力。
- `GEMINI_API_KEY`：AQ.キーなど、Gemini/Vertex AIで使うキー。
- `OPENAI_API_KEY`：OpenAI APIキー（GPT予備を使う場合）。

任意のVariables：
- `GEMINI_ENDPOINT`：既定値は `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash-lite:generateContent`。キーの発行方式に応じてGoogle Cloud側で案内された正式なエンドポイントを設定。
- `GEMINI_MODEL`：既定 `gemini-2.5-flash-lite`
- `OPENAI_MODEL`：既定 `gpt-5.4-mini`
- `MONTHLY_BUDGET_JPY`：既定 `800`
- `USDJPY`：概算換算レート。必要に応じて更新。
- `ALLOWED_ORIGIN`：本番ではアプリの公開URLに限定。ローカルファイルから開く場合はブラウザのOrigin制限に注意。

### 3. アプリ側の設定
「抽出」タブ > 「マシロ AI 接続設定」に以下を入力：
- Worker URL：`https://<your-worker>.<account>.workers.dev`
- 接続用トークン：Workerの `MASHIRO_CLIENT_TOKEN` と同じ値
- AIの選択：「自動」推奨

保存後、チャットでテストしてください。Workerの `/health` にアクセスすると稼働確認できます。

## 料金・予算について
Workerは入力/出力トークン数から概算額をKVに記録し、月800円に達したら新規リクエストを止めます。これは概算・ソフト上限です。KVは同時リクエスト時に完全な原子的更新を保証しないため、厳密な請求上限にはなりません。Google Cloud / Google AI / OpenAI各社の課金アラート・予算上限も必ず設定してください。

Gemini 2.5 Flash-Liteの公式表示価格は標準入力 $0.10 / 100万トークン、出力 $0.40 / 100万トークン。OpenAI GPT-5.4 miniの価格は入力 $0.75 / 100万トークン、出力 $4.50 / 100万トークン（確認時点）。料金は変更されるため、導入時に公式ページを再確認してください。

- Gemini料金：https://ai.google.dev/gemini-api/docs/pricing
- OpenAI料金：https://developers.openai.com/api/docs/pricing

## セキュリティ上の注意
- APIキーをチャット欄へ貼らないでください。過去にブラウザ保存したキーはGoogle Cloud/AI Studioでローテーション（再発行）するのが安全です。
- クライアントトークンはAPIキーより低リスクですが、ブラウザ内に保存されるため、完全な秘密ではありません。公開アプリの場合はユーザー認証・レート制限を追加してください。
- 家計情報をGemini無料枠へ送信する場合、Googleのデータ利用条件を確認してください。
- この実装の自動切り替えは429/5xxのみ。401/403/400など設定ミスや認証エラーは切り替えず、原因を表示します。
