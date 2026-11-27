/* 利用者記録（自分のメモ）：本文を選んで書く注釈と、前の利用者のメモへの追記を localStorage に保存する */

const KEY = 'memex2000_notes'
export const NOTE_MAX = 400
export const QUOTE_MAX = 120

// 保存形式：{ v: 2, para: { '資料ID:段落番号': [{ id, quote, text, at }] }, append: { 資料ID: { text, at } } }
const empty = () => ({ v: 2, para: {}, append: {} })
const load = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (raw?.v === 2 && raw.para && raw.append) return raw
    // v1（1段落1件・引用なし）からの移行
    if (raw?.v === 1 && raw.para && raw.append) {
      const para = {}
      for (const [k, n] of Object.entries(raw.para)) para[k] = [{ id: `n${n.at}`, quote: '', text: n.text, at: n.at }]
      return { v: 2, para, append: raw.append }
    }
  } catch { /* 壊れたデータは捨てて作り直す */ }
  return empty()
}

let data = load()

const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(data)) }
  catch { /* 容量超過・プライベートモードでは保存しない（表示はセッション中のみ有効） */ }
}

const clean = (text, max) => (text || '').trim().slice(0, max)
const paraKey = (docId, pidx) => `${docId}:${pidx}`

// 段落の注釈一覧（古い順）
export const getNotes = (docId, pidx) => data.para[paraKey(docId, pidx)] || []
export const getNote = (docId, pidx, id) => getNotes(docId, pidx).find(n => n.id === id) || null

// 新しい注釈を追加して id を返す（本文が空なら追加しない）
export const addNote = (docId, pidx, quote, text) => {
  const t = clean(text, NOTE_MAX)
  if (!t) return null
  const key = paraKey(docId, pidx)
  const id = `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  data.para[key] = [...(data.para[key] || []), { id, quote: clean(quote, QUOTE_MAX), text: t, at: Date.now() }]
  save()
  return id
}

// 既存の注釈を書き換える（空文字なら削除）
export const updateNote = (docId, pidx, id, text) => {
  const key = paraKey(docId, pidx)
  const t = clean(text, NOTE_MAX)
  const list = (data.para[key] || [])
    .map(n => n.id === id ? { ...n, text: t, at: Date.now() } : n)
    .filter(n => n.text)
  if (list.length) data.para[key] = list
  else delete data.para[key]
  save()
}

export const getAppend = docId => data.append[docId]?.text || ''
export const setAppend = (docId, text) => {
  const t = clean(text, NOTE_MAX)
  if (t) data.append[docId] = { text: t, at: Date.now() }
  else delete data.append[docId]
  save()
}

export const clearNotes = () => {
  data = empty()
  try { localStorage.removeItem(KEY) } catch { /* 何もしない */ }
}
