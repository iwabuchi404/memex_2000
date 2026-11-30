/* ロールフィルム：コマ構築・物理送り・光学ピント収束・送り操作 */
import { $, esc, metaOf, fmtTitle, shortDate, renderParagraphs, noteChip, getDoc, reduce } from './util.js';
import { stage, strip, gate, reticle, spTop, spBot, reelTrack, reelMarks, reelThumb, reelPtr } from './dom.js';
import { transportSound, sprocketTick, focusLockSound, reelSwapSound } from './audio.js';
import { updateChrome } from './dig.js';
import { buildTimeline, xAtPos, posAtX } from './timeline.js';
import { markRead, isRead, isFrameDug } from './trail.js';

/* ---------- フィルムコマ構築（案内リール／本編リールの切替に対応） ---------- */
export const activeReel = [];
export const frames = [];

function setFrameActive(frame, on){
  if (!on && frame.contains(document.activeElement)) document.activeElement.blur();
  frame.classList.toggle('active', on);
  frame.inert = !on;
}

export function updateScrollFade(frame){
  if (!frame) return;
  const wrap = frame.querySelector('.body-wrap'), body = frame.querySelector('.body');
  wrap.classList.toggle('more', body.scrollHeight - body.scrollTop - body.clientHeight > 12);
}

/* ---------- ロールフィルム物理送り＋光学ピント収束（60fps最適化版） ---------- */
export let curIdx = 0;   // 現在ピントが合っているコマ
let posF = 0, targetF = 0, velF = 0;
let draggingReel = false;   // 直接スワイプ／ホイール中
let motorHolding = false;   // 下部スライダーを押して左右方向へモーター送り中
let motorPointerF = 0;      // ポインタがあるトラック上のフレーム位置
let manualDefocus = 0;
let afBlur = 4.6, afVel = 0, isLocked = false, lockNotifiedIdx = -1;
let rafId = null, lastT = 0;
let M = { step: 700, center: 0 };
// 下部リールの時間軸（コマ位置 xs・月境界・ラベル間引き）と、目盛り要素
let TL = { xs: [0], months: [], labeled: [true], total: 0 };
let trackW = 1;
const frameMarks = [];
const reelOv = $('reelOv'), reelOvWin = $('reelOvWin');
const narrowMq = matchMedia('(max-width:700px)');
let lastBlurKey = '', lastStyledIdx = -1;
let swapping = false;
export const isSwapping = () => swapping;

// コマ下部の余白に敷く、マイクロフィルムの管理情報（収録番号・縮率・索引数・閲覧区分）
const LINK_RE = /\[\[[^|\]]+\|([a-z0-9]+)\]\]/g;
const KIND_CODE = { news: 'N', record: 'R', ad: 'C' };
const KIND_LABEL = { news: '新聞', record: '記録資料', ad: '広告' };
function archiveSlate(d, i){
  const m = (d.date || '').match(/(\d{4})年(\d+)月(\d+)日/);
  const ymd = m ? `${m[1].slice(2)}${m[2].padStart(2, '0')}${m[3].padStart(2, '0')}` : String(d.year || '0000');
  const targets = (d.body || []).flatMap(p => [...p.matchAll(LINK_RE)].map(x => x[1]));
  // 未収録（nx）と非公開（core の missing、例：x5）を分けて数える
  const gone = targets.map(getDoc).filter(t => t?.kind === 'missing');
  const sealed = gone.filter(t => t.core).length, missing = gone.length - sealed;
  const notes = [missing && `未収録 ${missing}`, sealed && `非公開 ${sealed}`].filter(Boolean).join('・');
  const idx = `索引 ${targets.length}` + (notes ? `（${notes}）` : '');
  const no = `${KIND_CODE[d.kind] || 'X'}-${ymd}-${String(i + 1).padStart(2, '0')}`;
  return `<div class="slate" aria-hidden="true">` +
    `<div class="slate-chart"><i></i><i></i><i></i><i></i></div>` +
    `<div class="slate-rows">` +
      `<div><span>収録番号 <b class="mono">${esc(no)}</b></span><span>縮率 <b class="mono">1:18</b></span><span>閲覧区分 一般</span></div>` +
      `<div><span>原資料 ${esc(KIND_LABEL[d.kind] || '資料')}</span><span>${esc(idx)}</span></div>` +
    `</div></div>`;
}

