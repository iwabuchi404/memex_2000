// 公開用 dist/ を作る（content / prompts / docs などの制作資料は公開しない）
// 使い方: npm run dist
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { ROOT } from './lib/content.mjs'

const DIST = path.join(ROOT, 'dist')
const STATIC_ENTRIES = ['index.html', 'img']
const ASSET_ENTRIES = ['css', 'js', 'audio']

const listFiles = (dir) => {
  const out = []
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name)
    if (fs.statSync(file).isDirectory()) out.push(...listFiles(file))
    else out.push(file)
  }
  return out
}

const assetVersion = () => {
  const hash = crypto.createHash('sha256')
  for (const entry of ASSET_ENTRIES) {
    const base = path.join(ROOT, entry)
    for (const file of listFiles(base)) {
      hash.update(path.relative(ROOT, file).replaceAll(path.sep, '/'))
      hash.update(fs.readFileSync(file))
    }
  }
  return hash.digest('hex').slice(0, 10)
}

fs.rmSync(DIST, { recursive: true, force: true })
fs.mkdirSync(DIST, { recursive: true })

for (const entry of STATIC_ENTRIES) {
  fs.cpSync(path.join(ROOT, entry), path.join(DIST, entry), { recursive: true })
}

// css / js / audio はハッシュ付き assets/<version>/ だけに置く（index.html の参照もそちらに書き換える。
// 直下に二重コピーすると参照されない音声ファイル分だけデプロイ容量が増える）
// 音声素材の出典メモ（SOURCES.md）は制作資料なので公開しない
const version = assetVersion()
for (const entry of ASSET_ENTRIES) {
  fs.cpSync(path.join(ROOT, entry), path.join(DIST, 'assets', version, entry), {
    recursive: true,
    filter: src => !src.endsWith('SOURCES.md'),
  })
}

const indexPath = path.join(DIST, 'index.html')
const index = fs.readFileSync(indexPath, 'utf8')
  .replace('href="css/style.css"', `href="assets/${version}/css/style.css"`)
  .replace('src="js/main.js"', `src="assets/${version}/js/main.js"`)
fs.writeFileSync(indexPath, index)

console.log(`✔ dist/ を生成しました（${[...STATIC_ENTRIES, ...ASSET_ENTRIES].join(', ')} / assets ${version}）`)
