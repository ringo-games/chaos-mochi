/* ============================================================
   餅をつく — Canvas 2D 版
   - 実写の顔・石臼・餅・庭先を Canvas 2D だけで合成（WebGL 非依存）
   - タイミングよく「餅を返す」餅つきゲーム
   ============================================================ */
(() => {
'use strict';

/* ---------------- storage (1項目1キー) ---------------- */
const LS = {
  best: 'chaos_mochi_best',
  bestCombo: 'chaos_mochi_best_combo',
  muted: 'chaos_mochi_muted',
  end: (id) => 'chaos_mochi_end_' + id,
};
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} },
};

/* ---------------- 登場人物 ---------------- */
const PEOPLE = {
  tsukite: {
    name: 'つき手', tag: '無言で杵を振る',
    skin: '#9a7569', hair: '#2c2a29', style: 'short',
    shirt: '#7d7b76', pants: '#3d3c3c',
    portrait: 'portrait_tsukite.jpg',
    mallet: true, sway: 1.6,
  },
  kaeshite: {
    name: '返し手', tag: 'あなた',
    skin: '#8d7166', hair: '#1e1d1e', style: 'long',
    shirt: '#a1937c', apron: '#6c6254', pants: '#494339',
    portrait: 'portrait_kaeshite.jpg',
  },
  intruder_a: {
    name: '知らないおじさん', tag: '当たり前の顔で杵を持っている',
    skin: '#967166', hair: '#8f8d89', style: 'bald',
    shirt: '#56678b', pants: '#3c3f48',
    portrait: 'portrait_intruder_a.jpg',
    mallet: true, sway: 1.35,
  },
  intruder_b: {
    name: '手を伸ばす人', tag: 'ずっと手を伸ばしている',
    skin: '#9c796c', hair: '#232221', style: 'short',
    shirt: '#55555b', pants: '#35353a',
    portrait: 'portrait_intruder_b.jpg',
    mallet: true, sway: 1.9,
  },
  intruder_c: {
    name: '横から入る人', tag: 'なぜか馴染んでいる',
    skin: '#8f7163', hair: '#4b4947', style: 'perm',
    shirt: '#7f6e69', apron: '#8a7b70', pants: '#4a4038',
    portrait: 'portrait_intruder_c.jpg',
    mallet: true, lean: true, sway: 1.25,
  },
};
const INTRUDER_IDS = ['intruder_a', 'intruder_b', 'intruder_c'];
// 全員が PEOPLE の id と顔写真のキーを持つ（群衆はあとで同じ形で足される）
for (const k in PEOPLE) { PEOPLE[k].id = k; PEOPLE[k].face = k; }
const FACE_FILES = {
  tsukite: 'assets/face_tsukite.png',
  kaeshite: 'assets/face_kaeshite.png',
  intruder_a: 'assets/face_intruder_a.png',
  intruder_b: 'assets/face_intruder_b.png',
  intruder_c: 'assets/face_intruder_c.png',
};

/* ---------------- 結末（図鑑） ---------------- */
const ENDINGS = [
  { id: 'zero',   max: 0,        range: '0回',      title: '見学',              line: '臼のまえで、一度も餅を返せなかった。', img: 'tsukite' },
  { id: 'two',    max: 7,        range: '1〜7回',   title: 'まだ二人だった',    line: '三人目は、まだ来なかった。',           img: 'tsukite' },
  { id: 'three',  max: 15,       range: '8〜15回',  title: '三人目が来た',      line: '知らない人が、当たり前の顔で杵を持っている。', img: 'intruder_a' },
  { id: 'five',   max: 23,       range: '16〜23回', title: '五人でついている',  line: 'いつのまにか、臼のまわりが人でいっぱいだ。', img: 'intruder_b' },
  { id: 'six',    max: 31,       range: '24〜31回', title: '誰も喋らない',      line: 'つき手が誰なのか、もう分からない。',   img: 'intruder_c' },
  { id: 'thirty', max: 39,       range: '32〜39回', title: '暮れていく庭',      line: '空はますます暗い。',                   img: 'intruder_b' },
  { id: 'forty',  max: 49,       range: '40〜49回', title: '餅がへらない',      line: 'ついても、ついても。',                 img: 'intruder_a' },
  { id: 'fifty',  max: Infinity, range: '50回〜',   title: '臼のまわりに、全員が集まった', line: 'それでも、餅はうまそうだ。', img: 'intruder_c' },
];
function pickEnding(count) {
  for (const e of ENDINGS) if (count <= e.max) return e;
  return ENDINGS[ENDINGS.length - 1];
}

/* ---------------- ステージの配置（画面に対する割合） ---------------- */
const STAGE = {
  tsukite:  { x: 0.235, g: 0.805, sc: 1.00 },
  kaeshite: { x: 0.590, g: 0.805, sc: 0.97 },
};
const SLOTS = [
  { x: 0.805, g: 0.805, sc: 0.95, from: 'right' }, // 三人目：右からスッと
  { x: 0.128, g: 0.792, sc: 0.88, from: 'left' },  // 四人目：左から
  { x: 0.415, g: 0.760, sc: 0.84, from: 'back' },  // 五人目：うしろから顔を出す
];
const INTRUSION_AT = [8, 16, 24];

/* ---------------- 群衆（五人目までで終わらない） ----------------
   五人目（24回）からは一定回数ごとに誰かが庭先に加わり、上限なく増え続ける。
   顔写真は既存の5種を回し、服の色・身長差・横幅差・顔の左右反転・顔の拡大率を
   組み合わせて、同じ写真でも別人に見えるようにする。 */
const CROWD_FACES = ['tsukite', 'kaeshite', 'intruder_a', 'intruder_b', 'intruder_c'];
// くすんだ色だけ（世界観を壊さないベージュ・灰青・灰茶・灰緑）
const CROWD_PALETTES = [
  { shirt: '#6c6a62', pants: '#3f3d39' },              // 灰
  { shirt: '#4f5872', pants: '#2f3442' },              // くすんだ藍
  { shirt: '#7a6d5f', pants: '#443b32' },              // 灰茶
  { shirt: '#6f6259', pants: '#3d3632' },
  { shirt: '#5c6148', pants: '#34382c' },              // くすんだオリーブ
  { shirt: '#736a63', pants: '#433d39' },
  { shirt: '#5a5560', pants: '#37333c' },              // 灰紫
  { shirt: '#837a6a', pants: '#464136' },              // 薄いベージュ
  { shirt: '#4c5654', pants: '#2d3331' },              // 灰緑
  { shirt: '#6b5f58', pants: '#3c332f' },
  { shirt: '#8a7f74', apron: '#6a6055', pants: '#403a33' },  // エプロン付き
  { shirt: '#5b6470', apron: '#4b5259', pants: '#33363c' },
];
// 増える間隔（6〜8回ごと・少し不揃い）。五人目（24回）のあとから使う。
const CROWD_GAPS = [7, 6, 8, 7, 8, 6, 7, 8, 6, 8];
// 奥の列ほど小さく、地平線側（上）へ寄せる。横は列ごとに少しずらして格子に見せない。
const CROWD_ROWS = [
  { g: 0.744, sc: 0.700, n: 4, off: 0.08, detail: true },
  { g: 0.706, sc: 0.672, n: 5, off: 0.44, detail: true },
  { g: 0.669, sc: 0.645, n: 6, off: 0.12, detail: true },
  { g: 0.633, sc: 0.619, n: 7, off: 0.48, detail: true },
  { g: 0.598, sc: 0.594, n: 8, off: 0.16, detail: true },
  { g: 0.564, sc: 0.570, n: 9, off: 0.52, detail: false },
  { g: 0.531, sc: 0.547, n: 10, off: 0.20, detail: false },
  { g: 0.499, sc: 0.525, n: 11, off: 0.56, detail: false },
  { g: 0.468, sc: 0.504, n: 11, off: 0.24, detail: false },
  { g: 0.438, sc: 0.484, n: 12, off: 0.60, detail: false },
  { g: 0.409, sc: 0.464, n: 12, off: 0.28, detail: false },
  { g: 0.381, sc: 0.445, n: 13, off: 0.62, detail: false },
];
// 遠い列ほど服を背景の灰色へ寄せる量（0〜0.3）
function rowIdxHaze(row) { return Math.min(0.20, row * 0.015); }
const CROWD_SPOTS = (() => {
  const out = [];
  for (let r = 0; r < CROWD_ROWS.length; r++) {
    const row = CROWD_ROWS[r];
    const margin = 0.030 + r * 0.003;
    const span = 1 - margin * 2;
    for (let i = 0; i < row.n; i++) {
      const t = (i + 0.5 + row.off) / row.n;
      let x = margin + span * t;
      x = Math.max(0.018, Math.min(0.982, x));
      // 決まった揺らぎ（毎フレーム変わらない）
      const j = Math.sin((r * 12.9898 + i * 78.233) * 0.7) * 0.5;
      out.push({ x: x + j * 0.024, g: row.g + j * 0.010, sc: row.sc * (0.97 + j * 0.05), row: r });
    }
  }
  return out;
})();
const CROWD_LINES = [
  'さっきの人と、同じ顔に見える',
  '誰も、こちらを見ない',
  '杵を持つ手が、増えていく',
  '少しずつ、背が違う',
  '知らない服の、知らない人',
  'もう、数えるのをやめた',
  '足音もしないのに、いる',
];
// 顔の割り当て：巡回させて同じ人が並ばないようにする
function crowdFace(id) {
  return CROWD_FACES[((id * 2) + 3) % CROWD_FACES.length];
}
function numKanji(n) {
  const d = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n <= 0) return '零';
  if (n < 10) return d[n];
  if (n < 20) return '十' + d[n % 10];
  if (n < 100) return d[Math.floor(n / 10)] + '十' + d[n % 10];
  return String(n);
}

/* ---------------- DOM ---------------- */
const $ = (id) => document.getElementById(id);
const el = {
  screens: {
    title: $('screen-title'), play: $('screen-play'), result: $('screen-result'),
    zukan: $('screen-zukan'), howto: $('screen-howto'),
  },
  btnStart: $('btnStart'), btnZukan: $('btnZukan'), btnHow: $('btnHow'), btnSeries: $('btnSeries'),
  titleRecord: $('titleRecord'), titleCaption: $('titleCaption'), seriesSub: $('seriesSub'),
  hudCount: $('hudCount'), hudCombo: $('hudCombo'), hudLives: $('hudLives'), btnMute: $('btnMute'),
  stageFrame: $('stageFrame'), canvas: $('stage'),
  stageTag: $('stageTag'), stageCaption: $('stageCaption'), captionMain: $('captionMain'), captionSub: $('captionSub'),
  crowdCount: $('crowdCount'), crowdCountNum: $('crowdCountNum'),
  countdown: $('countdown'), countdownMain: $('countdownMain'), countdownSub: $('countdownSub'),
  cueChip: $('cueChip'), judge: $('judge'), timing: $('timing'),
  timingZone: document.querySelector('#timing .timing-zone'),
  timingNotes: Array.prototype.slice.call(document.querySelectorAll('#timing .timing-note')),
  cueLine: $('cueLine'), tapZone: $('tapZone'),
  resTitle: $('resTitle'), resLine: $('resLine'), resCount: $('resCount'), resCombo: $('resCombo'), resBest: $('resBest'),
  resFace: $('resFace'), resFaceCap: $('resFaceCap'), resNote: $('resNote'),
  btnRetry: $('btnRetry'), btnResZukan: $('btnResZukan'), btnResTitle: $('btnResTitle'),
  zukanProgress: $('zukanProgress'), zukanGrid: $('zukanGrid'), btnZukanBack: $('btnZukanBack'),
  btnHowBack: $('btnHowBack'),
  ctx: null,
};

