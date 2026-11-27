/* 閲覧の痕跡（Trail）：ピントを合わせたコマ・開いた digui・開いたメモを localStorage に残す
   達成率や残数は出さない。次回の訪問で年号タグや目盛りの印として復元するだけ */

const KEY = 'memex2000_trail'

// 保存形式：{ v: 1, read: [コマID], dug: ['元ID>先ID'], dugFrames: [コマID], memo: [資料ID] }
const load = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (raw?.v === 1) return raw
  } catch { /* 壊れたデータは捨てて作り直す */ }
  return { v: 1, read: [], dug: [], dugFrames: [], memo: [] }
}

const data = load()
const sets = {
  read: new Set(data.read),
  dug: new Set(data.dug),
  dugFrames: new Set(data.dugFrames),
  memo: new Set(data.memo),
}

// 書き込みはまとめて1回にする（連続で開閉しても localStorage を叩きすぎない）
let saveTimer = null
const save = () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        v: 1,
        read: [...sets.read],
        dug: [...sets.dug],
        dugFrames: [...sets.dugFrames],
        memo: [...sets.memo],
      }))
    } catch { /* 容量超過・プライベートモードでは保存しない（表示はセッション中のみ有効） */ }
  }, 300)
}

const add = (name, value) => {
  if (sets[name].has(value)) return false
  sets[name].add(value)
  save()
  return true
}

export const markRead = frameId => add('read', frameId)
export const markDug = (fromId, toId, frameId) => {
  add('dug', `${fromId}>${toId}`)
  return add('dugFrames', frameId)
}
export const markMemo = docId => add('memo', docId)

export const isRead = frameId => sets.read.has(frameId)
export const isDug = (fromId, toId) => sets.dug.has(`${fromId}>${toId}`)
export const isFrameDug = frameId => sets.dugFrames.has(frameId)
export const isMemoSeen = docId => sets.memo.has(docId)

export const clearTrail = () => {
  clearTimeout(saveTimer)
  Object.values(sets).forEach(set => set.clear())
  try { localStorage.removeItem(KEY) } catch { /* 何もしない */ }
}
