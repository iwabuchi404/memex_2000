// content/ から js/data.js を生成する（検証エラーがあれば生成しない）
// 使い方: npm run build
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib/content.mjs'
import { check } from './check.mjs'

const OUT = path.join(ROOT, 'js', 'data.js')

const { errors, warnings, docs, reel } = check()
if (errors.length) {
  console.error(`✖ エラー ${errors.length} 件のため生成を中止しました。npm run check で詳細を確認してください`)
  errors.forEach(e => console.error(`  ${e}`))
  process.exit(1)
}

const src = [
  '// このファイルは scripts/build.mjs による自動生成です。直接編集せず content/ を編集してください',
  `export const PAPER = ${JSON.stringify(reel)}`,
  `export const DOCS = ${JSON.stringify(docs, null, 1)}`,
  '',
].join('\n')

fs.writeFileSync(OUT, src)
console.log(`✔ js/data.js を生成しました（記事 ${Object.keys(docs).length} 件 / 紙面 ${reel.length} 件 / 警告 ${warnings.length} 件）`)
