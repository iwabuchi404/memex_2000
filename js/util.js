/* 共通ユーティリティ：テキスト整形・段落生成 */
import { DOCS } from './data.js';

export const $ = id => document.getElementById(id);
export const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// リンク記法 [[表示語|id]]（scripts/lib/content.mjs の LINK と同じ定義を保つこと）
const LINK = /\[\[([^|\]]+)\|([a-z0-9]+)\]\]/g;
export const fmt = s => esc(s).replace(/&lt;br&gt;/g,'<br>')
  .replace(LINK, (m,w,id) => `<span class="lk" data-to="${id}" data-word="${esc(w)}" data-yr="${esc(DOCS[id]?.year || '----')}" tabindex="0" role="button" aria-expanded="false">${w}</span>`)
  .replace(/■+/g, m => `<span class="rd">${m}</span>`);
export const fmtTitle = t => t.split('　').map(seg => `<span class="nw">${esc(seg)}</span>`).join('　');
export const metaOf = d => [d.src,d.date,d.sec].filter(Boolean).join('　');
export const shortDate = d => {
  const m = (d.date || '').match(/(\d+)月(\d+)日/);
  return m ? `${m[1]}/${m[2]}` : d.year || '--';
};
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 中核資料（開くとレチクルが脈動し、強調表示される）は content の frontmatter `core: true` で指定
export const CORE_IDS = new Set(Object.keys(DOCS).filter(id => DOCS[id].core));

/* ---------- 段落生成 ---------- */
export function renderParagraphs(d, docId){
  const memoIdx = d.memo ? Math.min(d.memoAnchor ?? (d.body.length - 1), d.body.length - 1) : -1;
  return d.body.map((p, idx) => {
    const chip = idx === memoIdx
      ? `<span class="mchip" data-memo-for="${esc(docId)}" tabindex="0" role="button" aria-expanded="false">前利用者のメモ</span>`
      : '';
    return `<div class="para" data-pidx="${idx}">${fmt(p)}${chip}</div>`;
  }).join('');
}
