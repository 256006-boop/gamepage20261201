import * as THREE from 'three';

// --- プレイアブルキャラクター定義（フリーレン / フェルン） ---
const CHAR_CONFIG = {
  frieren: {
    key: 'frieren',
    name: 'フリーレン',
    robeHex: '#f8fafc',
    robeWeave: '#cbd5e1',
    hairHex: '#e2e8f0',
    hairStrand: '#94a3b8',
    fLabel: '強力ビーム',
    rLabel: '広域爆散(R)'
  },
  fern: {
    key: 'fern',
    name: 'フェルン',
    robeHex: '#f1f5f9',
    robeWeave: '#94a3b8',
    hairHex: '#5b3a70',
    hairStrand: '#3b234a',
    fLabel: '長押持続砲',
    rLabel: '緊急上昇(R)'
  }
};

// --- 4ステージ＆4ボス構成（草原初級・村初級・城中級・町上級） ---
const STAGE_CONFIG = {
  grassland: {
    key: 'grassland',
    badge: '初級・草原',
    bossTitle: '天穹の古魔導士',
    bossArchetype: 'archmage',
    bossScale: 2.35,
    bossHp: 3500,
    bossDmgMult: 0.72,
    danmakuMult: 0.78,
    demonIntervalMult: 1.3,
    fogColor: 0x0c1e28,
    groundColor: 0x245336,
    guide: '山・木・岩・遺跡柱を盾に古魔導士の太め低速ビームを交わして反撃せよ'
  },
  village: {
    key: 'village',
    badge: '初級・村の中',
    bossTitle: '竜槍の蒼騎魔導士',
    bossArchetype: 'dragon_knight',
    bossScale: 2.55,
    bossHp: 4100,
    bossDmgMult: 0.85,
    danmakuMult: 0.92,
    demonIntervalMult: 1.12,
    fogColor: 0x111d36,
    groundColor: 0x38493b,
    guide: '家屋・風車・井戸・柵が立ち並ぶ村を滑空し、竜騎魔導士のビームを突破せよ'
  },
  castle: {
    key: 'castle',
    badge: '中級・城',
    bossTitle: '深淵の空鯨',
    bossArchetype: 'sky_whale',
    bossScale: 4.3,
    bossHp: 8800,
    bossDmgMult: 1.25,
    danmakuMult: 1.1,
    demonIntervalMult: 0.9,
    fogColor: 0x0b1528,
    groundColor: 0x384863,
    guide: '巨大でタフな空鯨の広範囲重極太ビームを城壁で防ぎ、特大砲で撃墜せよ'
  },
  town: {
    key: 'town',
    badge: '上級・町の中',
    bossTitle: '冥界の覇王魔族',
    bossArchetype: 'demon_overlord',
    bossScale: 2.85,
    bossHp: 7400,
    bossDmgMult: 1.5,
    danmakuMult: 1.35,
    demonIntervalMult: 0.72,
    fogColor: 0x180b24,
    groundColor: 0x33384d,
    guide: '町の建物を縫うように高速滑空し、激化ビームと永続クリスタル誘導を突破せよ'
  }
};

let selectedCharKey = 'frieren';
let selectedStageKey = 'grassland';

