// ローカル確認用の静的ファイルサーバー（ES Modules は file:// で動かないため）
// 使い方: npm run dev  →  http://localhost:8000
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib/content.mjs'

const PORT = Number(process.env.PORT) || 8000
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
}

http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  let file = path.join(ROOT, urlPath)
  // ディレクトリトラバーサル対策：ルート外は拒否
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not Found'); return }
    // 開発中は常に最新を読ませる
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
    res.end(data)
  })
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`))
