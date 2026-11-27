/* 起動時の自己診断表示：電源 → 冷却ファン → 投影ランプ予熱 → 光学系 → フィルム装填
   終わったら onDone（ランプ点火）を呼ぶ。画面を押すかキー入力で即座に点火へ進む */
import { $, reduce } from './util.js'

const STEPS = [
  { label: '電源', result: '正常' },
  { label: '冷却ファン', result: '回転' },
  { label: '投影ランプ', result: '予熱完了', gauge: true },
  { label: '光学系', result: '位置合わせ' },
  { label: 'フィルム', result: 'CH-1 装填' },
]

/**
 * 自己診断を順に表示する
 * @param {{ fast?: boolean, onDone: () => void }} opts  fast：2回目以降の短縮版
 */
export const runBootLog = ({ fast = false, onDone }) => {
  const log = $('powerLog'), power = $('power')
  let finished = false
  const timers = []

  const finish = () => {
    if (finished) return
    finished = true
    timers.forEach(clearTimeout)
    power.removeEventListener('pointerdown', finish)
    window.removeEventListener('keydown', finish)
    // 飛ばした場合も、残りの項目は結果だけ埋めておく
    log.querySelectorAll('li:not(.ok)').forEach(li => li.classList.add('ok'))
    onDone()
  }

  power.classList.add('booting')
  if (reduce) { finish(); return }

  const lineMs = fast ? 110 : 230
  const gaugeMs = fast ? 220 : 520
  log.innerHTML = STEPS.map(s =>
    `<li><span class="pl-k">${s.label}</span><span class="pl-dots"></span>` +
    (s.gauge ? '<span class="pl-gauge"><i></i></span>' : '') +
    `<span class="pl-v">${s.result}</span></li>`
  ).join('')
  const items = [...log.children]

  // 1行ずつ表示し、少し遅れて結果を出す。予熱の行はゲージが満ちてから結果を出す
  let t = 0
  items.forEach((li, i) => {
    const step = STEPS[i]
    timers.push(setTimeout(() => li.classList.add('show'), t))
    const resultAt = t + (step.gauge ? gaugeMs : lineMs * 0.6)
    timers.push(setTimeout(() => li.classList.add('ok'), resultAt))
    if (step.gauge) li.style.setProperty('--gauge-ms', `${gaugeMs}ms`)
    t = resultAt + lineMs * 0.4
  })
  timers.push(setTimeout(finish, t + (fast ? 60 : 180)))

  // 押す・キー入力で即点火（点灯ボタンのクリック自体を拾わないよう次のタスクで登録）
  timers.push(setTimeout(() => {
    if (finished) return
    power.addEventListener('pointerdown', finish)
    window.addEventListener('keydown', finish)
  }, 0))
}
