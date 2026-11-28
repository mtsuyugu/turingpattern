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
// プリセットが前提にしている、F・k 以外のモデルのパラメータの値
const STANDARD = {
  Du: 1.0, Dv: 0.5, dt: 1.0,
  // 拡散の方向性 ε（正：横方向に拡散しやすい、負：縦方向）。U と V で別々に持つ。0 は方向の区別なし
  anisoU: 0, anisoV: 0,
};

// ---- 設定値 ----
// モデルのパラメータ（sim.step に渡す）
const model = { ...PRESETS[DEFAULT_PRESET], ...STANDARD };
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
  // プリセットは標準の拡散係数・dt・方向性なしを前提にしているので一緒に戻す
  Object.assign(model, PRESETS[presetSelect.value], STANDARD);
  syncSliders();
  writeHash();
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
    writeHash();
  });
}

// 初期値まわりの設定を変えたらすぐ作り直す
for (const id of ['initType', 'spotCount', 'spotSize', 'noise']) {
  document.getElementById(id).addEventListener('change', reset);
}
document.getElementById('initType').addEventListener('change', writeHash);

// ---- URL のハッシュ（#F=0.029&k=0.057&...）に設定を載せる ----
// ハッシュはページを読み込み直さずに書き換えられ、file:// で開いたときも使える。
// 書き出す選択肢（select）の id。スライダーは sliderTargets のものをすべて書き出す
const hashSelects = ['initType', 'colorMap'];

// 今の設定をハッシュに書く。replaceState なので履歴は増えず、hashchange も起きない
function writeHash() {
  const params = new URLSearchParams();
  for (const [id, target] of Object.entries(sliderTargets)) {
    params.set(id, formatValue(id, target[id]));
  }
  for (const id of hashSelects) {
    params.set(id, document.getElementById(id).value);
  }
  history.replaceState(null, '', '#' + params.toString());
}

// ハッシュから設定を読む。書かれていない項目は今の値のまま
function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const [id, target] of Object.entries(sliderTargets)) {
    if (!params.has(id)) continue;
    const val = parseFloat(params.get(id));
    if (!Number.isFinite(val)) continue;
    // 一度スライダーに入れて読み戻すと、範囲外の値や刻みに合わない値が丸められる
    const input = document.getElementById(id);
    input.value = val;
    target[id] = parseFloat(input.value);
  }
  for (const id of hashSelects) {
    if (!params.has(id)) continue;
    const select = document.getElementById(id);
    const val = params.get(id);
    // 存在しない選択肢の名前は無視する
    if ([...select.options].some((o) => o.value === val)) select.value = val;
  }
  renderer.setColorMap(document.getElementById('colorMap').value);
  // F・k がどれかのプリセットと一致すれば、プリセットの表示もそれに合わせる
  for (const [name, p] of Object.entries(PRESETS)) {
    if (p.F === model.F && p.k === model.k) presetSelect.value = name;
  }
  syncSliders();
}

// 「設定の URL をコピー」ボタン：今の設定が入った URL をクリップボードに入れる
const btnCopy = document.getElementById('btnCopy');
btnCopy.addEventListener('click', async () => {
  writeHash(); // 念のため最新の設定を URL に反映してから読む
  let message;
  try {
    await navigator.clipboard.writeText(location.href);
    message = 'コピーしました';
  } catch {
    // クリップボードが使えない環境（権限がない等）では、URL を表示して手でコピーしてもらう
    prompt('この URL をコピーしてください', location.href);
    return;
  }
  // 少しのあいだボタンの文字で結果を知らせる
  btnCopy.textContent = message;
  setTimeout(() => { btnCopy.textContent = '設定の URL をコピー'; }, 1500);
});

// アドレスバーでハッシュを書き換えたときは、その設定で最初から育て直す
window.addEventListener('hashchange', () => {
  readHash();
  reset();
});

// ---- 表示・ボタン ----
document.getElementById('colorMap').addEventListener('change', (e) => {
  renderer.setColorMap(e.target.value);
  writeHash();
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
readHash();
writeHash(); // 足りない項目を埋め、表記をそろえる
reset();
loop();
