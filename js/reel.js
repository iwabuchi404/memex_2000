/* ロールフィルム：コマ構築・物理送り・光学ピント収束・送り操作 */
import { PAPER, DOCS } from './data.js';
import { $, esc, metaOf, fmtTitle, shortDate, renderParagraphs } from './util.js';
import { stage, strip, gate, reticle, spTop, spBot, reelTrack, reelMarks, reelThumb, reelPtr } from './dom.js';
import { transportSound, sprocketTick, focusLockSound } from './audio.js';
import { updateChrome } from './dig.js';

/* ---------- フィルムコマ構築 ---------- */
export const frames = PAPER.map((id, i) => {
  const d = DOCS[id], el = document.createElement('div');
  el.className = 'frame';
  el.dataset.docId = id;
  el.dataset.code = `REEL-2000 // FRAME ${String(i+1).padStart(2,'0')}A`;
  el.innerHTML =
    `<div class="meta"><span>${esc(metaOf(d))}</span><span class="yr mono">${esc(d.year || '2000')}</span></div>` +
    `<h2>${fmtTitle(d.title)}</h2>` +
    `<div class="body-wrap"><div class="body">${renderParagraphs(d, id)}</div><div class="body-fade"></div></div>` +
    `<div class="foot lat"><span>CH-1 · FRAME ${String(i+1).padStart(2,'0')}</span><span>点線の語句を押すと行間を分割投影</span></div>`;
  el.querySelector('.body').addEventListener('scroll', () => updateScrollFade(el));
  strip.appendChild(el);

  const mk = document.createElement('span');
  mk.textContent = shortDate(d);
  reelMarks.appendChild(mk);
  return el;
});
frames[0]?.querySelector('.lk')?.classList.add('hint-lk');
$('tot').textContent = String(PAPER.length).padStart(2,'0');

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