// --- サウンドエンジン ---
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.bgmAudio = new Audio(encodeURI('./戦闘.mp3'));
    this.bgmAudio.loop = true;
    this.bgmAudio.volume = 0.45;
    this.bgmAudio.preload = 'auto';

    this.zoltraakAudio = new Audio(encodeURI('./ゾルトラークSE.mp3'));
    this.zoltraakAudio.volume = 0.066;
    this.zoltraakAudio.preload = 'auto';
    this.zoltraakReady = true;
    this.zoltraakAudio.addEventListener('error', () => {
      this.zoltraakReady = false;
    });

    this.isBgmPlaying = false;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playTone(freq, endFreq, duration, type = 'sine', volume = 0.035, delay = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNoise(duration = 0.2, volume = 0.035, filterFreq = 900) {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, this.ctx.currentTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0005, this.ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  seStart() {
    this.init();
    this.playTone(330, 660, 0.16, 'triangle', 0.04, 0);
    this.playTone(440, 880, 0.22, 'sine', 0.04, 0.08);
  }

  seMagicCircle() {
    this.init();
    this.playTone(540, 860, 0.11, 'sine', 0.015, 0);
  }

  seZoltraak() {
    this.init();
    if (this.zoltraakReady) {
      const shot = this.zoltraakAudio.cloneNode();
      shot.volume = 0.066;
      shot.play().catch(() => {
        this.playTone(1380, 190, 0.2, 'sawtooth', 0.03, 0);
      });
    } else {
      this.playTone(1380, 190, 0.2, 'sawtooth', 0.03, 0);
    }
  }

  seHomingCurve() {
    this.init();
    this.playTone(740, 1320, 0.24, 'sine', 0.032, 0);
    this.playTone(980, 1680, 0.26, 'triangle', 0.025, 0.04);
  }

  seFlowerField() {
    this.init();
    this.playTone(440, 880, 0.3, 'sine', 0.04, 0);
    this.playTone(587.33, 1174.66, 0.35, 'triangle', 0.035, 0.08);
    this.playTone(783.99, 1567.98, 0.45, 'sine', 0.035, 0.16);
  }

  seBurst() {
    this.init();
    this.seZoltraak();
    this.playTone(260, 62, 0.55, 'sawtooth', 0.055, 0);
    this.playNoise(0.45, 0.045, 1900);
  }

  seSuperBeam() {
    this.init();
    this.seZoltraak();
    this.playTone(320, 58, 0.65, 'sawtooth', 0.055, 0);
    this.playNoise(0.55, 0.045, 1800);
  }

  seBossCharge() {
    this.init();
    this.playTone(160, 620, 0.55, 'sawtooth', 0.032, 0);
  }

  seBossUlt() {
    this.init();
    this.playTone(110, 42, 0.85, 'sawtooth', 0.065, 0);
    this.playNoise(0.75, 0.055, 1100);
  }

  seScopeCharge() {
    this.init();
    this.playTone(620, 980, 0.07, 'sine', 0.012, 0);
  }

  seHeal() {
    this.init();
    this.playTone(523.25, 783.99, 0.22, 'sine', 0.04, 0);
    this.playTone(659.25, 1046.5, 0.28, 'triangle', 0.038, 0.07);
    this.playTone(1046.5, 1318.5, 0.32, 'sine', 0.035, 0.14);
  }

  seDash() {
    this.init();
    this.playNoise(0.15, 0.03, 1800);
    this.playTone(300, 780, 0.14, 'sine', 0.025, 0);
  }

  seShieldHit() {
    this.init();
    this.playTone(920, 1400, 0.08, 'triangle', 0.03, 0);
  }

  seDamage() {
    this.init();
    this.playTone(180, 65, 0.2, 'sawtooth', 0.04, 0);
    this.playNoise(0.16, 0.035, 650);
  }

  seDemonSummon() {
    this.init();
    this.playTone(220, 110, 0.25, 'sawtooth', 0.035, 0);
  }

  seDemonKill() {
    this.init();
    this.playTone(640, 220, 0.16, 'square', 0.03, 0);
    this.playNoise(0.14, 0.038, 1400);
  }

  seCrystalBreak() {
    this.init();
    this.playTone(880, 1960, 0.18, 'triangle', 0.05, 0);
    this.playNoise(0.26, 0.048, 2200);
  }

  seBarrierBreak() {
    this.init();
    this.playTone(440, 1320, 0.35, 'sine', 0.055, 0);
    this.playTone(660, 1760, 0.4, 'triangle', 0.05, 0.1);
  }

  seCastleHit() {
    this.init();
    this.playTone(210, 110, 0.07, 'triangle', 0.018, 0);
  }

  seCastleBreak() {
    this.init();
    this.playNoise(0.24, 0.038, 520);
    this.playTone(120, 42, 0.22, 'triangle', 0.03, 0);
  }

  seVictory() {
    this.playTone(523.25, null, 0.16, 'triangle', 0.045, 0);
    this.playTone(659.25, null, 0.16, 'triangle', 0.045, 0.14);
    this.playTone(783.99, null, 0.16, 'triangle', 0.045, 0.28);
    this.playTone(1046.5, null, 0.45, 'triangle', 0.05, 0.42);
  }

  seDefeat() {
    this.playTone(392.0, null, 0.2, 'sawtooth', 0.035, 0);
    this.playTone(349.23, null, 0.2, 'sawtooth', 0.035, 0.18);
    this.playTone(311.13, null, 0.2, 'sawtooth', 0.035, 0.36);
    this.playTone(261.63, null, 0.5, 'sawtooth', 0.04, 0.54);
  }

  startBgm() {
    this.init();
    this.isBgmPlaying = true;
    this.bgmAudio.loop = true;
    this.bgmAudio.volume = 0.45;
    if (this.bgmAudio.paused) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  ensureBgmPlaying() {
    if (this.isBgmPlaying && this.bgmAudio.paused) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  stopBgm() {
    this.isBgmPlaying = false;
    this.bgmAudio.pause();
  }
}

const sound = new SoundEngine();

// --- 素材別テクスチャ生成 ---
function createStoneTexture(baseHex, mortarHex, seedOffset = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = mortarHex;
  ctx.lineWidth = 3;
  const rows = 4;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();

    const cols = 2;
    const colW = 256 / cols;
    const shift = (r % 2) * (colW * 0.5);
    for (let c = 0; c <= cols; c++) {
      const x = (c * colW + shift + seedOffset) % 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }

  for (let i = 0; i < 900; i++) {
    const x = (i * 73 + seedOffset * 19) % 256;
    const y = (i * 137 + seedOffset * 31) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRoofTexture(baseHex = '#254273', ribHex = '#142442') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = ribHex;
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += 24) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.fillRect(x, 0, 8, 256);
    ctx.strokeRect(x, 0, 24, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createClothTexture(primaryHex, weaveHex, goldTrim = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = weaveHex;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 256; i += 8) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  if (goldTrim) {
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(0, 224, 256, 12);
    ctx.fillRect(0, 16, 256, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createHairTexture(baseHex, strandHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = strandHex;
  ctx.lineWidth = 2;
  for (let x = 0; x < 256; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 6, 85, x - 6, 170, x + 3, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createMetalTexture(baseHex, glintHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, baseHex);
  grad.addColorStop(0.5, glintHex);
  grad.addColorStop(1, baseHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  return new THREE.CanvasTexture(canvas);
}

function createSkinTexture(baseHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(235, 145, 135, 0.16)';
  ctx.beginPath();
  ctx.arc(42, 72, 12, 0, Math.PI * 2);
  ctx.arc(86, 72, 12, 0, Math.PI * 2);
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

function createHoneycombSphereTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);

  const r = 18;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);

  ctx.strokeStyle = 'rgba(125, 249, 255, 0.85)';
  ctx.lineWidth = 2.2;
  ctx.fillStyle = 'rgba(125, 249, 255, 0.08)';

  for (let col = -1; col < size / dx + 2; col++) {
    for (let row = -1; row < size / dy + 2; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        const px = cx + Math.cos(ang) * (r - 1.5);
        const py = cy + Math.sin(ang) * (r - 1.5);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function createRealisticMoonTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const baseGrad = ctx.createRadialGradient(size * 0.42, size * 0.38, size * 0.05, size * 0.5, size * 0.5, size * 0.5);
  baseGrad.addColorStop(0, '#ffffff');
  baseGrad.addColorStop(0.55, '#e8eef7');
  baseGrad.addColorStop(0.88, '#c2ccdc');
  baseGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  const maria = [
    { x: 0.36, y: 0.38, rx: 0.18, ry: 0.14, rot: -0.3, alpha: 0.25 },
    { x: 0.56, y: 0.32, rx: 0.15, ry: 0.11, rot: 0.2, alpha: 0.22 },
    { x: 0.48, y: 0.56, rx: 0.21, ry: 0.15, rot: -0.15, alpha: 0.21 },
    { x: 0.28, y: 0.58, rx: 0.11, ry: 0.13, rot: 0.4, alpha: 0.18 },
    { x: 0.65, y: 0.52, rx: 0.12, ry: 0.09, rot: -0.25, alpha: 0.17 }
  ];
  maria.forEach((m) => {
    ctx.save();
    ctx.translate(size * m.x, size * m.y);
    ctx.rotate(m.rot);
    const g = ctx.createRadialGradient(0, 0, size * 0.01, 0, 0, size * Math.max(m.rx, m.ry));
    g.addColorStop(0, `rgba(68, 78, 94, ${m.alpha})`);
    g.addColorStop(0.7, `rgba(82, 92, 108, ${m.alpha * 0.55})`);
    g.addColorStop(1, 'rgba(82, 92, 108, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * m.rx, size * m.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  for (let i = 0; i < 6500; i++) {
    const px = ((i * 197 + 31) % 1000) / 1000 * size;
    const py = ((i * 433 + 89) % 1000) / 1000 * size;
    const r = 0.8 + (i % 3) * 0.8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(30,41,59,0.11)';
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 140; i++) {
    const cx = (((i * 271 + 113) % 997) / 997) * size * 0.86 + size * 0.07;
    const cy = (((i * 509 + 67) % 991) / 991) * size * 0.86 + size * 0.07;
    const cr = (i % 9 === 0 ? 28 : i % 4 === 0 ? 14 : 6) + (i % 5) * 2.2;

    const shadowGrad = ctx.createRadialGradient(cx + cr * 0.18, cy + cr * 0.18, cr * 0.1, cx, cy, cr);
    shadowGrad.addColorStop(0, 'rgba(45, 55, 72, 0.34)');
    shadowGrad.addColorStop(0.75, 'rgba(65, 76, 95, 0.14)');
    shadowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = Math.max(1, cr * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 0.96, Math.PI * 0.85, Math.PI * 1.95);
    ctx.stroke();
  }

  const phaseGrad = ctx.createRadialGradient(size * 0.32, size * 0.28, size * 0.22, size * 0.5, size * 0.5, size * 0.55);
  phaseGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  phaseGrad.addColorStop(0.75, 'rgba(8, 14, 26, 0.14)');
  phaseGrad.addColorStop(1, 'rgba(5, 10, 20, 0.45)');
  ctx.fillStyle = phaseGrad;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

const texStoneA = createStoneTexture('#cfd9e6', '#6b7a90', 1);
const texStoneB = createStoneTexture('#9aa8bc', '#475569', 5);
const texMountain = createStoneTexture('#3f6254', '#1e3a2f', 3);
const texFoliage = createRoofTexture('#2f7a4b', '#164528');
const texFlower = createRoofTexture('#db2777', '#831843');
const texWood = createClothTexture('#6b4423', '#3f2612', false);
const texDamagedStone = createStoneTexture('#5c6675', '#27303f', 9);
const texRoof = createRoofTexture('#254273', '#142442');
const texVillageRoof = createRoofTexture('#8b4513', '#4a250a');
const texTownWall = createStoneTexture('#8b9bb4', '#475569', 7);
const texDemonLordRobe = createClothTexture('#1f092b', '#7e22ce', true);
const texDragonArmor = createClothTexture('#0f294a', '#38bdf8', true);
const texArchmageRobe = createClothTexture('#1e3a5f', '#93c5fd', true);
const texDemonHair = createHairTexture('#3b0764', '#9333ea');
const texGold = createMetalTexture('#b48828', '#fde68a');
const texSkin = createSkinTexture('#ffe4d4');
const texMoon = createRealisticMoonTexture();
const texHoneycomb = createHoneycombSphereTexture();

// --- 基本セットアップ＆朝晴れ切替管理 ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x060b16);
scene.fog = new THREE.FogExp2(0x0b1528, 0.0005);

const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.1, 5200);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const hemiLight = new THREE.HemisphereLight(0xb8d4ff, 0x1b263b, 1.5);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xeef6ff, 2.1);
dirLight.position.set(520, 820, -920);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
scene.add(dirLight);

// --- 巨大で目立つ月・控えめな白い星々・まれに流れ星 ---
const shootingStars = [];

function spawnShootingStar() {
  const startPos = new THREE.Vector3(
    (Math.random() - 0.5) * 2400,
    950 + Math.random() * 550,
    -1200 - Math.random() * 900
  );
  const dir = new THREE.Vector3(
    (Math.random() < 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.35),
    -(0.45 + Math.random() * 0.3),
    0.15
  ).normalize();

  const streakGeo = new THREE.CylinderGeometry(1.6, 5.5, 160, 8);
  streakGeo.rotateX(Math.PI / 2);
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(streakGeo, streakMat);
  mesh.position.copy(startPos);
  mesh.lookAt(startPos.clone().add(dir));
  scene.add(mesh);

  shootingStars.push({
    mesh,
    vel: dir.multiplyScalar(1450),
    life: 1.1,
    maxLife: 1.1
  });
}

function createNightSkyWithMoon() {
  const skyGroup = new THREE.Group();

  const moonRadius = 240;
  const moonGeo = new THREE.SphereGeometry(moonRadius, 64, 64);
  const moonMat = new THREE.MeshStandardMaterial({
    map: texMoon,
    emissiveMap: texMoon,
    emissive: new THREE.Color(0xe0f2fe),
    emissiveIntensity: 0.92,
    roughness: 0.78,
    metalness: 0.02
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.position.set(540, 620, -1550);
  moonMesh.rotation.y = -0.35;
  skyGroup.add(moonMesh);

  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 256;
  haloCanvas.height = 256;
  const hctx = haloCanvas.getContext('2d');
  const hgrad = hctx.createRadialGradient(128, 128, 44, 128, 128, 128);
  hgrad.addColorStop(0, 'rgba(224, 242, 254, 0.45)');
  hgrad.addColorStop(0.45, 'rgba(147, 197, 253, 0.16)');
  hgrad.addColorStop(1, 'rgba(59, 130, 246, 0)');
  hctx.fillStyle = hgrad;
  hctx.fillRect(0, 0, 256, 256);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  const haloSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  haloSprite.position.copy(moonMesh.position);
  haloSprite.scale.set(moonRadius * 4.4, moonRadius * 4.4, 1);
  skyGroup.add(haloSprite);

  const starCount = 1100;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.85 + 0.08);
    const dist = 2400 + Math.random() * 700;
    starPositions[i * 3] = dist * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = dist * Math.cos(phi) + 180;
    starPositions[i * 3 + 2] = dist * Math.sin(phi) * Math.sin(theta);
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 2.8,
    transparent: true,
    opacity: 0.65,
    sizeAttenuation: true,
    depthWrite: false
  });
  const stars = new THREE.Points(starGeo, starMat);
  skyGroup.add(stars);

  scene.add(skyGroup);
  return { skyGroup, moonMesh, haloSprite, stars };
}

const skyObjects = createNightSkyWithMoon();

const FLOOR_Y = -40;
const groundGeo = new THREE.PlaneGeometry(6400, 6400);
const groundMat = new THREE.MeshStandardMaterial({ map: texStoneB, color: 0x245336, roughness: 0.9 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = FLOOR_Y;
ground.receiveShadow = true;
scene.add(ground);

// 青い花々グループ（Gキー花畑魔法でフィールドに展開）
const blueFlowerGroup = new THREE.Group();
scene.add(blueFlowerGroup);

function spawnBlueFlowerField() {
  blueFlowerGroup.clear();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.8 });
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: new THREE.Color(0x0284c7),
    emissiveIntensity: 0.35,
    roughness: 0.45
  });
  const centerMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const stemGeo = new THREE.CylinderGeometry(0.14, 0.2, 2.2, 6);
  const petalGeo = new THREE.SphereGeometry(0.68, 8, 8);
  const centerGeo = new THREE.SphereGeometry(0.32, 8, 8);

  const count = 240;
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(Math.random()) * 340;
    const ang = Math.random() * Math.PI * 2;
    const fx = Math.cos(ang) * r;
    const fz = -60 + Math.sin(ang) * r;

    const flower = new THREE.Group();
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = 1.1;
    flower.add(stem);

    for (let p = 0; p < 5; p++) {
      const pa = (p * Math.PI * 2) / 5;
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.scale.set(0.85, 0.45, 1.15);
      petal.position.set(Math.cos(pa) * 0.65, 2.25, Math.sin(pa) * 0.65);
      petal.rotation.y = -pa;
      flower.add(petal);
    }

    const core = new THREE.Mesh(centerGeo, centerMat);
    core.position.y = 2.35;
    flower.add(core);

    const sc = 0.85 + Math.random() * 0.65;
    flower.scale.setScalar(sc);
    flower.position.set(fx, FLOOR_Y, fz);
    flower.rotation.y = Math.random() * Math.PI * 2;
    blueFlowerGroup.add(flower);
  }
}

function activateMorningBlueFlowerWeather() {
  state.morningSunny = true;
  scene.background = new THREE.Color(0x7dd3fc);
  scene.fog = new THREE.FogExp2(0xbae6fd, 0.00035);
  hemiLight.color.setHex(0xfffbeb);
  hemiLight.groundColor.setHex(0x38bdf8);
  hemiLight.intensity = 1.95;
  dirLight.color.setHex(0xfff7ed);
  dirLight.intensity = 2.6;
  dirLight.position.set(420, 760, -640);
  skyObjects.skyGroup.visible = false;
  ground.material.color.setHex(0x2f855a);
  spawnBlueFlowerField();
  sound.seFlowerField();
  spawnParticles(player.position.clone().add(new THREE.Vector3(0, 2, 0)), 0x7dd3fc, 36, 28, 0.55);
  document.getElementById('weather-text').textContent = '朝の晴れ・蒼花畑';
}

function resetNightWeather() {
  state.morningSunny = false;
  blueFlowerGroup.clear();
  scene.background = new THREE.Color(0x060b16);
  scene.fog = new THREE.FogExp2(0x0b1528, 0.0005);
  hemiLight.color.setHex(0xb8d4ff);
  hemiLight.groundColor.setHex(0x1b263b);
  hemiLight.intensity = 1.5;
  dirLight.color.setHex(0xeef6ff);
  dirLight.intensity = 2.1;
  dirLight.position.set(520, 820, -920);
  skyObjects.skyGroup.visible = true;
  document.getElementById('weather-text').textContent = '月夜';
}

// --- 魔法陣テクスチャ ---
function createMagicCircleTexture(mainColor = '#7cf3ff', subColor = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const cx = 256, cy = 256;

  ctx.clearRect(0, 0, 512, 512);
  ctx.strokeStyle = mainColor;
  ctx.shadowColor = mainColor;
  ctx.shadowBlur = 6;

  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 148, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = subColor;
  ctx.lineWidth = 2.5;
  for (let t = 0; t < 2; t++) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const ang = (i * Math.PI * 2) / 3 + (t * Math.PI) / 3;
      const x = cx + Math.cos(ang) * 148;
      const y = cy + Math.sin(ang) * 148;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return new THREE.CanvasTexture(canvas);
}

const playerCircleTex = createMagicCircleTexture('#7df4ff', '#ffffff');
const enemyCircleTex = createMagicCircleTexture('#ff3366', '#ffd1dc');
const healCircleTex = createMagicCircleTexture('#55ff99', '#ffffff');

function createMagicCircleGroup(texture, scale = 1) {
  const group = new THREE.Group();
  const mat1 = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const mainDisc = new THREE.Mesh(new THREE.PlaneGeometry(4.4 * scale, 4.4 * scale), mat1);
  group.add(mainDisc);
  group.userData = { mainDisc };
  return group;
}

// --- プレイヤーキャラクターモデル（フリーレン / フェルン） ---
let player = new THREE.Group();

function buildPlayerCharacterModel(charKey) {
  scene.remove(player);
  const cCfg = CHAR_CONFIG[charKey] || CHAR_CONFIG.frieren;
  const mage = new THREE.Group();

  const robeMat = new THREE.MeshStandardMaterial({
    map: createClothTexture(cCfg.robeHex, cCfg.robeWeave, true),
    roughness: 0.58
  });
  const trimMat = new THREE.MeshStandardMaterial({ map: texGold, metalness: 0.7, roughness: 0.28 });
  const skinMat = new THREE.MeshStandardMaterial({ map: texSkin, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({
    map: createHairTexture(cCfg.hairHex, cCfg.hairStrand),
    roughness: 0.5
  });

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.25, 24), robeMat);
  body.position.y = 1.12;
  body.castShadow = true;
  mage.add(body);

  const skirtFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 1.08, 0.75, 24, 1, true), robeMat);
  skirtFlare.position.y = 0.42;
  mage.add(skirtFlare);

  const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 1.02, 0.95, 20, 1, true), robeMat);
  cape.position.y = 1.85;
  mage.add(cape);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.14, 24), trimMat);
  belt.position.y = 1.38;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.055, 10, 24), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 2.22;
  mage.add(belt, collar);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 20), skinMat);
  head.position.y = 2.55;
  mage.add(head);

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 20, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hairCrown.position.set(0, 2.58, 0.03);
  hairCrown.rotation.x = 0.2;
  mage.add(hairCrown);

  if (charKey === 'frieren') {
    const hairBack = new THREE.Mesh(new THREE.ConeGeometry(0.44, 1.45, 16), hairMat);
    hairBack.position.set(0, 2.05, 0.24);
    hairBack.rotation.x = 0.24;
    mage.add(hairBack);
    [-0.38, 0.38].forEach((x) => {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.25, 12), hairMat);
      tail.position.set(x, 2.05, 0.15);
      tail.rotation.z = x > 0 ? -0.22 : 0.22;
      mage.add(tail);
    });
  } else {
    const longHair = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.56, 1.95, 16), hairMat);
    longHair.position.set(0, 1.72, 0.24);
    longHair.rotation.x = 0.12;
    mage.add(longHair);
  }

  const staffGroup = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 3.4, 12), trimMat);
  const wingGuard = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 10, 24), trimMat);
  wingGuard.position.y = 1.72;
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18),
    new THREE.MeshBasicMaterial({ color: 0x55eeff })
  );
  gem.position.y = 1.72;
  staffGroup.add(shaft, wingGuard, gem);
  staffGroup.position.set(1.05, 1.7, -0.35);
  staffGroup.rotation.x = -0.35;
  mage.add(staffGroup);

  const honeycombSphere = new THREE.Mesh(
    new THREE.SphereGeometry(2.85, 32, 24),
    new THREE.MeshBasicMaterial({
      map: texHoneycomb,
      color: 0x7df9ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  honeycombSphere.position.set(0, 1.55, 0);
  honeycombSphere.visible = false;
  mage.add(honeycombSphere);

  const healCircle = createMagicCircleGroup(healCircleTex, 1.2);
  healCircle.rotation.x = Math.PI / 2;
  healCircle.position.set(0, 0.2, 0);
  healCircle.visible = false;
  mage.add(healCircle);

  const baseOffsets = [
    { x: 0.0, y: 2.3, z: -3.4, scale: 0.9 },
    { x: -4.2, y: 3.3, z: -2.8, scale: 0.8 },
    { x: 4.2, y: 1.5, z: -2.8, scale: 0.8 }
  ];
  const magicCircles = baseOffsets.map((cfg) => {
    const mc = createMagicCircleGroup(playerCircleTex, cfg.scale);
    mc.position.set(cfg.x, cfg.y, cfg.z);
    mc.visible = false;
    mage.add(mc);
    return mc;
  });

  const randomVolleyCircles = [];
  for (let i = 0; i < 6; i++) {
    const rmc = createMagicCircleGroup(playerCircleTex, 0.85);
    rmc.visible = false;
    mage.add(rmc);
    randomVolleyCircles.push(rmc);
  }

  mage.userData = { staffGroup, honeycombSphere, healCircle, magicCircles, randomVolleyCircles };
  player = mage;
  scene.add(player);
}

buildPlayerCharacterModel(selectedCharKey);

// --- 4種類のボス3Dモデル生成 ---
function createBossModelByArchetype(archetype) {
  const group = new THREE.Group();
  const trimMat = new THREE.MeshStandardMaterial({ map: texGold, metalness: 0.7, roughness: 0.28 });

  if (archetype === 'sky_whale') {
    const whaleMat = new THREE.MeshStandardMaterial({
      map: texDragonArmor,
      color: 0xe2e8f0,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.28,
      roughness: 0.45
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.25,
      roughness: 0.5
    });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 20), whaleMat);
    torso.scale.set(1.1, 0.95, 2.45);
    torso.position.set(0, 2.2, 0);
    group.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(2.3, 20, 16), bellyMat);
    belly.scale.set(0.95, 0.55, 2.05);
    belly.position.set(0, 1.45, 0.2);
    group.add(belly);

    const tailFin = new THREE.Mesh(new THREE.ConeGeometry(2.4, 3.4, 6), whaleMat);
    tailFin.position.set(0, 2.5, 5.8);
    tailFin.rotation.x = Math.PI * 0.42;
    group.add(tailFin);

    [-3.0, 3.0].forEach((fx) => {
      const pec = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.6, 8), whaleMat);
      pec.position.set(fx, 1.5, -0.6);
      pec.rotation.z = fx > 0 ? -1.25 : 1.25;
      group.add(pec);
    });

    for (let i = -1; i <= 1; i++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.9, 8), trimMat);
      fin.position.set(0, 4.6, i * 1.9);
      fin.rotation.x = -0.2;
      group.add(fin);
    }
  } else if (archetype === 'dragon_knight') {
    const armorMat = new THREE.MeshStandardMaterial({ map: texDragonArmor, roughness: 0.45 });
    const dragonMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: new THREE.Color(0x1e3a8a),
      emissiveIntensity: 0.45,
      roughness: 0.4
    });

    const body = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.5, 20), armorMat);
    body.position.y = 1.25;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 18), new THREE.MeshStandardMaterial({ map: texSkin }));
    head.position.y = 2.65;
    const helmCrest = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.3, 10), trimMat);
    helmCrest.position.set(0, 3.25, 0.1);
    helmCrest.rotation.x = -0.25;
    group.add(body, head, helmCrest);

    [-1.0, 1.0].forEach((side) => {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(1.05, 3.1, 6), dragonMat);
      wing.position.set(side * 1.85, 2.35, 0.45);
      wing.rotation.z = side > 0 ? -1.05 : 1.05;
      group.add(wing);
    });
  } else if (archetype === 'archmage') {
    const robeMat = new THREE.MeshStandardMaterial({ map: texArchmageRobe, roughness: 0.55 });
    const hairMat = new THREE.MeshStandardMaterial({ map: createHairTexture('#e2e8f0', '#94a3b8'), roughness: 0.5 });

    const body = new THREE.Mesh(new THREE.ConeGeometry(1.08, 2.45, 22), robeMat);
    body.position.y = 1.2;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 10, 24), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 2.28;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 20, 20), new THREE.MeshStandardMaterial({ map: texSkin }));
    head.position.y = 2.62;
    const hair = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.55, 14), hairMat);
    hair.position.set(0, 2.05, 0.25);
    hair.rotation.x = 0.24;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.06, 10, 32), trimMat);
    halo.position.set(0, 2.4, 0.75);
    group.add(body, collar, head, hair, halo);
  } else {
    const robeMat = new THREE.MeshStandardMaterial({ map: texDemonLordRobe, roughness: 0.55 });
    const hornMat = new THREE.MeshStandardMaterial({ map: texGold, color: 0x991b1b, metalness: 0.6, roughness: 0.3 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x6b21a8, roughness: 0.5 });
    const hairMat = new THREE.MeshStandardMaterial({ map: texDemonHair, roughness: 0.45 });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x2e1065,
      emissive: new THREE.Color(0x581c87),
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide
    });

    const body = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.5, 20), robeMat);
    body.position.y = 1.2;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.35, 0.9, 20, 1, true), robeMat);
    skirt.position.y = 0.45;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 20), skinMat);
    head.position.y = 2.58;
    const hairBack = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.65, 14), hairMat);
    hairBack.position.set(0, 2.0, 0.28);
    hairBack.rotation.x = 0.25;
    group.add(body, skirt, head, hairBack);

    [-0.45, 0.45].forEach((hx) => {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.45, 12), hornMat);
      horn.position.set(hx * 1.15, 3.18, -0.05);
      horn.rotation.z = hx > 0 ? -0.55 : 0.55;
      horn.rotation.x = 0.2;
      group.add(horn);
    });

    [-1.0, 1.0].forEach((side) => {
      const wingUpper = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.7, 6), wingMat);
      wingUpper.position.set(side * 1.65, 2.25, 0.45);
      wingUpper.rotation.z = side > 0 ? -1.05 : 1.05;
      const wingLower = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.9, 6), wingMat);
      wingLower.position.set(side * 1.35, 1.45, 0.4);
      wingLower.rotation.z = side > 0 ? -1.35 : 1.35;
      group.add(wingUpper, wingLower);
    });

    [-0.15, 0.15].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2a55 }));
      eye.position.set(ex, 2.6, -0.34);
      group.add(eye);
    });
  }

  const staffGroup = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 12), trimMat);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 10, 24), trimMat);
  ring.position.y = 1.8;
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24), new THREE.MeshBasicMaterial({ color: 0xff2a55 }));
  gem.position.y = 1.8;
  staffGroup.add(shaft, ring, gem);
  staffGroup.position.set(1.2, 1.75, -0.4);
  staffGroup.rotation.x = -0.35;
  group.add(staffGroup);

  const shield = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.6, 0.15, 6),
    new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  shield.rotation.x = Math.PI / 2;
  shield.position.set(0, 1.8, -2.2);
  shield.visible = false;
  group.add(shield);

  const invulnSphere = new THREE.Mesh(
    new THREE.SphereGeometry(5.6, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xff2a85, transparent: true, opacity: 0.26 })
  );
  invulnSphere.position.set(0, 2.2, 0);
  invulnSphere.visible = false;
  group.add(invulnSphere);

  const chargeOrb = new THREE.Mesh(
    new THREE.SphereGeometry(1.7, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.78 })
  );
  chargeOrb.position.set(0, 2.4, -3.5);
  chargeOrb.visible = false;
  group.add(chargeOrb);

  const arrayOffsets = [
    { x: 0.0, y: 2.3, z: -3.4, scale: 1.05 },
    { x: -4.2, y: 3.3, z: -2.8, scale: 0.95 },
    { x: 4.2, y: 1.5, z: -2.8, scale: 0.95 }
  ];
  const magicCircles = arrayOffsets.map((cfg) => {
    const mc = createMagicCircleGroup(enemyCircleTex, cfg.scale);
    mc.position.set(cfg.x, cfg.y, cfg.z);
    mc.visible = false;
    group.add(mc);
    return mc;
  });

  group.userData = { staffGroup, shield, invulnSphere, chargeOrb, magicCircles };
  return group;
}

