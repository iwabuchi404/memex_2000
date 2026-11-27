/* ---------- 効果音（ランプ点灯・光学合焦・分割投影プリズム） ---------- */
let muted = false, audioCtx = null;
let noiseBuf = null, fanGain = null;
function ac(){
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
function getNoiseBuf(c){
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  const len = c.sampleRate * 2;
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
/* 機械的なクリック／衝突音（電子音を使わずフィルタ済みノイズ＋短い筐体衝撃で作る） */
function mechClick(c, when, freq, q, dur, vol, thudFreq, thudVol){
  const n = c.createBufferSource();
  n.buffer = getNoiseBuf(c);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.setValueAtTime(freq, when); bp.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(vol, when + 0.0012);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  n.connect(bp).connect(g).connect(c.destination);
  n.start(when, Math.random() * 1.4, dur + 0.01);

  if (thudFreq && thudVol){
    const o = c.createOscillator(), og = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(thudFreq, when);
    o.frequency.exponentialRampToValueAtTime(Math.max(42, thudFreq * 0.36), when + 0.026);
    og.gain.setValueAtTime(thudVol, when);
    og.gain.exponentialRampToValueAtTime(0.0001, when + 0.03);
    o.connect(og).connect(c.destination);
    o.start(when); o.stop(when + 0.034);
  }
}
/* 起動時の冷却ファン立ち上がり（以後うっすらと筐体内で回り続ける） */
export function startFan(){
  try {
    const c = ac(), t = c.currentTime;
    const n = c.createBufferSource();
    n.buffer = getNoiseBuf(c); n.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(125, t);
    lp.frequency.exponentialRampToValueAtTime(360, t + 0.85);
    const bp = c.createBiquadFilter();
    bp.type = 'peaking'; bp.frequency.value = 210; bp.Q.value = 1.6; bp.gain.value = 4;
    fanGain = c.createGain();
    fanGain.gain.setValueAtTime(0.0001, t);
    fanGain.gain.linearRampToValueAtTime(muted ? 0.0001 : 0.038, t + 0.55);
    fanGain.gain.linearRampToValueAtTime(muted ? 0.0001 : 0.022, t + 1.6);
    n.connect(lp).connect(bp).connect(fanGain).connect(c.destination);
    n.start(t);
  } catch (e) {}
}
/* 起動ランプ点灯の大きめな「カッチ！」機械リレー／トグルスイッチ音 */
export function heavySwitchClick(){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    mechClick(c, t, 3100, 1.8, 0.016, 0.34, 155, 0.14);
    mechClick(c, t + 0.014, 1450, 2.2, 0.028, 0.28, 105, 0.16);
    mechClick(c, t + 0.022, 4200, 2.5, 0.014, 0.18, 0, 0);
  } catch (e) {}
}
/* レンズ合焦の乾いた小さな「コツッ」 */
export function focusLockSound(){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    mechClick(c, t, 1850, 3.0, 0.013, 0.075, 240, 0.028);
  } catch (e) {}
}
/* コマ切替：カメラのフィルム巻き上げ（ジジッ）＋ゲートロック（ガチャッ！） */
export function transportSound(dir){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    const pitch = dir > 0 ? 1.0 : 0.88;
    // 1) 爪外し「カッ」
    mechClick(c, t, 2800 * pitch, 2.2, 0.014, 0.15, 210, 0.055);
    // 2) フィルム巻き上げラチェット「ジジジッ」
    for (let i = 0; i < 4; i++){
      mechClick(c, t + 0.024 + i * 0.021, (1950 + i * 110) * pitch, 2.6, 0.011, 0.095, 290, 0.018);
    }
    // 3) フィルムが次コマに噛み合う「ガチャッ！」
    mechClick(c, t + 0.125, 2450 * pitch, 1.9, 0.02, 0.24, 185, 0.11);
    mechClick(c, t + 0.144, 1280 * pitch, 2.1, 0.028, 0.22, 125, 0.12);
  } catch (e) {}
}
/* 連続送り中のスプロケット歯送り「カチッ」 */
export function sprocketTick(speed){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    const f = 2100 + Math.min(700, speed * 180);
    mechClick(c, t, f, 2.5, 0.012, 0.12, 240, 0.035);
  } catch (e) {}
}
/* 分割投影の開閉：カメラのフォーカルプレーンシャッター風「カシャッ」 */
export function splitSound(depth, isCore, closing){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    if (closing){
      mechClick(c, t, 2200, 2.0, 0.016, 0.15, 190, 0.05);
      mechClick(c, t + 0.02, 1400, 2.3, 0.022, 0.12, 145, 0.045);
      return;
    }
    const base = isCore ? 0.85 : 1.0;
    mechClick(c, t, 3100 * base, 1.9, 0.016, 0.19, 220, 0.07);
    mechClick(c, t + 0.022, 1750 * base, 2.1, 0.026, isCore ? 0.24 : 0.17, 150, isCore ? 0.11 : 0.075);
  } catch (e) {}
}

/* リール丸ごと入れ替え：シャッター閉鎖＋高速巻取り → カートリッジ装填「ガコン！」 → 先端送り込み */
export function reelSwapSound(){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    // 1) シャッター＆爪解除「カシャッ」
    mechClick(c, t, 2900, 1.9, 0.018, 0.22, 180, 0.09);
    mechClick(c, t + 0.018, 1600, 2.2, 0.024, 0.18, 130, 0.08);
    // 2) 旧フィルム高速巻取りモーター＆スプロケット連打
    const wh = c.createBufferSource();
    wh.buffer = getNoiseBuf(c);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(190, t + 0.03);
    bp.frequency.exponentialRampToValueAtTime(460, t + 0.27);
    const wg = c.createGain();
    wg.gain.setValueAtTime(0.0001, t + 0.03);
    wg.gain.linearRampToValueAtTime(0.085, t + 0.08);
    wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.29);
    wh.connect(bp).connect(wg).connect(c.destination);
    wh.start(t + 0.03, 0.2, 0.28);
    for (let i = 0; i < 8; i++){
      mechClick(c, t + 0.04 + i * 0.027, 2150 + i * 135, 2.7, 0.009, 0.085, 250, 0.015);
    }
    // 3) 新カートリッジ装填の重い金属ロック「ガコンッ・カチャ！」
    mechClick(c, t + 0.31, 1180, 1.8, 0.034, 0.32, 92, 0.20);
    mechClick(c, t + 0.345, 2750, 2.1, 0.018, 0.24, 165, 0.11);
    mechClick(c, t + 0.368, 3800, 2.4, 0.014, 0.16, 0, 0);
    // 4) 新フィルム先端のゲート送り込みラチェット
    for (let i = 0; i < 4; i++){
      mechClick(c, t + 0.415 + i * 0.026, 2050 - i * 70, 2.5, 0.011, 0.10, 220, 0.022);
    }
  } catch (e) {}
}

/* ミュート切替（冷却ファンの常駐音も追従させる）。切替後の状態を返す */
export function toggleMute(){
  muted = !muted;
  if (fanGain && audioCtx){
    fanGain.gain.setTargetAtTime(muted ? 0.0001 : 0.022, audioCtx.currentTime, 0.08);
  }
  return muted;
}