let M = { step: 700, center: 0, usable: 200 };
export function measureLayout(){
  const f0 = frames[0];
  if (!f0) return;
  const st = getComputedStyle(f0);
  const ml = parseFloat(st.marginLeft) || 0, mr = parseFloat(st.marginRight) || 0;
  M.step = f0.offsetWidth + ml + mr;
  M.center = (gate.clientWidth - f0.offsetWidth) / 2 - ml;
  M.usable = Math.max(1, reelTrack.clientWidth - 44);
}
export function wake(){
  if (rafId !== null) return;
  lastT = performance.now();
  rafId = requestAnimationFrame(loop);
}
export function goToFrame(idx){
  const clamped = Math.max(0, Math.min(PAPER.length - 1, idx));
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

let lastBlurKey = '', lastStyledIdx = -1;
export function applyOpticalState(){
  const tx = M.center - posF * M.step;
  strip.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0)`;

  const spOffset = ((-posF * M.step) % 44).toFixed(1);
  spTop.style.backgroundPosition = `${spOffset}px 0`;
  spBot.style.backgroundPosition = `${spOffset}px 0`;

  const ratio = PAPER.length > 1 ? posF / (PAPER.length - 1) : 0;
  reelThumb.style.left = (22 + ratio * M.usable).toFixed(1) + 'px';

  const nearest = Math.max(0, Math.min(PAPER.length - 1, Math.round(posF)));
  if (nearest !== curIdx){
    if (frames[curIdx]){ frames[curIdx].classList.remove('active'); frames[curIdx].style.filter = ''; frames[curIdx].style.transform = ''; }
    curIdx = nearest;
    frames[curIdx].classList.add('active');
    lastBlurKey = '';
    $('cur').textContent = String(curIdx + 1).padStart(2,'0');
    $('prev').disabled = curIdx === 0;
    $('next').disabled = curIdx === PAPER.length - 1;
    [...reelMarks.children].forEach((m, i) => m.classList.toggle('on', i === curIdx));
    if (motorHolding || draggingReel) sprocketTick(Math.abs(velF));
    updateChrome();
    requestAnimationFrame(() => updateScrollFade(frames[curIdx]));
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
  let blurPx = 0;
  if (!fastWinding) blurPx = Math.max(0, Math.max(0, afBlur) + manualAmt * 6.5);
  else if (manualAmt > 0) blurPx = manualAmt * 5.0;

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
    // 表示位置(posF)の左右どちらにポインタがあるかで送り方向と速度を決める（瞬間移動しない）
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
    posF = Math.max(0, Math.min(PAPER.length - 1, posF + velF * dt));
    targetF = Math.round(posF);
    if ((posF === 0 && velF < 0) || (posF === PAPER.length - 1 && velF > 0)) velF = 0;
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
    const k = 105, damp = 14;
    afVel += (-k * afBlur - damp * afVel) * dt;
    afBlur += afVel * dt;
    if (Math.abs(afBlur) < 0.06 && Math.abs(afVel) < 0.2){
      afBlur = 0; afVel = 0; settled = !motorHolding;
      if (!isLocked){
        isLocked = true; reticle.classList.add('locked'); setFocusBadge('locked');
        if (lockNotifiedIdx !== curIdx){ lockNotifiedIdx = curIdx; pulseReticle(); focusLockSound(); }
      }
    }
  }

  applyOpticalState();
  if (settled && !moving) rafId = null;
  else rafId = requestAnimationFrame(loop);
}

/* ---------- フィルム帯（左右方向モーター送り）＆スワイプ操作 ---------- */
function posFromTrackClientX(clientX){
  const r = reelTrack.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (clientX - r.left - 22) / Math.max(1, r.width - 44)));
  return ratio * (PAPER.length - 1);
}
function updateMotorPointer(clientX){
  motorPointerF = posFromTrackClientX(clientX);
  const ratio = PAPER.length > 1 ? motorPointerF / (PAPER.length - 1) : 0;
  reelPtr.style.left = (22 + ratio * M.usable).toFixed(1) + 'px';
  reelPtr.classList.add('on');
}
reelTrack.addEventListener('pointerdown', e => {
  motorHolding = true;
  reelTrack.setPointerCapture(e.pointerId);
  updateMotorPointer(e.clientX);
  const dir = motorPointerF >= posF ? 1 : -1;
  if (Math.abs(motorPointerF - posF) > 0.06) transportSound(dir);
  lockNotifiedIdx = -1;
  wake();
});
reelTrack.addEventListener('pointermove', e => {
  if (!motorHolding) return;
  updateMotorPointer(e.clientX);
  wake();
});
function endMotorHold(){
  if (!motorHolding) return;
  motorHolding = false;
  reelPtr.classList.remove('on');
  // 離したときの勢いで最寄りコマへ着地
  targetF = Math.max(0, Math.min(PAPER.length - 1, Math.round(posF + velF * 0.14)));
  afBlur = Math.max(afBlur, 2.8);
  wake();
}
reelTrack.addEventListener('pointerup', endMotorHold);
reelTrack.addEventListener('pointercancel', endMotorHold);

function endReelDrag(){
  if (!draggingReel) return;
  draggingReel = false;
  targetF = Math.max(0, Math.min(PAPER.length - 1, Math.round(posF + velF * 2.0)));
  afBlur = Math.max(afBlur, 3.0); wake();
}

let swipeStartX = null, swipeStartY = null, swipeMode = null, swipeBasePos = 0;
gate.addEventListener('touchstart', e => {
  if (e.touches.length !== 1) return;
  swipeStartX = e.touches[0].clientX; swipeStartY = e.touches[0].clientY; swipeMode = null; swipeBasePos = posF;
}, {passive:true});
gate.addEventListener('touchmove', e => {
  if (swipeStartX === null) return;
  const dx = e.touches[0].clientX - swipeStartX, dy = e.touches[0].clientY - swipeStartY;
  if (swipeMode === null && (Math.abs(dx) > 10 || Math.abs(dy) > 10)){
    swipeMode = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'reel' : 'scroll';
  }
  if (swipeMode === 'reel'){
    draggingReel = true;
    const nextPos = Math.max(0, Math.min(PAPER.length - 1, swipeBasePos - dx / M.step));
    velF = (nextPos - posF) * 0.7; posF = nextPos; targetF = Math.round(posF); lockNotifiedIdx = -1; wake();
  }
}, {passive:true});
gate.addEventListener('touchend', () => {
  if (swipeMode === 'reel') endReelDrag();
  swipeStartX = swipeStartY = swipeMode = null;
}, {passive:true});

let wheelTimer = null;
gate.addEventListener('wheel', e => {
  const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
  if (!horiz && !e.shiftKey) return;
  e.preventDefault();
  const delta = (horiz ? e.deltaX : e.deltaY) / M.step;
  posF = Math.max(0, Math.min(PAPER.length - 1, posF + delta));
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