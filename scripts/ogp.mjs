// tools/ogp.html をヘッドレス Chrome / Edge で撮影し、img/ogp.png（1200×630）に書き出す
// 使い方: npm run ogp（ブラウザの場所は環境変数 CHROME_PATH で上書き可）
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { ROOT } from './lib/content.mjs'

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].filter(Boolean)

const browser = CANDIDATES.find(p => fs.existsSync(p))
if (!browser) {
  console.error('✖ Chrome / Edge が見つかりません。CHROME_PATH を指定してください')
  process.exit(1)
}

const src = pathToFileURL(path.join(ROOT, 'tools', 'ogp.html')).href
const out = path.join(ROOT, 'img', 'ogp.png')
fs.mkdirSync(path.dirname(out), { recursive: true })

execFileSync(browser, [
  '--headless=new',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
  '--window-size=1200,630',
  // Webフォントの読み込みを待つ
  '--virtual-time-budget=5000',
  `--screenshot=${out}`,
  src,
], { stdio: 'inherit' })

console.log(`✔ ${path.relative(ROOT, out)} を書き出しました`)