/* ---------------- 音（Web Audio API・控えめ） ---------------- */
const Sound = {
  ctx: null, master: null, noiseBuf: null, muted: false,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.7;
    this.master.connect(this.ctx.destination);
    const len = Math.floor(this.ctx.sampleRate * 1.2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  },
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.7;
  },
  noise(dur, freq, q, gain, type = 'bandpass', when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.03);
  },
  tone(f0, f1, dur, gain, type = 'sine', when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.04);
  },
  dosu(variant) {
    if (variant === 'intruder') {
      // 乱入者の杵：ほんの少し軽く、高い「ぺたん」
      this.tone(128, 50, 0.20, 0.42, 'triangle');
      this.noise(0.13, 310, 0.8, 0.34, 'lowpass');
      this.noise(0.04, 1050, 1.2, 0.07, 'bandpass');
      return;
    }
    this.tone(112, 42, 0.22, 0.5, 'triangle'); this.noise(0.15, 230, 0.7, 0.42, 'lowpass');
  },
  peta(alt) {
    if (alt) { this.noise(0.11, 740, 0.9, 0.20, 'bandpass'); this.tone(168, 106, 0.09, 0.13, 'sine'); return; }
    this.noise(0.11, 820, 0.9, 0.22, 'bandpass'); this.tone(185, 120, 0.09, 0.14, 'sine');
  },
  bon()  { this.tone(72, 36, 0.95, 0.46, 'sine'); this.noise(0.85, 150, 0.6, 0.28, 'lowpass'); },
  // 群衆が一人増える音：静かな足音ひとつ
  arrive() { this.tone(96, 58, 0.30, 0.20, 'sine'); this.noise(0.22, 240, 0.7, 0.16, 'lowpass'); this.noise(0.05, 1200, 1.2, 0.04, 'bandpass'); },
  miss() { this.noise(0.2, 190, 0.6, 0.36, 'lowpass'); this.tone(84, 48, 0.2, 0.26, 'triangle'); },
  click(){ this.noise(0.03, 1700, 1.4, 0.06, 'bandpass'); },
  tok(final) { this.tone(final ? 300 : 208, final ? 240 : 168, 0.15, 0.10, 'sine'); },
};

/* ---------------- ゲーム状態 ---------------- */
const S = {
  screen: 'title',
  ready: false,
  playing: false,
  ended: false,
  endAt: 0,
  count: 0, combo: 0, maxCombo: 0, lives: 3,
  chaos: false,
  cycle: null,
  countdown: null,
  pauseUntil: 0,
  pendingIntrusion: -1,
  pendingDouble: false,
  lastKind: '',
  entered: [false, false, false],
  order: INTRUDER_IDS.slice(),
  intruders: INTRUDER_IDS.slice(),
  extras: [],             // 五人目以降の群衆 { key, def, x, g, sc, z, enterAt }
  crowdDefs: {},          // 群衆の def（PEOPLE と同じ形）
  crowdSeq: 0,
  crowdSeed: 0,
  nextCrowdAt: 24,        // 次に誰かが増える回数
  crowdGapIdx: 0,
  pendingCrowd: false,
  lastActor: 'tsukite',
  nextHitActor: 'tsukite',
  endActor: null,
  rhythm: null,           // 交互打ち＋ズレのリズム状態 {phi, dir, pairs, cursor}
  planQueue: [],          // 先読みの予定打音（これから順に使う）
  planState: null,        // 先読み用のリズム状態（コピー）
  planTailActor: 'tsukite',
  gaugeSnap: null,        // 目盛りの印の最新の描画値（検証用）
  zoneFlashUntil: 0,
  hitLog: [],             // 打音の記録（検証用）
  judgeUntil: 0, cueUntil: 0, captionUntil: 0, tagUntil: 0,
  shakeUntil: 0,
  hiddenPause: false,
  prevScreen: 'title',
  zukanBack: 'title',
  howtoBack: 'title',
};

/* ---------------- テンポと判定 ---------------- */
const GOOD_HALF = 0.20;      // 「ちょうどいい」の幅（±20%）
const GOOD_MIN_MS = 160;     // 速い間隔でも必ず残す「ちょうどいい」の最低幅（±160ms）
const EDGE = 0.06;           // 杵が下りている端（はさまれた）
const CALM_T = 1450;         // 序盤（0〜7回）の周期 ms
const LEAD_MS = 1800;        // 目盛りの印が右端（100%）から左の的に届くまでの時間（一定の速さ）
const NOTE_TAIL_MS = 120;    // 印が的を通り過ぎてから消えるまでの猶予 ms
const TARGET_PCT = 25;       // 的の中心（レール左寄りの 25%）
const PLAN_AHEAD = 6;        // 先読みしておく予定打音の数（いまの周期＋キュー＝最大6枚）

// 「ちょうどいい」の許容幅（ms・片側）。周期の ±GOOD_HALF と最低幅 GOOD_MIN_MS の大きいほう。
// 判定（onTap）と的の幅表示（gaugeHalfPct）は必ずこの同じ値を使う。
function goodHalfMs(dur) { return Math.max(GOOD_HALF * dur, GOOD_MIN_MS); }

// 始まる前の静かなカウントダウン（計 2.9 秒）
const COUNT_STEPS = [
  { text: '三', sub: '構えて', dur: 750 },
  { text: '二', sub: '杵を上げる', dur: 750 },
  { text: '一', sub: '餅を返す用意', dur: 750 },
  { text: 'はじめ', sub: 'ぺた、に合わせて', dur: 650, final: true },
];
const COUNT_TOTAL = COUNT_STEPS.reduce((a, b) => a + b.dur, 0);

/* ---------------- 画面切り替え ---------------- */
function showScreen(name) {
  if (S.screen === 'play' && name !== 'play') {
    S.playing = false; S.cycle = null; S.pauseUntil = 0; S.countdown = null;
    if (el.countdown) el.countdown.hidden = true;
  }
  for (const k in el.screens) el.screens[k].classList.toggle('active', k === name);
  S.screen = name;
  if (name === 'play') {
    requestAnimationFrame(() => { resizeStage(); });
  } else if (name === 'zukan') {
    renderZukan();
  } else if (name === 'title') {
    refreshTitle();
  }
}

function refreshTitle() {
  const best = Number(store.get(LS.best) || 0);
  el.titleRecord.textContent = best > 0 ? `最高記録　${best}　回` : '最高記録　—　回';
  const got = ENDINGS.filter((e) => store.get(LS.end(e.id)) === '1').length;
  el.seriesSub.textContent = `図鑑 ${got} / ${ENDINGS.length} ›`;
  if (!S.ready) el.titleCaption.textContent = '読み込み中… 0%';
  else el.titleCaption.textContent = 'つき手。ずっとこっちを見ている。';
}

function renderZukan() {
  const got = ENDINGS.filter((e) => store.get(LS.end(e.id)) === '1').length;
  el.zukanProgress.textContent = got === 0 ? 'まだ何も見ていない。' : `${got} / ${ENDINGS.length} の結末を見た。`;
  el.zukanGrid.innerHTML = '';
  for (const e of ENDINGS) {
    const has = store.get(LS.end(e.id)) === '1';
    const card = document.createElement('div');
    card.className = 'zukan-card' + (has ? '' : ' locked');
    const thumb = has
      ? `<img src="assets/portrait_${e.img}.jpg" alt="">`
      : `<span class="q">？</span>`;
    card.innerHTML =
      `<div class="zukan-thumb">${thumb}</div>` +
      `<div class="zukan-name">${has ? e.title : '？？？'}</div>` +
      `<div class="zukan-range">${e.range}</div>`;
    el.zukanGrid.appendChild(card);
  }
}

/* ---------------- 入力 ---------------- */
function onTap() {
  if (S.screen !== 'play' || !S.playing || S.ended) return;
  if (S.countdown) return; // カウントダウン中は無効（ミスにもならない）
  const now = performance.now();
  if (S.pauseUntil > now || !S.cycle || S.cycle.resolved) return;
  const u = (now - S.cycle.start) / S.cycle.dur;
  let kind;
  if (u < EDGE || u > 1 - EDGE) kind = 'caught';
  else {
    // 打つ瞬間（周期のちょうど真ん中）からのずれ ms で判定。許容幅は表示と同じ goodHalfMs()。
    const dt = now - (S.cycle.start + S.cycle.dur * 0.5);
    const half = goodHalfMs(S.cycle.dur);
    if (dt < -half) kind = 'early';
    else if (dt > half) kind = 'late';
    else kind = 'good';
  }
  resolveTurn(kind, now);
}

/* ---------------- ゲーム進行 ---------------- */
function startGame() {
  Sound.init();
  Sound.click();
  // 三人目の順番：毎回シャッフル（デバッグで固定可）
  if (!S.fixedOrder) {
    const arr = INTRUDER_IDS.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    S.order = arr;
  }
  S.intruders = S.order.slice();
  S.count = 0; S.combo = 0; S.maxCombo = 0; S.lives = 3;
  S.ended = false; S.endAt = 0; S.chaos = false;
  S.entered = [false, false, false];
  S.extras = []; S.crowdDefs = {}; S.crowdSeq = 0;
  S.crowdSeed = Math.floor(Math.random() * 5);
  S.crowdGapIdx = 0; S.pendingCrowd = false;
  S.nextCrowdAt = 24 + nextCrowdGap();
  S.pendingIntrusion = -1; S.pendingDouble = false; S.lastKind = '';
  S.nextHitActor = 'tsukite'; S.endActor = null; S.rhythm = null; S.hitLog = [];
  S.lastActor = 'tsukite';
  S.cycle = null;
  S.judgeUntil = 0; S.cueUntil = 0; S.captionUntil = 0; S.tagUntil = 0; S.shakeUntil = 0;
  S.zoneFlashUntil = 0;
  el.judge.hidden = true; el.cueChip.hidden = true; el.stageCaption.hidden = true; el.stageTag.hidden = true;
  // 目盛り：的を序盤の判定幅に戻し、印を消して先読みを組み直す
  resetPlanQueue();
  setGaugeZone(CALM_T);
  if (el.timingZone) el.timingZone.classList.remove('flash');
  hideGaugeNotes();

  resetCharacters();
  el.cueLine.textContent = '静かに、構える';
  showScreen('play');
  updateHud();
  const now = performance.now();
  S.playing = true;
  S.pauseUntil = 0;
  // カウントダウン開始（三 → 二 → 一 → はじめ）
  S.countdown = { start: now, stepIdx: -1, steps: COUNT_STEPS, total: COUNT_TOTAL };
  el.countdown.hidden = false;
  el.countdown.style.opacity = '0';
  el.countdownMain.textContent = COUNT_STEPS[0].text;
  el.countdownSub.textContent = COUNT_STEPS[0].sub;
  el.countdown.classList.remove('final');
}

function updateCountdownDom(now) {
  const c = S.countdown;
  if (!c) return;
  const e = now - c.start;
  let acc = 0, idx = c.steps.length - 1, p = 1;
  for (let i = 0; i < c.steps.length; i++) {
    const st = c.steps[i];
    if (e < acc + st.dur || i === c.steps.length - 1) {
      idx = i;
      p = Math.min(1, Math.max(0, (e - acc) / st.dur));
      break;
    }
    acc += st.dur;
  }
  const st = c.steps[idx];
  if (c.stepIdx !== idx) {
    c.stepIdx = idx;
    el.countdownMain.textContent = st.text;
    el.countdownSub.textContent = st.sub;
    el.countdown.classList.toggle('final', !!st.final);
    Sound.tok(!!st.final);
  }
  const fadeIn = Math.min(1, p / 0.14);
  const fadeOut = p > 0.90 ? 1 - ((p - 0.90) / 0.10) * 0.55 : 1;
  const settle = 1 - Math.pow(1 - Math.min(1, p / 0.28), 3);
  const sc = 1 + 0.07 * (1 - settle);
  el.countdown.style.opacity = (fadeIn * fadeOut).toFixed(3);
  el.countdown.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
}

// 8回以降の地の速さ：1.25 → 1.16 → 1.07 → 0.98 → 0.89 → 0.80 … とじわじわ（下限 0.78 秒）
function chaosBase(count) {
  return Math.max(780, 1250 - (count - 8) * 90);
}

/* ---------------- 交互打ち＋徐々にズレ ----------------
   3人目が来たら、つき手（元の人）と乱入者が「元 → 3人目 → 元 → 3人目」と
   代わる代わる打つ。二人はそれぞれ自分の時計（周期・位相）を持ち、
   ペアごとに位相 phi が少しずつずれていく（phi = つき手の打音から乱入者の打音までの割合）。
   phi が可動域の端まで来たら向きを変えるので、近づいたり離れたりしながら
   だんだん噛み合わなくなっていく。両側とも MIN_GAP を残すので、読めない連打にはならない。 */
