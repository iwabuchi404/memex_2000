// content/ の記事ファイルを読み込み、閲覧機が使う DOCS / PAPER 形式に変換する
import fs from 'node:fs'
import path from 'node:path'

export const ROOT = path.resolve(import.meta.dirname, '..', '..')
export const CONTENT_DIR = path.join(ROOT, 'content')

// 閲覧機のリンク記法 [[表示語|id]]（js/util.js の LINK と同じ定義を保つこと）
export const LINK = /\[\[([^|\]]+)\|([a-z0-9]+)\]\]/g
export const ID_PATTERN = /^[a-z0-9]+$/
export const KINDS = ['news', 'record', 'ad', 'missing']

// frontmatter で許可するキーと型
const FIELD_TYPES = {
  kind: 'string',
  year: 'string',
  src: 'string',
  date: 'string',
  sec: 'string',
  title: 'string',
  summary: 'string',
  core: 'boolean',
  memoAnchor: 'number',
  memo: 'string',
}

/**
 * 1ファイルを解析する。構文エラーは例外ではなく errors に積んで返す
 * @returns {{ id: string, doc: object|null, errors: string[] }}
 */
export const parseFile = (file) => {
  const id = path.basename(file, '.md')
  const errors = []
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n')
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!m) return { id, doc: null, errors: ['frontmatter（--- で囲んだヘッダ）がありません'] }

  const doc = {}
  m[1].split('\n').forEach((line, i) => {
    if (!line.trim() || line.trimStart().startsWith('#')) return
    const sep = line.indexOf(':')
    if (sep < 0) { errors.push(`frontmatter ${i + 1}行目: "key: value" の形式ではありません`); return }
    const key = line.slice(0, sep).trim()
    const raw = line.slice(sep + 1).trim()
    const type = FIELD_TYPES[key]
    if (!type) { errors.push(`frontmatter: 未知のキー "${key}"`); return }
    if (key in doc) { errors.push(`frontmatter: "${key}" が重複しています`); return }
    if (type === 'number') {
      if (!/^\d+$/.test(raw)) { errors.push(`${key}: 0以上の整数を指定してください（"${raw}"）`); return }
      doc[key] = Number(raw)
    } else if (type === 'boolean') {
      if (raw !== 'true' && raw !== 'false') { errors.push(`${key}: true / false を指定してください`); return }
      if (raw === 'true') doc[key] = true
    } else {
      doc[key] = raw
    }
  })

  // 段落は空行区切り、段落内の単独改行は <br> に変換
  // String#trim は全角スペースも削るため、半角スペースとタブだけを除去する
  const trimAscii = s => s.replace(/^[ \t\n]+|[ \t\n]+$/g, '')
  // <!-- --> は制作メモ（明かす事実・疑問など）として扱い、出力から除去する
  const bodyText = m[2].replace(/<!--[\s\S]*?-->/g, '')
  if (bodyText.includes('<!--')) errors.push('閉じていない <!-- コメントがあります')
  doc.body = trimAscii(bodyText)
    .split(/\n[ \t]*\n/)
    .map(p => trimAscii(p).split('\n').map(trimAscii).join('<br>'))
    .filter(Boolean)

  return { id, doc, errors }
}

/**
 * content/ 全体を読み込む
 * @returns {{ docs: Record<string, object>, reel: string[], errors: {id: string, msg: string}[] }}
 */
export const loadContent = () => {
  const errors = []
  const docs = {}
  const files = fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.md')).sort()
  for (const f of files) {
    const { id, doc, errors: errs } = parseFile(path.join(CONTENT_DIR, f))
    errs.forEach(msg => errors.push({ id, msg }))
    if (!ID_PATTERN.test(id)) errors.push({ id, msg: 'ファイル名（ID）は半角英小文字と数字のみにしてください' })
    if (doc) docs[id] = doc
  }

  let reel = []
  try {
    reel = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, 'reel.json'), 'utf8'))
    if (!Array.isArray(reel)) throw new Error('配列ではありません')
  } catch (e) {
    errors.push({ id: 'reel.json', msg: `読み込めません: ${e.message}` })
  }
  return { docs, reel, errors }
}
