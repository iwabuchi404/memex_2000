/* 複数モジュールで共有する DOM 要素の参照（type="module" は defer 実行なので DOM 構築後に評価される） */
import { $ } from './util.js';

export const stage = $('stage'), strip = $('strip'), gate = $('gate'), reticle = $('reticle');
export const spTop = $('spTop'), spBot = $('spBot');
export const reelTrack = $('reelTrack'), reelMarks = $('reelMarks'), reelThumb = $('reelThumb'), reelPtr = $('reelPtr');
