# 作業計画

締切：2026-12-08（ロリポップ！デプロイナウコンテスト）

## 全体の進め方（2026-11-27 合意）

1. リファクタ：CSS/JS 分離、記事の content 化、build/check スクリプト（挙動は変えない）
2. プロンプト一式：world-bible / style-guide / article / review
3. 記事追加：`nx` リンクの拡充（a4 琉球 / a6 ベルリン / a5 ガス）、e2 の扱い
4. UIブラッシュアップ：起動演出、自分のメモ追記（localStorage）、OGP画像

TS / Vite 化は締切までは行わない（データ検証スクリプトで代替）。

---

## Step 1：リファクタ

### 方針
- ビルドツールなし。ブラウザ標準の ES Modules で JS を分割する
  - ES Modules は `file://` では動かないため、ローカル確認は `npm run dev`（Node 製の小さな静的サーバー）
- 記事は `content/{id}.md`（frontmatter＋本文）1件1ファイル。`npm run build` で `js/data.js` を生成
- 紙面の並び順は `content/reel.json` で明示（日付順と独立して変更できるように）
- ハードコードされていた中核資料の判定（`CORE_IDS`）は frontmatter の `core: true` に移す

### タスク
- [x] css/style.css へ CSS を移動
- [x] js/ へ JS を分割（dom / util / audio / reel / dig / main）
- [x] content/ へ記事を移行（一回限りの変換スクリプト）
- [x] scripts/build.mjs（content → js/data.js）
- [x] scripts/check.mjs（スキーマ・リンク整合・未収録一覧・孤立記事）
- [x] scripts/serve.mjs（ローカル静的サーバー）
- [x] 検証：生成データが旧 data.js と完全一致すること
- [x] 検証：ブラウザで動作確認
- [x] README 更新

### 作業記録
- 2026-11-27 完了
  - 元コードは行範囲で切り出し、import/export の付与のみ（ロジックは無変更）。既存コードはセミコロンありのまま
  - 変更点：`CORE_IDS` を frontmatter `core: true` へ、ミュート処理を audio.js の `toggleMute()` へ、リサイズ時の再配置を dig.js の `relayoutOpenDigs()` へ、点灯時のピント初期化を reel.js の `lampOn()` へ
  - データ検証：生成 `js/data.js` と旧 `data.js` を deepEqual で比較し一致（`core` を除く）
  - ブラウザ検証：起動・巻送り/巻戻し・矢印キー・手動ピント/AF・digui（入れ子・core）・メモ・パンくず・リサイズ・全閉じ・紙面リンクでのコマ移動、コンソールエラーなし
  - 切り出し時に巻送り/巻戻しボタンのイベント登録2行が漏れていたのを検証で発見・修正
  - 未確認：リールトラックの長押しモーター送り、タッチスワイプ（コード無変更のため、実機で要確認）
  - 既知の問題：上部の「Z軸版」「現行版」リンク（`../` `../orig/`）はこのリポジトリに存在しない別版を指している

---

## Step 2：プロンプト一式

### 方針
- 実行時生成はせず、制作時に Claude Code で生成 → 別セッションでレビュー → 人が採否 → content に収録
- world-bible は ContextMixer 00/02/03/05/07/08/09 と収録済み content から抽出。【確定】【方針】【未決定】と「終点の秘密」を区別
- 制作メモ（明かす事実・疑問・新設定）は記事ファイル内の `<!-- -->` に残す（ビルド時に除去）

### タスク
- [x] prompts/world-bible.md
- [x] prompts/style-guide.md
- [x] prompts/article.md（2案生成）
- [x] prompts/review.md（16項目チェック）
- [x] prompts/README.md（制作フロー）
- [x] content パーサーで `<!-- -->` を除去
- [x] ユーザーによる world-bible / style-guide のレビュー

### 作業記録
- 2026-11-27 作成・レビュー反映
  - プロジェクト名・機器名を「MEMEX 2000」に決定（電電公社の家庭向け端末「ミライ21」とは別機器として world-bible に整理）
  - 2000年の技術水準（ネット・携帯・PC・液晶の未普及）、省庁名・琉球のガードレール、Markdown記法・YAMLクォート禁止、見出しの区切り長、記事・メモ分量の実測値（全国紙250〜400字、メモ1〜3文・60字以内）をプロンプト一式に反映
  - `npm run check -- --list` で収録済み記事・`summary` 一覧を出力できるように追加
- 2026-11-27 レビュー指摘の反映
  - 見出しの目安を「紙面記事は1区切り14〜17字、資料は制限なし」に緩和（既存の a3 / a4 / a7 などが15字を超えるため）
  - summary の目安を30〜45字に（既存は32〜41字）
  - core 資料（e1 / e2 / e3 / x5）へのリンク禁止を article / style-guide に追加
  - 年表の「1990年代」の行を時系列順に移動
