/* 初回利用案内・基本操作案内・資料閲覧利用規約（3コマの内蔵取扱説明フィルム） */
import { PAPER } from './data.js';
import { $, registerExtraDocs } from './util.js';
import { strip } from './dom.js';
import { focusLockSound } from './audio.js';
import { clearTrail } from './trail.js';
import { clearNotes } from './notes.js';
import { curIdx, goToFrame, loadReel, swapReel, isSwapping } from './reel.js';

const STORAGE_KEY = 'memex2000_guided';
const GUIDE_IDS = ['g01', 'g02', 'g03'];

let guideActive = false;
let reopenedFromArchive = false;
let savedArchiveIdx = 0;
let toastTimer = null;

const latestArchiveIdx = () => Math.max(0, PAPER.length - 1);
const archiveStartIdx = () => reopenedFromArchive ? savedArchiveIdx : latestArchiveIdx();

export function hasSeenGuide(){
  try { return localStorage.getItem(STORAGE_KEY) === '1'; } catch (e) { return false; }
}
function markGuideSeen(){
  try { localStorage.setItem(STORAGE_KEY, '1'); } catch (e) {}
}
export function isGuideActive(){
  return guideActive;
}

/* ---------- 単色線画 SVG（装置マニュアル図版） ---------- */
const SVG_REEL = `
<svg viewBox="0 0 136 68" class="g-svg" aria-hidden="true">
  <rect x="6" y="10" width="124" height="48" stroke="currentColor" stroke-width="1" stroke-dasharray="2 2" opacity=".45" fill="none"/>
  <g opacity=".6">
    <rect x="12" y="13" width="6" height="4" fill="currentColor"/><rect x="26" y="13" width="6" height="4" fill="currentColor"/>
    <rect x="40" y="13" width="6" height="4" fill="currentColor"/><rect x="54" y="13" width="6" height="4" fill="currentColor"/>
    <rect x="68" y="13" width="6" height="4" fill="currentColor"/><rect x="82" y="13" width="6" height="4" fill="currentColor"/>
    <rect x="96" y="13" width="6" height="4" fill="currentColor"/><rect x="110" y="13" width="6" height="4" fill="currentColor"/>
    <rect x="12" y="51" width="6" height="4" fill="currentColor"/><rect x="26" y="51" width="6" height="4" fill="currentColor"/>
    <rect x="40" y="51" width="6" height="4" fill="currentColor"/><rect x="54" y="51" width="6" height="4" fill="currentColor"/>
    <rect x="68" y="51" width="6" height="4" fill="currentColor"/><rect x="82" y="51" width="6" height="4" fill="currentColor"/>
    <rect x="96" y="51" width="6" height="4" fill="currentColor"/><rect x="110" y="51" width="6" height="4" fill="currentColor"/>
  </g>
  <rect x="14" y="21" width="26" height="26" stroke="currentColor" stroke-width="1" opacity=".45" fill="none"/>
  <rect x="47" y="20" width="42" height="28" stroke="currentColor" stroke-width="1.5" fill="rgba(255,210,150,.08)"/>
  <line x1="53" y1="27" x2="83" y2="27" stroke="currentColor" stroke-width="1.2"/>
  <line x1="53" y1="33" x2="79" y2="33" stroke="currentColor" stroke-width="1" opacity=".7"/>
  <line x1="53" y1="39" x2="75" y2="39" stroke="currentColor" stroke-width="1" opacity=".7"/>
  <rect x="96" y="21" width="26" height="26" stroke="currentColor" stroke-width="1" opacity=".45" fill="none"/>
  <path d="M25 34 L19 34 M22 31 L19 34 L22 37" stroke="currentColor" stroke-width="1.3" fill="none"/>
  <path d="M111 34 L117 34 M114 31 L117 34 L114 37" stroke="currentColor" stroke-width="1.3" fill="none"/>
</svg>`;

const SVG_DIGUI = `
<svg viewBox="0 0 136 68" class="g-svg" aria-hidden="true">
  <line x1="12" y1="14" x2="44" y2="14" stroke="currentColor" stroke-width="1" opacity=".6"/>
  <rect x="47" y="10" width="34" height="8" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2.5 1.5" fill="rgba(255,210,150,.14)"/>
  <line x1="84" y1="14" x2="124" y2="14" stroke="currentColor" stroke-width="1" opacity=".6"/>
  <polyline points="60,25 64,21 68,25" stroke="currentColor" stroke-width="1.3" fill="none"/>
  <rect x="14" y="25" width="108" height="28" stroke="currentColor" stroke-width="1.2" fill="rgba(255,210,150,.07)"/>
  <line x1="14" y1="25" x2="14" y2="53" stroke="currentColor" stroke-width="2.6"/>
  <text x="20" y="35" fill="currentColor" font-family="monospace" font-size="7.5">CH-2</text>
  <line x1="44" y1="33" x2="114" y2="33" stroke="currentColor" stroke-width="1.1"/>
  <line x1="20" y1="41" x2="108" y2="41" stroke="currentColor" stroke-width="1" opacity=".7"/>
  <line x1="20" y1="47" x2="92" y2="47" stroke="currentColor" stroke-width="1" opacity=".7"/>
  <line x1="12" y1="60" x2="124" y2="60" stroke="currentColor" stroke-width="1" opacity=".55"/>
</svg>`;

