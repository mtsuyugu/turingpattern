// 画面の操作部分：スライダー・ボタン・マウスと、計算（sim.js）・描画（render.js）をつなぐ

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
const DEFAULT_PRESET = '迷路・しま'; // 開いたときに選ばれているプリセット
const STANDARD = { Du: 1.0, Dv: 0.5, dt: 1.0 }; // プリセットが前提にしている値

// ---- 設定値 ----
// モデルのパラメータ（sim.step に渡す）
const model = {
  ...PRESETS[DEFAULT_PRESET], ...STANDARD,
  // 拡散の方向性 ε（正：横方向に拡散しやすい、負：縦方向）。U と V で別々に持つ
  anisoU: 0, anisoV: 0,
};
// 初期値の作り方（sim.seed に渡す。種類 type は画面の選択から読む）
const seedOptions = { spotCount: 15, spotSize: 16, noise: 0.05 };
// 画面の操作に関する設定
const ui = { steps: 10, brush: 6 }; // steps: 1フレームあたりのステップ数、brush: ブラシ半径

// ---- 計算と描画 ----
const sim = GrayScott.createSimulation(N);
const canvas = document.getElementById('view');
const renderer = GrayScottRenderer.createRenderer(canvas, N);

let running = true;
let frameCount = 0;

function render() {
  renderer.draw(sim.v);
}

// 1フレーム分（ui.steps 回）計算を進める
function advanceFrame() {
  for (let s = 0; s < ui.steps; s++) sim.step(model);
  frameCount++;
}

function reset() {
  const type = document.getElementById('initType').value;
  sim.seed({ type, ...seedOptions });
  frameCount = 0;
  render();
}

// ---- プリセット ----
const presetSelect = document.getElementById('preset');
for (const name of Object.keys(PRESETS)) {
  presetSelect.add(new Option(name, name));
}
presetSelect.value = DEFAULT_PRESET;
presetSelect.addEventListener('change', () => {
  // プリセットは標準の拡散係数・dt を前提にしているので一緒に戻す
  Object.assign(model, PRESETS[presetSelect.value], STANDARD);
  syncSliders();
  // 前の模様を引き継がず、新しい条件で最初から育てる
  reset();
});

// ---- スライダー ----
// スライダーの id と、その値を持つ設定オブジェクトの対応
const sliderTargets = {
  F: model, k: model, Du: model, Dv: model, dt: model, anisoU: model, anisoV: model,
  steps: ui,
  spotCount: seedOptions, spotSize: seedOptions, noise: seedOptions,
  brush: ui,
};
function formatValue(id, val) {
  if (id === 'F' || id === 'k') return val.toFixed(4);
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(2);
}
function syncSliders() {
  for (const [id, target] of Object.entries(sliderTargets)) {
    const input = document.getElementById(id);
    input.value = target[id];
    input.nextElementSibling.textContent = formatValue(id, target[id]);
  }
}
for (const [id, target] of Object.entries(sliderTargets)) {
  const input = document.getElementById(id);
  input.addEventListener('input', () => {
    target[id] = parseFloat(input.value);
    input.nextElementSibling.textContent = formatValue(id, target[id]);
  });
}

// 初期値まわりの設定を変えたらすぐ作り直す
for (const id of ['initType', 'spotCount', 'spotSize', 'noise']) {
  document.getElementById(id).addEventListener('change', reset);
}

// ---- 表示・ボタン ----
document.getElementById('colorMap').addEventListener('change', (e) => {
  renderer.setColorMap(e.target.value);
  render();
});

const btnRun = document.getElementById('btnRun');
btnRun.addEventListener('click', () => {
  running = !running;
  btnRun.textContent = running ? '停止' : '再生';
});
document.getElementById('btnStep').addEventListener('click', () => {
  advanceFrame();
  render();
});
document.getElementById('btnReset').addEventListener('click', reset);

// ---- マウス（ペン・タッチ）で種を置く ----
let painting = false;
function paint(e) {
  // 画面上の座標をセルの番号に変換する（キャンバスは拡大表示されている）
  const rect = canvas.getBoundingClientRect();
  const cx = Math.floor(((e.clientX - rect.left) / rect.width) * N);
  const cy = Math.floor(((e.clientY - rect.top) / rect.height) * N);
  sim.paintCircle(cx, cy, ui.brush, e.shiftKey);
  if (!running) render();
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
    advanceFrame();
    render();
  }
  statusEl.textContent =
    `フレーム ${frameCount}（${frameCount * ui.steps} ステップ前後）  F=${model.F.toFixed(4)} k=${model.k.toFixed(4)}`;
  requestAnimationFrame(loop);
}

// ---- 開始 ----
syncSliders();
reset();
loop();