function createDemonModel(kind = 'charge') {
  const demon = new THREE.Group();
  const isSpear = kind === 'spear';
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isSpear ? 0x4c0519 : 0x3b0d26,
    emissive: new THREE.Color(isSpear ? 0x881337 : 0x5c1138),
    emissiveIntensity: 0.5,
    roughness: 0.45
  });
  const hornMat = new THREE.MeshStandardMaterial({ map: texGold, color: isSpear ? 0xff2a55 : 0xff8844, roughness: 0.3 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: isSpear ? 0xff0044 : 0xff4466 });

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.55, 1), bodyMat);
  demon.add(core);

  [-1.1, 1.1].forEach((hx) => {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.8, 10), hornMat);
    horn.position.set(hx * 0.85, 1.2, -0.2);
    horn.rotation.z = hx > 0 ? -0.45 : 0.45;
    demon.add(horn);
  });

  [-2.0, 2.0].forEach((wx) => {
    const wing = new THREE.Mesh(new THREE.ConeGeometry(1.0, 2.5, 6), bodyMat);
    wing.position.set(wx, 0.2, 0.25);
    wing.rotation.z = wx > 0 ? -1.15 : 1.15;
    demon.add(wing);
  });

  [-0.45, 0.45].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), eyeMat);
    eye.position.set(ex, 0.2, -1.25);
    demon.add(eye);
  });

  if (isSpear) {
    const spear = new THREE.Mesh(new THREE.ConeGeometry(0.28, 3.8, 8), new THREE.MeshBasicMaterial({ color: 0xff1e42 }));
    spear.rotation.x = -Math.PI / 2;
    spear.position.set(0, -0.2, -2.4);
    demon.add(spear);
  }

  return demon;
}

function createEvilCrystalModel() {
  const group = new THREE.Group();
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xc026d3,
    emissive: new THREE.Color(0x9d174d),
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.3
  });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(4.8, 0), crystalMat);
  gem.scale.set(0.85, 1.8, 0.85);
  group.add(gem);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(6.5, 0.28, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xff4d94, transparent: true, opacity: 0.75 })
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  return group;
}

// --- ステージ構築＆衝突判定 ---
const BLOCK_SIZE = 6;
const BLOCK_HALF = BLOCK_SIZE * 0.5;
const BLOCK_MAX_HP = 230;
const ARENA_CENTER_Z = -60;
const ARENA_BOUND_RADIUS = 380;
const ARENA_TOP_Y = FLOOR_Y + BLOCK_HALF + 35 * BLOCK_SIZE;

const destructibleBlocks = [];
const spatialGrid = new Map();

const blockGeo = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);
const stoneMatA = new THREE.MeshStandardMaterial({ map: texStoneA, roughness: 0.72 });
const stoneMatB = new THREE.MeshStandardMaterial({ map: texStoneB, roughness: 0.78 });
const mountainMat = new THREE.MeshStandardMaterial({ map: texMountain, roughness: 0.85 });
const foliageMat = new THREE.MeshStandardMaterial({ map: texFoliage, roughness: 0.75 });
const flowerMat = new THREE.MeshStandardMaterial({ map: texFlower, roughness: 0.7 });
const woodMat = new THREE.MeshStandardMaterial({ map: texWood, roughness: 0.8 });
const damagedMat = new THREE.MeshStandardMaterial({ map: texDamagedStone, roughness: 0.92 });
const roofMat = new THREE.MeshStandardMaterial({ map: texRoof, roughness: 0.48 });
const villageRoofMat = new THREE.MeshStandardMaterial({ map: texVillageRoof, roughness: 0.65 });
const townWallMat = new THREE.MeshStandardMaterial({ map: texTownWall, roughness: 0.74 });
const goldTrimMat = new THREE.MeshStandardMaterial({ map: texGold, metalness: 0.55, roughness: 0.3 });

const barrierRingGeo = new THREE.RingGeometry(ARENA_BOUND_RADIUS - 3, ARENA_BOUND_RADIUS, 96);
const barrierRingMat = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.22,
  side: THREE.DoubleSide
});
const barrierRing = new THREE.Mesh(barrierRingGeo, barrierRingMat);
barrierRing.rotation.x = -Math.PI / 2;
barrierRing.position.set(0, FLOOR_Y + 1, ARENA_CENTER_Z);
scene.add(barrierRing);

function gridKey(gx, gy, gz) {
  return `${gx},${gy},${gz}`;
}

function registerBlockInGrid(block) {
  const gx = Math.round(block.mesh.position.x / BLOCK_SIZE);
  const gy = Math.round(block.mesh.position.y / BLOCK_SIZE);
  const gz = Math.round(block.mesh.position.z / BLOCK_SIZE);
  block.gx = gx;
  block.gy = gy;
  block.gz = gz;
  spatialGrid.set(gridKey(gx, gy, gz), block);
}

function addStageBlock(placedKeys, x, y, z, mat = stoneMatA, hp = BLOCK_MAX_HP) {
  const gx = Math.round(x / BLOCK_SIZE);
  const gy = Math.round(y / BLOCK_SIZE);
  const gz = Math.round(z / BLOCK_SIZE);
  const key = gridKey(gx, gy, gz);
  if (placedKeys.has(key)) return;
  placedKeys.add(key);

  const mesh = new THREE.Mesh(blockGeo, mat);
  mesh.position.set(gx * BLOCK_SIZE, gy * BLOCK_SIZE, gz * BLOCK_SIZE);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const block = {
    mesh,
    hp,
    maxHp: hp,
    broken: false,
    vel: new THREE.Vector3(),
    rotVel: new THREE.Vector3(),
    gx,
    gy,
    gz
  };
  destructibleBlocks.push(block);
  registerBlockInGrid(block);
}

function addTreeStructure(placedKeys, baseX, baseY, baseZ, trunkH = 6, canopyR = 2) {
  for (let y = 0; y < trunkH; y++) {
    addStageBlock(placedKeys, baseX, baseY + y * BLOCK_SIZE, baseZ, woodMat, 140);
  }
  const topY = baseY + trunkH * BLOCK_SIZE;
  for (let dy = 0; dy <= 2; dy++) {
    const r = dy === 2 ? Math.max(1, canopyR - 1) : canopyR;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) + Math.abs(dz) <= r + 1) {
          addStageBlock(placedKeys, baseX + dx * BLOCK_SIZE, topY + dy * BLOCK_SIZE, baseZ + dz * BLOCK_SIZE, foliageMat, 120);
        }
      }
    }
  }
}

function addMountainPeak(placedKeys, cx, baseY, cz, maxRadius, heightSteps) {
  for (let y = 0; y < heightSteps; y++) {
    const progress = y / heightSteps;
    const r = Math.max(1, Math.round(maxRadius * (1 - progress * 0.82)));
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx * dx + dz * dz <= r * r + 1) {
          addStageBlock(placedKeys, cx + dx * BLOCK_SIZE, baseY + y * BLOCK_SIZE, cz + dz * BLOCK_SIZE, mountainMat, 260);
        }
      }
    }
  }
}

