// Gray-Scott モデルの計算部分（DOM も Canvas も使わない）
//
//   ∂u/∂t = Du ∇²u − u v² + F (1 − u)
//   ∂v/∂t = Dv ∇²v + u v² − (F + k) v
//
// u: 基質 U（V の材料）の濃度、v: 活性因子 V の濃度。用語と考え方は explanation.html を参照。
// 格子は上下左右がつながった周期境界。
//
// ブラウザでは通常の <script> として読み込むと window.GrayScott に、
// Node では require('./sim.js') で同じものが得られる。

'use strict';

(function (root) {
  // 種として置く値。v が小さすぎると、ミミズや泡のように F が大きい設定では
  // 反応が起きる前に v が取り除かれて消えてしまうので、0.5 にしている。
  const SEED_U = 0.5;
  const SEED_V = 0.5;

  // 一辺 N セルの格子を持つシミュレーションを作る
  function createSimulation(N) {
    let u = new Float32Array(N * N);
    let v = new Float32Array(N * N);
    let u2 = new Float32Array(N * N); // 次ステップ用（ダブルバッファ）
    let v2 = new Float32Array(N * N);
    u.fill(1);

    // 1ステップ進める。p = { F, k, Du, Dv, dt, anisoU, anisoV }
    //
    // ラプラシアンは 3x3 の重み付き（左右 0.2(1+ε)、上下 0.2(1−ε)、斜め 0.05、中心 −1）。
    // ε = 0 なら方向の区別なし。ε は U と V で別々に設定できる。
    // U と V に同じ ε をかけると模様が引き伸ばされるだけだが、片方だけにかけると縞の向きがそろう。
    // 左右と上下の重みの合計は ε によらず 0.8 なので、
    // |ε| ≤ 0.5 の範囲では安定条件（D × dt ≤ 1.25）は変わらない。
    function step(p) {
      const { F, k, Du, Dv, dt, anisoU, anisoV } = p;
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

    // 初期状態を作る。
    // opts = { type, spotCount, spotSize, noise }
    //   type: 'center' | 'spots' | 'noise' | 'line' | 'empty'
    // random は 0 以上 1 未満を返す関数。結果を再現したいときは決まった乱数列を渡す。
    function seed(opts, random = Math.random) {
      const { type, spotCount, spotSize, noise } = opts;

      // まず一様な状態 u=1, v=0 にする
      u.fill(1);
      v.fill(0);

      if (type === 'center') {
        putSquare(N / 2, N / 2, spotSize);
      } else if (type === 'spots') {
        for (let s = 0; s < spotCount; s++) {
          putSquare((random() * N) | 0, (random() * N) | 0, spotSize);
        }
      } else if (type === 'noise') {
        // セルごとにばらばらな乱数を入れると、拡散ですぐ平らにならされて
        // 多くの設定で模様が消えてしまう。そこで、ある程度の大きさのブロック単位で
        // 種を置く「まだら」なノイズにしている（ブロックの大きさ = 四角の大きさ / 2）。
        const B = Math.max(4, Math.round(spotSize / 2));
        for (let by = 0; by < N; by += B) {
          for (let bx = 0; bx < N; bx += B) {
            if (random() < 0.15) putSquare(bx + B / 2, by + B / 2, B);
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
      if (noise > 0) {
        for (let i = 0; i < N * N; i++) {
          v[i] += (random() - 0.5) * noise * 0.1;
          if (v[i] < 0) v[i] = 0;
        }
      }
    }

    // セル (cx, cy) を中心とする半径 r の円の中に種を置く。erase なら何もない状態に戻す
    function paintCircle(cx, cy, r, erase) {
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
    }

    return {
      N,
      step,
      seed,
      paintCircle,
      // ステップごとに配列が入れ替わるので、毎回この getter から最新の配列を受け取る
      get u() { return u; },
      get v() { return v; },
    };
  }

  const api = { createSimulation, SEED_U, SEED_V };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.GrayScott = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
