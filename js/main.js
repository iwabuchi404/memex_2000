/* エントリポイント：起動演出・全体操作・初期状態 */
import { $ } from './util.js';
import { stage, reelMarks } from './dom.js';
import { startFan, heavySwitchClick, toggleMute } from './audio.js';
import { frames, curIdx, goToFrame, measureLayout, applyOpticalState, updateScrollFade, lampOn } from './reel.js';
import { updateChrome, relayoutOpenDigs } from './dig.js';

$('prev').addEventListener('click', () => goToFrame(curIdx - 1));
$('next').addEventListener('click', () => goToFrame(curIdx + 1));
$('muteBtn').addEventListener('click', () => {
  $('muteBtn').textContent = toggleMute() ? '音 OFF' : '音 ON';
});
window.addEventListener('keydown', e => {
  if (e.key === 'Escape'){ $('closeAll').click(); return; }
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

/* ---------- ランプ点灯（冷却ファン立ち上がり → 0.55秒後に「カッチ！」で内部ランプが徐々に点灯） ---------- */
$('powerBtn').addEventListener('click', () => {
  $('power').classList.add('hide');
  initGrain();
  measureLayout();
  startFan();
  setTimeout(() => {
    heavySwitchClick();
    $('lampFlash').classList.add('go');
    stage.classList.add('lit');
    lampOn();
    setTimeout(() => updateScrollFade(frames[0]), 260);
  }, 550);
});

window.addEventListener('resize', () => {
  measureLayout();
  // 開いている分割投影の行末位置を再計測
  relayoutOpenDigs();
  applyOpticalState();
});

$('prev').disabled = true;
frames[0]?.classList.add('active');
[...reelMarks.children][0]?.classList.add('on');
measureLayout();
updateChrome();
applyOpticalState();