function buildStageMap(stageKey) {
  destructibleBlocks.forEach((b) => scene.remove(b.mesh));
  destructibleBlocks.length = 0;
  spatialGrid.clear();

  const cfg = STAGE_CONFIG[stageKey] || STAGE_CONFIG.grassland;
  if (!state.morningSunny) {
    scene.fog.color.setHex(cfg.fogColor);
    ground.material.color.setHex(cfg.groundColor);
  }

  const placedKeys = new Set();
  const baseY = FLOOR_Y + BLOCK_HALF;

  if (stageKey === 'grassland') {
    addMountainPeak(placedKeys, -155, baseY, ARENA_CENTER_Z - 115, 11, 15);
    addMountainPeak(placedKeys, 165, baseY, ARENA_CENTER_Z - 100, 10, 13);
    addMountainPeak(placedKeys, 0, baseY, ARENA_CENTER_Z - 230, 13, 17);
    addMountainPeak(placedKeys, -135, baseY, ARENA_CENTER_Z + 135, 9, 11);
    addMountainPeak(placedKeys, 145, baseY, ARENA_CENTER_Z + 125, 8, 10);

    const ruinCoords = [
      [-85, 35, 7], [85, 35, 7],
      [-190, -25, 9], [195, -25, 9],
      [0, -110, 8], [-95, -185, 7], [95, -185, 7]
    ];
    ruinCoords.forEach(([rx, relZ, rh]) => {
      for (let y = 0; y < rh; y++) {
        addStageBlock(placedKeys, rx, baseY + y * BLOCK_SIZE, ARENA_CENTER_Z + relZ, y === rh - 1 ? goldTrimMat : stoneMatB, 210);
      }
    });

    const treeCoords = [
      [-65, -20, 6, 2], [65, -15, 7, 2],
      [-55, 85, 5, 2], [75, 95, 6, 2],
      [0, -45, 7, 2], [-185, 20, 6, 2],
      [190, 35, 6, 2], [110, -185, 7, 2],
      [-120, -55, 6, 2], [120, -65, 6, 2],
      [-25, 135, 5, 2], [35, 145, 5, 2]
    ];
    treeCoords.forEach(([tx, relZ, th, cr]) => {
      addTreeStructure(placedKeys, tx, baseY, ARENA_CENTER_Z + relZ, th, cr);
    });

    const flowerCenters = [
      [-35, 55], [35, 55], [-110, 65], [110, 65], [0, 95], [-70, -85], [70, -85]
    ];
    flowerCenters.forEach(([fx, relZ]) => {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if ((Math.abs(dx) + Math.abs(dz)) % 2 === 0) {
            addStageBlock(placedKeys, fx + dx * BLOCK_SIZE, baseY, ARENA_CENTER_Z + relZ + dz * BLOCK_SIZE, flowerMat, 90);
          }
        }
      }
    });
    return;
  }

  if (stageKey === 'village') {
    const houseCoords = [
      [-85, -35, 4, 3, 6], [85, -35, 4, 3, 6],
      [-95, 85, 4, 3, 5], [95, 85, 4, 3, 5],
      [0, -145, 5, 4, 7], [-175, -120, 4, 3, 6],
      [175, -120, 4, 3, 6], [-175, 65, 4, 3, 5],
      [175, 65, 4, 3, 5], [-125, -210, 4, 3, 6], [125, -210, 4, 3, 6]
    ];
    houseCoords.forEach(([hx, relZ, w, d, h]) => {
      const hz = ARENA_CENTER_Z + relZ;
      for (let y = 0; y < h; y++) {
        for (let dx = -w; dx <= w; dx++) {
          for (let dz = -d; dz <= d; dz++) {
            const isDoor = y < 3 && Math.abs(dx) <= 1 && dz === d;
            if (isDoor) continue;
            if (Math.abs(dx) === w || Math.abs(dz) === d || y === h - 1) {
              const mat = y >= h - 1 ? villageRoofMat : woodMat;
              addStageBlock(placedKeys, hx + dx * BLOCK_SIZE, baseY + y * BLOCK_SIZE, hz + dz * BLOCK_SIZE, mat, 170);
            }
          }
        }
      }
    });

    [-225, 225].forEach((wx) => {
      const wz = ARENA_CENTER_Z - 30;
      for (let y = 0; y < 13; y++) {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            if (Math.abs(dx) === 1 || Math.abs(dz) === 1 || y === 12) {
              addStageBlock(placedKeys, wx + dx * BLOCK_SIZE, baseY + y * BLOCK_SIZE, wz + dz * BLOCK_SIZE, y === 12 ? villageRoofMat : stoneMatB, 200);
            }
          }
        }
      }
      for (let b = -3; b <= 3; b++) {
        addStageBlock(placedKeys, wx + b * BLOCK_SIZE, baseY + 10 * BLOCK_SIZE, wz - 8, woodMat, 120);
        addStageBlock(placedKeys, wx, baseY + (10 + b) * BLOCK_SIZE, wz - 8, woodMat, 120);
      }
    });

    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx !== 0 || dz !== 0) {
          addStageBlock(placedKeys, dx * BLOCK_SIZE, baseY, ARENA_CENTER_Z - 15 + dz * BLOCK_SIZE, stoneMatA, 180);
        }
      }
    }
    for (let fx = -60; fx <= 60; fx += BLOCK_SIZE * 2) {
      if (Math.abs(fx) < 12) continue;
      addStageBlock(placedKeys, fx, baseY, ARENA_CENTER_Z + 125, woodMat, 110);
      addStageBlock(placedKeys, fx, baseY, ARENA_CENTER_Z - 85, woodMat, 110);
    }

    [[-42, 25], [42, 25], [-42, -95], [42, -95], [0, 40], [-130, 140], [130, 140]].forEach(([tx, relZ]) => {
      addTreeStructure(placedKeys, tx, baseY, ARENA_CENTER_Z + relZ, 5, 2);
    });
    return;
  }

  if (stageKey === 'town') {
    const blocks = [
      [-90, -30, 5, 5, 16], [90, -30, 5, 5, 16],
      [-90, 95, 5, 5, 14], [90, 95, 5, 5, 14],
      [-90, -155, 5, 5, 18], [90, -155, 5, 5, 18],
      [-210, -30, 6, 6, 20], [210, -30, 6, 6, 20],
      [-210, 105, 5, 5, 15], [210, 105, 5, 5, 15],
      [-210, -165, 5, 5, 17], [210, -165, 5, 5, 17]
    ];
    blocks.forEach(([bx, relZ, w, d, h]) => {
      const bz = ARENA_CENTER_Z + relZ;
      for (let y = 0; y < h; y++) {
        for (let dx = -w; dx <= w; dx++) {
          for (let dz = -d; dz <= d; dz++) {
            const isArch = y < 4 && (Math.abs(dx) <= 1 || Math.abs(dz) <= 1) && (Math.abs(dx) === w || Math.abs(dz) === d);
            if (isArch) continue;
            if (Math.abs(dx) === w || Math.abs(dz) === d || y === h - 1 || y === 8) {
              const mat = y === h - 1 ? roofMat : (y === 8 ? goldTrimMat : townWallMat);
              addStageBlock(placedKeys, bx + dx * BLOCK_SIZE, baseY + y * BLOCK_SIZE, bz + dz * BLOCK_SIZE, mat, 240);
            }
          }
        }
      }
    });
    return;
  }

  for (let y = 0; y < 28; y++) {
    const radius = y < 15 ? 8 : y < 22 ? 5 : 3;
    for (let x = -radius; x <= radius; x++) {
      for (let z = -radius; z <= radius; z++) {
        const isOuter = Math.abs(x) === radius || Math.abs(z) === radius;
        const isDeck = y === 9 || y === 17 || y === 23 || y === 27;
        const isDoorway = y < 6 && ((Math.abs(x) <= 2 && Math.abs(z) === radius) || (Math.abs(z) <= 2 && Math.abs(x) === radius));
        if (isDoorway) continue;

        if (isOuter || isDeck) {
          let mat = (x + y + z) % 2 === 0 ? stoneMatA : stoneMatB;
          if (y === 9 || y === 17 || y === 23) mat = goldTrimMat;
          if (y >= 26) mat = roofMat;
          addStageBlock(placedKeys, x * BLOCK_SIZE, baseY + y * BLOCK_SIZE, z * BLOCK_SIZE + ARENA_CENTER_Z, mat, 280);
        }
      }
    }
  }
  for (let y = 28; y < 35; y++) {
    addStageBlock(placedKeys, 0, baseY + y * BLOCK_SIZE, ARENA_CENTER_Z, goldTrimMat, 260);
  }

  const subTowers = [
    [-145, ARENA_CENTER_Z, 20],
    [145, ARENA_CENTER_Z, 20],
    [0, ARENA_CENTER_Z - 175, 22],
    [0, ARENA_CENTER_Z + 145, 17]
  ];
  subTowers.forEach(([cx, cz, h]) => {
    for (let y = 0; y < h; y++) {
      const r = y < 12 ? 5 : 3;
      for (let x = -r; x <= r; x++) {
        for (let z = -r; z <= r; z++) {
          const isDoor = y < 5 && ((Math.abs(x) <= 2 && Math.abs(z) === r) || (Math.abs(z) <= 2 && Math.abs(x) === r));
          if (isDoor) continue;
          if (Math.abs(x) === r || Math.abs(z) === r || y === 10 || y === h - 1) {
            const mat = y >= h - 2 ? roofMat : (y === 10 ? goldTrimMat : ((x + y) % 2 === 0 ? stoneMatA : stoneMatB));
            addStageBlock(placedKeys, cx + x * BLOCK_SIZE, baseY + y * BLOCK_SIZE, cz + z * BLOCK_SIZE, mat, 240);
          }
        }
      }
    }
  });

  const wallExtent = 320;
  const towerPositions = [
    [-wallExtent, ARENA_CENTER_Z - wallExtent, 22],
    [wallExtent, ARENA_CENTER_Z - wallExtent, 22],
    [-wallExtent, ARENA_CENTER_Z + wallExtent, 22],
    [wallExtent, ARENA_CENTER_Z + wallExtent, 22],
    [-wallExtent, ARENA_CENTER_Z - 160, 18],
    [-wallExtent, ARENA_CENTER_Z + 160, 18],
    [wallExtent, ARENA_CENTER_Z - 160, 18],
    [wallExtent, ARENA_CENTER_Z + 160, 18],
    [-160, ARENA_CENTER_Z - wallExtent, 19],
    [160, ARENA_CENTER_Z - wallExtent, 19],
    [-160, ARENA_CENTER_Z + wallExtent, 17],
    [160, ARENA_CENTER_Z + wallExtent, 17]
  ];

  towerPositions.forEach(([tx, tz, th]) => {
    for (let y = 0; y < th; y++) {
      const r = y < th - 4 ? 4 : 5;
      for (let x = -r; x <= r; x++) {
        for (let z = -r; z <= r; z++) {
          if (Math.abs(x) === r || Math.abs(z) === r || y === th - 1) {
            const mat = y >= th - 2 ? roofMat : stoneMatB;
            addStageBlock(placedKeys, tx + x * BLOCK_SIZE, baseY + y * BLOCK_SIZE, tz + z * BLOCK_SIZE, mat, 240);
          }
        }
      }
    }
  });

  for (let i = -wallExtent + 24; i <= wallExtent - 24; i += BLOCK_SIZE * 2) {
    const isCenterGate = Math.abs(i) < 24;
    const isMidGate = Math.abs(Math.abs(i) - 160) < 18;
    for (let y = 0; y < 10; y++) {
      if ((isCenterGate || isMidGate) && y < 6) continue;
      if (y === 9 && Math.abs(i / BLOCK_SIZE) % 2 === 1) continue;
      const mat = y === 8 ? goldTrimMat : (y === 0 ? stoneMatB : stoneMatA);
      addStageBlock(placedKeys, i, baseY + y * BLOCK_SIZE, ARENA_CENTER_Z - wallExtent, mat);
      addStageBlock(placedKeys, i, baseY + y * BLOCK_SIZE, ARENA_CENTER_Z + wallExtent, mat);
      addStageBlock(placedKeys, -wallExtent, baseY + y * BLOCK_SIZE, ARENA_CENTER_Z + i, mat);
      addStageBlock(placedKeys, wallExtent, baseY + y * BLOCK_SIZE, ARENA_CENTER_Z + i, mat);
    }
  }

  for (let x = -132; x <= 132; x += BLOCK_SIZE) {
    if (Math.abs(x) <= 54) continue;
    for (let z = -6; z <= 6; z += BLOCK_SIZE) {
      addStageBlock(placedKeys, x, baseY + 10 * BLOCK_SIZE, ARENA_CENTER_Z + z, stoneMatA);
      if (Math.abs(z) === 6) addStageBlock(placedKeys, x, baseY + 11 * BLOCK_SIZE, ARENA_CENTER_Z + z, goldTrimMat);
    }
  }
  for (let z = -162; z <= 132; z += BLOCK_SIZE) {
    if (Math.abs(z) <= 54) continue;
    for (let x = -6; x <= 6; x += BLOCK_SIZE) {
      addStageBlock(placedKeys, x, baseY + 10 * BLOCK_SIZE, ARENA_CENTER_Z + z, stoneMatB);
    }
  }

  const pillarCoords = [
    [-85, -15], [85, -15],
    [-85, 85], [85, 85],
    [-215, 25], [215, 25],
    [-215, -155], [215, -155],
    [-95, -185], [95, -185],
    [-235, -60], [235, -60],
    [-140, 155], [140, 155]
  ];
  pillarCoords.forEach(([px, relZ]) => {
    const pz = ARENA_CENTER_Z + relZ;
    for (let y = 0; y < 15; y++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (y === 0 || y === 14 || (dx === 0 && dz === 0) || Math.abs(dx) + Math.abs(dz) === 1) {
            const mat = y === 14 ? goldTrimMat : stoneMatB;
            addStageBlock(placedKeys, px + dx * BLOCK_SIZE, baseY + y * BLOCK_SIZE, pz + dz * BLOCK_SIZE, mat, 210);
          }
        }
      }
    }
  });
}

function damageCastleAt(point, radius = 12, damage = 95, force = 32, playSound = true) {
  let brokeAny = false;
  let hitAny = false;

  for (const b of destructibleBlocks) {
    if (b.broken) continue;
    const dist = b.mesh.position.distanceTo(point);
    if (dist < radius) {
      hitAny = true;
      const falloff = Math.max(0.2, 1 - dist / (radius * 1.15));
      b.hp -= damage * falloff;

      if (b.hp <= 0) {
        b.broken = true;
        brokeAny = true;
        spatialGrid.delete(gridKey(b.gx, b.gy, b.gz));

        const dir = b.mesh.position.clone().sub(point).normalize();
        dir.y = Math.abs(dir.y) + 0.45;
        b.vel.copy(dir.multiplyScalar(force * falloff));
        b.rotVel.set(
          (Math.random() - 0.5) * 7,
          (Math.random() - 0.5) * 7,
          (Math.random() - 0.5) * 7
        );
      } else if (b.hp < b.maxHp * 0.55) {
        b.mesh.material = damagedMat;
      }
    }
  }

  if (playSound) {
    if (brokeAny) sound.seCastleBreak();
    else if (hitAny) sound.seCastleHit();
  }
}

function clampToArenaBarrier(pos, vel = null) {
  const dx = pos.x;
  const dz = pos.z - ARENA_CENTER_Z;
  const distSq = dx * dx + dz * dz;
  const maxR = ARENA_BOUND_RADIUS;
  if (distSq > maxR * maxR) {
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const nz = dz / dist;
    pos.x = nx * maxR;
    pos.z = ARENA_CENTER_Z + nz * maxR;
    if (vel) {
      const outward = vel.x * nx + vel.z * nz;
      if (outward > 0) {
        vel.x -= nx * outward * 1.2;
        vel.z -= nz * outward * 1.2;
      }
    }
  }
}

function resolveCharacterBlockCollisions(pos, radius = 1.8, height = 3.4) {
  const minGx = Math.floor((pos.x - radius - BLOCK_HALF) / BLOCK_SIZE);
  const maxGx = Math.ceil((pos.x + radius + BLOCK_HALF) / BLOCK_SIZE);
  const minGy = Math.floor((pos.y - BLOCK_HALF) / BLOCK_SIZE);
  const maxGy = Math.ceil((pos.y + height + BLOCK_HALF) / BLOCK_SIZE);
  const minGz = Math.floor((pos.z - radius - BLOCK_HALF) / BLOCK_SIZE);
  const maxGz = Math.ceil((pos.z + radius + BLOCK_HALF) / BLOCK_SIZE);

  for (let gx = minGx; gx <= maxGx; gx++) {
    for (let gy = minGy; gy <= maxGy; gy++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const b = spatialGrid.get(gridKey(gx, gy, gz));
        if (!b || b.broken) continue;

        const bx = b.mesh.position.x;
        const by = b.mesh.position.y;
        const bz = b.mesh.position.z;

        const overlapX = (radius + BLOCK_HALF) - Math.abs(pos.x - bx);
        const charCenterY = pos.y + height * 0.5;
        const overlapY = (height * 0.5 + BLOCK_HALF) - Math.abs(charCenterY - by);
        const overlapZ = (radius + BLOCK_HALF) - Math.abs(pos.z - bz);

        if (overlapX > 0 && overlapY > 0 && overlapZ > 0) {
          if (overlapX < overlapY && overlapX < overlapZ) {
            pos.x += pos.x >= bx ? overlapX : -overlapX;
          } else if (overlapY < overlapZ) {
            pos.y += charCenterY >= by ? overlapY : -overlapY;
          } else {
            pos.z += pos.z >= bz ? overlapZ : -overlapZ;
          }
        }
      }
    }
  }
}

function getBlockAtPoint(point, margin = 0.8) {
  const gx = Math.round(point.x / BLOCK_SIZE);
  const gy = Math.round(point.y / BLOCK_SIZE);
  const gz = Math.round(point.z / BLOCK_SIZE);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dz = -1; dz <= 1; dz++) {
        const b = spatialGrid.get(gridKey(gx + dx, gy + dy, gz + dz));
        if (!b || b.broken) continue;
        if (
          Math.abs(point.x - b.mesh.position.x) <= BLOCK_HALF + margin &&
          Math.abs(point.y - b.mesh.position.y) <= BLOCK_HALF + margin &&
          Math.abs(point.z - b.mesh.position.z) <= BLOCK_HALF + margin
        ) {
          return b;
        }
      }
    }
  }
  return null;
}

function raycastStage(origin, dir, maxLength) {
  const step = 2.0;
  const p = new THREE.Vector3();
  for (let d = 1.8; d <= maxLength; d += step) {
    p.copy(origin).addScaledVector(dir, d);
    const hitBlock = getBlockAtPoint(p, 0.35);
    if (hitBlock) {
      return { distance: d, point: p.clone(), block: hitBlock };
    }
  }
  return null;
}

// --- ボスインスタンス管理 ---
let boss = createBossModelByArchetype('archmage');
boss.scale.setScalar(2.35);
scene.add(boss);

function rebuildBossForStage(stageCfg) {
  scene.remove(boss);
  boss = createBossModelByArchetype(stageCfg.bossArchetype);
  boss.scale.setScalar(stageCfg.bossScale);
  scene.add(boss);
}

const BASE_MAX_MP = 600;
const Q_MAX_MP = 200;
const TOTAL_MAX_MP = BASE_MAX_MP + Q_MAX_MP;
const MAX_HEALS = 3;