const SVG_FOCUS = `
<svg viewBox="0 0 136 68" class="g-svg" aria-hidden="true">
  <path d="M22 18 V12 H28 M58 12 H64 V18 M22 36 V42 H28 M58 42 H64 V36" stroke="currentColor" stroke-width="1.3" fill="none"/>
  <circle cx="43" cy="27" r="9" stroke="currentColor" stroke-width="1.2" fill="none"/>
  <circle cx="43" cy="27" r="2" fill="currentColor"/>
  <line x1="30" y1="27" x2="33" y2="27" stroke="currentColor" stroke-width="1"/>
  <line x1="53" y1="27" x2="56" y2="27" stroke="currentColor" stroke-width="1"/>
  <line x1="74" y1="38" x2="106" y2="38" stroke="currentColor" stroke-width="1.2" opacity=".7"/>
  <rect x="87" y="33" width="6" height="10" stroke="currentColor" stroke-width="1.2" fill="rgba(255,210,150,.2)"/>
  <rect x="110" y="33" width="14" height="10" stroke="currentColor" stroke-width="1.1" fill="none"/>
  <text x="112.5" y="40.5" fill="currentColor" font-family="monospace" font-size="7">AF</text>
  <text x="18" y="57" fill="currentColor" font-family="monospace" font-size="7.5" opacity=".75">OPTICAL FOCUS / AF</text>
</svg>`;

const SVG_NOTE = `
<svg viewBox="0 0 136 68" class="g-svg" aria-hidden="true">
  <line x1="12" y1="12" x2="40" y2="12" stroke="currentColor" stroke-width="1" opacity=".6"/>
  <rect x="42" y="8" width="40" height="8" fill="rgba(207,219,230,.3)"/>
  <line x1="42" y1="12" x2="82" y2="12" stroke="#cfdbe6" stroke-width="1.2"/>
  <line x1="84" y1="12" x2="124" y2="12" stroke="currentColor" stroke-width="1" opacity=".6"/>
  <rect x="66" y="19" width="32" height="10" stroke="#cfdbe6" stroke-width="1" fill="rgba(14,10,6,.9)"/>
  <text x="70" y="26.5" fill="#cfdbe6" font-size="7">✎ 注釈</text>
  <rect x="14" y="34" width="108" height="26" stroke="#cfdbe6" stroke-width="1" fill="rgba(207,219,230,.06)"/>
  <line x1="14" y1="34" x2="14" y2="60" stroke="#cfdbe6" stroke-width="2.4"/>
  <line x1="22" y1="41" x2="58" y2="41" stroke="#cfdbe6" stroke-width="1" opacity=".6"/>
  <rect x="21" y="45" width="94" height="11" stroke="#cfdbe6" stroke-width=".8" opacity=".7" fill="none"/>
  <line x1="25" y1="50.5" x2="72" y2="50.5" stroke="#cfdbe6" stroke-width="1.1"/>
</svg>`;