const MIN_GAP = 780;        // 打音どうしの最短間隔 ms（読める余地を残す・テンポも緩やか）
const MAX_GAP = 2050;       // 長すぎる間も切る
const DRIFT_STEP = 0.058;   // 1ペアごとに位相がずれる量（周期に対する割合）
const PHI_START = 0.5;      // 3人目が来た直後は均等（元 → 3人目）

function defOf(id) { return PEOPLE[id] || S.crowdDefs[id] || PEOPLE.tsukite; }

function enteredIntruderIds() {
  const out = [];
  for (let i = 0; i < S.entered.length; i++) if (S.entered[i]) out.push(S.intruders[i]);
  return out;
}

// 打音を交代で担当する人たち（つき手を除く・上限なし）
function rotationIds() {
  const out = enteredIntruderIds();
  for (const m of S.extras) out.push(m.key);
  return out;
}

// 庭先にいる全員（つき手・返し手を入れて数える）
function totalPeople() { return 2 + S.entered.filter(Boolean).length + S.extras.length; }

// 杵を動かす全員（つき手＋乱入者＋群衆）
function personLineIds() {
  const out = ['tsukite'].concat(enteredIntruderIds());
  for (const m of S.extras) out.push(m.key);
  return out;
}

function clampGap(g) { return Math.max(MIN_GAP, Math.min(MAX_GAP, g)); }

function initRhythm() {
  S.rhythm = { phi: PHI_START, dir: -1, pairs: 0, cursor: 0 };
}

// 位相を1ペアぶん進める（端に来たら跳ね返る）
function stepPhi(phi, dir, P) {
  const lo = Math.max(0.16, Math.min(0.42, MIN_GAP / P));
  const hi = 1 - lo;
  const step = DRIFT_STEP + Math.min(0.04, Math.max(0, S.count - 8) * 0.004);
  let p = phi + dir * step;
  if (p <= lo) { p = lo + (lo - p) * 0.6; dir = 1; }
  else if (p >= hi) { p = hi - (p - hi) * 0.6; dir = -1; }
  p = Math.max(lo, Math.min(hi, p));
  return [p, dir];
}

// 交互打ちの「次の1打」を、先読み用の状態（コピー）から決める。
// 本番の状態とは切り離し、S.planState だけを進めるので、何度でも先読みできる。
function planCycleFromState(hitActor) {
  const base = chaosBase(S.count);
  // 0〜7回：まだ二人。つき手ひとりが静かに 1450ms で打つ
  if (!S.chaos || !S.planState) {
    return { dur: CALM_T, kind: 'calm', actor: 'tsukite', feint: false, rhythm: null };
  }
  const R = S.planState;
  const list = rotationIds();
  if (!list.length) return { dur: base, kind: 'normal', actor: 'tsukite', feint: false, rhythm: null };
  const P = base * 2;                 // 一人の打ち手が一周する時間（ペア周期）
  let phi = R.phi, dir = R.dir, cursor = R.cursor, pairs = R.pairs;

  let upcoming, gap;
  if (hitActor === 'tsukite') {
    // 新しいペアの始まり：2ペア目から位相がずれていく
    if (pairs > 0) { const r = stepPhi(phi, dir, P); phi = r[0]; dir = r[1]; }
    pairs++;
    upcoming = list[cursor % list.length];
    cursor = (cursor + 1) % list.length;
    gap = phi * P;
  } else {
    upcoming = 'tsukite';
    gap = (1 - phi) * P;
  }

  // 計画用の状態を進める
  R.phi = phi; R.dir = dir; R.cursor = cursor; R.pairs = pairs;

  // ほんの少しだけ揺らす（±2.5%）
  gap = clampGap(gap * (0.975 + Math.random() * 0.05));

  // 種類（タグは左上に小さく）
  let kind = 'normal';
  if (gap <= base * 0.82) kind = 'rush';
  else if (gap >= base * 1.35) kind = 'long';
  else if (Math.abs(gap - base) > base * 0.09) kind = 'drift';
  let feint = false;
  if (S.count >= 12 && kind !== 'rush' && Math.random() < 0.10) { kind = 'feint'; feint = true; }

  return { dur: gap, kind, actor: upcoming, feint, rhythm: { phi, dir, pairs, cursor } };
}

// 先読みの予定打音を PLAN_AHEAD 本ぶん保つ（実際に使う順と同じ列）
function ensurePlanQueue() {
  if (!S.planQueue) S.planQueue = [];
  while (S.planQueue.length < PLAN_AHEAD) {
    const p = planCycleFromState(S.planTailActor);
    S.planQueue.push(p);
    S.planTailActor = p.actor;
  }
}

// 予定を組み直す（ゲーム開始時・乱入で状況が変わったとき）
function resetPlanQueue() {
  S.planQueue = [];
  S.planState = S.rhythm ? { phi: S.rhythm.phi, dir: S.rhythm.dir, pairs: S.rhythm.pairs, cursor: S.rhythm.cursor } : null;
  S.planTailActor = S.nextHitActor || 'tsukite';
  ensurePlanQueue();
}

const TAG_TEXT = { rush: '連撃', long: '長い間', feint: 'フェイント', drift: 'ずれ' };

/* ---------------- 下の目盛り（太鼓式・右から左への一方向） ----------------
   本物の太鼓の達人と同じく、打音の印はどれも右端（100%）から左寄りの的（TARGET_PCT=25%）へ
   一定の速さで流れてくる。色で打ち手は見分ける：
     - つき手（元の人）: こげ茶 #3a3026
     - 乱入者        : 黄土色 #b8762c
   打つ瞬間（打音と打音の間のちょうど真ん中）＝ dt 0 に的の中心へ届くよう、
   右端から的までをいつも同じ時間（LEAD_MS）で流れる。
     x(dt) = TARGET_PCT + (100 - TARGET_PCT) * dt / LEAD_MS
   速さは変わらないので、打音の間隔（テンポ）の変化は印どうしの間隔に出る。
   的（ちょうどいい帯）の幅は、いまの許容幅 goodHalfMs(周期) をこの一定速度の目盛りに
   換算したもの。印が的に入ってタップすれば必ず「ちょうどいい」。 */
function gaugePosFor(dt) {
  return TARGET_PCT + (100 - TARGET_PCT) * dt / LEAD_MS;
}

function gaugeHalfPct(dur) {
  return (100 - TARGET_PCT) * goodHalfMs(dur) / LEAD_MS;   // レール幅に対する片側の幅（%）
}

// 的（ちょうどいい帯）を、今の周期の許容幅に合わせて左寄り TARGET_PCT に置く
function setGaugeZone(dur) {
  if (!el.timingZone) return;
  const half = gaugeHalfPct(dur);
  el.timingZone.style.left = (TARGET_PCT - half).toFixed(2) + '%';
  el.timingZone.style.width = (half * 2).toFixed(2) + '%';
}

// これから届く打音の一覧（いまの周期＋先読みキュー）。時刻は「打つ瞬間」＝周期の真ん中
function upcomingBeats() {
  const out = [];
  if (!S.cycle) return out;
  let t = S.cycle.start;
  out.push({ t: t + S.cycle.dur * 0.5, dur: S.cycle.dur, actor: S.cycle.actor });
  t += S.cycle.dur;
  if (S.planQueue) {
    for (const p of S.planQueue) {
      out.push({ t: t + p.dur * 0.5, dur: p.dur, actor: p.actor });
      t += p.dur;
    }
  }
  return out;
}

function hideGaugeNotes() {
  if (el.timingNotes) for (const n of el.timingNotes) n.classList.add('off');
  S.gaugeSnap = null;
}

// 印を毎フレーム動かす：x は dt（打つ瞬間までの残り ms）だけで決まる＝一定の速さ
function updateGaugeNotes(now) {
  const notes = el.timingNotes || [];
  const beats = upcomingBeats();
  const snap = [];
  let i = 0;
  for (const b of beats) {
    const dt = b.t - now;
    if (dt > LEAD_MS) continue;                               // まだ右端の外
    if (dt < -(goodHalfMs(b.dur) + NOTE_TAIL_MS)) continue;   // 的を通り過ぎた
    if (i >= notes.length) break;
    const intruder = b.actor !== 'tsukite';
    const x = gaugePosFor(dt);
    const n = notes[i++];
    n.style.left = x.toFixed(2) + '%';
    n.classList.toggle('intruder', intruder);
    n.classList.toggle('past', dt < 0);
    n.classList.remove('off');
    snap.push({ t: Math.round(b.t * 10) / 10, dt: Math.round(dt * 10) / 10, dur: Math.round(b.dur * 10) / 10, actor: b.actor, x: Math.round(x * 100) / 100 });
  }
  for (; i < notes.length; i++) notes[i].classList.add('off');
  S.gaugeSnap = { now: Math.round(now * 10) / 10, notes: snap };
}

function startCycle(now) {
  const hitActor = S.nextHitActor || 'tsukite';
  // 先読みキューから今回の1打を取り出す（実際に使う順＝印で見せていた順）
  const p = (S.planQueue && S.planQueue.length) ? S.planQueue.shift() : planCycleFromState(hitActor);
  ensurePlanQueue();
  // 使ったリズム状態をデバッグ用の S.rhythm にも反映
  if (p.rhythm && S.rhythm) {
    S.rhythm.phi = p.rhythm.phi; S.rhythm.dir = p.rhythm.dir;
    S.rhythm.pairs = p.rhythm.pairs; S.rhythm.cursor = p.rhythm.cursor;
  }
  const nextPlan = S.planQueue[0];
  S.lastKind = p.kind;
  S.lastActor = hitActor;
  S.cycle = {
    start: now, dur: p.dur, kind: p.kind, feint: p.feint, resolved: false, peta: false,
    prev: hitActor, actor: p.actor,
    after: nextPlan ? { actor: nextPlan.actor, dur: nextPlan.dur } : { actor: p.actor, dur: p.dur },
  };
  S.cycleSeq = (S.cycleSeq || 0) + 1;
  S.cycle.seq = S.cycleSeq;
  S.nextHitActor = p.actor;
  // 打った人自身の時計（自分の前回の打音からの間隔）
  const b = beatOf(hitActor);
  if (b.real && b.lastHit != null) {
    const iv = now - b.lastHit;
    if (iv > 200 && iv < 9000) b.ownPeriod = iv;
  }
  b.lastHit = now; b.real = true;
  if (!b.ownPeriod) b.ownPeriod = S.chaos ? 2 * chaosBase(S.count) : CALM_T;
  // 打音の記録（検証・デバッグ用）
  S.hitLog.push({
    t: Math.round(now * 10) / 10, actor: hitActor, gap: Math.round(p.dur), next: p.actor, kind: p.kind,
    phi: S.rhythm ? Math.round(S.rhythm.phi * 1000) / 1000 : null,
  });
  if (S.hitLog.length > 400) S.hitLog.shift();
  // 杵が下りた瞬間：どすっ（打つ人で少し音が違う）
  hitImpact(now, hitActor);
  // 種類タグ
  const tag = TAG_TEXT[p.kind];
  if (tag) { el.stageTag.textContent = tag; el.stageTag.hidden = false; S.tagUntil = now + p.dur; }
  else { el.stageTag.hidden = true; }
  // 目盛り：的の幅を今の周期の判定幅に合わせる
  setGaugeZone(S.cycle.dur);
}

function hitImpact(now, actor) {
  // 乱入者は全員が杵を持つので、つき手（どすっ）か乱入者（ぺたん）のどちらか
  if (actor === 'tsukite') Sound.dosu();
  else Sound.dosu('intruder');
  sceneState.squish = 1;
  if (!S.chaos) showCue('はい', now, 240);
}

function resolveTurn(kind, now) {
  if (!S.cycle || S.cycle.resolved) return;
  S.cycle.resolved = true;
  if (kind === 'good') {
    S.count++; S.combo++;
    if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    sceneState.turn = 1;
    Sound.peta(S.cycle.actor !== 'tsukite');
    showJudge('ちょうどいい', 'good', now);
    S.zoneFlashUntil = now + 240;   // 的に当たった瞬間、的がごく淡く脈打つ
    // 三人目・四人目・五人目
    for (let i = 0; i < INTRUSION_AT.length; i++) {
      if (S.count === INTRUSION_AT[i] && !S.entered[i]) S.pendingIntrusion = i;
    }
    // 五人目からさきも、一定回数ごとに誰かが増える（上限なし）
    if (S.count >= S.nextCrowdAt) {
      S.pendingCrowd = true;
      S.nextCrowdAt += nextCrowdGap();
    }
  } else {
    S.combo = 0; S.lives--;
    if (kind === 'early') showJudge('はやい', 'bad', now);
    else if (kind === 'late') showJudge('おそい', 'bad', now);
    else showJudge('はさまれた', 'caught', now);
    Sound.miss();
    if (kind === 'caught') S.shakeUntil = now + 280;
    if (S.lives <= 0) {
      S.lives = 0; S.ended = true; S.endAt = now + 720;
      // 最後のつき手＝この回の打音を落とす（落とした）人
      S.endActor = S.cycle.actor;
    }
  }
  updateHud();
}