const state = {
  running: false,
  charKey: 'frieren',
  stageKey: 'grassland',
  bossTitle: '天穹の古魔導士',
  morningSunny: false,
  playerHp: 1000,
  playerMaxHp: 1000,
  playerMp: BASE_MAX_MP,
  qMp: 0,
  healsLeft: MAX_HEALS,
  battleTime: 0,
  totalDamageTaken: 0,
  yaw: 0,
  pitch: 0,
  vel: new THREE.Vector3(),
  shielding: false,
  lmbDown: false,
  lmbHoldTime: 0,
  fHoldActive: false,
  fSustainTick: 0,
  megaCharge: 0,
  scopeZoom: 1.0,
  jCooldown: 0,
  eCooldown: 0,
  fCooldown: 0,
  rCooldown: 0,
  cCooldown: 0,
  gCooldown: 0,
  healVisualTimer: 0,
  randomCircleTimer: 0,
  crystalBannerTimer: 0,
  shootingStarTimer: 7.5,
  bossHp: 3500,
  bossMaxHp: 3500,
  bossDmgMult: 0.72,
  bossDanmakuMult: 0.78,
  bossDemonIntervalMult: 1.3,
  bossTimer: 0,
  bossShieldTimer: 0,
  bossPatternStep: 0,
  bossSpiralAngle: 0,
  bossBigBeamCooldown: 3.4,
  bossBigBeamChargeTimer: 0,
  bossBigBeamPending: false,
  bossUltUsed: false,
  bossUltState: 'none',
  bossUltTimer: 0,
  crystalPhaseActive: false,
  crystalSpawnedOnce: false,
  invincibleBarrier: false,
  demonSpawnCooldown: 5.5
};

const beams = [];
const curvingHomingBeams = [];
const enemyBullets = [];
const demons = [];
const evilCrystals = [];
const particles = [];

function recordPlayerDamage(rawDmg) {
  const actual = Math.max(1, Math.round(rawDmg));
  state.playerHp = Math.max(0, state.playerHp - actual);
  state.totalDamageTaken += actual;
}

function spawnParticles(pos, color, count = 12, speed = 18, size = 0.4) {
  const geo = new THREE.SphereGeometry(size, 6, 6);
  const mat = new THREE.MeshBasicMaterial({ color });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(pos);
    scene.add(m);
    particles.push({
      mesh: m,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * speed,
        (Math.random() - 0.5) * speed,
        (Math.random() - 0.5) * speed
      ),
      life: 0.55
    });
  }
}

// 敵をホーミングして湾曲するビームを1本生成
function spawnCurvingHomingBeam(origin, initialDir, curveSide = 1) {
  sound.seHomingCurve();
  const points = [];
  const segCount = 18;
  for (let i = 0; i <= segCount; i++) {
    points.push(origin.clone());
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const tubeGeo = new THREE.TubeGeometry(curve, 18, 1.35, 10, false);
  const tubeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending
  });
  const mesh = new THREE.Mesh(tubeGeo, tubeMat);
  scene.add(mesh);

  const perp = new THREE.Vector3(-initialDir.z, 0.35, initialDir.x).normalize().multiplyScalar(curveSide * 42);
  curvingHomingBeams.push({
    mesh,
    pos: origin.clone(),
    vel: initialDir.clone().normalize().multiplyScalar(155).add(perp),
    history: Array.from({ length: 10 }, () => origin.clone()),
    life: 1.4,
    maxLife: 1.4,
    damage: 145,
    hitDone: false
  });
}

function updateCurvingHomingBeams(dt) {
  for (let i = curvingHomingBeams.length - 1; i >= 0; i--) {
    const hb = curvingHomingBeams[i];
    hb.life -= dt;

    let targetPos = boss.position.clone().add(new THREE.Vector3(0, 5.2, 0));
    if (demons.length > 0 && hb.pos.distanceTo(demons[0].mesh.position) < hb.pos.distanceTo(targetPos)) {
      targetPos = demons[0].mesh.position.clone();
    }

    const desiredDir = targetPos.clone().sub(hb.pos).normalize();
    const curSpeed = Math.max(125, hb.vel.length());
    hb.vel.lerp(desiredDir.multiplyScalar(curSpeed), Math.min(1, 9.5 * dt));
    hb.pos.addScaledVector(hb.vel, dt);

    hb.history.push(hb.pos.clone());
    if (hb.history.length > 10) hb.history.shift();

    const curve = new THREE.CatmullRomCurve3(hb.history);
    hb.mesh.geometry.dispose();
    hb.mesh.geometry = new THREE.TubeGeometry(curve, 14, 1.35, 8, false);
    hb.mesh.material.opacity = Math.max(0.05, (hb.life / hb.maxLife) * 0.92);

    if (!hb.hitDone) {
      for (let dIdx = demons.length - 1; dIdx >= 0; dIdx--) {
        const dm = demons[dIdx];
        if (hb.pos.distanceTo(dm.mesh.position) < 9.5) {
          dm.hp -= hb.damage;
          hb.hitDone = true;
          spawnParticles(dm.mesh.position, 0x38bdf8, 16, 22, 0.45);
          if (dm.hp <= 0) {
            sound.seDemonKill();
            scene.remove(dm.mesh);
            demons.splice(dIdx, 1);
          }
          break;
        }
      }

      if (!hb.hitDone && hb.pos.distanceTo(targetPos) < 13.5) {
        hb.hitDone = true;
        if (!state.invincibleBarrier) {
          const mult = (state.bossUltState === 'charging' || state.bossUltState === 'firing')
            ? 0.1
            : (state.bossShieldTimer > 0 ? 0.25 : 1.0);
          state.bossHp = Math.max(0, state.bossHp - Math.max(1, Math.round(hb.damage * mult)));
        }
        spawnParticles(hb.pos, 0x7dd3fc, 22, 24, 0.5);
      }
    }

    if (hb.life <= 0) {
      hb.mesh.geometry.dispose();
      hb.mesh.material.dispose();
      scene.remove(hb.mesh);
      curvingHomingBeams.splice(i, 1);
    }
  }
}

// 邪悪なクリスタル3基を空中に召喚し、永続固定配置（説明表示は3秒間のみ）
function triggerCrystalBarrierPhase() {
  if (state.crystalSpawnedOnce) return;
  state.crystalSpawnedOnce = true;
  state.crystalPhaseActive = true;
  state.crystalBannerTimer = 3.0;
  state.invincibleBarrier = true;
  boss.userData.invulnSphere.visible = true;
  sound.seDemonSummon();

  evilCrystals.forEach((c) => scene.remove(c.mesh));
  evilCrystals.length = 0;

  const anchor = boss.position.clone();
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const mesh = createEvilCrystalModel();
    const fixedPos = new THREE.Vector3(
      anchor.x + Math.cos(ang) * 48,
      Math.max(26, anchor.y - 6 + (i - 1) * 10),
      anchor.z + Math.sin(ang) * 48
    );
    clampToArenaBarrier(fixedPos);
    mesh.position.copy(fixedPos);
    scene.add(mesh);
    evilCrystals.push({ mesh, fixedPos: fixedPos.clone(), hp: 1 });
  }

  summonDemon('charge');
  summonDemon('spear');
  summonDemon('charge');
}

function clearCrystalBarrierPhase() {
  state.crystalPhaseActive = false;
  state.invincibleBarrier = false;
  boss.userData.invulnSphere.visible = false;
  evilCrystals.forEach((c) => scene.remove(c.mesh));
  evilCrystals.length = 0;
  sound.seBarrierBreak();
}

function summonDemon(forcedKind = null) {
  const maxDemons = state.bossHp <= state.bossMaxHp * 0.5 ? 7 : 5;
  if (demons.length >= maxDemons) return;

  const kind = forcedKind || (Math.random() < 0.52 ? 'charge' : 'spear');
  const mesh = createDemonModel(kind);
  const spawnOffset = new THREE.Vector3(
    (Math.random() - 0.5) * 48,
    10 + Math.random() * 18,
    (Math.random() - 0.5) * 48
  );
  mesh.position.copy(boss.position).add(spawnOffset);
  clampToArenaBarrier(mesh.position);
  scene.add(mesh);
  sound.seDemonSummon();
  spawnParticles(mesh.position, kind === 'spear' ? 0xff1e42 : 0xff6b35, 16, 22, 0.45);

  demons.push({
    mesh,
    kind,
    hp: 95,
    vel: new THREE.Vector3(),
    life: 24.0,
    damage: Math.round((kind === 'charge' ? 54 : 40) * state.bossDmgMult),
    spearCooldown: 1.3 + Math.random() * 0.7
  });
}

function spawnDemonRedSpear(origin, targetPos) {
  const dir = targetPos.clone().sub(origin).normalize();
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 4.4, 8),
    new THREE.MeshBasicMaterial({ color: 0xff1e42 })
  );
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.68, 1.5, 8),
    new THREE.MeshBasicMaterial({ color: 0xff8899 })
  );
  shaft.rotation.x = Math.PI / 2;
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 2.6;
  group.add(shaft, tip);
  group.position.copy(origin);
  group.lookAt(origin.clone().add(dir));
  scene.add(group);

  enemyBullets.push({
    mesh: group,
    vel: dir.multiplyScalar(36),
    life: 9.0,
    damage: Math.round(42 * state.bossDmgMult),
    homingFactor: 0.95,
    fromDemon: true,
    hitRadius: 2.8
  });
}

// 自分をしっかりホーミングして追尾してくる球（新規追加の攻撃手段）
function spawnSelfHomingSphere(origin) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.3, 0.24, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xff2a85, transparent: true, opacity: 0.88 })
  );
  group.add(core, ring);
  group.position.copy(origin);
  scene.add(group);

  const playerCenter = player.position.clone().add(new THREE.Vector3(0, 1.8, 0));
  const initDir = playerCenter.clone().sub(origin).normalize();

  enemyBullets.push({
    mesh: group,
    ring,
    vel: initDir.multiplyScalar(30),
    life: 6.5,
    damage: Math.round(38 * state.bossDmgMult),
    homingFactor: 2.65,
    fromDemon: false,
    hitRadius: 2.6
  });
}

// 魔法ビーム（敵ビームは命中率を約半分に抑えるため狙いをずらし・判定幅を調整）
function fireBeam(origin, dir, isPlayer, beamType = 'normal') {
  if (isPlayer) {
    if (beamType === 'frieren_burst') sound.seBurst();
    else if (beamType === 'super' || beamType === 'f_skill' || beamType === 'fern_sustain') sound.seSuperBeam();
    else sound.seZoltraak();
  }

  const isSuper = beamType === 'super';
  const isFSkill = beamType === 'f_skill' || beamType === 'fern_sustain';
  const isBurst = beamType === 'frieren_burst';
  const isBossMega = beamType === 'boss_mega' || beamType === 'boss_ult';

  const whaleRangeBonus = (!isPlayer && state.stageKey === 'castle') ? 180 : 0;
  const maxRange = isSuper
    ? 960
    : (isBurst
      ? 560
      : (isFSkill ? 860 : (isBossMega ? 820 + whaleRangeBonus : (isPlayer ? 760 : 580 + whaleRangeBonus))));
  const normDir = dir.clone().normalize();
  const wallHit = raycastStage(origin, normDir, maxRange);
  const actualLength = wallHit ? wallHit.distance : maxRange;

  const whaleRadiusMult = (!isPlayer && state.stageKey === 'castle') ? 1.65 : 1.0;
  const radius = isSuper
    ? 5.8
    : (isBurst
      ? 4.6
      : (isFSkill
        ? (beamType === 'fern_sustain' ? 2.2 : 2.8)
        : (beamType === 'boss_ult'
          ? 10.5 * whaleRadiusMult
          : (isBossMega ? 6.4 * whaleRadiusMult : (isPlayer ? 1.15 : 1.75 * whaleRadiusMult)))));

  const color = isPlayer
    ? (isBurst ? 0xa5f3fc : (isSuper || isFSkill ? 0xc4faff : 0x6df2ff))
    : (isBossMega ? 0xff1e56 : 0xff4d6d);

  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, actualLength, 16),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  const aura = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, actualLength, 20),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.86 })
  );
  const outerRing = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 1.48, radius * 1.48, actualLength, 20),
    new THREE.MeshBasicMaterial({
      color: isPlayer ? 0x67e8f9 : 0xff2a55,
      transparent: true,
      opacity: 0.38
    })
  );

  core.rotation.x = Math.PI / 2;
  aura.rotation.x = Math.PI / 2;
  outerRing.rotation.x = Math.PI / 2;
  core.position.z = actualLength / 2;
  aura.position.z = actualLength / 2;
  outerRing.position.z = actualLength / 2;
  group.add(core, aura, outerRing);

  group.position.copy(origin);
  group.lookAt(origin.clone().add(normDir));
  scene.add(group);

  beams.push({
    mesh: group,
    life: isSuper || isBossMega ? 0.82 : (isFSkill || isBurst ? 0.5 : 0.36),
    maxLife: isSuper || isBossMega ? 0.82 : (isFSkill || isBurst ? 0.5 : 0.36)
  });

  if (wallHit) {
    if (isPlayer) {
      const buildingDmg = isSuper ? 460 : (isBurst ? 220 : (isFSkill ? 240 : 120));
      const buildingRad = isSuper ? 30 : (isBurst ? 22 : (isFSkill ? 18 : 14));
      damageCastleAt(wallHit.point, buildingRad, buildingDmg, isSuper ? 52 : 30, true);
      spawnParticles(wallHit.point, color, isSuper ? 36 : 16, 34, 0.5);
    } else {
      damageCastleAt(wallHit.point, isBossMega ? 10.5 * whaleRadiusMult : 6.5, isBossMega ? 20 : 12, 12, false);
      spawnParticles(wallHit.point, color, isBossMega ? 16 : 5, 16, 0.35);
    }
  }

  const ray = new THREE.Ray(origin, normDir);

  if (isPlayer) {
    const demonDmg = isSuper ? 860 : (isBurst ? 340 : (isFSkill ? 145 : 95));
    for (let dIdx = demons.length - 1; dIdx >= 0; dIdx--) {
      const dm = demons[dIdx];
      const dCenter = dm.mesh.position.clone();
      const distToDemon = origin.distanceTo(dCenter);
      if (distToDemon <= actualLength + 4.0) {
        const perpSq = ray.distanceSqToPoint(dCenter);
        const demonHitRadius = isSuper || isBurst ? 12.0 : 7.5;
        if (perpSq < demonHitRadius * demonHitRadius) {
          dm.hp -= demonDmg;
          spawnParticles(dCenter, 0xff4d6d, 10, 18, 0.4);
          if (dm.hp <= 0) {
            sound.seDemonKill();
            spawnParticles(dCenter, 0xff2a55, 28, 28, 0.55);
            scene.remove(dm.mesh);
            demons.splice(dIdx, 1);
          }
        }
      }
    }
  }

  const target = isPlayer ? boss : player;
  const targetCenter = target.position.clone().add(new THREE.Vector3(0, isPlayer ? 5.2 : 2.0, 0));
  const distToTarget = origin.distanceTo(targetCenter);
  if (distToTarget <= actualLength + 5.5) {
    const perpSq = ray.distanceSqToPoint(targetCenter);
    // 敵ビームの当たり判定半径を半分程度に絞って命中率を約50%に抑制
    const hitRadius = isSuper
      ? 16.0
      : (isBurst
        ? 14.5
        : (isFSkill
          ? 11.0
          : (isPlayer
            ? 10.5
            : (isBossMega ? 2.9 * whaleRadiusMult : 1.65 * whaleRadiusMult))));
    if (perpSq < hitRadius * hitRadius) {
      if (isPlayer) {
        if (state.invincibleBarrier) {
          sound.seShieldHit();
          spawnParticles(targetCenter, 0xff4d94, 14, 18, 0.4);
          return;
        }
        const playerBaseDmg = isSuper ? 860 : (isBurst ? 340 : (isFSkill ? 145 : 105));
        let mult = 1.0;
        if (state.bossUltState === 'charging' || state.bossUltState === 'firing') {
          mult = 0.1;
        } else if (state.bossShieldTimer > 0) {
          mult = 0.25;
        }
        const finalDmg = Math.max(1, Math.round(playerBaseDmg * mult));
        state.bossHp = Math.max(0, state.bossHp - finalDmg);
        if (mult < 1) sound.seShieldHit();
        spawnParticles(targetCenter, 0x99f6ff, isSuper || isBurst ? 28 : 14, 26, 0.5);
      } else {
        const rawBossDmg = (isBossMega ? 95 : 48) * state.bossDmgMult;
        const dmg = state.shielding ? Math.max(1, Math.round(rawBossDmg * 0.12)) : rawBossDmg;
        recordPlayerDamage(dmg);
        if (state.shielding) sound.seShieldHit();
        else sound.seDamage();
        spawnParticles(targetCenter, state.shielding ? 0x66f0ff : 0xff4444, 12, 16, 0.35);
      }
    }
  }
}