export function loadReel(ids, {
  startIdx = 0,
  codePrefix = 'REEL-2000 // FRAME',
  codeSuffix = 'A',
  footLeft = i => `CH-1 · FRAME ${String(i + 1).padStart(2, '0')}`,
  footRight = '点線の語句を押すと行間を分割投影',
  isGuide = false,
  animate = false,
} = {}){
  stage.classList.toggle('guide-mode', isGuide);
  activeReel.length = 0;
  activeReel.push(...ids);
  frames.length = 0;
  strip.innerHTML = '';
  reelMarks.innerHTML = '';

  const pad = n => String(n).padStart(Math.max(2, String(ids.length).length), '0');
  ids.forEach((id, i) => {
    const d = getDoc(id), el = document.createElement('div');
    const prefix = !isGuide && d.year ? `REEL-${d.year} // FRAME` : codePrefix;
    el.className = 'frame' + (isGuide ? ' guide-frame' : '');
    el.dataset.docId = id;
    el.dataset.code = `${prefix} ${pad(i + 1)}${codeSuffix}`;
    el.inert = true;
    const bodyHtml = d.customHtml ? d.customHtml : renderParagraphs(d, id) + archiveSlate(d, i);
    el.innerHTML =
      `<div class="meta"><span>${esc(metaOf(d))}</span><span class="yr mono">${esc(d.badge || d.year || '2000')}</span></div>` +
      `<h2>${fmtTitle(d.title)}</h2>` +
      `<div class="body-wrap"><div class="body">${bodyHtml}</div><div class="body-fade"></div></div>` +
      `<div class="foot lat"><span>${esc(isGuide ? footLeft(i) : `CH-1 · FRAME ${pad(i + 1)}`)}</span><span>${esc(footRight)}</span></div>`;
    if (d.customHtml){
      // 案内コマの段落にも番号を振り、保存済みの注釈チップを復元する
      el.querySelectorAll('.body .para').forEach((p, pidx) => {
        p.dataset.pidx = String(pidx);
        p.insertAdjacentHTML('beforeend', noteChip(id, pidx));
      });
    }
    el.querySelector('.body').addEventListener('scroll', () => updateScrollFade(el));
    strip.appendChild(el);
    frames.push(el);

  });
  const clamped = Math.max(0, Math.min(ids.length - 1, startIdx));
  // 初回のヒント点滅：最初に開かれるコマの最初の語句に付ける（すでに開いた語句には付けない）
  const firstLk = isGuide ? null : frames[clamped]?.querySelector('.lk');
  if (firstLk && !firstLk.classList.contains('dug')) firstLk.classList.add('hint-lk');
  curIdx = clamped; posF = clamped; targetF = clamped; velF = 0;
  draggingReel = false; motorHolding = false; reelPtr.classList.remove('on');
  lastBlurKey = ''; lastStyledIdx = -1; lockNotifiedIdx = -1; isLocked = false;

  $('tot').textContent = pad(ids.length);
  $('cur').textContent = pad(clamped + 1);
  $('prev').disabled = clamped === 0;
  $('next').disabled = clamped === ids.length - 1;
  if (frames[clamped]) setFrameActive(frames[clamped], true);

  measureLayout();
  updateChrome();
  if (animate){
    afBlur = 3.8;
    reticle.classList.remove('locked');
    setFocusBadge('moving');
    transportSound(1);
    applyOpticalState();
    wake();
  } else {
    applyOpticalState();
  }
  requestAnimationFrame(() => updateScrollFade(frames[clamped]));
}

