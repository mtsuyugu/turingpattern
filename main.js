// Gray-Scott モデルによるチューリングパターンのサンプル
//
//   ∂u/∂t = Du ∇²u − u v² + F (1 − u)
//   ∂v/∂t = Dv ∇²v + u v² − (F + k) v
//
// u: 基質 U（V の材料）の濃度、v: 活性因子 V の濃度。
// F で U が供給され、F+k で V が取り除かれる。用語と考え方は explanation.html を参照。
// 格子は上下左右がつながった周期境界。

'use strict';

const N = 256; // 格子の一辺のセル数（canvas の width/height と合わせる）

// ---- プリセット（Du=1.0, Dv=0.5, dt=1.0 の前提で使われる代表的な値） ----
const PRESETS = {
  '斑点（分裂）':   { F: 0.0367, k: 0.0649 },
  '斑点（安定）':   { F: 0.030,  k: 0.062 },
  'サンゴ':         { F: 0.0545, k: 0.062 },
  '迷路・しま':     { F: 0.029,  k: 0.057 },
  '穴あき':         { F: 0.039,  k: 0.058 },
  'ミミズ':         { F: 0.078,  k: 0.061 },
  '波（カオス）':   { F: 0.018,  k: 0.051 },
  '泡':             { F: 0.098,  k: 0.0555 },
};

// ---- 状態 ----
let u = new Float32Array(N * N);
let v = new Float32Array(N * N);
let u2 = new Float32Array(N * N); // 次ステップ用（ダブルバッファ）
let v2 = new Float32Array(N * N);

const params = {
  F: 0.029, k: 0.057, Du: 1.0, Dv: 0.5, dt: 1.0, steps: 10, // 初期表示は「迷路・しま」
  // 拡散の方向性 ε（正：横方向に拡散しやすい、負：縦方向）。U と V で別々に持つ
  anisoU: 0, anisoV: 0,
  spotCount: 15, spotSize: 16, noise: 0.05, brush: 6,
};
let running = true;
let frameCount = 0;

// ---- 描画まわり ----
const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const image = ctx.createImageData(N, N);
let lut = makeColorMap('ocean'); // v の値 → 色 の対応表（256段階）

// グラデーションの色の点から 256 段階の対応表を作る
function makeColorMap(name) {
  const maps = {
    ocean: [[0, [5, 10, 30]], [0.3, [20, 80, 160]], [0.6, [80, 200, 220]], [1, [240, 255, 255]]],
    fire:  [[0, [0, 0, 0]], [0.35, [150, 20, 10]], [0.7, [250, 160, 20]], [1, [255, 255, 220]]],
    gray:  [[0, [0, 0, 0]], [1, [255, 255, 255]]],
    zebra: [[0, [245, 240, 225]], [1, [10, 10, 10]]],
  };
  const stops = maps[name];
  const table = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let j = 0;
    while (j < stops.length - 2 && t > stops[j + 1][0]) j++;
    const [t0, c0] = stops[j];
    const [t1, c1] = stops[j + 1];
    const s = (t - t0) / (t1 - t0);
    for (let c = 0; c < 3; c++) table[i * 3 + c] = c0[c] + (c1[c] - c0[c]) * s;
  }
  return table;
}

