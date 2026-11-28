/* 下部リールの時間軸：コマの日付を目盛り上の位置（px）に換算する
   カーソルは中央に固定し、目盛り側を左右にずらして現在位置を示す（投影窓のフィルムと同じ構造） */

const DAY = 86400000
const MIN_GAP = 14          // 同日・近接したコマが重ならないための最小間隔（px）
const MAX_GAP_DAYS = 40     // 記事のない期間はこの日数分まで詰める（空送りを防ぐ）
const LABEL_GAP = 44        // 日付ラベル同士の最小間隔（これより近いものは間引く）

// 「2000年2月14日」→ 通算日（UTC基準）。日付がなければ null
export const parseDay = d => {
  const m = (d?.date || '').match(/(\d{4})年(\d+)月(\d+)日/)
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : null
}

/**
 * 目盛りの配置を計算する
 * @param {object[]} docs  リールに並ぶ資料（並び順のまま）
 * @param {number} trackW  トラックの幅（px）
 * @param {number} windowDays  トラック幅に収める日数（PC 約6か月、スマホ約3か月）
 * @returns {{ xs: number[], days: (number|null)[], months: {x:number,label:string}[], labeled: boolean[], total: number }}
 */
export const buildTimeline = (docs, trackW, windowDays) => {
  const pxDay = trackW / windowDays
  const undatedGap = Math.max(MIN_GAP, Math.min(140, trackW / 4))
  const days = docs.map(parseDay)

  // コマの位置：日付の差に比例させつつ、間隔に下限と上限を設ける
  const xs = []
  days.forEach((t, i) => {
    if (i === 0) { xs.push(0); return }
    const prev = days[i - 1]
    const raw = t !== null && prev !== null ? (t - prev) * pxDay : undatedGap
    xs.push(xs[i - 1] + Math.max(MIN_GAP, Math.min(MAX_GAP_DAYS * pxDay, raw)))
  })

  // 月の境界：前後のコマの日付から位置を補間する
  const dated = days.map((t, i) => [t, xs[i]]).filter(([t]) => t !== null)
  const dayToX = t => {
    const [t0, x0] = dated[0], [tl, xl] = dated[dated.length - 1]
    if (t <= t0) return x0 - (t0 - t) * pxDay
    if (t >= tl) return xl + (t - tl) * pxDay
    for (let j = 0; j < dated.length - 1; j++) {
      const [ta, xa] = dated[j], [tb, xb] = dated[j + 1]
      if (t >= ta && t <= tb) return tb === ta ? xa : xa + (t - ta) / (tb - ta) * (xb - xa)
    }
    return xl
  }
  const months = []
  if (dated.length) {
    const first = new Date(dated[0][0] * DAY), last = new Date(dated[dated.length - 1][0] * DAY)
    const multiYear = first.getUTCFullYear() !== last.getUTCFullYear()
    let y = first.getUTCFullYear(), m = first.getUTCMonth()
    const endKey = last.getUTCFullYear() * 12 + last.getUTCMonth() + 1
    for (; y * 12 + m <= endKey; m++) {
      if (m === 12) { m = 0; y++ }
      const x = dayToX(Date.UTC(y, m, 1) / DAY)
      const showYear = m === 0 || (multiYear && months.length === 0)
      months.push({ x, label: showYear ? `${y}.${m + 1}月` : `${m + 1}月` })
    }
  }

  // 日付ラベルの間引き（左から順に、直前に出したラベルと近すぎるものは隠す）
  let lastX = -Infinity
  const labeled = xs.map(x => {
    if (x - lastX < LABEL_GAP) return false
    lastX = x
    return true
  })

  return { xs, days, months, labeled, total: xs[xs.length - 1] || 0 }
}

// 小数のコマ位置 → 目盛り上の位置
export const xAtPos = (xs, pos) => {
  if (!xs.length) return 0
  const i = Math.max(0, Math.min(xs.length - 1, Math.floor(pos)))
  if (i >= xs.length - 1) return xs[xs.length - 1]
  return xs[i] + (pos - i) * (xs[i + 1] - xs[i])
}

// 目盛り上の位置 → 小数のコマ位置（両端でクランプ）
export const posAtX = (xs, x) => {
  const n = xs.length
  if (n < 2 || x <= xs[0]) return 0
  if (x >= xs[n - 1]) return n - 1
  for (let i = 0; i < n - 1; i++) {
    if (x <= xs[i + 1]) return i + (x - xs[i]) / Math.max(1e-6, xs[i + 1] - xs[i])
  }
  return n - 1
}
