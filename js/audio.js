/* ---------- 効果音（CC0実音＋Web Audio合成のハイブリッド） ---------- */
let muted = false, audioCtx = null;
let noiseBuf = null;
let fanMaster = null, fanSynthGain = null, fanSampleGain = null, fanProjectorSrc = null;

const SAMPLES = {
  projector: '../audio/projector-8mm.mp3',
  vcrInsert: '../audio/vcr-insert.mp3',
  servo: '../audio/servo.mp3',
  clank: '../audio/clank1.wav',
  lightclunk: '../audio/lightclunk1.wav',
  rattle: '../audio/rattle1.wav',
  squeakyClick: '../audio/squeakyclick1.wav',
  shutter: '../audio/camera-shutter.mp3',
};
const sampleBufs = {}, sampleLoads = {};

function ctx(){
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}
function ac(){
  const c = ctx();
  if (c.state === 'suspended') c.resume().catch(() => {});
  return c;
}
function loadSample(name){
  if (sampleLoads[name]) return sampleLoads[name];
  const url = new URL(SAMPLES[name], import.meta.url);
  sampleLoads[name] = fetch(url)
    .then(r => {
      if (!r.ok) throw new Error(`audio sample ${name}: ${r.status}`);
      return r.arrayBuffer();
    })
    .then(buf => ctx().decodeAudioData(buf))
    .then(buf => {
      sampleBufs[name] = buf;
      return buf;
    })
    .catch(() => null);
  return sampleLoads[name];
}
Object.keys(SAMPLES).forEach(loadSample);

function getNoiseBuf(c){
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
  const len = c.sampleRate * 2;
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

/* 実音サンプルの再生。読み込みが間に合わない場合は合成音だけでフォールバックする */
function playSample(name, opts = {}){
  if (muted) return null;
  const buf = sampleBufs[name];
  if (!buf){
    loadSample(name);
    return null;
  }
  try {
    const c = ac();
    const t = opts.when ?? c.currentTime;
    const rate = opts.rate ?? 1;
    const offset = Math.min(opts.offset ?? 0, Math.max(0, buf.duration - 0.01));
    const slice = Math.max(0.01, Math.min(opts.duration ?? buf.duration, buf.duration - offset));
    const outDur = slice / rate;

    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    if (opts.detune) src.detune.value = opts.detune;

    let node = src;
    if (opts.highpass){
      const hp = c.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = opts.highpass;
      node.connect(hp); node = hp;
    }
    if (opts.lowpass){
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = opts.lowpass;
      node.connect(lp); node = lp;
    }

    const g = c.createGain();
    const vol = Math.max(0.0002, opts.volume ?? 0.2);
    const attack = Math.min(opts.attack ?? 0.002, Math.max(0.001, outDur * 0.35));
    const release = Math.min(opts.release ?? 0.025, Math.max(0.004, outDur * 0.45));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    const releaseAt = t + Math.max(attack, outDur - release);
    g.gain.setValueAtTime(vol, releaseAt);
    g.gain.exponentialRampToValueAtTime(0.0001, t + outDur);

    node.connect(g).connect(c.destination);
    src.start(t, offset, slice);
    return { src, gain: g, end: t + outDur };
  } catch (e) {
    return null;
  }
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

/* 起動時の冷却ファン立ち上がり。筐体の合成ノイズに、実写映写機の駆動音を薄く重ねる */
export function startFan(){
  try {
    if (fanMaster) return;
    const c = ac(), t = c.currentTime;
    fanMaster = c.createGain();
    fanMaster.gain.value = muted ? 0.0001 : 1;
    fanMaster.connect(c.destination);

    const n = c.createBufferSource();
    n.buffer = getNoiseBuf(c); n.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(150, t);
    lp.frequency.exponentialRampToValueAtTime(460, t + 0.7);
    lp.frequency.exponentialRampToValueAtTime(285, t + 3.6);
    const bp = c.createBiquadFilter();
    bp.type = 'peaking'; bp.frequency.value = 210; bp.Q.value = 1.6; bp.gain.value = 4;
    fanSynthGain = c.createGain();
    fanSynthGain.gain.setValueAtTime(0.0001, t);
    fanSynthGain.gain.linearRampToValueAtTime(0.046, t + 0.45);
    fanSynthGain.gain.linearRampToValueAtTime(0.041, t + 1.5);
    fanSynthGain.gain.linearRampToValueAtTime(0.013, t + 3.8);
    n.connect(lp).connect(bp).connect(fanSynthGain).connect(fanMaster);
    n.start(t);

    playSample('lightclunk', { volume: 0.08, rate: 0.8, offset: 0.07, duration: 0.22, lowpass: 2400 });

    loadSample('projector').then(buf => {
      if (!buf || !fanMaster || fanProjectorSrc) return;
      const now = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = 3.15;
      src.loopEnd = 9.65;
      src.playbackRate.setValueAtTime(0.84, now);
      src.playbackRate.linearRampToValueAtTime(0.68, now + 3.9);
      const hp = c.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 70;
      const lp2 = c.createBiquadFilter();
      lp2.type = 'lowpass';
      lp2.frequency.setValueAtTime(1180, now);
      lp2.frequency.exponentialRampToValueAtTime(720, now + 3.8);
      fanSampleGain = c.createGain();
      fanSampleGain.gain.setValueAtTime(0.0001, now);
      fanSampleGain.gain.linearRampToValueAtTime(0.12, now + 0.55);
      fanSampleGain.gain.linearRampToValueAtTime(0.105, now + 1.6);
      fanSampleGain.gain.linearRampToValueAtTime(0.038, now + 4.1);
      src.connect(hp).connect(lp2).connect(fanSampleGain).connect(fanMaster);
      src.start(now, 3.15);
      fanProjectorSrc = src;
    });
  } catch (e) {}
}

/* スイッチ音の実音を先に読み込む（カーソルが乗った時点で。読み込み前に押された場合は合成音だけ鳴る） */
export function preloadSwitchSound(){
  loadSample('lightclunk');
}

/* 陶器のロッカースイッチを倒す軽い「カチッ」 */
export function rockerSwitchSound(){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    playSample('lightclunk', { volume: 0.22, rate: 1.35, offset: 0, duration: 0.16, highpass: 400, lowpass: 7000 });
    mechClick(c, t, 3800, 2.4, 0.010, 0.16, 0, 0);
    mechClick(c, t + 0.012, 2100, 2.0, 0.016, 0.10, 0, 0);
  } catch (e) {}
}

/* 起動ランプ点灯の大きめな「カッチ！」機械リレー／トグルスイッチ音 */
export function heavySwitchClick(){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    playSample('clank', { volume: 0.36, rate: 0.86, offset: 0.04, duration: 0.31, highpass: 90, lowpass: 4300 });
    mechClick(c, t, 3100, 1.8, 0.016, 0.24, 155, 0.10);
    mechClick(c, t + 0.014, 1450, 2.2, 0.028, 0.22, 105, 0.13);
    mechClick(c, t + 0.026, 4200, 2.5, 0.014, 0.11, 0, 0);
  } catch (e) {}
}