function onCycleEnd(now) {
  S.cycle = null;
  el.stageTag.hidden = true;
  if (S.ended) return;
  if (S.pendingIntrusion >= 0) {
    beginIntrusion(S.pendingIntrusion, now);
  } else if (S.pendingCrowd) {
    beginCrowdArrival(now);
  } else {
    startCycle(now);
  }
}

function beginIntrusion(slotIdx, now) {
  S.pendingIntrusion = -1;
  const id = S.intruders[slotIdx];
  S.entered[slotIdx] = true;
  S.chaos = true;
  if (slotIdx === 0 && !S.rhythm) initRhythm();
  S.pauseUntil = now + 2200;
  S.cycle = null;
  // 一拍おいて、元の人の一打から交互打ちが始まる
  S.nextHitActor = 'tsukite';
  resetPlanQueue();
  // 乱入者も自分の時計を持つ（入った直後は自分のペースで揺れている）
  const b = beatOf(id);
  b.ownPeriod = 2 * chaosBase(S.count) * (0.94 + Math.random() * 0.12);
  b.lastHit = now; b.real = false;
  enterCharacter(slotIdx, id, now);
  Sound.bon();
  const ordinal = ['三人目', '四人目', '五人目'][slotIdx];
  const def = PEOPLE[id];
  el.captionMain.textContent = `${ordinal}が来た`;
  el.captionSub.textContent = `${def.name}　／　${def.tag}`;
  el.stageCaption.hidden = false;
  S.captionUntil = now + 2200;
  if (slotIdx === 0) el.cueLine.textContent = '合図はない。代わる代わる、目盛りと間で返す';
  updateHud();
}

/* ---------------- 五人目以降の群衆 ---------------- */
function nextCrowdGap() {
  const g = CROWD_GAPS[S.crowdGapIdx % CROWD_GAPS.length];
  S.crowdGapIdx++;
  return g;
}

function makeCrowdMember(now) {
  const idx = S.extras.length;
  const spot = CROWD_SPOTS[idx % CROWD_SPOTS.length];
  const lap = Math.floor(idx / CROWD_SPOTS.length);
  const faceId = crowdFace(idx + S.crowdSeed);
  const base = PEOPLE[faceId];
  const pal = CROWD_PALETTES[(idx * 3 + S.crowdSeed) % CROWD_PALETTES.length];
  const row = CROWD_ROWS[spot.row];
  const haze = rowIdxHaze(spot.row);
  const apron = pal.apron || (base.apron && Math.random() < 0.4 ? base.apron : null);
  const key = 'crowd_' + (++S.crowdSeq);
  const def = {
    id: key, key: key, crowd: true,
    face: faceId,
    // 結果画面の「最後のつき手」で「返し手」と紛れないよう、似ている人として呼ぶ
    name: (base.id === 'tsukite' || base.id === 'kaeshite') ? base.name + 'に似た人' : base.name,
    tag: base.tag,
    skin: base.skin, hair: base.hair, style: base.style,
    shirt: mix(pal.shirt, '#b7b4a8', haze),
    pants: mix(pal.pants, '#a9a69c', haze * 0.85),
    apron: apron ? mix(apron, '#b3b0a4', haze) : null,
    portrait: base.portrait,
    mallet: true,
    sway: 1.15 + Math.random() * 0.95,
    flip: Math.random() < 0.5,
    bw: 0.95 + Math.random() * 0.14,          // 横幅差
    bh: 0.93 + Math.random() * 0.13,          // 身長差
    faceZoom: 1.0 + Math.random() * 0.10,     // 微妙な表情差（顔の拡大率）
    ph: Math.random() * 6.2832,
    rage: 1.1 + Math.random() * 1.3,
    detail: row.detail,
  };
  S.crowdDefs[key] = def;
  const m = {
    key: key, def: def,
    x: Math.max(0.02, Math.min(0.98, spot.x + (lap ? (Math.random() - 0.5) * 0.05 : (Math.random() - 0.5) * 0.016))),
    g: spot.g + (lap ? (Math.random() - 0.5) * 0.02 : (Math.random() - 0.5) * 0.008),
    sc: spot.sc * (0.96 + Math.random() * 0.08),
    z: 2 + spot.row + Math.random() * 0.9,   // 群衆は常に手前の5人より奥
    enterAt: now,
  };
  S.extras.push(m);
  return m;
}

function beginCrowdArrival(now) {
  S.pendingCrowd = false;
  const m = makeCrowdMember(now);
  S.chaos = true;
  S.pauseUntil = now + 1000;
  S.cycle = null;
  S.nextHitActor = 'tsukite';
  resetPlanQueue();
  // 群衆も自分の時計を持つ
  const b = beatOf(m.key);
  b.ownPeriod = 2 * chaosBase(S.count) * (0.9 + Math.random() * 0.3);
  b.lastHit = now; b.real = false;
  Sound.arrive();
  const n = totalPeople();
  el.captionMain.textContent = `${numKanji(n)}人目が来た`;
  el.captionSub.textContent = CROWD_LINES[(S.extras.length - 1) % CROWD_LINES.length];
  el.stageCaption.hidden = false;
  S.captionUntil = now + 1700;
  if (n === 10) el.cueLine.textContent = 'もう、数えるのをやめた';
  else if (n === 20) el.cueLine.textContent = '合図は、誰も出さない';
  updateHud(true);
}

function updateGame(now) {
  if (!S.playing) return;
  // カウントダウン中は判定もミスもなし
  if (S.countdown) {
    if (now - S.countdown.start >= S.countdown.total) {
      S.countdown = null;
      el.countdown.hidden = true;
      el.cueLine.textContent = 'ぺた、に合わせて餅を返す';
      S.pauseUntil = now + 380; // 一拍おいて、最初の「はい」
    }
    return;
  }
  if (S.ended) {
    if (now >= S.endAt) gameOver();
    return;
  }
  if (S.pauseUntil) {
    if (now >= S.pauseUntil) {
      S.pauseUntil = 0;
      startCycle(now);
    }
    return;
  }
  if (!S.cycle) return;
  const u = (now - S.cycle.start) / S.cycle.dur;
  if (!S.chaos && !S.cycle.peta && u >= 0.5) {
    S.cycle.peta = true;
    showCue('ぺた', now, 300);
  }
  if (u >= 1) {
    const hitT = S.cycle.start + S.cycle.dur; // 杵が下りた瞬間（予定時刻どおり）
    if (!S.cycle.resolved) resolveTurn('caught', now);
    if (S.ended) { S.cycle = null; return; }
    onCycleEnd(hitT);
  }
}

function gameOver() {
  S.playing = false;
  const bestBefore = Number(store.get(LS.best) || 0);
  const comboBefore = Number(store.get(LS.bestCombo) || 0);
  const newBest = S.count > bestBefore;
  if (newBest) store.set(LS.best, S.count);
  if (S.maxCombo > comboBefore) store.set(LS.bestCombo, S.maxCombo);
  const bestNow = Math.max(bestBefore, S.count);

  const ending = pickEnding(S.count);
  const isNewEnd = store.get(LS.end(ending.id)) !== '1';
  if (isNewEnd) store.set(LS.end(ending.id), '1');
  const got = ENDINGS.filter((e) => store.get(LS.end(e.id)) === '1').length;

  el.resTitle.textContent = ending.title;
  el.resLine.textContent = ending.line;
  el.resCount.textContent = S.count;
  el.resCombo.textContent = S.maxCombo;
  el.resBest.textContent = bestNow;

  const finalActor = S.endActor || S.lastActor || 'tsukite';
  const actor = defOf(finalActor);
  el.resFaceCap.textContent = `最後のつき手　／　${actor.name}`;
  el.resFace.src = captureFace(finalActor);

  const notes = [];
  if (isNewEnd) notes.push('図鑑に記録した');
  if (newBest && S.count > 0) notes.push('最高記録を更新');
  notes.push(`図鑑 ${got} / ${ENDINGS.length}`);
  el.resNote.textContent = notes.join('　／　');

  el.judge.hidden = true; el.cueChip.hidden = true; el.stageCaption.hidden = true; el.stageTag.hidden = true;
  showScreen('result');
}

function updateHud(bump) {
  el.hudCount.textContent = S.count;
  el.hudCombo.textContent = S.combo;
  const dots = [];
  for (let i = 0; i < 3; i++) dots.push(i < S.lives ? '●' : '○');
  el.hudLives.textContent = dots.join(' ');
  // いま庭先にいる人数（増えたときだけ、ごく小さく跳ねる）
  if (el.crowdCount) {
    const n = totalPeople();
    const prev = Number(el.crowdCount.getAttribute('data-n') || 0);
    el.crowdCountNum.textContent = n;
    el.crowdCount.hidden = false;
    el.crowdCount.setAttribute('data-n', String(n));
    if (bump && n > prev) {
      el.crowdCount.classList.remove('bump');
      void el.crowdCount.offsetWidth;
      el.crowdCount.classList.add('bump');
    }
  }
}

function showJudge(text, kind, now) {
  el.judge.textContent = text;
  el.judge.className = 'judge ' + kind;
  el.judge.hidden = false;
  S.judgeUntil = now + 700;
}
function showCue(text, now, ms) {
  el.cueChip.textContent = text;
  el.cueChip.hidden = false;
  S.cueUntil = now + ms;
}

/* ============================================================
   Canvas 2D シーン
   ============================================================ */
const IMG = { bg: null, mortar: null, mochi: null, wood: null, stone: null, faces: {} };
let mortarCanvas = null;
let mochiPattern = null;
let bgLayer = null;
let blobShadow = null;
let stageW = 0, stageH = 0, stageDpr = 1;

const sceneState = { squish: 0, turn: 0, k: {}, beat: {}, entering: null, phases: {}, armCount: {}, malletCount: {}, countArms: false };

// 1フレームに描いた腕の本数（キャラ別）。描画中だけ数える（検証用）
function countArm(id, n = 1) {
  if (!sceneState.countArms) return;
  sceneState.armCount[id] = (sceneState.armCount[id] || 0) + n;
}
// 1フレームに描いた杵の本数（全員が杵を持つことの検証用）
function countMallet(id) {
  if (!sceneState.countArms) return;
  sceneState.malletCount[id] = (sceneState.malletCount[id] || 0) + 1;
}

/* ---- 打ち手それぞれの時計 ---- */
function beatOf(id) {
  let b = sceneState.beat[id];
  if (!b) { b = { lastHit: null, ownPeriod: 0, real: false }; sceneState.beat[id] = b; }
  return b;
}

// この瞬間、その人が杵をどこまで下ろしているか（1=打音の瞬間、0=上げたまま）
function beatTargetK(id, now) {
  const cyc = S.cycle;
  const b = sceneState.beat[id];
  if (!b) return 0.06;
  if (!S.playing || !cyc || S.countdown || S.pauseUntil > now || now < cyc.start) return 0.06;
  if (cyc.actor === id) {
    // 次に打つ本人：自分の前回の打音（初回は半周期前）から次の打音までの位相
    let last;
    if (b.real && b.lastHit != null) last = b.lastHit;
    else last = cyc.start - (b.ownPeriod || (S.chaos ? 2 * chaosBase(S.count) : CALM_T)) * 0.5;
    const span = (cyc.start + cyc.dur) - last;
    let p = span > 0 ? (now - last) / span : 1;
    p = Math.max(0, Math.min(1, p));
    let k = swingK(p, false);
    if (cyc.feint && p < 0.70) {
      // フェイント：打つ前に一度すっと下りて、また上げる
      const u = (now - cyc.start) / cyc.dur;
      if (u > 0.28 && u < 0.58) k = Math.max(k, 0.5 * Math.sin(Math.PI * (u - 0.28) / 0.30));
    }
    return k;
  }
  // まだ番が来ていない人：自分の時計で上げて、上げたまま待つ
  if (!b.real || b.lastHit == null) return 0.06;
  const span = b.ownPeriod || CALM_T;
  let p = (now - b.lastHit) / span;
  if (p < 0) p = 0;
  return swingK(Math.min(p, 0.42), false);
}