function draw() {
  const data = image.data;
  for (let i = 0; i < N * N; i++) {
    // v はおおむね 0〜0.4 の範囲なので、見やすいように引き伸ばす
    let t = v[i] * 2.5;
    if (t > 1) t = 1; else if (t < 0) t = 0;
    const c = (t * 255) | 0;
    data[i * 4]     = lut[c * 3];
    data[i * 4 + 1] = lut[c * 3 + 1];
    data[i * 4 + 2] = lut[c * 3 + 2];
    data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}

// ---- シミュレーション ----
// ラプラシアンは 3x3 の重み付き（左右 0.2(1+ε)、上下 0.2(1−ε)、斜め 0.05、中心 −1）。
// ε = 0 なら方向の区別なし。ε は U と V で別々に設定できる。
// U と V に同じ ε をかけると模様が引き伸ばされるだけだが、片方だけにかけると縞の向きがそろう。
// 左右と上下の重みの合計は ε によらず 0.8 なので、
// |ε| ≤ 0.5 の範囲では安定条件（D × dt ≤ 1.25）は変わらない。
function step() {
  const { F, k, Du, Dv, dt, anisoU, anisoV } = params;
  const ux = 0.2 * (1 + anisoU), uy = 0.2 * (1 - anisoU); // U の左右・上下の重み
  const vx = 0.2 * (1 + anisoV), vy = 0.2 * (1 - anisoV); // V の左右・上下の重み
  for (let y = 0; y < N; y++) {
    const ym = ((y - 1 + N) % N) * N;
    const y0 = y * N;
    const yp = ((y + 1) % N) * N;
    for (let x = 0; x < N; x++) {
      const xm = (x - 1 + N) % N;
      const xp = (x + 1) % N;
      const i = y0 + x;

      const uc = u[i];
      const vc = v[i];

      const lapU =
        ux * (u[y0 + xm] + u[y0 + xp]) + uy * (u[ym + x] + u[yp + x]) +
        0.05 * (u[ym + xm] + u[ym + xp] + u[yp + xm] + u[yp + xp]) - uc;
      const lapV =
        vx * (v[y0 + xm] + v[y0 + xp]) + vy * (v[ym + x] + v[yp + x]) +
        0.05 * (v[ym + xm] + v[ym + xp] + v[yp + xm] + v[yp + xp]) - vc;

      const uvv = uc * vc * vc;
      u2[i] = uc + dt * (Du * lapU - uvv + F * (1 - uc));
      v2[i] = vc + dt * (Dv * lapV + uvv - (F + k) * vc);
    }
  }
  // バッファを入れ替える
  [u, u2] = [u2, u];
  [v, v2] = [v2, v];
}

// ---- 初期値 ----
// 種として置く値。v が小さすぎると、ミミズや泡のように F が大きい設定では
// 反応が起きる前に v が取り除かれて消えてしまうので、0.5 にしている。
const SEED_U = 0.5;
const SEED_V = 0.5;

// 指定した四角の範囲に種を置く（周期境界でまたがってもよい）
function putSquare(cx, cy, size) {
  const h = Math.floor(size / 2);
  for (let dy = -h; dy < size - h; dy++) {
    for (let dx = -h; dx < size - h; dx++) {
      const x = (cx + dx + N) % N;
      const y = (cy + dy + N) % N;
      u[y * N + x] = SEED_U;
      v[y * N + x] = SEED_V;
    }
  }
}

function initialize() {
  // まず一様な状態 u=1, v=0 にする
  u.fill(1);
  v.fill(0);

  const type = document.getElementById('initType').value;
  const { spotCount, spotSize } = params;

  if (type === 'center') {
    putSquare(N / 2, N / 2, spotSize);
  } else if (type === 'spots') {
    for (let s = 0; s < spotCount; s++) {
      putSquare((Math.random() * N) | 0, (Math.random() * N) | 0, spotSize);
    }
  } else if (type === 'noise') {
    // セルごとにばらばらな乱数を入れると、拡散ですぐ平らにならされて
    // 多くの設定で模様が消えてしまう。そこで、ある程度の大きさのブロック単位で
    // 種を置く「まだら」なノイズにしている（ブロックの大きさ = 四角の大きさ / 2）。
    const B = Math.max(4, Math.round(spotSize / 2));
    for (let by = 0; by < N; by += B) {
      for (let bx = 0; bx < N; bx += B) {
        if (Math.random() < 0.15) putSquare(bx + B / 2, by + B / 2, B);
      }
    }
  } else if (type === 'line') {
    for (let x = 0; x < N; x++) {
      for (let dy = 0; dy < Math.max(4, spotSize / 2); dy++) {
        const i = ((N / 2 + dy) | 0) * N + x;
        u[i] = SEED_U;
        v[i] = SEED_V;
      }
    }
  }
  // 'empty' は何もしない

  // 対称性を崩すための小さなノイズ（ノイズがないと形がきれいに対称のまま育つ）
  if (params.noise > 0) {
    for (let i = 0; i < N * N; i++) {
      v[i] += (Math.random() - 0.5) * params.noise * 0.1;
      if (v[i] < 0) v[i] = 0;
    }
  }

  frameCount = 0;
  draw();
}

// ---- UI ----
const presetSelect = document.getElementById('preset');
for (const name of Object.keys(PRESETS)) {
  presetSelect.add(new Option(name, name));
}
presetSelect.value = '迷路・しま'; // params の初期値と合わせる
presetSelect.addEventListener('change', () => {
  const p = PRESETS[presetSelect.value];
  // プリセットは標準の拡散係数・dt を前提にしているので一緒に戻す
  Object.assign(params, p, { Du: 1.0, Dv: 0.5, dt: 1.0 });
  syncSliders();
});

// スライダーと params をつなぐ
const sliderIds = ['F', 'k', 'Du', 'Dv', 'dt', 'anisoU', 'anisoV', 'steps', 'spotCount', 'spotSize', 'noise', 'brush'];
function formatValue(id, val) {
  if (id === 'F' || id === 'k') return val.toFixed(4);
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(2);
}
function syncSliders() {
  for (const id of sliderIds) {
    const input = document.getElementById(id);
    input.value = params[id];
    input.nextElementSibling.textContent = formatValue(id, params[id]);
  }
}
for (const id of sliderIds) {
  const input = document.getElementById(id);
  input.addEventListener('input', () => {
    params[id] = parseFloat(input.value);
    input.nextElementSibling.textContent = formatValue(id, params[id]);
  });
}

// 初期値まわりの設定を変えたらすぐ作り直す
for (const id of ['initType', 'spotCount', 'spotSize', 'noise']) {
  document.getElementById(id).addEventListener('change', initialize);
}

document.getElementById('colorMap').addEventListener('change', (e) => {
  lut = makeColorMap(e.target.value);
  draw();
});

const btnRun = document.getElementById('btnRun');
btnRun.addEventListener('click', () => {
  running = !running;
  btnRun.textContent = running ? '停止' : '再生';
});
document.getElementById('btnStep').addEventListener('click', () => {
  for (let s = 0; s < params.steps; s++) step();
  frameCount++;
  draw();
});
document.getElementById('btnReset').addEventListener('click', initialize);

// ---- マウス（ペン・タッチ）で V を書き込む ----
let painting = false;
function paint(e) {
  const rect = canvas.getBoundingClientRect();
  const cx = Math.floor(((e.clientX - rect.left) / rect.width) * N);
  const cy = Math.floor(((e.clientY - rect.top) / rect.height) * N);
  const r = params.brush;
  const erase = e.shiftKey;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = (cx + dx + N) % N;
      const y = (cy + dy + N) % N;
      const i = y * N + x;
      if (erase) { u[i] = 1; v[i] = 0; }
      else { u[i] = SEED_U; v[i] = SEED_V; }
    }
  }
  if (!running) draw();
}
canvas.addEventListener('pointerdown', (e) => {
  painting = true;
  canvas.setPointerCapture(e.pointerId);
  paint(e);
});
canvas.addEventListener('pointermove', (e) => { if (painting) paint(e); });
canvas.addEventListener('pointerup', () => { painting = false; });

// ---- メインループ ----
const statusEl = document.getElementById('status');
function loop() {
  if (running) {
    for (let s = 0; s < params.steps; s++) step();
    frameCount++;
    draw();
  }
  statusEl.textContent =
    `フレーム ${frameCount}（${frameCount * params.steps} ステップ前後）  F=${params.F.toFixed(4)} k=${params.k.toFixed(4)}`;
  requestAnimationFrame(loop);
}

// ---- 開始 ----
syncSliders();
initialize();
loop();