/* 機械式カートリッジ入れ替え演出（シャッター閉＆巻取り退避 → 装填 → 右から送り込み＆合焦） */
export function swapReel(ids, opts = {}){
  if (swapping) return false;
  if (reduce){
    loadReel(ids, { ...opts, animate: false });
    opts.onSettled?.();
    return true;
  }
  swapping = true;
  reelSwapSound();

  // Phase 1: アパーチャシャッター閉鎖＋現フィルムを左へ高速巻取り退避
  isLocked = false;
  reticle.classList.remove('locked');
  const b = $('fbadge'), t = $('ftext');
  b.classList.remove('locked'); b.classList.add('moving');
  t.textContent = 'LOADING REEL…';

  targetF = posF - 1.5;
  velF = -4.2;
  afBlur = 3.6;
  stage.classList.add('swapping-shut', 'swapping-eject');
  wake();

  // Phase 2: カートリッジ装填音（reelSwapSound 内 0.68秒の噛み合い）と同時にシャッターを開放し、右側からゲートへ送り込む
  setTimeout(() => {
    loadReel(ids, { ...opts, animate: false });
    posF = curIdx + 0.72;
    targetF = curIdx;
    velF = -2.1;
    afBlur = 4.4;
    isLocked = false;
    lockNotifiedIdx = -1;
    b.classList.remove('locked'); b.classList.add('moving');
    t.textContent = 'FOCUSING…';

    const lf = $('lampFlash');
    lf.classList.remove('go');
    void lf.offsetWidth;
    lf.classList.add('go');

    stage.classList.remove('swapping-shut', 'swapping-eject');
    applyOpticalState();
    wake();

    setTimeout(() => {
      swapping = false;
      opts.onSettled?.();
    }, 460);
  }, 660);
  return true;
}

export function measureLayout(){
  const f0 = frames[0];
  if (!f0) return;
  const st = getComputedStyle(f0);
  const ml = parseFloat(st.marginLeft) || 0, mr = parseFloat(st.marginRight) || 0;
  M.step = f0.offsetWidth + ml + mr;
  M.center = (gate.clientWidth - f0.offsetWidth) / 2 - ml;
  renderTimeline();
}

/* 下部リールの目盛り（月境界・コマの日付）と全体バーを描く。幅が変わるたびに組み直す */
function renderTimeline(){
  trackW = Math.max(1, reelTrack.clientWidth);
  const docs = activeReel.map(getDoc);
  TL = buildTimeline(docs, trackW, narrowMq.matches ? 92 : 183);

  reelMarks.innerHTML = '';
  frameMarks.length = 0;
  TL.months.forEach(mo => {
    const el = document.createElement('span');
    el.className = 'reel-mo';
    el.style.left = mo.x.toFixed(1) + 'px';
    el.innerHTML = `<b>${esc(mo.label)}</b>`;
    reelMarks.appendChild(el);
  });
  docs.forEach((d, i) => {
    const el = document.createElement('span');
    el.className = 'reel-fr' + (TL.labeled[i] ? '' : ' nolabel') + (i === curIdx ? ' on' : '');
    el.style.left = TL.xs[i].toFixed(1) + 'px';
    el.innerHTML = `<b>${esc(d.markLabel || shortDate(d))}</b>`;
    reelMarks.appendChild(el);
    frameMarks.push(el);
  });

  // 全体バー：全コマの点（いま見えている範囲は applyOpticalState で更新）
  reelOv.querySelectorAll('i').forEach(el => el.remove());
  const span = Math.max(1, TL.total);
  TL.xs.forEach(x => {
    const dot = document.createElement('i');
    dot.style.left = (x / span * 100).toFixed(2) + '%';
    reelOv.appendChild(dot);
  });
  refreshTrailMarks();
}

