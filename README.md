# MEMEX_2000（並行世界ニュース・仮称）

1945年に歴史が分岐した2000年頃の日本を、Memex型の光学マイクロフィルム閲覧機を通して覗き、新聞と関連資料を自由に辿るWeb作品の試作。

- 設計資料：[ContextMixer コレクション](https://context-mixer.frog404.work/app?col=col_1795684330649_kn13huaio)
- 応募候補：ロリポップ！デプロイナウコンテスト（未確定）

## 構成

| ファイル | 内容 |
|---|---|
| `index.html` | 閲覧機UI（HTML / CSS / JS を1ファイルに集約） |
| `data.js` | 紙面と資料のデータ（`window.PAPER` / `window.DOCS`） |

ビルド工程・依存パッケージはなし。Webフォントのみ Google Fonts から読み込む。

## ローカルでの起動

`index.html` をブラウザで直接開けば動く。ローカルサーバーで確認する場合は次のいずれか。

```powershell
# Node.js
npx serve .

# Python
python -m http.server 8000
```

## データの書き方（data.js）

- `window.PAPER`：めくる順（日付順）に並べた紙面IDの配列
- `window.DOCS`：IDをキーにした記事・資料
- 本文中の `[[語句|id]]` が資料へのリンク、`■` が黒塗り
- `memo` / `memoAnchor`：前の利用者のメモと、それを付ける段落の位置

```js
a1: {
  kind: 'news', year: '2000', src: '全国日報', date: '2000年2月14日', sec: '地域面',
  title: '見出し',
  body: ['段落1', '[[北見精機|k3]]を含む段落2'],
  memoAnchor: 1,
  memo: '前の利用者のメモ'
},
```

## Git 運用

- `main` ブランチに直接コミット（個人開発のため）
- `.claude/` `.opencode/` はローカル専用設定のため管理外（`.gitignore`）