// 敵弾幕（低速・太い判定）
function spawnEnemyDanmakuOrb(origin, dir, speed = 32, size = 1.85, color = 0xff4d6d, homingFactor = 0.35) {
  const whaleSizeMult = state.stageKey === 'castle' ? 1.5 : 1.0;
  const norm = dir.clone().normalize();
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(size * 0.58 * whaleSizeMult, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(size * whaleSizeMult, 12, 12),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 })
  );
  group.add(core, aura);
  group.position.copy(origin);
  scene.add(group);

  enemyBullets.push({
    mesh: group,
    vel: norm.multiplyScalar(speed),
    life: 9.0,
    damage: Math.round(32 * state.bossDmgMult),
    homingFactor,
    fromDemon: false,
    hitRadius: 2.85 * whaleSizeMult
  });
}

// 強化された通常攻撃：クロスヘア方向へ発射しつつ、1本は敵をホーミングして湾曲するビームを混ぜる
function fireRandomScatteredVolley() {
  sound.seZoltraak();
  const isScopedNow = state.lmbDown && state.lmbHoldTime >= 0.24;
  const count = Math.floor(Math.random() * 4) + 4; // 4〜7発に増量

  const pool = player.userData.randomVolleyCircles;
  pool.forEach((mc) => {
    mc.visible = false;
  });

  const scatteredSlots = [
    { x: (Math.random() - 0.5) * 3.5, y: 5.2 + Math.random() * 2.2, z: -2.4 - Math.random() * 2.0 },
    { x: -4.8 - Math.random() * 2.4, y: 1.2 + (Math.random() - 0.5) * 3.4, z: -2.8 - Math.random() * 2.2 },
    { x: 4.8 + Math.random() * 2.4, y: 1.5 + (Math.random() - 0.5) * 3.4, z: -2.8 - Math.random() * 2.2 },
    { x: (Math.random() - 0.5) * 4.2, y: 2.2 + (Math.random() - 0.5) * 2.4, z: -4.5 - Math.random() * 2.5 },
    { x: -2.6 - Math.random() * 2.5, y: 0.2 + Math.random() * 4.5, z: -1.8 - Math.random() * 2.5 },
    { x: 2.6 + Math.random() * 2.5, y: 0.4 + Math.random() * 4.5, z: -1.8 - Math.random() * 2.5 }
  ];

  for (let i = scatteredSlots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [scatteredSlots[i], scatteredSlots[j]] = [scatteredSlots[j], scatteredSlots[i]];
  }

  const convergePoint = getCrosshairConvergePoint(360);

  for (let i = 0; i < count; i++) {
    const slot = scatteredSlots[i % scatteredSlots.length];
    const mc = pool[i % pool.length];
    mc.position.set(slot.x, slot.y, slot.z);
    mc.scale.setScalar(0.8 + Math.random() * 0.42);
    mc.rotation.z = Math.random() * Math.PI * 2;
    mc.visible = !isScopedNow;
    mc.updateMatrixWorld(true);

    const muzzlePos = new THREE.Vector3();
    mc.getWorldPosition(muzzlePos);
    const shotDir = convergePoint.clone().sub(muzzlePos).normalize();
    fireBeam(muzzlePos, shotDir, true, 'normal');
  }


}

// 敵ビーム発射（命中率を約半分に下げるため狙いを左右・上下に散らす）
function fireBossHeavyBeams() {
  const circles = boss.userData.magicCircles;
  showMagicCircles(boss, 0.42);
  const baseAimDir = player.position.clone().add(new THREE.Vector3(0, 1.8, 0)).sub(boss.position).normalize();
  const spreadJitter = new THREE.Vector3(
    (Math.random() - 0.5) * 95,
    (Math.random() - 0.5) * 42,
    (Math.random() - 0.5) * 95
  );
  const convergePoint = boss.position.clone().add(new THREE.Vector3(0, 3.5, 0)).addScaledVector(baseAimDir, 260).add(spreadJitter);

  circles.forEach((mc) => {
    const muzzlePos = new THREE.Vector3();
    mc.getWorldPosition(muzzlePos);
    const shotDir = convergePoint.clone().sub(muzzlePos).normalize();
    fireBeam(muzzlePos, shotDir, false, 'normal');
  });
}

function updateBossBeamMainCombat(dt) {
  if (state.bossShieldTimer > 0 || state.bossUltState !== 'none') return;

  const phaseEnrage = state.bossHp <= state.bossMaxHp * 0.5 ? 1.35 : 1.0;
  const totalMult = phaseEnrage * state.bossDanmakuMult;
  state.bossPatternStep += dt * totalMult;
  state.bossBigBeamCooldown -= dt * totalMult;

  if (state.bossBigBeamPending) {
    state.bossBigBeamChargeTimer -= dt;
    boss.userData.chargeOrb.visible = true;
    const pulse = 1.15 + Math.sin(state.bossTimer * 28) * 0.35;
    boss.userData.chargeOrb.scale.setScalar(pulse);
    if (state.bossBigBeamChargeTimer <= 0) {
      state.bossBigBeamPending = false;
      boss.userData.chargeOrb.visible = false;
      sound.seBossUlt();
      const origin = new THREE.Vector3();
      boss.userData.magicCircles[0].getWorldPosition(origin);
      const aimToPlayer = player.position.clone().add(new THREE.Vector3(0, 1.8, 0)).sub(origin).normalize();
      const wideOff = (Math.random() - 0.5) * 0.32;
      fireBeam(origin, aimToPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), wideOff), false, 'boss_mega');
      for (let k = -1; k <= 1; k += 2) {
        const dSide = aimToPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), k * 0.28 + wideOff);
        fireBeam(origin, dSide, false, 'boss_mega');
      }
      // 追尾球（自分をホーミングしてくる球）も追加発射
      spawnSelfHomingSphere(origin);
    }
    return;
  }

  if (state.bossBigBeamCooldown <= 0) {
    state.bossBigBeamCooldown = state.bossHp <= state.bossMaxHp * 0.5 ? 4.2 : 5.4;
    state.bossBigBeamPending = true;
    state.bossBigBeamChargeTimer = 1.05;
    sound.seBossCharge();
    showMagicCircles(boss, 1.05);
    return;
  }

  const cycleIdx = Math.floor(state.bossTimer / 1.25);
  if (state.bossPatternStep >= 1.25) {
    state.bossPatternStep = 0;
    const origin = new THREE.Vector3();
    boss.userData.magicCircles[0].getWorldPosition(origin);
    const toPlayer = player.position.clone().add(new THREE.Vector3(0, 1.8, 0)).sub(origin).normalize();

    if (cycleIdx % 4 === 3) {
      // 自分をホーミングしてくる球を召喚
      spawnSelfHomingSphere(origin);
      const ways = 7;
      for (let i = 0; i < ways; i++) {
        const t = (i / (ways - 1)) - 0.5;
        const d = toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), t * 0.72);
        spawnEnemyDanmakuOrb(origin, d, 32, 1.85, 0xff6b35, 0.25);
      }
    } else {
      fireBossHeavyBeams();
      [-0.24, 0.24].forEach((ang) => {
        const d = toPlayer.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang).normalize();
        fireBeam(origin, d, false, 'normal');
      });
    }
  }
}

// --- マウス視点移動＆排他行動制御 ---
const pointerHint = document.getElementById('pointer-hint');

function requestPointerLockSafe() {
  if (document.pointerLockElement !== renderer.domElement) {
    renderer.domElement.requestPointerLock?.();
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (state.running) {
    pointerHint.classList.toggle('hidden', locked);
  } else {
    pointerHint.classList.add('hidden');
  }
});

renderer.domElement.addEventListener('click', () => {
  sound.ensureBgmPlaying();
  if (state.running && document.pointerLockElement !== renderer.domElement) {
    requestPointerLockSafe();
  }
});

window.addEventListener('mousemove', (e) => {
  if (!state.running) return;
  if (document.pointerLockElement === renderer.domElement) {
    const baseSens = 0.0022;
    const sens = baseSens / state.scopeZoom;
    state.yaw -= e.movementX * sens;
    state.pitch -= e.movementY * sens;
    state.pitch = THREE.MathUtils.clamp(state.pitch, -1.25, 1.25);
  }
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

function getTotalMp() {
  return state.playerMp + state.qMp;
}

function consumeTotalMp(amount) {
  if (getTotalMp() < amount) return false;
  let rem = amount;
  if (state.qMp >= rem) {
    state.qMp -= rem;
  } else {
    rem -= state.qMp;
    state.qMp = 0;
    state.playerMp = Math.max(0, state.playerMp - rem);
  }
  return true;
}

function isPlayerAttackingActive() {
  return state.lmbDown || state.fHoldActive || state.fCooldown > 0.9;
}

window.addEventListener('mousedown', (e) => {
  sound.ensureBgmPlaying();
  if (!state.running) return;
  if (document.pointerLockElement !== renderer.domElement) {
    requestPointerLockSafe();
  }

  if (e.button === 0) {
    if (state.shielding || keys['KeyQ']) return;
    state.lmbDown = true;
    state.lmbHoldTime = 0;
    state.megaCharge = 0;
  } else if (e.button === 2) {
    if (isPlayerAttackingActive() || keys['KeyQ']) return;
    state.shielding = true;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && state.lmbDown) {
    if (state.running && !state.shielding && !keys['KeyQ']) {
      const centerPos = new THREE.Vector3();
      player.userData.magicCircles[0].getWorldPosition(centerPos);
      const aimDir = getAimDirection();

      if (state.lmbHoldTime < 0.24) {
        if (state.jCooldown <= 0 && consumeTotalMp(8)) {
          state.jCooldown = 0.2;
          fireRandomScatteredVolley();
        }
      } else {
        if (state.megaCharge >= 25 && consumeTotalMp(22)) {
          showMagicCircles(player, 0.75);
          fireBeam(centerPos, aimDir, true, 'super');
          spawnCurvingHomingBeam(centerPos, aimDir, 1);
        }
      }
    }
    state.lmbDown = false;
    state.lmbHoldTime = 0;
    state.megaCharge = 0;
    state.scopeZoom = 1.0;
  } else if (e.button === 2) {
    state.shielding = false;
  }
});

// --- キーボード操作 ---
const keys = {};
window.addEventListener('keydown', (e) => {
  sound.ensureBgmPlaying();
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (!state.running) return;

  if (e.code === 'KeyQ') {
    state.shielding = false;
    state.lmbDown = false;
    state.fHoldActive = false;
  }

  const blockedByMode = state.shielding || keys['KeyQ'];

  // 回復魔法（C）の威力を大幅強化（+460回復）
  if (e.code === 'KeyC' && state.cCooldown <= 0 && state.healsLeft > 0 && state.playerHp < state.playerMaxHp && consumeTotalMp(20)) {
    state.cCooldown = 1.1;
    state.healsLeft -= 1;
    state.playerHp = Math.min(state.playerMaxHp, state.playerHp + 460);
    state.healVisualTimer = 0.9;
    player.userData.healCircle.visible = true;
    sound.seHeal();
    spawnParticles(player.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x55ff99, 28, 20, 0.5);
  }

  // 花畑を咲かせる魔法（G）：フィールドに青い花々を咲かせ、天候を朝の晴れにする
  if (e.code === 'KeyG' && state.gCooldown <= 0 && consumeTotalMp(15)) {
    state.gCooldown = 2.0;
    activateMorningBlueFlowerWeather();
  }

  if (e.code === 'KeyE' && state.eCooldown <= 0 && consumeTotalMp(10)) {
    state.eCooldown = 0.5;
    sound.seDash();

    const forward = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    const dashDir = new THREE.Vector3();
    if (keys['KeyW']) dashDir.add(forward);
    if (keys['KeyS']) dashDir.sub(forward);
    if (keys['KeyD']) dashDir.add(right);
    if (keys['KeyA']) dashDir.sub(right);
    if (dashDir.lengthSq() === 0) dashDir.copy(forward);
    dashDir.normalize();

    state.vel.addScaledVector(dashDir, 220);
    spawnParticles(player.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x8ef3ff, 14, 24);
  }

  if (e.code === 'KeyF' && !blockedByMode) {
    if (state.charKey === 'fern') {
      state.fHoldActive = true;
    } else if (state.fCooldown <= 0 && consumeTotalMp(28)) {
      state.fCooldown = 1.25;
      showMagicCircles(player, 0.65);
      const centerPos = new THREE.Vector3();
      player.userData.magicCircles[0].getWorldPosition(centerPos);
      fireBeam(centerPos, getAimDirection(), true, 'f_skill');
      spawnCurvingHomingBeam(centerPos, getAimDirection(), -1);
    }
  }

  if (e.code === 'KeyR' && state.rCooldown <= 0 && consumeTotalMp(12)) {
    state.rCooldown = 0.9;
    sound.seDash();
    state.vel.y = 155;
    spawnParticles(player.position, 0xbef8ff, 14, 22);

    if (state.charKey === 'frieren' && !blockedByMode && consumeTotalMp(18)) {
      const centerPos = new THREE.Vector3();
      player.userData.magicCircles[0].getWorldPosition(centerPos);
      const baseAim = getAimDirection();
      for (let i = -2; i <= 2; i++) {
        const d = baseAim.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), i * 0.24).normalize();
        fireBeam(centerPos, d, true, 'frieren_burst');
      }
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'KeyF') {
    state.fHoldActive = false;
  }
});

let circleTimerPlayer = 0;
let circleTimerBoss = 0;

function showMagicCircles(mage, duration = 0.35) {
  const isScopedNow = mage === player && state.lmbDown && state.lmbHoldTime >= 0.24;
  mage.userData.magicCircles.forEach((mc) => {
    mc.visible = !isScopedNow;
  });
  if (mage === player) {
    if (circleTimerPlayer <= 0) sound.seMagicCircle();
    circleTimerPlayer = duration;
  } else {
    circleTimerBoss = duration;
  }
}

function getCrosshairConvergePoint(distance = 360) {
  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  return camera.position.clone().addScaledVector(camDir.normalize(), distance);
}

function getAimDirectionFrom(originPos) {
  const convergePoint = getCrosshairConvergePoint(360);
  return convergePoint.sub(originPos).normalize();
}

function getAimDirection() {
  const origin = new THREE.Vector3();
  player.userData.magicCircles[0].getWorldPosition(origin);
  return getAimDirectionFrom(origin);
}

document.querySelectorAll('.char-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.char-btn').forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedCharKey = btn.dataset.char || 'frieren';
    const cCfg = CHAR_CONFIG[selectedCharKey] || CHAR_CONFIG.frieren;
    document.getElementById('char-badge').textContent = cCfg.name;
    document.getElementById('f-skill-label').textContent = cCfg.fLabel;
    document.getElementById('r-skill-label').textContent = cCfg.rLabel;
    buildPlayerCharacterModel(selectedCharKey);
  });
});