/* レンズ合焦の乾いた小さな「コツッ」 */
export function focusLockSound(){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    playSample('squeakyClick', { volume: 0.075, rate: 1.7, offset: 0.08, duration: 0.19, highpass: 320, lowpass: 5200 });
    mechClick(c, t, 1850, 3.0, 0.013, 0.06, 240, 0.022);
  } catch (e) {}
}

/* コマ切替：ラチェット実音＋ゲートロックの金属音 */
export function transportSound(dir){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    const pitch = dir > 0 ? 1.0 : 0.88;
    playSample('projector', { volume: 0.045, rate: 1.5 * pitch, offset: 3.4 + Math.random() * 4.8, duration: 0.13, highpass: 140, lowpass: 2300, release: 0.018 });
    playSample('rattle', { volume: 0.15, rate: 1.38 * pitch, offset: 0.08, duration: 0.28, highpass: 180, lowpass: 5200 });
    playSample('lightclunk', { when: t + 0.105, volume: 0.16, rate: 1.08 * pitch, offset: 0.085, duration: 0.22, highpass: 90, lowpass: 3900 });
    mechClick(c, t, 2800 * pitch, 2.2, 0.014, 0.10, 210, 0.04);
    mechClick(c, t + 0.125, 2450 * pitch, 1.9, 0.02, 0.18, 185, 0.10);
    mechClick(c, t + 0.144, 1280 * pitch, 2.1, 0.028, 0.16, 125, 0.105);
  } catch (e) {}
}