/* 閲覧の痕跡を目盛りと全体バーに反映（読んだコマは明るく、digui を掘ったコマには点）。案内フィルムは対象外 */
export function refreshTrailMarks(){
  const guide = stage.classList.contains('guide-mode');
  const dots = reelOv.querySelectorAll('i');
  activeReel.forEach((id, i) => {
    const read = !guide && isRead(id), dug = !guide && isFrameDug(id);
    frameMarks[i]?.classList.toggle('read', read);
    frameMarks[i]?.classList.toggle('dug', dug);
    dots[i]?.classList.toggle('read', read);
  });
}
export function wake(){
  if (rafId !== null) return;
  lastT = performance.now();
  rafId = requestAnimationFrame(loop);
}
export function goToFrame(idx){
  const clamped = Math.max(0, Math.min(activeReel.length - 1, idx));
  if (clamped === targetF && Math.abs(posF - clamped) < 0.05) return;
  const dir = clamped >= posF ? 1 : -1;
  targetF = clamped;
  isLocked = false;
  afBlur = Math.max(afBlur, 3.2);
  transportSound(dir);
  wake();
}
function setFocusBadge(state){
  const b = $('fbadge'), t = $('ftext');
  b.classList.remove('locked','moving');
  if (state === 'locked'){ b.classList.add('locked'); t.textContent = 'FOCUS LOCKED'; }
  else if (state === 'manual'){ b.classList.add('moving'); t.textContent = 'MANUAL FOCUS'; }
  else { b.classList.add('moving'); t.textContent = 'FOCUSING…'; }
}
export function pulseReticle(){
  reticle.classList.remove('pulse');
  void reticle.offsetWidth;
  reticle.classList.add('pulse');
}

export function applyOpticalState(){
  const tx = M.center - posF * M.step;
  strip.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;

  const spOffset = ((-posF * M.step) % 44).toFixed(1);
  spTop.style.backgroundPosition = `${spOffset}px 0`;
  spBot.style.backgroundPosition = `${spOffset}px 0`;

  // カーソルは中央固定。目盛り側を動かす
  const cx = xAtPos(TL.xs, posF);
  reelMarks.style.transform = `translate3d(${(trackW / 2 - cx).toFixed(1)}px, 0, 0)`;
  const span = Math.max(1, TL.total);
  const winL = Math.max(0, (cx - trackW / 2) / span), winR = Math.min(1, (cx + trackW / 2) / span);
  reelOvWin.style.left = (winL * 100).toFixed(2) + '%';
  reelOvWin.style.width = (Math.max(0.02, winR - winL) * 100).toFixed(2) + '%';

  const nearest = Math.max(0, Math.min(activeReel.length - 1, Math.round(posF)));
  if (nearest !== curIdx){
    if (frames[curIdx]){ setFrameActive(frames[curIdx], false); frames[curIdx].style.filter = ''; frames[curIdx].style.transform = ''; }
    curIdx = nearest;
    setFrameActive(frames[curIdx], true);
    lastBlurKey = '';
    $('cur').textContent = String(curIdx + 1).padStart(Math.max(2, String(activeReel.length).length),'0');
    $('prev').disabled = curIdx === 0;
    $('next').disabled = curIdx === activeReel.length - 1;
    frameMarks.forEach((m, i) => m.classList.toggle('on', i === curIdx));
    if (motorHolding || draggingReel) sprocketTick(Math.abs(velF));
    updateChrome();
    requestAnimationFrame(() => updateScrollFade(frames[curIdx]));
  }
  // 100コマ規模でもGPUメモリを圧迫しないよう、投影窓から離れたコマは描画とぼかし対象から外す
  for (let i = 0; i < frames.length; i++){
    const far = Math.abs(i - posF) > 2.5;
    if (frames[i].classList.contains('far') !== far) frames[i].classList.toggle('far', far);
  }

  const speed = Math.abs(velF);
  const fastWinding = draggingReel || (motorHolding && speed > 0.05) || speed > 0.08;
  stage.classList.toggle('winding', fastWinding);
  reelThumb.textContent = motorHolding && speed > 0.04 ? (velF > 0 ? '▸▸' : '◂◂') : '';

  const el = frames[curIdx];
  if (lastStyledIdx !== curIdx && lastStyledIdx >= 0 && frames[lastStyledIdx]){
    frames[lastStyledIdx].style.filter = '';
    frames[lastStyledIdx].style.transform = '';
  }
  lastStyledIdx = curIdx;

  const manualAmt = Math.abs(manualDefocus) / 100;
  const blurPx = Math.max(0, afBlur) + manualAmt * (fastWinding ? 5.0 : 6.5);

  const qBlur = blurPx < 0.15 ? 0 : Math.round(blurPx * 2.5) / 2.5;
  const fscale = qBlur === 0 ? 1 : +(1 + qBlur * 0.0045).toFixed(4);
  const key = `${curIdx}:${qBlur}:${fscale}`;
  if (key !== lastBlurKey){
    lastBlurKey = key;
    if (qBlur === 0){ el.style.filter = ''; el.style.transform = ''; }
    else {
      el.style.filter = `blur(${qBlur}px) brightness(${(1 + Math.min(.15, qBlur * .022)).toFixed(2)})`;
      el.style.transform = `scale(${fscale})`;
    }
  }
}