document.querySelectorAll('.stage-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.stage-btn').forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    selectedStageKey = btn.dataset.stage || 'grassland';
    const cfg = STAGE_CONFIG[selectedStageKey];
    document.getElementById('stage-badge').textContent = cfg.badge;
    document.getElementById('boss-title').textContent = cfg.bossTitle;
    document.getElementById('overlay-desc').textContent = cfg.guide;
  });
});

function calculateResultRank(won, timeSec, damageTaken) {
  if (!won) {
    return { rank: 'D', score: Math.max(0, Math.round(1200 - damageTaken * 1.2)) };
  }
  const timeBonus = Math.max(0, Math.round((180 - timeSec) * 65));
  const damagePenalty = Math.round(damageTaken * 4.5);
  const score = Math.max(500, 12000 + timeBonus - damagePenalty);

  if (score >= 16500 && timeSec <= 55 && damageTaken <= 120) return { rank: 'S', score };
  if (score >= 13500 && damageTaken <= 320) return { rank: 'A', score };
  if (score >= 10000) return { rank: 'B', score };
  return { rank: 'C', score };
}

function formatTime(sec) {
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

function startGame() {
  const cCfg = CHAR_CONFIG[selectedCharKey] || CHAR_CONFIG.frieren;
  const sCfg = STAGE_CONFIG[selectedStageKey] || STAGE_CONFIG.grassland;

  state.charKey = cCfg.key;
  state.stageKey = sCfg.key;
  state.bossTitle = sCfg.bossTitle;
  state.bossMaxHp = sCfg.bossHp;
  state.bossHp = sCfg.bossHp;
  state.bossDmgMult = sCfg.bossDmgMult;
  state.bossDanmakuMult = sCfg.danmakuMult;
  state.bossDemonIntervalMult = sCfg.demonIntervalMult;

  resetNightWeather();

  document.getElementById('char-badge').textContent = cCfg.name;
  document.getElementById('stage-badge').textContent = sCfg.badge;
  document.getElementById('boss-title').textContent = sCfg.bossTitle;
  document.getElementById('f-skill-label').textContent = cCfg.fLabel;
  document.getElementById('r-skill-label').textContent = cCfg.rLabel;

  buildPlayerCharacterModel(cCfg.key);
  rebuildBossForStage(sCfg);
  buildStageMap(sCfg.key);

  sound.seStart();
  sound.startBgm();

  demons.forEach((d) => scene.remove(d.mesh));
  demons.length = 0;
  enemyBullets.forEach((b) => scene.remove(b.mesh));
  enemyBullets.length = 0;
  evilCrystals.forEach((c) => scene.remove(c.mesh));
  evilCrystals.length = 0;
  curvingHomingBeams.forEach((hb) => scene.remove(hb.mesh));
  curvingHomingBeams.length = 0;

  player.position.set(0, 14, ARENA_CENTER_Z + 225);
  const bossStartY = sCfg.bossArchetype === 'sky_whale' ? 92 : 82;
  boss.position.set(0, bossStartY, ARENA_CENTER_Z - 110);

  state.yaw = 0;
  state.pitch = 0.08;
  state.vel.set(0, 0, 0);
  state.playerHp = state.playerMaxHp;
  state.playerMp = BASE_MAX_MP;
  state.qMp = 0;
  state.healsLeft = MAX_HEALS;
  state.battleTime = 0;
  state.totalDamageTaken = 0;
  state.bossTimer = 0;
  state.bossPatternStep = 0;
  state.bossSpiralAngle = 0;
  state.bossBigBeamCooldown = 3.4;
  state.bossBigBeamChargeTimer = 0;
  state.bossBigBeamPending = false;
  state.bossUltUsed = false;
  state.bossUltState = 'none';
  state.bossUltTimer = 0;
  state.crystalPhaseActive = false;
  state.crystalSpawnedOnce = false;
  state.crystalBannerTimer = 0;
  state.invincibleBarrier = false;
  state.demonSpawnCooldown = 5.5 * state.bossDemonIntervalMult;
  state.shootingStarTimer = 6.5;
  state.lmbDown = false;
  state.lmbHoldTime = 0;
  state.fHoldActive = false;
  state.fSustainTick = 0;
  state.megaCharge = 0;
  state.scopeZoom = 1.0;
  state.shielding = false;
  state.healVisualTimer = 0;
  state.randomCircleTimer = 0;
  state.gCooldown = 0;
  player.visible = true;
  player.userData.healCircle.visible = false;
  player.userData.honeycombSphere.visible = false;
  boss.userData.invulnSphere.visible = false;
  boss.userData.chargeOrb.visible = false;
  state.running = true;

  document.getElementById('result-summary').classList.add('hidden');
  document.getElementById('crystal-guide-banner').classList.add('hidden');
  document.getElementById('overlay').classList.add('hidden');
  requestPointerLockSafe();
}

document.getElementById('start-btn').addEventListener('click', startGame);

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  skyObjects.stars.rotation.y += 0.002 * dt;

  state.shootingStarTimer -= dt;
  if (state.shootingStarTimer <= 0) {
    state.shootingStarTimer = 11.0 + Math.random() * 14.0;
    spawnShootingStar();
  }

  for (let i = shootingStars.length - 1; i >= 0; i--) {
    const s = shootingStars[i];
    s.life -= dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    s.mesh.material.opacity = Math.max(0, (s.life / s.maxLife) * 0.92);
    if (s.life <= 0) {
      scene.remove(s.mesh);
      shootingStars.splice(i, 1);
    }
  }

  for (const b of destructibleBlocks) {
    if (!b.broken) continue;
    b.vel.y -= 28 * dt;
    b.mesh.position.addScaledVector(b.vel, dt);
    b.mesh.rotation.x += b.rotVel.x * dt;
    b.mesh.rotation.y += b.rotVel.y * dt;
    b.mesh.rotation.z += b.rotVel.z * dt;
    if (b.mesh.position.y < FLOOR_Y + BLOCK_HALF) {
      b.mesh.position.y = FLOOR_Y + BLOCK_HALF;
      b.vel.multiplyScalar(0.4);
      b.rotVel.multiplyScalar(0.4);
    }
  }

  if (state.running) {
    state.battleTime += dt;
    state.jCooldown = Math.max(0, state.jCooldown - dt);
    state.eCooldown = Math.max(0, state.eCooldown - dt);
    state.fCooldown = Math.max(0, state.fCooldown - dt);
    state.rCooldown = Math.max(0, state.rCooldown - dt);
    state.cCooldown = Math.max(0, state.cCooldown - dt);
    state.gCooldown = Math.max(0, state.gCooldown - dt);

    const forward = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
    const moveDir = new THREE.Vector3();

    if (keys['KeyW']) moveDir.add(forward);
    if (keys['KeyS']) moveDir.sub(forward);
    if (keys['KeyD']) moveDir.add(right);
    if (keys['KeyA']) moveDir.sub(right);
    if (keys['Space']) moveDir.y += 1.3;
    if (keys['ShiftLeft'] || keys['ShiftRight']) moveDir.y -= 1.3;

    if (moveDir.lengthSq() > 0) moveDir.normalize();
    state.vel.lerp(moveDir.multiplyScalar(158), 12.0 * dt);
    player.position.addScaledVector(state.vel, dt);
    player.position.y = THREE.MathUtils.clamp(player.position.y, FLOOR_Y + 0.5, 310);

    resolveCharacterBlockCollisions(player.position, 1.8, 3.4);
    clampToArenaBarrier(player.position, state.vel);

    player.rotation.order = 'YXZ';
    player.rotation.y = state.yaw;
    player.rotation.x = THREE.MathUtils.lerp(player.rotation.x, keys['KeyW'] ? -0.18 : 0, 8 * dt);
    player.rotation.z = THREE.MathUtils.lerp(
      player.rotation.z,
      keys['KeyA'] ? 0.22 : keys['KeyD'] ? -0.22 : 0,
      8 * dt
    );
    player.userData.staffGroup.position.y = 1.7 + Math.sin(elapsed * 4) * 0.1;

    if (state.healVisualTimer > 0) {
      state.healVisualTimer -= dt;
      player.userData.healCircle.rotation.z += 4.5 * dt;
      if (state.healVisualTimer <= 0) {
        player.userData.healCircle.visible = false;
      }
    }

    const isRapidRecoveryQ = Boolean(keys['KeyQ']) && !state.shielding && !isPlayerAttackingActive();
    if (isRapidRecoveryQ) {
      state.qMp = Math.min(Q_MAX_MP, state.qMp + 42 * dt);
      state.playerMp = Math.min(BASE_MAX_MP, state.playerMp + 58 * dt);
    } else if (state.shielding && !isPlayerAttackingActive() && getTotalMp() > 1) {
      const doubleRegen = 9.0 * dt;
      if (state.playerMp < BASE_MAX_MP) {
        state.playerMp = Math.min(BASE_MAX_MP, state.playerMp + doubleRegen);
      } else {
        state.qMp = Math.min(Q_MAX_MP, state.qMp + doubleRegen);
      }
    } else {
      state.playerMp = Math.min(BASE_MAX_MP, state.playerMp + 4.5 * dt);
    }

    if (state.charKey === 'fern' && state.fHoldActive && !state.shielding && !isRapidRecoveryQ) {
      state.fSustainTick += dt;
      if (state.fSustainTick >= 0.14) {
        state.fSustainTick = 0;
        if (consumeTotalMp(5.5)) {
          showMagicCircles(player, 0.22);
          const centerPos = new THREE.Vector3();
          player.userData.magicCircles[0].getWorldPosition(centerPos);
          fireBeam(centerPos, getAimDirectionFrom(centerPos), true, 'fern_sustain');
        } else {
          state.fHoldActive = false;
        }
      }
    }

    const activeShield = Boolean(state.shielding && !isPlayerAttackingActive() && !isRapidRecoveryQ && getTotalMp() > 1);
    player.userData.honeycombSphere.visible = activeShield;
    if (activeShield) {
      player.userData.honeycombSphere.rotation.y += 1.4 * dt;
      player.userData.honeycombSphere.rotation.x += 0.6 * dt;
    }

    const isScopedNow = state.lmbDown && !state.shielding && !isRapidRecoveryQ && state.lmbHoldTime >= 0.24;
    if (state.lmbDown && !state.shielding && !isRapidRecoveryQ) {
      state.lmbHoldTime += dt;
      if (state.lmbHoldTime >= 0.24) {
        const prevCharge = state.megaCharge;
        state.megaCharge = Math.min(100, state.megaCharge + 85 * dt);
        state.scopeZoom = THREE.MathUtils.lerp(state.scopeZoom, 2.6, 10 * dt);
        if (Math.floor(prevCharge / 25) !== Math.floor(state.megaCharge / 25)) {
          sound.seScopeCharge();
        }
        showMagicCircles(player, 0.15);
        player.userData.magicCircles.forEach((mc) => {
          mc.scale.setScalar(1 + state.megaCharge * 0.008);
        });
      }
    } else {
      state.scopeZoom = THREE.MathUtils.lerp(state.scopeZoom, 1.0, 14 * dt);
      player.userData.magicCircles.forEach((mc) => mc.scale.setScalar(1));
    }

    player.visible = !isScopedNow;
    if (isScopedNow) {
      player.userData.magicCircles.forEach((mc) => {
        mc.visible = false;
      });
      player.userData.randomVolleyCircles.forEach((mc) => {
        mc.visible = false;
      });
    }

    const targetFov = 64 / state.scopeZoom;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 15 * dt);
      camera.updateProjectionMatrix();
    }

    updateCurvingHomingBeams(dt);

    // --- ボス行動＆モーション ---
    state.bossTimer += dt;

    if (!state.bossUltUsed && state.bossHp <= state.bossMaxHp * 0.72 && state.bossUltState === 'none') {
      state.bossUltUsed = true;
      state.bossUltState = 'charging';
      state.bossUltTimer = 1.6;
      sound.seBossCharge();
      showMagicCircles(boss, 1.6);
    }

    if (state.bossUltState === 'charging') {
      state.bossUltTimer -= dt;
      const topCenterPos = new THREE.Vector3(0, ARENA_TOP_Y + 46, ARENA_CENTER_Z);
      boss.position.lerp(topCenterPos, 5.0 * dt);
      boss.userData.chargeOrb.visible = true;
      boss.userData.chargeOrb.scale.setScalar(1.6 + Math.sin(elapsed * 28) * 0.4);
      boss.userData.staffGroup.rotation.z = Math.sin(elapsed * 14) * 0.35;
      if (state.bossUltTimer <= 0) {
        state.bossUltState = 'firing';
        state.bossUltTimer = 1.1;
        boss.userData.chargeOrb.visible = false;
        sound.seBossUlt();
        const origin = new THREE.Vector3();
        boss.userData.magicCircles[0].getWorldPosition(origin);
        for (let i = -4; i <= 4; i++) {
          const d = new THREE.Vector3(Math.sin(i * 0.36), -0.42, Math.cos(i * 0.36)).normalize();
          fireBeam(origin, d, false, 'boss_ult');
        }
        spawnSelfHomingSphere(origin);
      }
    } else if (state.bossUltState === 'firing') {
      state.bossUltTimer -= dt;
      if (state.bossUltTimer <= 0) {
        state.bossUltState = 'none';
        boss.userData.staffGroup.rotation.z = 0;
      }
    } else {
      const speedMult = state.bossHp <= state.bossMaxHp * 0.5 ? 1.42 : 1.0;
      const hoverAngle = state.bossTimer * 0.34 * speedMult;
      const orbitRadius = state.bossHp <= state.bossMaxHp * 0.5 ? 128 : 104;
      const baseHeight = state.stageKey === 'castle' ? 92 : 82;
      const targetBossPos = new THREE.Vector3(
        Math.sin(hoverAngle) * orbitRadius,
        baseHeight + Math.sin(state.bossTimer * 1.25) * 20,
        ARENA_CENTER_Z + Math.cos(hoverAngle) * orbitRadius
      );
      boss.position.lerp(targetBossPos, (1.5 * speedMult) * dt);
      resolveCharacterBlockCollisions(boss.position, 4.0, 8.0);
      clampToArenaBarrier(boss.position);

      boss.position.y += Math.sin(elapsed * 2.8) * 0.1;
      boss.rotation.z = Math.sin(elapsed * 2.0) * 0.08;
      boss.userData.staffGroup.position.y = 1.75 + Math.sin(elapsed * 5.2) * 0.2;
      boss.userData.staffGroup.rotation.x = -0.35 + Math.sin(elapsed * 3.4) * 0.16;
    }

    const toPlayerFlat = player.position.clone().sub(boss.position);
    boss.rotation.order = 'YXZ';
    boss.rotation.y = Math.atan2(-toPlayerFlat.x, -toPlayerFlat.z);

    if (!state.crystalSpawnedOnce && state.bossHp > 0 && state.bossHp <= state.bossMaxHp * 0.1) {
      triggerCrystalBarrierPhase();
    }

    if (state.crystalPhaseActive) {
      state.crystalBannerTimer = Math.max(0, state.crystalBannerTimer - dt);
      evilCrystals.forEach((c) => {
        c.mesh.position.copy(c.fixedPos);
        c.mesh.rotation.y += 2.2 * dt;
      });
    }

    const cycle = state.bossTimer % 15.0;
    state.bossShieldTimer = (!state.crystalPhaseActive && state.bossUltState === 'none' && cycle > 13.2) ? 1 : 0;
    boss.userData.shield.visible = state.bossShieldTimer > 0;

    state.demonSpawnCooldown -= dt;
    const baseDemonInterval = state.crystalPhaseActive ? 2.6 : (state.bossHp <= state.bossMaxHp * 0.5 ? 4.4 : 6.4);
    const demonInterval = baseDemonInterval * state.bossDemonIntervalMult;
    if (state.demonSpawnCooldown <= 0 && state.bossShieldTimer === 0) {
      state.demonSpawnCooldown = demonInterval;
      summonDemon('charge');
      summonDemon('spear');
    }

    updateBossBeamMainCombat(dt);

    const playerHitCenter = player.position.clone().add(new THREE.Vector3(0, 1.8, 0));
    for (let i = demons.length - 1; i >= 0; i--) {
      const dm = demons[i];
      dm.life -= dt;

      if (dm.kind === 'charge') {
        const toPlayer = playerHitCenter.clone().sub(dm.mesh.position).normalize();
        dm.vel.lerp(toPlayer.multiplyScalar(78), 4.0 * dt);
        dm.mesh.position.addScaledVector(dm.vel, dt);
      } else {
        const toPlayerFlatD = playerHitCenter.clone().sub(dm.mesh.position);
        const dist = toPlayerFlatD.length();
        const dir = toPlayerFlatD.clone().normalize();
        const desiredSpeed = dist > 55 ? 42 : (dist < 24 ? -28 : 12);
        const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(Math.sin(elapsed * 2.5 + i) * 24);
        const moveV = dir.multiplyScalar(desiredSpeed).add(side);
        dm.vel.lerp(moveV, 3.0 * dt);
        dm.mesh.position.addScaledVector(dm.vel, dt);

        dm.spearCooldown -= dt;
        if (dm.spearCooldown <= 0) {
          dm.spearCooldown = 1.75;
          let aimTarget = playerHitCenter.clone();
          if (state.crystalPhaseActive && evilCrystals.length > 0 && Math.random() < 0.75) {
            aimTarget = evilCrystals[i % evilCrystals.length].fixedPos.clone();
          }
          spawnDemonRedSpear(dm.mesh.position, aimTarget);
        }
      }

      dm.mesh.lookAt(playerHitCenter);
      dm.mesh.rotateY(Math.PI);

      if (state.crystalPhaseActive) {
        let hitCrystal = false;
        for (let cIdx = evilCrystals.length - 1; cIdx >= 0; cIdx--) {
          const cr = evilCrystals[cIdx];
          if (dm.mesh.position.distanceTo(cr.fixedPos) < 9.2) {
            sound.seCrystalBreak();
            spawnParticles(cr.fixedPos, 0xff4d94, 30, 30, 0.55);
            scene.remove(cr.mesh);
            evilCrystals.splice(cIdx, 1);
            hitCrystal = true;
            if (evilCrystals.length === 0) {
              clearCrystalBarrierPhase();
            }
          }
        }
        if (hitCrystal) {
          scene.remove(dm.mesh);
          demons.splice(i, 1);
          continue;
        }
      }

      const hitBlock = getBlockAtPoint(dm.mesh.position, 0.8);
      if (hitBlock) {
        damageCastleAt(dm.mesh.position, 5.0, 8, 6, false);
      }

      if (dm.mesh.position.distanceTo(playerHitCenter) < 2.4) {
        const dmg = activeShield ? Math.max(1, Math.round(dm.damage * 0.12)) : dm.damage;
        recordPlayerDamage(dmg);
        if (activeShield) sound.seShieldHit();
        else sound.seDamage();
        spawnParticles(dm.mesh.position, 0xff2a55, 18, 22, 0.45);
        scene.remove(dm.mesh);
        demons.splice(i, 1);
        continue;
      }

      if (dm.life <= 0) {
        scene.remove(dm.mesh);
        demons.splice(i, 1);
      }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const b = enemyBullets[i];
      b.life -= dt;
      if (b.ring) {
        b.ring.rotation.x += 5.0 * dt;
        b.ring.rotation.y += 4.0 * dt;
      }

      if (b.homingFactor > 0) {
        let seekTarget = playerHitCenter;
        if (state.crystalPhaseActive && evilCrystals.length > 0 && !b.fromDemon && b.homingFactor < 2.0) {
          let bestDist = Infinity;
          for (const cr of evilCrystals) {
            const d = b.mesh.position.distanceTo(cr.fixedPos);
            if (d < bestDist) {
              bestDist = d;
              seekTarget = cr.fixedPos;
            }
          }
        }
        const desired = seekTarget.clone().sub(b.mesh.position).normalize();
        const curSpeed = b.vel.length();
        b.vel.lerp(desired.multiplyScalar(curSpeed), Math.min(1, b.homingFactor * dt));
        b.mesh.lookAt(b.mesh.position.clone().add(b.vel));
      }

      b.mesh.position.addScaledVector(b.vel, dt);

      let brokeCrystalByBullet = false;
      if (state.crystalPhaseActive) {
        for (let cIdx = evilCrystals.length - 1; cIdx >= 0; cIdx--) {
          const cr = evilCrystals[cIdx];
          if (b.mesh.position.distanceTo(cr.fixedPos) < 8.8) {
            sound.seCrystalBreak();
            spawnParticles(cr.fixedPos, 0xff4d94, 30, 30, 0.55);
            scene.remove(cr.mesh);
            evilCrystals.splice(cIdx, 1);
            brokeCrystalByBullet = true;
            if (evilCrystals.length === 0) {
              clearCrystalBarrierPhase();
            }
            break;
          }
        }
      }

      if (brokeCrystalByBullet) {
        scene.remove(b.mesh);
        enemyBullets.splice(i, 1);
        continue;
      }

      const hitBlock = getBlockAtPoint(b.mesh.position, 0.7);
      if (hitBlock) {
        damageCastleAt(b.mesh.position, 5.0, 7, 5, false);
        spawnParticles(b.mesh.position, 0xff7733, 5, 12, 0.28);
        b.life = 0;
      } else if (b.mesh.position.distanceTo(playerHitCenter) < b.hitRadius) {
        const dmg = activeShield ? Math.max(1, Math.round(b.damage * 0.12)) : b.damage;
        recordPlayerDamage(dmg);
        if (activeShield) sound.seShieldHit();
        else sound.seDamage();
        spawnParticles(b.mesh.position, activeShield ? 0x66f0ff : 0xff4444, 10, 16, 0.35);
        b.life = 0;
      }

      if (b.life <= 0) {
        scene.remove(b.mesh);
        enemyBullets.splice(i, 1);
      }
    }

    for (let i = beams.length - 1; i >= 0; i--) {
      const bm = beams[i];
      bm.life -= dt;
      const s = Math.max(0.01, bm.life / bm.maxLife);
      bm.mesh.scale.set(s, s, 1);
      if (bm.life <= 0) {
        scene.remove(bm.mesh);
        beams.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life * 1.8));
      if (pt.life <= 0) {
        scene.remove(pt.mesh);
        particles.splice(i, 1);
      }
    }

    if (state.randomCircleTimer > 0) {
      state.randomCircleTimer -= dt;
      player.userData.randomVolleyCircles.forEach((rmc, idx) => {
        if (rmc.visible) {
          rmc.userData.mainDisc.rotation.z += (idx % 2 === 0 ? 4.4 : -4.4) * dt;
        }
        if (state.randomCircleTimer <= 0 || isScopedNow) {
          rmc.visible = false;
        }
      });
    }

    if (circleTimerPlayer > 0) {
      circleTimerPlayer -= dt;
      player.userData.magicCircles.forEach((mc, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        mc.userData.mainDisc.rotation.z += 3.6 * dir * dt;
        if (circleTimerPlayer <= 0 || isScopedNow) mc.visible = false;
      });
    }
    if (circleTimerBoss > 0) {
      circleTimerBoss -= dt;
      boss.userData.magicCircles.forEach((mc, idx) => {
        const dir = idx % 2 === 0 ? -1 : 1;
        mc.userData.mainDisc.rotation.z += 3.6 * dir * dt;
        if (circleTimerBoss <= 0) mc.visible = false;
      });
    }

    if (state.bossHp <= 0 || state.playerHp <= 0) {
      state.running = false;
      state.fHoldActive = false;
      player.visible = true;
      player.userData.honeycombSphere.visible = false;
      document.getElementById('crystal-guide-banner').classList.add('hidden');
      sound.stopBgm();
      document.exitPointerLock?.();
      pointerHint.classList.add('hidden');

      const win = state.bossHp <= 0;
      if (win) sound.seVictory();
      else sound.seDefeat();

      const { rank, score } = calculateResultRank(win, state.battleTime, state.totalDamageTaken);
      document.getElementById('result-summary').classList.remove('hidden');
      document.getElementById('result-rank').textContent = rank;
      document.getElementById('result-time').textContent = formatTime(state.battleTime);
      document.getElementById('result-damage').textContent = String(state.totalDamageTaken);
      document.getElementById('result-score').textContent = String(score);
      document.getElementById('result-outcome').textContent = win ? 'VICTORY' : 'DEFEATED';

      document.getElementById('overlay-title').textContent = win ? 'RESULT - VICTORY' : 'RESULT - DEFEATED';
      document.getElementById('overlay-desc').textContent = win
        ? `${state.bossTitle}を討伐！ランク ${rank} を獲得しました`
        : '魔力が尽き、戦場に倒れました……リザルトを確認して再挑戦できます';
      document.getElementById('start-btn').textContent = 'もう一度戦う';
      document.getElementById('overlay').classList.remove('hidden');
    }
  }

  const euler = new THREE.Euler(state.pitch, state.yaw, 0, 'YXZ');
  const isScopedCamera = state.running && state.lmbDown && state.lmbHoldTime >= 0.24;
  const camOffset = isScopedCamera
    ? new THREE.Vector3(0, 2.25, 0.4).applyEuler(euler)
    : new THREE.Vector3(3.2, 3.2, 11.2 / Math.sqrt(state.scopeZoom)).applyEuler(euler);
  const desiredCamPos = player.position.clone().add(camOffset);

  resolveCharacterBlockCollisions(desiredCamPos, 0.8, 1.2);
  clampToArenaBarrier(desiredCamPos);
  camera.position.lerp(desiredCamPos, 18 * dt);

  const lookDir = new THREE.Vector3(0, 0, -1).applyEuler(euler);
  const lookTarget = player.position.clone().add(new THREE.Vector3(0, 2.2, 0)).addScaledVector(lookDir, 26);
  camera.lookAt(lookTarget);

  updateHUD();
  renderer.render(scene, camera);
}