/* 連続送り中のスプロケット歯送り「カチッ」 */
export function sprocketTick(speed){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    const rate = 1.55 + Math.min(0.55, speed * 0.045);
    playSample('rattle', {
      volume: 0.045,
      rate,
      offset: 0.09 + Math.random() * 0.18,
      duration: 0.065,
      highpass: 320,
      lowpass: 4800,
      release: 0.012,
    });
    const f = 2100 + Math.min(700, speed * 180);
    mechClick(c, t, f, 2.5, 0.012, 0.085, 240, 0.024);
  } catch (e) {}
}

/* 分割投影の開閉：カメラシャッター実音＋プリズム駆動の小型サーボ */
export function splitSound(depth, isCore, closing){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    if (closing){
      playSample('shutter', { volume: 0.12, rate: 1.55, offset: 0.075, duration: 0.13, highpass: 240, lowpass: 5600 });
      mechClick(c, t, 2200, 2.0, 0.016, 0.11, 190, 0.04);
      mechClick(c, t + 0.02, 1400, 2.3, 0.022, 0.09, 145, 0.035);
      return;
    }
    const base = isCore ? 0.85 : 1.0;
    playSample('servo', { volume: 0.034, rate: 1.7 * base, offset: 0.02, duration: 0.33, lowpass: 2800, release: 0.04 });
    playSample('shutter', { when: t + 0.032, volume: isCore ? 0.17 : 0.14, rate: 1.12 * base, offset: 0.075, duration: 0.15, highpass: 210, lowpass: 5600 });
    mechClick(c, t, 3100 * base, 1.9, 0.016, 0.13, 220, 0.052);
    mechClick(c, t + 0.022, 1750 * base, 2.1, 0.026, isCore ? 0.18 : 0.13, 150, isCore ? 0.085 : 0.06);
  } catch (e) {}
}

/* リール丸ごと入れ替え：シャッター閉鎖＋高速巻取り → カートリッジ装填「ガコン！」 → 先端送り込み */
export function reelSwapSound(){
  if (muted) return;
  try {
    const c = ac(), t = c.currentTime;
    playSample('shutter', { volume: 0.15, rate: 1.32, offset: 0.075, duration: 0.15, highpass: 180, lowpass: 5400 });
    mechClick(c, t, 2900, 1.9, 0.018, 0.15, 180, 0.065);
    mechClick(c, t + 0.018, 1600, 2.2, 0.024, 0.12, 130, 0.06);

    const wh = c.createBufferSource();
    wh.buffer = getNoiseBuf(c);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(190, t + 0.03);
    bp.frequency.exponentialRampToValueAtTime(460, t + 0.27);
    const wg = c.createGain();
    wg.gain.setValueAtTime(0.0001, t + 0.03);
    wg.gain.linearRampToValueAtTime(0.075, t + 0.08);
    wg.gain.exponentialRampToValueAtTime(0.0001, t + 0.29);
    wh.connect(bp).connect(wg).connect(c.destination);
    wh.start(t + 0.03, 0.2, 0.28);
    for (let i = 0; i < 6; i++){
      mechClick(c, t + 0.04 + i * 0.034, 2150 + i * 135, 2.7, 0.009, 0.055, 250, 0.012);
    }

    playSample('vcrInsert', { when: t + 0.24, volume: 0.34, rate: 1.06, offset: 0.98, duration: 0.66, highpass: 80, lowpass: 5200, release: 0.05 });
    playSample('clank', { when: t + 0.68, volume: 0.11, rate: 0.94, offset: 0.11, duration: 0.2, highpass: 90, lowpass: 3300 });
    mechClick(c, t + 0.69, 1180, 1.8, 0.03, 0.18, 92, 0.12);
    mechClick(c, t + 0.72, 2750, 2.1, 0.018, 0.13, 165, 0.065);
    for (let i = 0; i < 3; i++){
      mechClick(c, t + 0.78 + i * 0.027, 2050 - i * 70, 2.5, 0.011, 0.065, 220, 0.016);
    }
  } catch (e) {}
}

/* 自動起動後に音声再生が保留されている場合、最初の操作でAudioContextを解放する */
export function unlockAudio(){
  try { ac(); } catch (e) {}
}

/* ミュート切替（冷却ファンの常駐音も追従させる）。切替後の状態を返す */
export function toggleMute(){
  muted = !muted;
  if (fanMaster && audioCtx){
    fanMaster.gain.setTargetAtTime(muted ? 0.0001 : 1, audioCtx.currentTime, 0.08);
  }
  return muted;
}