function loop(now){
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;

  if (motorHolding){
    // 中央カーソルの左右どちらにポインタがあるかで送り方向と速度を決める（瞬間移動しない・加速なし）
    motorPointerF = posAtX(TL.xs, xAtPos(TL.xs, posF) + motorOffsetPx);
    const diff = motorPointerF - posF;
    const dead = 0.06;
    let desiredVel = 0;
    if (Math.abs(diff) > dead){
      const sign = Math.sign(diff);
      // 距離に応じて低速〜最高 2.8 コマ/秒で滑らかに巻送り
      const mag = Math.min(2.8, 0.75 + Math.abs(diff) * 0.95);
      desiredVel = sign * mag;
    }
    velF += (desiredVel - velF) * Math.min(1, dt * 10);
    posF = Math.max(0, Math.min(activeReel.length - 1, posF + velF * dt));
    targetF = Math.round(posF);
    if ((posF === 0 && velF < 0) || (posF === activeReel.length - 1 && velF > 0)) velF = 0;
  } else if (!draggingReel){
    const diff = targetF - posF;
    const force = diff * 26;
    velF = (velF + force * dt) * Math.pow(0.0008, dt);
    posF += velF * dt * 60 * 0.016;
    if (Math.abs(diff) < 0.002 && Math.abs(velF) < 0.003){ posF = targetF; velF = 0; }
  }

  const moving = draggingReel || (motorHolding && Math.abs(velF) > 0.04) || Math.abs(velF) > 0.014 || Math.abs(posF - targetF) > 0.018;
  let settled = false;

  if (moving){
    afBlur = Math.min(3.4, afBlur + dt * 10);
    afVel = 0;
    if (isLocked){ isLocked = false; reticle.classList.remove('locked'); setFocusBadge('moving'); }
  } else if (manualDefocus !== 0){
    afBlur = 0; afVel = 0; isLocked = false; reticle.classList.remove('locked'); setFocusBadge('manual'); settled = !motorHolding;
  } else {
    const k = 125, damp = 16;
    afVel += (-k * afBlur - damp * afVel) * dt;
    afBlur += afVel * dt;
    if (Math.abs(afBlur) < 0.06 && Math.abs(afVel) < 0.2){
      afBlur = 0; afVel = 0; settled = !motorHolding;
      if (!isLocked){
        isLocked = true; reticle.classList.add('locked'); setFocusBadge('locked');
        if (lockNotifiedIdx !== curIdx){ lockNotifiedIdx = curIdx; pulseReticle(); focusLockSound(); }
        if (!stage.classList.contains('guide-mode') && markRead(activeReel[curIdx])) refreshTrailMarks();
      }
    }
  }

  applyOpticalState();
  if (settled && !moving) rafId = null;
  else rafId = requestAnimationFrame(loop);
}

/* ---------- 下部リール：ドラッグ（目盛りをつかんで送る）／長押し（モーター送り）／タップ（近くのコマへ） ---------- */
const HOLD_MS = 240, MOVE_PX = 5, TAP_PX = 18;
let trackMode = null;            // 'pending' | 'drag' | 'motor'
let trackStartX = 0, trackStartCx = 0, trackLastX = 0, holdTimer = null;
let motorOffsetPx = 0;           // 中央カーソルからポインタまでの距離（px）

