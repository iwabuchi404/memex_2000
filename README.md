# MEMEX 2000

1945年に歴史が分岐した2000年頃の日本を、光学式マイクロフィルム閲覧機「MEMEX 2000」を通して覗き、新聞と関連資料を自由に辿るWeb作品。

- 設計資料：[ContextMixer コレクション](https://context-mixer.frog404.work/app?col=col_1795684330649_kn13huaio)
- 応募候補：ロリポップ！デプロイナウコンテスト（締切 2026-12-08）
- 作業計画と進捗：[docs/PLAN.md](docs/PLAN.md)

## 必要環境

- Node.js 20.11 以上（依存パッケージはなし。`npm install` 不要）

## ローカルでの起動

```powershell
npm run dev   # 記事をビルドして http://localhost:8000 で起動
```

JS は ES Modules のため、`index.html` を直接開く（file://）と動きません。

## コマンド

| コマンド | 内容 |
|---|---|
| `npm run dev` | build → ローカルサーバー起動 |
| `npm run build` | `content/` から `js/data.js` を生成（検証エラーがあれば中止） |
| `npm run check` | 記事データの検証と、未収録リンク（書く候補）の一覧表示（`-- --list` で収録済み一覧も表示） |
| `npm run dist` | build → 公開用 `dist/` を生成（公開するのは `index.html` / `css` / `js` / `img` のみ） |
| `npm run ogp` | `tools/ogp.html` をヘッドレス Chrome / Edge で撮影し `img/ogp.png`（1200×630）を生成。生成した画像はコミットする |

## 構成

```
index.html          閲覧機のHTML
css/style.css       スタイル
js/
  main.js           エントリポイント（起動演出・全体操作）
  reel.js           ロールフィルム（コマ構築・物理送り・光学ピント）
  dig.js            分割投影 digui・前利用者のメモ・パンくず
  audio.js          効果音（Web Audio）
  util.js           テキスト整形・段落生成
  dom.js            共有DOM参照
  data.js           ※自動生成。直接編集しない
content/            記事データ（1件1ファイル）
  reel.json         紙面の並び順
  {id}.md           記事・資料
prompts/            記事生成用の世界設定・文体ルール・プロンプト
scripts/            build / check / serve / dist / ogp
tools/ogp.html      OGP画像の撮影用ページ（公開しない）
img/                公開用画像（ogp.png）
docs/               作業計画
```

## 記事の書き方（content/{id}.md）

ファイル名が ID になる（半角英小文字と数字のみ）。

```markdown
---
kind: news
year: 2000
src: 全国日報
date: 2000年2月14日
sec: 地域面
title: 洗濯機修理、春まで待ち　北見　北方規格の軸受、供給細る
summary: 資料の1行概要（紙面以外では推奨。リンク先の概要として使う）
memoAnchor: 2
memo: 前の利用者のメモ
---
1段落目。段落は空行で区切る。

[[北見精機|k3]]のように [[表示語|id]] でリンク。■ は黒塗り。
段落内の単独改行は <br> になる。
```

| キー | 必須 | 内容 |
|---|---|---|
| `kind` | ○ | `news`（紙面・記事）/ `record`（資料）/ `ad`（広告）/ `missing`（未収録・非公開の受け皿） |
| `year` | ○ | 年号タグに表示 |
| `title` | ○ | 見出し |
| `src` `date` `sec` | | 媒体・日付・面（メタ行に表示） |
| `summary` | | 1行概要 |
| `core` | | `true` で中核資料（開くとレチクルが脈動） |
| `memo` / `memoAnchor` | | 前の利用者のメモと、チップを置く段落（0始まり。省略時は最終段落） |

- 本文中の `<!-- -->` は制作メモとしてビルド時に除去される
- 未収録の資料へのリンクは `[[語句|nx]]`、意図的な非公開は `[[語句|x5]]`
- 記事の制作手順は [prompts/README.md](prompts/README.md)
- 紙面に載せる記事は `content/reel.json` に ID を並べる（並び順＝めくる順）

## デプロイ（ロリポップ！デプロイナウ）

`npm run dist` は、制作資料（`content/` `prompts/` `docs/` など）を公開せず、公開に必要なファイルだけを `dist/` に集めます。CSS/JS は内容ハッシュ付きの `assets/<hash>/` にもコピーし、公開用 `index.html` からそちらを参照するため、再デプロイ時にブラウザの古いアセットキャッシュを避けられます。プロジェクトは静的サイト（`static`）で、ビルドコマンド `npm run dist`、出力ディレクトリ `dist` としてデプロイします。

```powershell
npm install -g lolipop   # 初回だけ。Node.js 22.12 以上が必要
lolipop login
lolipop project link 01M8E4B8K34CGXRH8BWJ4NBC1Z   # 別マシン・再clone時だけ
lolipop deploy
```

## Git 運用

- `main` ブランチに直接コミット（個人開発のため）
- `.claude/` `.opencode/` はローカル専用設定のため管理外（`.gitignore`）