// 群衆の杵：自分のタイミングでゆっくり上げ下げする（不気味な連動）
function chorusK(def, t, active) {
  if (!active) return 0.06;
  const w = def.rage || 1.6;
  const ph = def.ph || 0;
  return 0.16 + 0.46 * (0.5 + 0.5 * Math.sin(t * w + ph));
}

/* ---- 小さなユーティリティ ---- */
// 2色を混ぜる（遠い列の服を背景の灰色へ寄せて奥行きを出す）
function mix(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16), b = parseInt(hexB.slice(1), 16);
  const ch = (s) => {
    const va = (a >> s) & 255, vb = (b >> s) & 255;
    return Math.round(va + (vb - va) * t);
  };
  return 'rgb(' + ch(16) + ',' + ch(8) + ',' + ch(0) + ')';
}

function rgbOf(col) {
  if (col && col.charAt(0) === '#') {
    const n = parseInt(col.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = String(col || '').match(/\d+/g);
  return m && m.length >= 3 ? [+m[0], +m[1], +m[2]] : [128, 128, 128];
}
function shade(hex, f) {
  const c = rgbOf(hex);
  const r = Math.max(0, Math.min(255, Math.round(c[0] * f)));
  const g = Math.max(0, Math.min(255, Math.round(c[1] * f)));
  const b = Math.max(0, Math.min(255, Math.round(c[2] * f)));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/* ---- 画像の読み込み ---- */
function loadImages() {
  const list = [
    ['bg', 'assets/bg_garden.jpg'],
    ['mortar', 'assets/usu_mochi.jpg'],
    ['mochi', 'assets/mochi.jpg'],
    ['wood', 'assets/wood.jpg'],
    ['stone', 'assets/stone.jpg'],
  ];
  for (const id in FACE_FILES) list.push(['face_' + id, FACE_FILES[id]]);
  let left = list.length;
  const finish = () => {
    left--;
    if (left > 0) return;
    S.ready = true;
    el.btnStart.disabled = false;
    refreshTitle();
  };
  for (const pair of list) {
    const key = pair[0], src = pair[1];
    const im = new Image();
    im.onload = () => {
      try {
        if (key.indexOf('face_') === 0) {
          const id = key.slice(5);
          const c = document.createElement('canvas');
          c.width = 256; c.height = 256;
          const g = c.getContext('2d');
          try { g.imageSmoothingQuality = 'high'; } catch (e) {}
          g.drawImage(im, 0, 0, 256, 256);
          IMG.faces[id] = c;
        } else {
          IMG[key] = im;
          if (key === 'mortar') buildMortarCanvas(im);
          if (key === 'mochi') buildMochiPattern(im);
        }
      } catch (e) { console.warn('image prep failed', src, e); }
      const pct = Math.round(((list.length - left + 1) / list.length) * 100);
      if (!S.ready) el.titleCaption.textContent = `読み込み中… ${pct}%`;
      finish();
    };
    im.onerror = () => { console.warn('image error', src); finish(); };
    im.src = src;
  }
}

function buildMortarCanvas(im) {
  const c = document.createElement('canvas');
  c.width = 360; c.height = 270;
  const g = c.getContext('2d');
  // 楕円のぼかしマスク（石臼のまわりだけを切り出す）
  g.save();
  g.translate(360 * 0.501, 270 * 0.482);
  g.scale(360 * 0.345, 270 * 0.372); // 半径(px)ぶんを単位長にして楕円マスク
  const gr = g.createRadialGradient(0, 0, 0.84, 0, 0, 1.04);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.78, 'rgba(0,0,0,0.98)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.beginPath(); g.arc(0, 0, 1.2, 0, 6.2832); g.fill();
  g.restore();
  g.globalCompositeOperation = 'source-in';
  g.drawImage(im, 0, 0, 360, 270);
  mortarCanvas = c;
}

function buildMochiPattern(im) {
  try {
    const c = document.createElement('canvas');
    c.width = 96; c.height = 60;
    c.getContext('2d').drawImage(im, 0, 0, 96, 60);
    const ctx = el.canvas.getContext('2d');
    mochiPattern = ctx.createPattern(c, 'repeat');
  } catch (e) { console.warn('mochi pattern failed', e); }
}

function buildBlobShadow() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  g.save();
  g.translate(64, 32); g.scale(1, 0.5);
  const gr = g.createRadialGradient(0, 0, 6, 0, 0, 62);
  gr.addColorStop(0, 'rgba(16,14,11,0.52)');
  gr.addColorStop(0.6, 'rgba(16,14,11,0.24)');
  gr.addColorStop(1, 'rgba(16,14,11,0)');
  g.fillStyle = gr;
  g.beginPath(); g.arc(0, 0, 62, 0, 6.2832); g.fill();
  g.restore();
  blobShadow = c;
}

function buildBgLayer(w, h, dpr) {
  const pw = w + 24, ph = h + 24;
  const c = document.createElement('canvas');
  c.width = Math.ceil(pw * dpr); c.height = Math.ceil(ph * dpr);
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const im = IMG.bg;
  if (im) {
    const iw = im.naturalWidth || 720, ih = im.naturalHeight || 960;
    const s = Math.max(pw / iw, ph / ih) * 1.03;
    const sw = iw * s, sh = ih * s;
    g.drawImage(im, (pw - sw) * 0.45, (ph - sh) * 0.5, sw, sh);
  } else {
    g.fillStyle = '#c9c5b7'; g.fillRect(0, 0, pw, ph);
  }
  // 足元を少し落ち着かせる
  const gr = g.createLinearGradient(0, ph * 0.62, 0, ph);
  gr.addColorStop(0, 'rgba(30,26,20,0)');
  gr.addColorStop(1, 'rgba(30,26,20,0.30)');
  g.fillStyle = gr; g.fillRect(0, 0, pw, ph);
  // ごく弱い周辺の暗さ
  const vg = g.createRadialGradient(pw / 2, ph * 0.48, ph * 0.30, pw / 2, ph * 0.48, ph * 0.74);
  vg.addColorStop(0, 'rgba(20,18,14,0)');
  vg.addColorStop(1, 'rgba(20,18,14,0.22)');
  g.fillStyle = vg; g.fillRect(0, 0, pw, ph);
  bgLayer = c;
}

function resizeStage() {
  if (S.screen !== 'play') return;
  const w = el.stageFrame.clientWidth, h = el.stageFrame.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (w === stageW && h === stageH && dpr === stageDpr) return;
  stageW = w; stageH = h; stageDpr = dpr;
  el.canvas.width = Math.round(w * dpr);
  el.canvas.height = Math.round(h * dpr);
  buildBgLayer(w, h, dpr);
}

/* ---- レイアウト ---- */
function layout() {
  const W = stageW, H = stageH;
  const u = W / 390;
  const chH = Math.min(H * 0.50, W * 1.05);
  const unit = chH / 100;
  const ground = H * 0.805;
  const mx = W * 0.505;
  const mw = Math.min(W * 0.50, 210 * u);
  const mh = mw * 0.75;
  const mBottom = ground + mh * 0.16;
  const mTop = mBottom - mh;
  return { W, H, u, chH, unit, ground, mx, mw, mh, mTop, mBottom };
}

/* ---- 登場・退場 ---- */
function resetCharacters() {
  sceneState.squish = 0; sceneState.turn = 0;
  sceneState.k = {}; sceneState.beat = {};
  sceneState.entering = null;
  for (const id of Object.keys(PEOPLE)) {
    if (sceneState.phases[id] === undefined) sceneState.phases[id] = Math.random() * 6.2832;
    sceneState.k[id] = 0.06;
  }
  const b = beatOf('tsukite');
  b.lastHit = null; b.real = false; b.ownPeriod = CALM_T;
}

function enterCharacter(slotIdx, id, now) {
  sceneState.entering = { slotIdx, id, start: now, dur: 950 };
}

function intruderPos(slotIdx, L, now) {
  const sp = SLOTS[slotIdx];
  let x = L.W * sp.x, y = L.H * sp.g;
  let alpha = 1;
  const E = sceneState.entering;
  if (E && E.slotIdx === slotIdx) {
    const e = Math.min(1, Math.max(0, (now - E.start) / E.dur));
    const es = 1 - Math.pow(1 - e, 3);
    alpha = Math.min(1, 0.15 + e * 3.2);
    if (sp.from === 'right') x += (1 - es) * (L.W - x + L.chH * 0.42);
    else if (sp.from === 'left') x -= (1 - es) * (x + L.chH * 0.42);
    else y += (1 - es) * (L.chH * 0.95);
  }
  return { x, y, sc: sp.sc, alpha };
}

/* ---- 杵の振り ---- */
function swingK(u, feint) {
  if (feint && u > 0.30 && u < 0.56) {
    return 0.52 * Math.sin(Math.PI * (u - 0.30) / 0.26);
  }
  if (u < 0.10) {
    const x = u / 0.10;
    return 1 - 0.62 * (1 - Math.pow(1 - x, 3));
  }
  if (u < 0.42) {
    const x = (u - 0.10) / 0.32;
    return 0.38 * (1 - (0.5 - 0.5 * Math.cos(Math.PI * x)));
  }
  if (u < 0.70) return 0;
  if (u < 0.97) {
    const x = (u - 0.70) / 0.27;
    return x * x;
  }
  return 1;
}

/* ---- 状態の更新 ---- */
function updateScene(now, t, dt) {
  sceneState.squish *= Math.exp(-dt * 8);
  if (sceneState.squish < 0.002) sceneState.squish = 0;
  sceneState.turn *= Math.exp(-dt * 6);
  if (sceneState.turn < 0.002) sceneState.turn = 0;

  // 打ち手ごとに、それぞれの時計で杵を動かす
  const active = !!(S.playing && S.cycle && !S.countdown && !(S.pauseUntil > now));
  const ids = personLineIds();
  for (const id of ids) {
    const def = defOf(id);
    const cur = sceneState.k[id] != null ? sceneState.k[id] : 0.06;
    // 群衆は自分の時計で勝手に杵を上下させる（打音の番のときだけ合わせる）
    const isActor = active && S.cycle && S.cycle.actor === id;
    let target;
    if (def.crowd && !isActor) target = chorusK(def, t, active);
    else target = active ? beatTargetK(id, now) : 0.06;
    const rate = def.crowd && !isActor ? 12 : (active ? 42 : 6);
    sceneState.k[id] = cur + (target - cur) * (1 - Math.exp(-dt * rate));
  }

  const E = sceneState.entering;
  if (E && now - E.start >= E.dur) sceneState.entering = null;
}

/* ---- キャラクターの描画（単位：身長=100） ---- */
// 頭の中身（顔の中心が原点。呼び出し側で平行移動・回転・反転を済ませておく）
function drawHeadShape(ctx, def) {
  // 後ろ髪
  ctx.fillStyle = def.hair;
  if (def.style === 'long') {
    ctx.beginPath(); ctx.ellipse(0, 2.0, 13.6, 15.2, 0, 0, 6.2832); ctx.fill();
  } else if (def.style === 'perm') {
    ctx.beginPath(); ctx.ellipse(0, 0.5, 13.4, 14.0, 0, 0, 6.2832); ctx.fill();
  }
  // 頭頂の髪（肌の楕円のうしろに敷いて、縁を自然にのぞかせる）
  if (def.style === 'short' || def.style === 'long') {
    ctx.beginPath(); ctx.ellipse(0, -4.2, 11.8, 11.2, 0, 0, 6.2832); ctx.fill();
  } else if (def.style === 'perm') {
    const curls = [
      [-9.6, -8.2, 4.8], [0, -10.0, 5.2], [9.6, -8.2, 4.8],
      [-5.4, -6.4, 5.8], [5.4, -6.4, 5.8],
    ];
    for (const c of curls) { ctx.beginPath(); ctx.arc(c[0], c[1], c[2], 0, 6.2832); ctx.fill(); }
  }

  // 顔の土台（肌）
  if (def.crowd) {
    ctx.fillStyle = def.skin;          // 群衆はベタ塗りで軽く
  } else {
    const g = ctx.createLinearGradient(-11, 0, 11, 0);
    g.addColorStop(0, shade(def.skin, 1.12));
    g.addColorStop(0.6, def.skin);
    g.addColorStop(1, shade(def.skin, 0.80));
    ctx.fillStyle = g;
  }
  ctx.beginPath(); ctx.ellipse(0, 0, 10.6, 13.6, 0, 0, 6.2832); ctx.fill();

  // 耳
  ctx.fillStyle = def.skin;
  ctx.beginPath(); ctx.ellipse(-10.5, 0.8, 1.6, 3.1, 0, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.ellipse(10.5, 0.8, 1.6, 3.1, 0, 0, 6.2832); ctx.fill();

  // 横の髪
  ctx.fillStyle = def.hair;
  if (def.style === 'long') {
    rr(ctx, -13.2, -6.5, 4.2, 19.5, 2.0); ctx.fill();
    rr(ctx, 9.0, -6.5, 4.2, 19.5, 2.0); ctx.fill();
  } else if (def.style === 'bald') {
    ctx.beginPath(); ctx.ellipse(-10.8, -1.2, 2.5, 5.2, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10.8, -1.2, 2.5, 5.2, 0, 0, 6.2832); ctx.fill();
  } else if (def.style === 'perm') {
    const side = [[-11.8, -3.0, 3.8], [11.8, -3.0, 3.8], [-11.2, 3.2, 3.2], [11.2, 3.2, 3.2]];
    for (const c of side) { ctx.beginPath(); ctx.arc(c[0], c[1], c[2], 0, 6.2832); ctx.fill(); }
  }

  // 実写の顔（楕円に切り抜いて貼る）
  const fc = IMG.faces[def.face || def.id];
  const zf = def.faceZoom || 1;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, -0.3, 10.1, 13.0, 0, 0, 6.2832); ctx.clip();
  if (fc) {
    ctx.drawImage(fc, -10.9 * zf, -13.9 * zf, 21.8 * zf, 27.4 * zf);
  } else {
    ctx.fillStyle = shade(def.skin, 1.05);
    ctx.fillRect(-11, -14, 22, 28);
  }
  // 下からの弱い陰（遠い列は省いて軽くする）
  if (def.detail !== false && !def.crowd) {
    const sg = ctx.createLinearGradient(0, 4, 0, 13);
    sg.addColorStop(0, 'rgba(40,30,24,0)');
    sg.addColorStop(1, 'rgba(40,30,24,0.22)');
    ctx.fillStyle = sg; ctx.fillRect(-11, 4, 22, 10);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(40,32,27,0.35)';
  ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.ellipse(0, -0.3, 10.1, 13.0, 0, 0, 6.2832); ctx.stroke();
}

/* 群衆の頭は一度だけ描いて画像に焼き、毎フレームは貼るだけにする（軽量化） */
function buildHeadSprite(def) {
  const PX = 4;   // 1単位 = 4px（32×36単位）
  const c = document.createElement('canvas');
  c.width = 32 * PX; c.height = 36 * PX;
  const g = c.getContext('2d');
  g.setTransform(PX, 0, 0, PX, 16 * PX, 18 * PX);   // 顔の中心が原点
  drawHeadShape(g, def);
  return c;
}

function drawHead(ctx, def, t, ph) {
  const swayY = Math.sin(t * (def.sway || 1.6) + ph) * 0.55;
  const tilt = (def.lean ? 0.06 : 0) + Math.sin(t * 0.85 + ph) * 0.04;
  ctx.save();
  ctx.translate(0, -86.5 + swayY);
  if (def.flip) ctx.scale(-1, 1);   // 左右反転：同じ写真でも別の人に見える
  ctx.rotate(tilt);
  if (def.crowd) {
    if (!def.headSprite) def.headSprite = buildHeadSprite(def);
    ctx.drawImage(def.headSprite, -16, -18, 32, 36);
    ctx.restore();
    return;
  }
  drawHeadShape(ctx, def);
  ctx.restore();
}

function drawBody(ctx, def, t, ph, hang) {
  // 体の横に下ろす腕の側（'left' | 'right' | 'both' | 'none'）。
  // 杵を持つ肩の側には下ろす腕を描かない（腕が3本に見えるのを防ぐ）
  // （hang 省略時は結果画面の顔つき用：杵を描かないので両腕を下ろしたまま）
  if (hang === undefined) hang = def.id === 'kaeshite' ? 'none' : 'both';
  // 脚
  ctx.fillStyle = def.pants;
  rr(ctx, -6.6, -33, 5.9, 33, 2.4); ctx.fill();
  rr(ctx, 0.7, -33, 5.9, 33, 2.4); ctx.fill();
  // 胴
  if (def.crowd) {
    ctx.fillStyle = def.shirt;          // 群衆はベタ塗りで軽く
  } else {
    const tg = ctx.createLinearGradient(-10.8, 0, 10.8, 0);
    tg.addColorStop(0, shade(def.shirt, 1.10));
    tg.addColorStop(0.55, def.shirt);
    tg.addColorStop(1, shade(def.shirt, 0.84));
    ctx.fillStyle = tg;
  }
  rr(ctx, -10.8, -70, 21.6, 43, 10.2); ctx.fill();
  // エプロン
  if (def.apron) {
    ctx.fillStyle = def.apron;
    rr(ctx, -7.8, -64, 15.6, 28, 2.2); ctx.fill();
    ctx.fillRect(-5.8, -74, 2.8, 11);
    ctx.fillRect(3.0, -74, 2.8, 11);
  }
  // 横の腕（返し手は両腕を drawKaeshiteArms で別に描く）
  if (hang !== 'none') {
    const drawL = hang === 'left' || hang === 'both';
    const drawR = hang === 'right' || hang === 'both';
    ctx.fillStyle = def.shirt;
    if (drawL) { rr(ctx, -13.4, -66, 5.2, 29, 2.6); ctx.fill(); }
    if (drawR) { rr(ctx, 8.2, -66, 5.2, 29, 2.6); ctx.fill(); }
    ctx.fillStyle = def.skin;
    if (drawL) { ctx.beginPath(); ctx.arc(-10.8, -37.5, 2.5, 0, 6.2832); ctx.fill(); }
    if (drawR) { ctx.beginPath(); ctx.arc(10.8, -37.5, 2.5, 0, 6.2832); ctx.fill(); }
    countArm(def.id, (drawL ? 1 : 0) + (drawR ? 1 : 0));
  }
  // 首
  ctx.fillStyle = def.skin;
  rr(ctx, -2.9, -79, 5.8, 10, 1.6); ctx.fill();
  // 頭
  drawHead(ctx, def, t, ph);
}

/* ---- 体の横に下ろす腕はどちら側か ----
   杵を持つ人は全員、杵の腕を出す外側の肩と「反対側」にだけ下ろした腕を1本描く。
   杵の腕と合わせて必ず2本になる。 */
function hangSideFor(def, pos, L) {
  if (def.id === 'kaeshite') return 'none';
  const out = pos.x < L.mx ? -1 : 1;   // 杵の腕を出す外側の肩
  return out < 0 ? 'right' : 'left';   // 杵の腕と反対側に下ろす
}

function phaseOf(def) {
  if (def.ph != null) return def.ph;
  return sceneState.phases[def.id] || 0;
}

function drawOne(ctx, def, pos, t, L) {
  const bw = def.bw || 1, bh = def.bh || 1;   // 群衆のわずかな横幅差・身長差
  const unit = L.unit * pos.sc;
  const ph = phaseOf(def);
  ctx.save();
  ctx.globalAlpha = pos.alpha == null ? 1 : pos.alpha;
  if (blobShadow && pos.sc > 0.45) ctx.drawImage(blobShadow, pos.x - 25 * unit * bw, pos.y - 6.5 * unit * bh, 50 * unit * bw, 13 * unit * bh);
  ctx.translate(pos.x, pos.y);
  if (def.lean) {
    // 横から入る人：自分の打音に合わせて臼のほうへぐっと傾ぐ
    const k = sceneState.k[def.id] != null ? sceneState.k[def.id] : 0.06;
    const toward = L.mx >= pos.x ? 1 : -1;
    ctx.rotate(-0.055 + toward * (0.02 + 0.14 * k) + Math.sin(t * 1.1 + ph) * 0.014 * (1 - Math.min(1, k * 4)));
  }
  else if (def.id === 'kaeshite') ctx.rotate(0.035);
  ctx.scale(unit * bw, unit * bh);
  drawBody(ctx, def, t, ph, hangSideFor(def, pos, L));
  ctx.restore();
}

/* ---- 臼と餅 ---- */
function drawMortar(ctx, L, t, now) {
  if (!mortarCanvas) return;
  const sq = sceneState.squish, tn = sceneState.turn;
  if (blobShadow) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.drawImage(blobShadow, L.mx - L.mw * 0.54, L.mBottom - L.mh * 0.13, L.mw * 1.08, L.mh * 0.32);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(L.mx, L.mBottom);
  ctx.scale(1 + 0.03 * sq, 1 - 0.05 * sq);
  ctx.drawImage(mortarCanvas, -L.mw / 2, -L.mh, L.mw, L.mh);
  ctx.restore();

  const mcX = L.mx;
  const mcY = L.mTop + 0.43 * L.mh;
  const rx = L.mw * (125 / 720), ry = L.mh * (78 / 540);

  // 返したとき：餅がふわりと持ち上がる
  if (tn > 0.02) {
    ctx.save();
    ctx.translate(mcX - tn * 1.5 * L.u, mcY - tn * 1.8 * L.u);
    ctx.rotate(-0.10 * tn);
    ctx.scale(1 + 0.06 * tn, 1 + 0.20 * tn);
    ctx.globalAlpha = Math.min(1, tn * 1.8);
    ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.02, ry * 1.02, 0, 0, 6.2832); ctx.clip();
    if (mochiPattern) { ctx.fillStyle = mochiPattern; ctx.fillRect(-rx * 1.2, -ry * 1.4, rx * 2.4, ry * 2.8); }
    const hg = ctx.createRadialGradient(-rx * 0.25, -ry * 0.35, ry * 0.1, 0, 0, rx * 1.05);
    hg.addColorStop(0, 'rgba(255,255,250,0.50)');
    hg.addColorStop(0.6, 'rgba(245,243,236,0.06)');
    hg.addColorStop(1, 'rgba(110,102,88,0.34)');
    ctx.fillStyle = hg; ctx.fillRect(-rx * 1.2, -ry * 1.4, rx * 2.4, ry * 2.8);
    ctx.restore();
  }

  // ついた瞬間：餅のへこみ
  if (sq > 0.02) {
    ctx.save();
    ctx.translate(mcX, mcY + ry * 0.25);
    ctx.scale(1, 0.55);
    const dg = ctx.createRadialGradient(0, 0, 1, 0, 0, rx * 0.82);
    dg.addColorStop(0, `rgba(88,82,68,${(0.40 * sq).toFixed(3)})`);
    dg.addColorStop(1, 'rgba(88,82,68,0)');
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.arc(0, 0, rx * 0.82, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
}

/* ---- 返し手の両腕 ---- */
function drawKaeshiteArms(ctx, L, t, mochiY) {
  const def = PEOPLE.kaeshite;
  const unit = L.unit * STAGE.kaeshite.sc;
  const fx = L.W * STAGE.kaeshite.x, fy = L.H * STAGE.kaeshite.g;
  const tn = sceneState.turn;
  const ph = sceneState.phases.kaeshite || 0;
  const br = Math.sin(t * 1.35 + ph) * 0.5 * unit;
  const shL = { x: fx - 8.4 * unit, y: fy - 66 * unit };
  const shR = { x: fx + 8.4 * unit, y: fy - 66 * unit };
  const hL = { x: L.mx - L.mw * 0.10 - tn * 4.5 * unit, y: mochiY + 2 * unit - tn * 9 * unit + br };
  const hR = { x: L.mx + L.mw * 0.09 - tn * 3 * unit, y: mochiY + 5 * unit - tn * 9 * unit + br * 0.8 };
  const pairs = [[shL, hL, -1], [shR, hR, 1]];
  for (const p of pairs) {
    const s = p[0], h = p[1], side = p[2];
    const cx = (s.x + h.x) / 2 + side * 4.5 * unit;
    const cy = (s.y + h.y) / 2 + 9 * unit;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = def.shirt;
    ctx.lineWidth = 4.8 * unit;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.quadraticCurveTo(cx, cy, h.x, h.y); ctx.stroke();
    ctx.fillStyle = def.skin;
    ctx.beginPath(); ctx.arc(h.x, h.y, 2.7 * unit, 0, 6.2832); ctx.fill();
    ctx.restore();
  }
  countArm('kaeshite', 2);
}

/* ---- 杵（つき手・乱入者全員） ---- */
function drawMallet(ctx, def, pos, L, t, now) {
  const unit = L.unit * pos.sc;
  const ph = phaseOf(def);
  const onLeft = pos.x < L.mx;          // 臼より左に立っている
  const out = onLeft ? -1 : 1;          // 外側の向き
  const shX = pos.x + out * 9.5 * unit; // 外側の肩
  const shY = pos.y - 64 * unit;
  const mochiY = L.mTop + 0.43 * L.mh;
  const strikeX = L.mx + (onLeft ? -0.06 : 0.06) * L.mw;
  const strikeY = mochiY + 2;
  const len = Math.max(24 * unit, Math.hypot(strikeX - shX, strikeY - shY) * 0.98);
  // 振り上げたときの先：画面の端に収まるように狙う
  const upX = Math.max(30 * L.u, Math.min(L.W - 30 * L.u, shX + out * 0.34 * len));
  const upY = shY - 0.94 * len;
  let upDeg = Math.atan2(upY - shY, upX - shX) * 180 / Math.PI;
  if (upDeg < 0) upDeg += 360;
  let hitDeg = Math.atan2(strikeY - shY, strikeX - shX) * 180 / Math.PI;
  if (hitDeg < 0) hitDeg += 360;
  if (out < 0) {
    // 左に立つ人：上げた位置から右上→右下へ振り下ろす
    hitDeg += 360;
    if (hitDeg < upDeg) hitDeg += 360;
  } else {
    // 右に立つ人：上げた位置から上→左→左下へ（画面の外へは振りかぶらない）
    if (hitDeg > upDeg) hitDeg -= 360;
  }

  const k = sceneState.k[def.id] != null ? sceneState.k[def.id] : 0.06;
  const rest = Math.sin(t * 1.3 + ph) * 1.3 * (1 - Math.min(1, k * 4));
  const deg = upDeg + (hitDeg - upDeg) * k + rest;
  const ang = deg * Math.PI / 180;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const hx = shX + dx * len, hy = shY + dy * len;
  const handX = shX + dx * 7 * unit, handY = shY + dy * 7 * unit;

  ctx.save();
  ctx.globalAlpha = pos.alpha;
  // 杵を握る腕：外側の肩から握り手まで（もう1本の腕は反対側に下ろしてある）
  const armX0 = pos.x + out * 10.2 * unit, armY0 = pos.y - 63.5 * unit;
  const armCx = (armX0 + handX) / 2 + out * 1.6 * unit;
  const armCy = (armY0 + handY) / 2 + 1.0 * unit;
  ctx.lineCap = 'round';
  ctx.strokeStyle = def.shirt;
  ctx.lineWidth = 4.8 * unit;
  ctx.beginPath();
  ctx.moveTo(armX0, armY0);
  ctx.quadraticCurveTo(armCx, armCy, handX, handY);
  ctx.stroke();
  countArm(def.id);
  countMallet(def.id);
  // 柄
  ctx.strokeStyle = '#8f7658';
  ctx.lineWidth = 1.5 * unit;
  ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(hx, hy); ctx.stroke();
  ctx.strokeStyle = 'rgba(214,192,156,0.7)';
  ctx.lineWidth = 0.5 * unit;
  ctx.beginPath();
  ctx.moveTo(shX + dy * 0.3 * unit, shY - dx * 0.3 * unit);
  ctx.lineTo(hx + dy * 0.3 * unit, hy - dx * 0.3 * unit);
  ctx.stroke();
  // 頭（横木）
  const bw = 15.5 * unit, bt = 5.4 * unit;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang + Math.PI / 2);
  const wg = ctx.createLinearGradient(0, -bt / 2, 0, bt / 2);
  wg.addColorStop(0, '#cdb693');
  wg.addColorStop(0.42, '#b0936b');
  wg.addColorStop(1, '#7d684a');
  ctx.fillStyle = wg;
  rr(ctx, -bw / 2, -bt / 2, bw, bt, bt * 0.42); ctx.fill();
  ctx.strokeStyle = 'rgba(60,46,30,0.35)';
  ctx.lineWidth = 0.3 * unit;
  rr(ctx, -bw / 2, -bt / 2, bw, bt, bt * 0.42); ctx.stroke();
  ctx.restore();
  // 手
  ctx.fillStyle = def.skin;
  ctx.beginPath(); ctx.arc(handX, handY, 2.7 * unit, 0, 6.2832); ctx.fill();
  ctx.restore();
}

/* ---- 群衆の杵（その場で上げ下げする短い杵） ---- */
function drawChorusMallet(ctx, def, pos, L, t, now) {
  const unit = L.unit * pos.sc;
  const out = pos.x < L.mx ? -1 : 1;              // 臼から見て外側の肩
  const shX = pos.x + out * 8.6 * unit * (def.bw || 1);
  const shY = pos.y - 62 * unit;
  const k = sceneState.k[def.id] != null ? sceneState.k[def.id] : 0.06;
  const upDeg = out < 0 ? 225 : -45;              // 振り上げ：斜め外側（顔を横切らない）
  const hitDeg = upDeg + (out > 0 ? 130 : -130);  // 振り下ろし：自分の前へ
  const deg = upDeg + (hitDeg - upDeg) * k;
  const ang = deg * Math.PI / 180;
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const len = 28 * unit;
  const hx = shX + dx * len, hy = shY + dy * len;
  const handX = shX + dx * 8 * unit, handY = shY + dy * 8 * unit;
  ctx.save();
  ctx.globalAlpha = pos.alpha == null ? 1 : pos.alpha;
  // 杵を持つ腕（もう1本は体の反対側に下ろしてある＝腕は2本）
  ctx.lineCap = 'round';
  ctx.strokeStyle = def.shirt;
  ctx.lineWidth = 4.8 * unit;
  ctx.beginPath();
  ctx.moveTo(shX, shY);
  ctx.quadraticCurveTo((shX + handX) / 2 + out * 1.4 * unit, (shY + handY) / 2 + 1.2 * unit, handX, handY);
  ctx.stroke();
  countArm(def.id);
  countMallet(def.id);
  // 柄
  ctx.strokeStyle = '#8f7658';
  ctx.lineWidth = 1.5 * unit;
  ctx.beginPath(); ctx.moveTo(shX + dx * 1.2 * unit, shY + dy * 1.2 * unit); ctx.lineTo(hx, hy); ctx.stroke();
  // 頭（横木）
  const bw = 12 * unit, bt = 4.4 * unit;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang + Math.PI / 2);
  ctx.fillStyle = '#b0936b';
  rr(ctx, -bw / 2, -bt / 2, bw, bt, bt * 0.42); ctx.fill();
  ctx.restore();
  // 手
  ctx.fillStyle = def.skin;
  ctx.beginPath(); ctx.arc(handX, handY, 2.6 * unit, 0, 6.2832); ctx.fill();
  ctx.restore();
}

/* ---- 群衆の立ち位置（奥の列ほど小さく、上へ） ---- */
function extraPos(m, L, now) {
  let x = L.W * m.x, y = L.H * m.g, sc = m.sc, alpha = 1;
  const e = now - m.enterAt;
  if (e < 820) {
    const p = Math.max(0, e / 820);
    const es = 1 - Math.pow(1 - p, 3);
    alpha = Math.min(1, 0.08 + p * 2.6);
    y += (1 - es) * L.H * 0.045;   // 奥からすっと立ち上がる
    sc *= 0.92 + 0.08 * es;
  }
  return { x: x, y: y, sc: sc, alpha: alpha };
}

/* ---- シーン全体の描画 ---- */
function drawScene(t, now) {
  const ctx = el.ctx;
  if (!ctx || !stageW || !stageH) return;
  const L = layout();
  ctx.setTransform(stageDpr, 0, 0, stageDpr, 0, 0);
  ctx.globalAlpha = 1;

  // はさまれたときの揺れ＋呼吸
  let sx = 0, sy = 0;
  if (now < S.shakeUntil) {
    const a = ((S.shakeUntil - now) / 280) * 7 * L.u;
    sx = (Math.random() - 0.5) * a;
    sy = (Math.random() - 0.5) * a;
  }
  const bx = Math.sin(t * 0.35) * 1.3 * L.u + sx;
  const by = Math.sin(t * 0.28) * 0.7 * L.u + sy;

  ctx.save();
  ctx.translate(bx, by);

  // このフレームで描く腕の本数を数え直す（検証用）
  sceneState.armCount = {};
  sceneState.malletCount = {};
  sceneState.countArms = true;

  // 背景（曇った庭先）
  if (bgLayer) ctx.drawImage(bgLayer, -12, -12, stageW + 24, stageH + 24);
  else { ctx.fillStyle = '#c9c5b7'; ctx.fillRect(-12, -12, stageW + 24, stageH + 24); }

  // 人物：奥の群衆から手前の5人へ（Z順・奥→手前）
  const figs = [];
  for (const m of S.extras) figs.push({ type: 'crowd', def: m.def, pos: extraPos(m, L, now), z: m.z });
  for (let slot = 2; slot >= 0; slot--) {
    if (!S.entered[slot]) continue;
    figs.push({ type: 'core', def: PEOPLE[S.intruders[slot]], pos: intruderPos(slot, L, now), z: 30 + (2 - slot) });
  }
  figs.push({ type: 'core', def: PEOPLE.kaeshite, pos: { x: L.W * STAGE.kaeshite.x, y: L.H * STAGE.kaeshite.g, sc: STAGE.kaeshite.sc, alpha: 1 }, z: 40 });
  figs.push({ type: 'core', def: PEOPLE.tsukite, pos: { x: L.W * STAGE.tsukite.x, y: L.H * STAGE.tsukite.g, sc: STAGE.tsukite.sc, alpha: 1 }, z: 41 });
  figs.sort((a, b) => a.z - b.z);
  for (const f of figs) {
    drawOne(ctx, f.def, f.pos, t, L);
    // 群衆の杵は自分の体と一緒に描いて、臼の後ろに隠れる
    if (f.type === 'crowd') drawChorusMallet(ctx, f.def, f.pos, L, t, now);
  }

  // 臼と餅
  drawMortar(ctx, L, t, now);

  // 手・杵（臼より手前）：乱入者も全員が木の杵を振る
  const mochiY = L.mTop + 0.43 * L.mh;
  drawKaeshiteArms(ctx, L, t, mochiY);
  for (let slot = 2; slot >= 0; slot--) {
    if (!S.entered[slot]) continue;
    const id = S.intruders[slot];
    const pos = intruderPos(slot, L, now);
    if (pos.alpha < 0.12) continue;
    drawMallet(ctx, PEOPLE[id], pos, L, t, now);
  }
  drawMallet(ctx, PEOPLE.tsukite, { x: L.W * STAGE.tsukite.x, y: L.H * STAGE.tsukite.g, sc: STAGE.tsukite.sc, alpha: 1 }, L, t, now);

  sceneState.countArms = false;
  ctx.restore();
}

/* ---- 顔つきの仕上がりを撮る（最後のつき手のアップ） ---- */
function captureFace(id) {
  const def = defOf(id);
  const fallback = 'assets/' + def.portrait;
  try {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const g = c.getContext('2d');
    const bg = IMG.bg;
    if (bg) {
      const iw = bg.naturalWidth || 720, ih = bg.naturalHeight || 960;
      const s = Math.max(512 / iw, 512 / ih) * 1.9;
      const sw = iw * s, sh = ih * s;
      g.drawImage(bg, (512 - sw) * 0.5, (512 - sh) * 0.30, sw, sh);
    } else {
      g.fillStyle = '#c9c5b7'; g.fillRect(0, 0, 512, 512);
    }
    g.fillStyle = 'rgba(34,30,25,0.10)'; g.fillRect(0, 0, 512, 512);
    const scale = 12.3; // 身長100単位 → 1230px。顔まわりを大きく入れる
    g.save();
    g.translate(256, 238 + 86.5 * scale);
    g.scale(scale, scale);
    drawBody(g, def, 0, 0.4);
    g.restore();
    const url = c.toDataURL('image/jpeg', 0.88);
    return (url && url.length > 2000) ? url : fallback;
  } catch (e) {
    console.warn('captureFace failed', e);
    return fallback;
  }
}

/* ============================================================
   メインループ
   ============================================================ */
let lastT = 0;
let frozenAt = 0;
let frozenSceneT = 0;
function setFrozen(on) {
  const now = performance.now();
  if (on) {
    if (!frozenAt) frozenAt = now;
  } else if (frozenAt) {
    const d = now - frozenAt;
    if (S.cycle) S.cycle.start += d;
    if (S.pauseUntil) S.pauseUntil += d;
    if (S.endAt) S.endAt += d;
    if (S.countdown) S.countdown.start += d;
    for (const id in sceneState.beat) {
      const b = sceneState.beat[id];
      if (b.lastHit != null) b.lastHit += d;
    }
    S.judgeUntil += d; S.cueUntil += d; S.captionUntil += d; S.tagUntil += d; S.shakeUntil += d;
    frozenAt = 0;
  }
}
function frame(ts) {
  requestAnimationFrame(frame);
  const rawT = ts / 1000;
  let t, now;
  if (frozenAt) { t = frozenSceneT; now = frozenAt; }
  else { t = rawT; frozenSceneT = rawT; now = performance.now(); }
  const dt = frozenAt ? 0 : Math.min(0.05, Math.max(0.001, lastT ? rawT - lastT : 0.016));
  lastT = rawT;

  if (S.screen === 'play') {
    if (!frozenAt) {
      if (S.playing) updateGame(now);
      if (S.countdown) updateCountdownDom(now);
      // 表示の時間切れ
      if (!el.judge.hidden && now > S.judgeUntil) el.judge.hidden = true;
      if (!el.cueChip.hidden && now > S.cueUntil) el.cueChip.hidden = true;
      if (!el.stageCaption.hidden && now > S.captionUntil) el.stageCaption.hidden = true;
      if (!el.stageTag.hidden && now > S.tagUntil) el.stageTag.hidden = true;

      // 目盛りの印（一定の速さで右端から左の的へ。今の周期＋先読みキューから毎フレーム計算）
      if (S.cycle && !S.pauseUntil && !S.countdown && !S.ended) {
        el.timing.classList.remove('dim');
        updateGaugeNotes(now);
      } else {
        el.timing.classList.add('dim');
        hideGaugeNotes();
      }
      if (el.timingZone) el.timingZone.classList.toggle('flash', now < S.zoneFlashUntil);
    }

    updateScene(now, t, dt);
    drawScene(t, now);
  }
}

/* ============================================================
   イベント登録
   ============================================================ */
function bindEvents() {
  el.btnStart.addEventListener('click', () => { if (S.ready) startGame(); });
  el.btnZukan.addEventListener('click', () => { Sound.click(); S.zukanBack = 'title'; showScreen('zukan'); });
  el.btnSeries.addEventListener('click', () => { Sound.click(); S.zukanBack = 'title'; showScreen('zukan'); });
  el.btnHow.addEventListener('click', () => { Sound.click(); S.howtoBack = 'title'; showScreen('howto'); });
  el.btnZukanBack.addEventListener('click', () => { Sound.click(); showScreen(S.zukanBack); });
  el.btnHowBack.addEventListener('click', () => { Sound.click(); showScreen(S.howtoBack); });
  el.btnRetry.addEventListener('click', () => { startGame(); });
  el.btnResZukan.addEventListener('click', () => { Sound.click(); S.zukanBack = 'result'; showScreen('zukan'); });
  el.btnResTitle.addEventListener('click', () => { Sound.click(); showScreen('title'); });

  el.btnMute.addEventListener('click', (e) => {
    e.stopPropagation();
    Sound.init();
    Sound.setMuted(!Sound.muted);
    store.set(LS.muted, Sound.muted ? '1' : '0');
    el.btnMute.textContent = Sound.muted ? '無音' : '音';
    el.btnMute.classList.toggle('muted', Sound.muted);
  });

  // 画面のどこでもタップで餅を返す
  el.screens.play.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#btnMute')) return;
    if (e.target.closest('#tapZone')) e.preventDefault();
    onTap();
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (S.screen === 'play') {
      if (e.code === 'Space' || e.code === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onTap();
      }
    }
  });

  window.addEventListener('resize', () => { if (S.screen === 'play') resizeStage(); });
  if (window.ResizeObserver) {
    new ResizeObserver(() => { if (S.screen === 'play') resizeStage(); }).observe(el.stageFrame);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (S.playing && !S.ended) {
        S.hiddenPause = true;
        S.hiddenAt = performance.now();
        S.cycle = null;
        S.pauseUntil = 0;
      }
    } else if (S.hiddenPause) {
      S.hiddenPause = false;
      if (S.screen === 'play' && S.playing && !S.ended) {
        // 隠れていた時間ぶん、打ち手たちの時計も止まっていたことにする
        const gapT = S.hiddenAt ? performance.now() - S.hiddenAt : 0;
        S.hiddenAt = 0;
        for (const id in sceneState.beat) {
          const b = sceneState.beat[id];
          if (b.lastHit != null) b.lastHit += gapT;
        }
        if (S.countdown) {
          // カウントダウンは最初からやり直し
          S.countdown.start = performance.now();
          S.countdown.stepIdx = -1;
        } else {
          S.pauseUntil = performance.now() + 900;
          S.cycle = null;
        }
      }
    }
  });
}