const trackCenterX = () => { const r = reelTrack.getBoundingClientRect(); return r.left + r.width / 2; };
function showMotorPointer(clientX){
  const r = reelTrack.getBoundingClientRect();
  motorOffsetPx = clientX - (r.left + r.width / 2);
  reelPtr.style.left = (clientX - r.left).toFixed(1) + 'px';
  reelPtr.classList.add('on');
}
function startMotor(clientX){
  trackMode = 'motor';
  motorHolding = true;
  showMotorPointer(clientX);
  if (Math.abs(motorOffsetPx) > 8) transportSound(motorOffsetPx > 0 ? 1 : -1);
  lockNotifiedIdx = -1;
  wake();
}
reelTrack.addEventListener('pointerdown', e => {
  reelTrack.setPointerCapture(e.pointerId);
  trackMode = 'pending';
  trackStartX = trackLastX = e.clientX;
  trackStartCx = xAtPos(TL.xs, posF);
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => { if (trackMode === 'pending') startMotor(trackLastX); }, HOLD_MS);
});
reelTrack.addEventListener('pointermove', e => {
  if (!trackMode) return;
  trackLastX = e.clientX;
  if (trackMode === 'pending' && Math.abs(e.clientX - trackStartX) > MOVE_PX){
    clearTimeout(holdTimer);
    trackMode = 'drag';
    draggingReel = true;
    lockNotifiedIdx = -1;
  }
  if (trackMode === 'drag'){
    // 目盛りをつかんで動かす：左へ引く＝先へ進む
    const nextPos = posAtX(TL.xs, trackStartCx - (e.clientX - trackStartX));
    velF = (nextPos - posF) * 0.7; posF = nextPos; targetF = Math.round(posF);
    wake();
  } else if (trackMode === 'motor'){
    showMotorPointer(e.clientX);
    wake();
  }
});
function endTrack(e, cancelled){
  clearTimeout(holdTimer);
  const mode = trackMode;
  trackMode = null;
  if (mode === 'motor') endMotorHold();
  else if (mode === 'drag') endReelDrag();
  else if (mode === 'pending' && !cancelled){
    // タップ：押した位置に最も近いコマへ（近くにコマがなければ何もしない）
    const x = xAtPos(TL.xs, posF) + (e.clientX - trackCenterX());
    let best = -1, bestD = TAP_PX;
    TL.xs.forEach((fx, i) => { const dd = Math.abs(fx - x); if (dd < bestD){ bestD = dd; best = i; } });
    if (best >= 0) goToFrame(best);
  }
}
reelTrack.addEventListener('pointerup', e => endTrack(e, false));
reelTrack.addEventListener('pointercancel', e => endTrack(e, true));

function endMotorHold(){
  if (!motorHolding) return;
  motorHolding = false;
  reelPtr.classList.remove('on');
  // 離したときの勢いで最寄りコマへ着地
  targetF = Math.max(0, Math.min(activeReel.length - 1, Math.round(posF + velF * 0.14)));
  afBlur = Math.max(afBlur, 2.8);
  wake();
}

function endReelDrag(releaseVelF = null){
  if (!draggingReel) return;
  draggingReel = false;
  let nextTarget;
  if (releaseVelF === null){
    nextTarget = Math.round(posF + velF * 2.0);
  } else {
    nextTarget = Math.round(posF + releaseVelF * 0.16);
    // 短いフリックでも速度が足りれば、少なくとも進行方向へ1コマ送る
    if (Math.abs(releaseVelF) > 0.9){
      const dir = Math.sign(releaseVelF);
      const flickTarget = dir > 0 ? Math.floor(posF) + 1 : Math.ceil(posF) - 1;
      nextTarget = dir > 0 ? Math.max(nextTarget, flickTarget) : Math.min(nextTarget, flickTarget);
    }
  }
  targetF = Math.max(0, Math.min(activeReel.length - 1, nextTarget));
  afBlur = Math.max(afBlur, 3.0); wake();
}