function buildGuideDocs(){
  const skipOrBackLabel = reopenedFromArchive ? '資料閲覧へ戻る ▸' : '案内を省略して閲覧を開始';
  const startBtnLabel = reopenedFromArchive ? '資料閲覧へ戻る ▸' : '閲覧を開始する ▸';
  const preChecked = reopenedFromArchive || hasSeenGuide();

  registerExtraDocs({
    gsample: {
      kind: 'record',
      year: '2000',
      src: 'MEMEX 2000 機構解説',
      sec: '動作サンプル',
      title: '行間展開技術「digui」の動作例',
      body: [
        'このように閲覧中の画面を切り替えることなく、選択した語句の直下に行間が開き、別フィルムの関連資料が直接投影されます。展開された資料の中にさらに索引語句がある場合は、重ねて掘り下げることもできます。',
        '枠の右上にある「×」ボタン、または元の点線の語句をもう一度押すと閉じます。',
      ],
    },
    g01: {
      kind: 'record',
      year: '2000',
      badge: '01 / 03',
      shortLabel: 'GUIDE 01',
      markLabel: '01 案内',
      src: 'MEMEX 2000 — 光学式情報記録閲覧装置',
      sec: '初回利用案内',
      title: 'ご利用の皆様へ',
      customHtml: `
        <div class="g-plate mono">
          <span>OPTICAL INFORMATION ARCHIVE SYSTEM // MODEL MEMEX 2000</span>
          <span>INSTRUCTION FILM · 01/03</span>
        </div>
        <div class="para g-lead">MEMEX 2000をご利用いただき、誠にありがとうございます。</div>
        <div class="para">本装置では、全国の新聞、刊行物および各種記録資料を閲覧することができます。</div>
        <div class="para">新しい情報展開技術「digui」により、閲覧中の資料から関連する記録を直接参照することができます。</div>
        <div class="para">ご利用に先立ち、基本操作および利用上の注意事項をご確認ください。</div>
        <div class="g-actions">
          <button type="button" class="g-btn subtle" data-g-act="skip">${skipOrBackLabel}</button>
          <button type="button" class="g-btn primary" data-g-act="next">基本操作案内へ ▸</button>
        </div>`,
    },
    g02: {
      kind: 'record',
      year: '2000',
      badge: '02 / 03',
      shortLabel: 'GUIDE 02',
      markLabel: '02 操作',
      src: 'MEMEX 2000 — 取扱説明書（抜粋）',
      sec: '操作要領',
      title: '基本操作案内',
      customHtml: `
        <div class="g-manual">
          <div class="g-card">
            <div class="g-fig">${SVG_REEL}</div>
            <div class="g-desc">
              <div class="g-h">1. 資料の送り操作</div>
              <div class="para">下部の「巻戻し／巻送り」ボタン、画面の左右スワイプ（矢印キー）、またはフィルム帯目盛りのドラッグ・長押しで、閲覧する記録フィルムを切り替えられます。</div>
            </div>
          </div>
          <div class="g-card">
            <div class="g-fig">${SVG_DIGUI}</div>
            <div class="g-desc">
              <div class="g-h">2. 関連資料の展開 — digui</div>
              <div class="para">点線の下線が付いた語句を選択すると、関連する記録が文章の行間に直接展開されます（ここを押して試せます：<span class="lk" data-to="gsample" data-word="連想索引の動作例" data-yr="2000" tabindex="0" role="button" aria-expanded="false">連想索引の動作例</span>）。</div>
            </div>
          </div>
          <div class="g-card">
            <div class="g-fig">${SVG_FOCUS}</div>
            <div class="g-desc">
              <div class="g-h">3. 焦点の調整</div>
              <div class="para">フィルムの停止時に自動で合焦します。不鮮明な場合は、下部の FOCUS 調整器または AF を操作してください。</div>
            </div>
          </div>
          <div class="g-card">
            <div class="g-fig">${SVG_NOTE}</div>
            <div class="g-desc">
              <div class="g-h">4. 利用者記録 — 注釈・追記</div>
              <div class="para">本文を選択して「✎ 注釈」を押すと、選んだ箇所に注釈を書き込めます。以前の利用者が残した「▍前利用者のメモ」には「✎ 追記」で続きを書き足せます。記録は次回以降も参照できます<span style="white-space:nowrap">（利用規約 第4条）</span>。</div>
            </div>
          </div>
        </div>
        <div class="g-actions">
          <button type="button" class="g-btn subtle" data-g-act="prev">◂ ご利用案内へ</button>
          <button type="button" class="g-btn primary" data-g-act="next">資料閲覧利用規約へ ▸</button>
        </div>`,
    },
    g03: {
      kind: 'record',
      year: '2000',
      badge: '03 / 03',
      shortLabel: 'GUIDE 03',
      markLabel: '03 規約',
      src: '資料閲覧室 運用規定',
      date: '2000年4月1日 改訂',
      title: '資料閲覧利用規約',
      customHtml: `
        <div class="g-terms">
          <div class="g-clause"><b>第1条　利用目的</b><div class="para">本装置は、情報の閲覧、調査および学術研究を目的としてご利用いただけます。</div></div>
          <div class="g-clause"><b>第2条　資料の公開区分</b><div class="para">収録資料は、関係法令および資料提供元の定める公開区分に従って提供されます。一部の資料は閲覧または複製が制限されています。</div></div>
          <div class="g-clause"><b>第3条　資料の取扱い</b><div class="para">研究閲覧用資料の転載および第三者への提供については、所定の手続きが必要です。</div></div>
          <div class="g-clause"><b>第4条　利用者記録</b><div class="para">本装置に保存された注釈および調査記録は、次回以降の利用時に参照することができます。</div>
            <button type="button" class="g-btn subtle g-erase" data-g-act="erase">利用者記録を消去</button></div>
          <div class="g-clause"><b>第5条　関係法令</b><div class="para">本装置の利用にあたっては、外国干渉防止法その他の関係法令を遵守してください。</div></div>
        </div>
        <div class="g-confirm">
          <label class="g-check">
            <input type="checkbox" id="termsCheck" ${preChecked ? 'checked' : ''}>
            <span class="g-box"></span>
            <span>上記の利用規約を確認しました。</span>
          </label>
          <div class="g-actions">
            <button type="button" class="g-btn subtle" data-g-act="prev">◂ 基本操作案内へ</button>
            <button type="button" class="g-btn primary" data-g-act="start" id="startArchiveBtn" ${preChecked ? '' : 'disabled'}>${startBtnLabel}</button>
          </div>
        </div>`,
    },
  });
}