/* ============================================================
   初期化
   ============================================================ */
function init() {
  // ミュート状態
  const muted = store.get(LS.muted) === '1';
  Sound.muted = muted;
  el.btnMute.textContent = muted ? '無音' : '音';
  el.btnMute.classList.toggle('muted', muted);

  // Canvas 2D（WebGL は使わない）
  try {
    el.ctx = el.canvas.getContext('2d');
  } catch (e) { console.warn('2d context failed', e); }

  buildBlobShadow();
  // 目盛り：的を序盤の判定幅に置いて、印は隠しておく
  setGaugeZone(CALM_T);
  hideGaugeNotes();
  loadImages();
  bindEvents();
  refreshTitle();
  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

/* ---------------- デバッグ／テスト用 ---------------- */
window.__MOCHI__ = {
  renderer: 'canvas2d',
  state() {
    const now = performance.now();
    const cd = S.countdown;
    return {
      screen: S.screen, ready: S.ready, playing: S.playing, ended: S.ended,
      countdown: !!cd,
      countdownLeft: cd ? Math.max(0, cd.total - (now - cd.start)) : 0,
      count: S.count, combo: S.combo, maxCombo: S.maxCombo, lives: S.lives, chaos: S.chaos,
      u: (S.cycle && !S.pauseUntil) ? (now - S.cycle.start) / S.cycle.dur : null,
      kind: S.cycle ? S.cycle.kind : null,
      seq: S.cycle ? S.cycle.seq : null,
      dur: S.cycle ? S.cycle.dur : null,
      resolved: S.cycle ? S.cycle.resolved : null,
      prev: S.cycle ? S.cycle.prev : null,
      actor: S.cycle ? S.cycle.actor : null,
      after: S.cycle && S.cycle.after ? { actor: S.cycle.after.actor, dur: Math.round(S.cycle.after.dur) } : null,
      phi: S.rhythm ? S.rhythm.phi : null,
      dir: S.rhythm ? S.rhythm.dir : 0,
      pairs: S.rhythm ? S.rhythm.pairs : 0,
      endActor: S.endActor,
      hitters: personLineIds(),
      people: totalPeople(), hard: 2 + S.entered.filter(Boolean).length,
      extras: S.extras.length, nextCrowdAt: S.nextCrowdAt,
      pauseUntil: S.pauseUntil, pauseLeft: S.pauseUntil ? S.pauseUntil - now : 0,
      entered: S.entered.slice(), lastActor: S.lastActor,
      judge: el.judge.hidden ? '' : el.judge.textContent,
      caption: el.stageCaption.hidden ? '' : el.captionMain.textContent,
      cdText: cd ? el.countdownMain.textContent : '',
    };
  },
  // 検証用：群衆をすぐに n 人まで増やす（実際の到着と同じ描画・同じ定義）
  spawnCrowd(n) {
    const now = performance.now();
    while (S.extras.length < n) {
      const m = makeCrowdMember(now - 900);
      const b = beatOf(m.key);
      b.ownPeriod = 2 * chaosBase(S.count); b.lastHit = now; b.real = false;
      S.chaos = true;
    }
    while (S.nextCrowdAt <= S.count) S.nextCrowdAt += nextCrowdGap();
    resetPlanQueue();
    updateHud(true);
    return S.extras.length;
  },
  crowd() {
    return S.extras.map((m) => ({ key: m.key, face: m.def.face, x: Math.round(m.x * 1000) / 1000, g: Math.round(m.g * 1000) / 1000, sc: Math.round(m.sc * 1000) / 1000, row: Math.round(m.z), flip: m.def.flip, shirt: m.def.shirt }));
  },
  setOrder(arr) { S.fixedOrder = true; S.order = arr.slice(); },
  clearFixedOrder() { S.fixedOrder = false; },
  setLives(n) { S.lives = n; updateHud(); },
  hits() { return S.hitLog.slice(); },
  k() { const out = {}; for (const id in sceneState.k) out[id] = Math.round(sceneState.k[id] * 1000) / 1000; return out; },
  arms() { return Object.assign({}, sceneState.armCount); },
  mallets() { return Object.assign({}, sceneState.malletCount); },
  beat() {
    const out = {};
    for (const id in sceneState.beat) {
      const b = sceneState.beat[id];
      out[id] = { lastHit: b.lastHit == null ? null : Math.round(b.lastHit * 10) / 10, ownPeriod: Math.round(b.ownPeriod), real: b.real };
    }
    return out;
  },
  setPhi(phi, dir) {
    if (!S.rhythm) return;
    S.rhythm.phi = phi; if (dir) S.rhythm.dir = dir;
    if (S.planState) {
      // 先読みも含めて組み直す（デバッグ用）
      S.planQueue = [];
      S.planState = { phi: S.rhythm.phi, dir: S.rhythm.dir, pairs: S.rhythm.pairs, cursor: S.rhythm.cursor };
      S.planTailActor = S.nextHitActor || 'tsukite';
      ensurePlanQueue();
    }
  },
  consts() { return { GOOD_HALF, GOOD_MIN_MS, EDGE, CALM_T, LEAD_MS, NOTE_TAIL_MS, TARGET_PCT, MIN_GAP, MAX_GAP, DRIFT_STEP, PHI_START, PLAN_AHEAD }; },
  gauge() {
    const z = el.timingZone;
    return {
      lead: LEAD_MS, goodHalf: GOOD_HALF, goodMinMs: GOOD_MIN_MS, target: TARGET_PCT,
      snap: S.gaugeSnap,
      zone: z ? { left: parseFloat(z.style.left), width: parseFloat(z.style.width), flash: z.classList.contains('flash') } : null,
      cycle: S.cycle ? { dur: S.cycle.dur, actor: S.cycle.actor, beatAt: S.cycle.start + S.cycle.dur * 0.5, start: S.cycle.start } : null,
      queue: (S.planQueue || []).map((p) => ({ dur: Math.round(p.dur * 10) / 10, actor: p.actor, kind: p.kind })),
      dim: el.timing ? el.timing.classList.contains('dim') : null,
    };
  },
  freeze(on) { setFrozen(!!on); },
  skipCountdown() { if (S.countdown) { S.countdown.start = performance.now() - COUNT_TOTAL - 1; } },
  audio() { return { ctx: !!Sound.ctx, state: Sound.ctx ? Sound.ctx.state : null, muted: Sound.muted }; },
  dbg2d() {
    const ctx = el.ctx;
    const rect = el.canvas.getBoundingClientRect();
    const L = layout();
    return {
      canvas: [el.canvas.width, el.canvas.height],
      rect: [Math.round(rect.width), Math.round(rect.height)],
      dpr: stageDpr,
      hasCtx: !!ctx,
      hasBgLayer: !!bgLayer,
      hasMortar: !!mortarCanvas,
      faces: Object.keys(IMG.faces).length,
      layout: { chH: Math.round(L.chH), mx: Math.round(L.mx), mw: Math.round(L.mw), mTop: Math.round(L.mTop) },
    };
  },
};

})();