let swipeStartX = null, swipeStartY = null, swipeMode = null, swipeBasePos = 0;
let swipeLastT = 0, swipeVelX = 0, swipeSamples = [];
gate.addEventListener('touchstart', e => {
  if (e.touches.length !== 1) return;
  const t = e.touches[0], now = performance.now();
  swipeStartX = t.clientX; swipeStartY = t.clientY;
  swipeMode = null; swipeBasePos = posF; swipeLastT = now; swipeVelX = 0;
  swipeSamples = [[now, t.clientX]];
}, {passive:true});
gate.addEventListener('touchmove', e => {
  if (swipeStartX === null) return;
  const t = e.touches[0], now = performance.now();
  // 直近90msの移動量から速度を求める。イベント間隔ではなく窓で見るので、iOSでイベントが粗くても過小評価しにくい
  swipeSamples.push([now, t.clientX]);
  const cutoff = now - 90;
  while (swipeSamples.length > 2 && swipeSamples[0][0] < cutoff) swipeSamples.shift();
  const [sampleT, sampleX] = swipeSamples[0];
  swipeVelX = (t.clientX - sampleX) / Math.max(0.008, (now - sampleT) / 1000);
  swipeLastT = now;

  const dx = t.clientX - swipeStartX, dy = t.clientY - swipeStartY;
  if (swipeMode === null && (Math.abs(dx) > 8 || Math.abs(dy) > 10)){
    swipeMode = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'reel' : 'scroll';
  }
  if (swipeMode === 'reel'){
    // 本文を選択中（選択範囲の端をつまんでいる）はフィルムを送らない
    if (document.getSelection()?.toString()) return;
    draggingReel = true;
    const nextPos = Math.max(0, Math.min(activeReel.length - 1, swipeBasePos - dx / M.step));
    velF = (nextPos - posF) * 0.7; posF = nextPos; targetF = Math.round(posF); lockNotifiedIdx = -1; wake();
  }
}, {passive:true});
function endGateSwipe(){
  if (swipeMode === 'reel'){
    // 指を止めてから離した場合はフリック扱いしない（直近100msの速度だけを使う）
    const idle = (performance.now() - swipeLastT) / 1000;
    const lastX = swipeSamples.at(-1)?.[1] ?? swipeStartX;
    const releaseVelX = idle < 0.1 && Math.abs(lastX - swipeStartX) >= 18 ? swipeVelX : 0;
    endReelDrag(-releaseVelX / M.step);
  }
  swipeStartX = swipeStartY = swipeMode = null;
  swipeVelX = 0; swipeSamples = [];
}
gate.addEventListener('touchend', endGateSwipe, {passive:true});
gate.addEventListener('touchcancel', endGateSwipe, {passive:true});

let wheelTimer = null;
gate.addEventListener('wheel', e => {
  const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
  if (!horiz && !e.shiftKey) return;
  e.preventDefault();
  const delta = (horiz ? e.deltaX : e.deltaY) / M.step;
  posF = Math.max(0, Math.min(activeReel.length - 1, posF + delta));
  velF = delta * 0.6; targetF = Math.round(posF); draggingReel = true; lockNotifiedIdx = -1; wake();
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => { draggingReel = false; targetF = Math.round(posF); afBlur = 2.8; wake(); }, 110);
}, {passive:false});

const focusRange = $('focusRange');
focusRange.addEventListener('input', () => {
  manualDefocus = Number(focusRange.value);
  if (manualDefocus === 0) lockNotifiedIdx = -1;
  wake();
});
$('autoFocus').addEventListener('click', () => {
  manualDefocus = 0; focusRange.value = '0'; afBlur = 2.8; lockNotifiedIdx = -1; wake();
});

/* ランプ点灯直後：大きくボケた状態からピントを収束させる */
export function lampOn(){
  afBlur = 4.6;
  lockNotifiedIdx = -1;
  wake();
}