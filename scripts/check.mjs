// 記事データの検証：スキーマ・リンク整合・並び順・孤立記事・未収録リンク一覧
// 使い方: npm run check（収録済み一覧も出す場合: npm run check -- --list）
import { pathToFileURL } from 'node:url'
import { loadContent, LINK, KINDS } from './lib/content.mjs'

/**
 * @returns {{ errors: string[], warnings: string[], missingLinks: {from: string, word: string, to: string}[], docs: object, reel: string[] }}
 */
export const check = () => {
  const { docs, reel, errors: loadErrors } = loadContent()
  const errors = loadErrors.map(e => `${e.id}: ${e.msg}`)
  const warnings = []
  const missingLinks = []
  const linksFrom = {} // id -> リンク先IDの配列

  for (const [id, d] of Object.entries(docs)) {
    const err = msg => errors.push(`${id}: ${msg}`)
    if (!KINDS.includes(d.kind)) err(`kind は ${KINDS.join(' / ')} のいずれか（"${d.kind ?? ''}"）`)
    if (!d.title) err('title がありません')
    if (!d.year) err('year がありません')
    if (!d.body.length) err('本文がありません')
    if (d.kind !== 'missing' && !d.summary) {
      warnings.push(`${id}: summary がありません（プロンプト生成時の資料概要に使います）`)
    }

    // メモの位置
    if (d.memoAnchor !== undefined && !d.memo) warnings.push(`${id}: memoAnchor があるのに memo がありません`)
    if (d.memo && d.memoAnchor !== undefined && d.memoAnchor >= d.body.length) {
      err(`memoAnchor=${d.memoAnchor} が段落数（${d.body.length}）を超えています（0始まり）`)
    }

    // リンク
    linksFrom[id] = []
    d.body.forEach((p, pi) => {
      for (const [, word, to] of p.matchAll(LINK)) {
        linksFrom[id].push(to)
        if (!docs[to]) err(`${pi + 1}段落目のリンク「${word}」の参照先 "${to}" が存在しません`)
        // core の missing（x5 など）は意図的な非公開なので候補に含めない
        else if (docs[to].kind === 'missing' && !docs[to].core) missingLinks.push({ from: id, word, to })
      }
      // 記法の崩れ（[[語]] や [[語|ID大文字]] など）は LINK に一致せず素の文字として表示されてしまう
      const leftover = p.replace(LINK, '')
      if (leftover.includes('[[') || leftover.includes(']]')) err(`${pi + 1}段落目にリンク記法の崩れがあります（[[表示語|id]] の形式、id は英小文字と数字）`)
    })
  }

  // 紙面の並び順
  const seen = new Set()
  for (const id of reel) {
    if (seen.has(id)) errors.push(`reel.json: "${id}" が重複しています`)
    seen.add(id)
    if (!docs[id]) errors.push(`reel.json: "${id}" の記事ファイルがありません`)
    else if (docs[id].kind !== 'news') warnings.push(`reel.json: "${id}" は kind=${docs[id].kind}（紙面は通常 news）`)
  }
  if (!reel.length) errors.push('reel.json: 紙面が1件もありません')

  // 紙面から辿れない資料（孤立記事）
  const reachable = new Set()
  const stack = reel.filter(id => docs[id])
  while (stack.length) {
    const id = stack.pop()
    if (reachable.has(id)) continue
    reachable.add(id)
    ;(linksFrom[id] ?? []).forEach(to => docs[to] && stack.push(to))
  }
  for (const id of Object.keys(docs)) {
    if (!reachable.has(id)) warnings.push(`${id}: 紙面からリンクで辿れません（孤立）`)
  }

  return { errors, warnings, missingLinks, docs, reel, linksFrom }
}

// 直接実行されたときだけレポートを出す（build.mjs から import された場合は出さない）
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const showList = process.argv.includes('--list')
  const { errors, warnings, missingLinks, docs, reel, linksFrom } = check()

  console.log(`記事 ${Object.keys(docs).length} 件 / 紙面 ${reel.length} 件`)

  if (showList) {
    // 逆引き（どこからリンクされているか）を集計
    const linkedBy = {}
    for (const [from, tos] of Object.entries(linksFrom)) {
      for (const to of new Set(tos)) (linkedBy[to] ??= []).push(from)
    }

    console.log('\n■ 収録済み記事・資料一覧')
    const reelSet = new Set(reel)
    for (const id of reel) {
      const d = docs[id]
      if (!d) continue
      const sec = d.sec || d.kind
      const froms = linkedBy[id]?.length ? ` ← ${linkedBy[id].join(', ')}` : ''
      const summary = d.summary ? ` — ${d.summary}` : ''
      console.log(`  ${id.padEnd(5)} [紙面/${sec}${froms}] (${d.date || d.year}) ${d.title}${summary}`)
    }
    for (const [id, d] of Object.entries(docs)) {
      if (reelSet.has(id) || d.kind === 'missing') continue
      const coreTag = d.core ? '/core' : ''
      const froms = linkedBy[id]?.length ? ` ← ${linkedBy[id].join(', ')}` : ''
      const summary = d.summary ? ` — ${d.summary}` : ''
      console.log(`  ${id.padEnd(5)} [${d.kind}${coreTag}${froms}] (${d.year} / ${d.src || '-'}) ${d.title}${summary}`)
    }
  }

  if (missingLinks.length) {
    console.log(`\n■ 未収録リンク ${missingLinks.length} 件（資料を書く候補）`)
    missingLinks.forEach(l => console.log(`  ${l.from.padEnd(5)} 「${l.word}」 → ${l.to}`))
  }
  if (warnings.length) {
    console.log(`\n▲ 警告 ${warnings.length} 件`)
    warnings.forEach(w => console.log(`  ${w}`))
  }
  if (errors.length) {
    console.log(`\n✖ エラー ${errors.length} 件`)
    errors.forEach(e => console.log(`  ${e}`))
    process.exit(1)
  }
  console.log('\n✔ エラーなし')
}