function syncGuideButton(){
  const btn = $('guideBtn');
  if (!btn) return;
  if (guideActive){
    btn.textContent = reopenedFromArchive ? '本編へ戻る ▸' : '案内をスキップ ▸▸';
    btn.title = reopenedFromArchive ? '元の新聞フィルムへ戻ります' : '案内を省略して資料閲覧を開始します';
    btn.classList.add('active-guide');
  } else {
    btn.textContent = '利用案内';
    btn.title = '装置の取扱説明・利用規約フィルムを表示します';
    btn.classList.remove('active-guide');
  }
}

export function showReadyToast(msg){
  const el = $('readyToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

export function openGuideReel({ fromArchive = false, animate = false } = {}){
  if (animate && isSwapping()) return;
  if (fromArchive && !guideActive) savedArchiveIdx = curIdx;
  reopenedFromArchive = fromArchive;
  guideActive = true;
  buildGuideDocs();
  const opts = {
    startIdx: 0,
    codePrefix: 'SYSTEM GUIDE // FRAME',
    codeSuffix: '',
    footLeft: i => `GUIDE · PAGE ${String(i + 1).padStart(2, '0')} / 03`,
    footRight: 'MEMEX 2000 取扱説明フィルム',
    isGuide: true,
    animate: false,
  };
  if (animate) swapReel(GUIDE_IDS, opts);
  else loadReel(GUIDE_IDS, opts);
  syncGuideButton();
}

export function openArchiveReel({ startIdx = latestArchiveIdx(), animate = false, announce = false } = {}){
  if (animate && isSwapping()) return;
  const wasFirstTime = !reopenedFromArchive && guideActive;
  const toastMsg = '閲覧準備が完了しました。MEMEX 2000による資料閲覧をお楽しみください。';
  markGuideSeen();
  guideActive = false;
  syncGuideButton();
  if (animate){
    swapReel(PAPER, {
      startIdx,
      onSettled: () => {
        if (announce && wasFirstTime) showReadyToast(toastMsg);
      },
    });
  } else {
    loadReel(PAPER, { startIdx, animate: false });
    if (announce && wasFirstTime) showReadyToast(toastMsg);
  }
}

/* 案内フレーム内のボタン・チェックボックス操作（イベント委譲） */
strip.addEventListener('click', e => {
  const actBtn = e.target.closest('[data-g-act]');
  if (!actBtn) return;
  const act = actBtn.dataset.gAct;
  if (act === 'next') goToFrame(curIdx + 1);
  else if (act === 'prev') goToFrame(curIdx - 1);
  else if (act === 'erase'){
    // 誤操作を防ぐため2回押しで確定。閲覧の痕跡と利用者記録（注釈・追記）をまとめて消す
    if (actBtn.dataset.armed !== '1'){
      actBtn.dataset.armed = '1';
      actBtn.textContent = 'もう一度押すと消去します';
      actBtn.classList.add('armed');
      return;
    }
    clearTrail();
    clearNotes();
    document.querySelectorAll('#strip .nchip, #strip .note-dig, #strip .mtxt-add').forEach(el => el.remove());
    actBtn.textContent = '利用者記録を消去しました';
    actBtn.disabled = true;
    actBtn.classList.remove('armed');
    showReadyToast('利用者記録（閲覧の痕跡・注釈）を消去しました。');
  }
  else if (act === 'skip'){
    openArchiveReel({ startIdx: archiveStartIdx(), animate: true, announce: false });
  } else if (act === 'start' && !actBtn.disabled){
    openArchiveReel({ startIdx: archiveStartIdx(), animate: true, announce: true });
  }
});

strip.addEventListener('change', e => {
  if (e.target && e.target.id === 'termsCheck'){
    focusLockSound();
    const startBtn = $('startArchiveBtn');
    if (startBtn) startBtn.disabled = !e.target.checked;
  }
});

export function toggleGuideFromTopBar(){
  if (guideActive){
    openArchiveReel({ startIdx: archiveStartIdx(), animate: true, announce: false });
  } else {
    openGuideReel({ fromArchive: true, animate: true });
  }
}