function updateHUD() {
  document.getElementById('player-hp-bar').style.width = `${(state.playerHp / state.playerMaxHp) * 100}%`;
  document.getElementById('player-hp-text').textContent = `${Math.ceil(state.playerHp)} / ${state.playerMaxHp}`;

  const totalMp = getTotalMp();
  document.getElementById('player-mp-bar').style.width = `${(totalMp / TOTAL_MAX_MP) * 100}%`;
  document.getElementById('player-mp-text').textContent = `${Math.ceil(totalMp)} / ${TOTAL_MAX_MP}`;
  document.getElementById('q-mp-text').textContent = Math.floor(state.qMp);

  document.getElementById('battle-time-text').textContent = formatTime(state.battleTime);
  document.getElementById('damage-taken-text').textContent = String(state.totalDamageTaken);

  document.getElementById('boss-hp-bar').style.width = `${(state.bossHp / state.bossMaxHp) * 100}%`;

  let statusText = '';
  if (state.invincibleBarrier) {
    statusText = '状態: 無敵バリア展開中（悪魔の攻撃を固定クリスタルへ誘導！）';
  } else if (state.bossUltState === 'charging' || state.bossUltState === 'firing') {
    statusText = '状態: 最上空 必殺技＆追尾球展開中（ダメージ90%カット）';
  } else if (state.bossBigBeamPending) {
    statusText = '状態: 特大ビーム＆追尾球収束中……！';
  } else if (state.bossShieldTimer > 0) {
    statusText = '状態: 防御魔法展開中（ダメージ軽減）';
  } else {
    const modePrefix = state.bossHp <= state.bossMaxHp * 0.5 ? '【激化】' : '';
    statusText = `状態: ${modePrefix}ビーム＆追尾球掃射中`;
  }
  document.getElementById('boss-status').textContent = statusText;

  const banner = document.getElementById('crystal-guide-banner');
  if (state.running && state.crystalPhaseActive && state.crystalBannerTimer > 0) {
    banner.classList.remove('hidden');
    document.getElementById('crystal-timer-text').textContent =
      `残存クリスタル: ${evilCrystals.length}（すべて破壊するまでバリア継続）`;
  } else {
    banner.classList.add('hidden');
  }

  document.getElementById('charge-pct').textContent = Math.floor(state.megaCharge);
  document.getElementById('heal-left').textContent = state.healsLeft;

  const isScoped = state.running && state.lmbDown && !state.shielding && !keys['KeyQ'] && state.lmbHoldTime >= 0.24;
  document.getElementById('scope-vignette').classList.toggle('active', isScoped);
  document.getElementById('scope-reticle').classList.toggle('active', isScoped);
  document.getElementById('crosshair').classList.toggle('hidden', isScoped);
  document.getElementById('scope-zoom-label').textContent = `x${state.scopeZoom.toFixed(1)}`;

  const chargeRing = document.getElementById('charge-ring');
  if (state.megaCharge > 0) {
    chargeRing.style.borderColor = 'rgba(120, 245, 255, 0.95)';
    chargeRing.style.transform = `scale(${0.65 + state.megaCharge * 0.008})`;
  } else {
    chargeRing.style.borderColor = 'rgba(120, 245, 255, 0)';
    chargeRing.style.transform = 'scale(0.6)';
  }

  document.getElementById('slot-lmb').classList.toggle('active', state.lmbDown);
  document.getElementById('slot-rmb').classList.toggle('active', state.shielding);
  const cSlot = document.getElementById('slot-c');
  cSlot.classList.toggle('active', Boolean(keys['KeyC']));
  cSlot.classList.toggle('depleted', state.healsLeft <= 0);
  document.getElementById('slot-e').classList.toggle('active', Boolean(keys['KeyE']));
  document.getElementById('slot-q').classList.toggle('active', Boolean(keys['KeyQ']));
  document.getElementById('slot-f').classList.toggle('active', Boolean(keys['KeyF']) || state.fHoldActive);
  document.getElementById('slot-r').classList.toggle('active', Boolean(keys['KeyR']));
  document.getElementById('slot-g').classList.toggle('active', Boolean(keys['KeyG']) || state.morningSunny);

  const bossHead = boss.position.clone().add(new THREE.Vector3(0, 9.5, 0)).project(camera);
  const marker = document.getElementById('lockon-marker');
  if (bossHead.z < 1) {
    marker.style.display = 'block';
    marker.style.left = `${(bossHead.x * 0.5 + 0.5) * window.innerWidth}px`;
    marker.style.top = `${(-bossHead.y * 0.5 + 0.5) * window.innerHeight}px`;
  } else {
    marker.style.display = 'none';
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

buildStageMap(selectedStageKey);
animate();