/* エントリポイント：起動演出・全体操作・初期状態 */
import { $, reduce } from './util.js';
import { stage } from './dom.js';
import { startFan, heavySwitchClick, rockerSwitchSound, preloadSwitchSound, toggleMute, unlockAudio } from './audio.js';
import { frames, curIdx, goToFrame, measureLayout, applyOpticalState, updateScrollFade, lampOn } from './reel.js';
import { relayoutOpenDigs } from './dig.js';
import { runBootLog } from './boot.js';
import { hasSeenGuide, isGuideActive, openGuideReel, openArchiveReel, toggleGuideFromTopBar } from './guide.js';

$('prev').addEventListener('click', () => goToFrame(curIdx - 1));
$('next').addEventListener('click', () => goToFrame(curIdx + 1));
$('guideBtn').addEventListener('click', toggleGuideFromTopBar);
$('muteBtn').addEventListener('click', () => {
  $('muteBtn').textContent = toggleMute() ? '音 OFF' : '音 ON';
});
window.addEventListener('keydown', e => {
  // 記入欄の入力中は、矢印キーなどでフィルムを送らない
  if (e.target.closest?.('textarea, input')) return;
  if (e.key === 'Escape'){
    if (!$('closeAll').hidden){ $('closeAll').click(); return; }
    if (isGuideActive() && hasSeenGuide()){ toggleGuideFromTopBar(); return; }
    return;
  }
  if (['ArrowRight','PageDown'].includes(e.key)){ e.preventDefault(); goToFrame(curIdx + 1); }
  if (['ArrowLeft','PageUp'].includes(e.key)){ e.preventDefault(); goToFrame(curIdx - 1); }
});

/* ---------- フィルム粒子（起動時に1回だけ生成） ---------- */
function initGrain(){
  const c = document.createElement('canvas'); c.width = c.height = 160;
  const x = c.getContext('2d'), im = x.createImageData(160, 160), a = im.data;
  for (let i = 0; i < a.length; i += 4){
    const v = Math.random() * 190;
    a[i] = v; a[i+1] = v * .82; a[i+2] = v * .55; a[i+3] = 255;
  }
  x.putImageData(im, 0, 0);
  $('grain').style.backgroundImage = `url(${c.toDataURL()})`;
}

const glare = $('glare');
window.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  const x = (e.clientX / innerWidth) * 2 - 1, y = (e.clientY / innerHeight) * 2 - 1;
  glare.style.transform = `translate3d(${(-x*28).toFixed(1)}px, ${(-y*18).toFixed(1)}px, 0)`;
});

/* ---------- ランプ点灯（物理スイッチ投入 → 冷却ファン立ち上がり → 自己診断 → 「カッチ！」で内部ランプ点灯） ---------- */
window.addEventListener('pointerdown', unlockAudio, { capture: true, once: true });
window.addEventListener('keydown', unlockAudio, { capture: true, once: true });

let bootStarted = false;
function beginBoot(){
  if (bootStarted) return;
  bootStarted = true;
  initGrain();
  measureLayout();
  const fast = hasSeenGuide();
  $('powerBtn').classList.add('pressed');
  rockerSwitchSound();
  startFan();
  // ロッカーが倒れきってからパイロットランプが点き、1拍おいて自己診断へ
  const lampAt = reduce ? 0 : 140;
  const beat = reduce ? 0 : (fast ? 450 : 750);
  setTimeout(() => {
    $('pilotLamp').classList.add('on');
    $('pilotLamp').closest('.hw-plate').classList.add('lit');
  }, lampAt);
  setTimeout(() => runBootLog({ fast, onDone: ignite }), lampAt + beat);
}
$('powerBtn').addEventListener('click', beginBoot);
$('powerBtn').addEventListener('pointerenter', preloadSwitchSound, { once: true });
$('powerBtn').addEventListener('focus', preloadSwitchSound, { once: true });

function ignite(){
  $('power').classList.add('hide');
  heavySwitchClick();
  $('lampFlash').classList.add('go', 'ignite');
  stage.classList.add('lit');
  lampOn();
  setTimeout(() => updateScrollFade(frames[curIdx]), 260);
  // 点火のちらつきはこの1回だけ（リール交換時の閃光には付けない）
  setTimeout(() => $('lampFlash').classList.remove('ignite'), 1600);
}

window.addEventListener('resize', () => {
  measureLayout();
  // 開いている分割投影の行末位置を再計測
  relayoutOpenDigs();
  applyOpticalState();
});

if (hasSeenGuide()) openArchiveReel({ animate: false });
else openGuideReel({ fromArchive: false, animate: false });
