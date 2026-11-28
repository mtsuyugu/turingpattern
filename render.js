// 濃度の配列を Canvas に描く部分（計算のことは知らない）
//
// 通常の <script> として読み込むと window.GrayScottRenderer に入る。

'use strict';

(function (root) {
  // 色の対応表の元になるグラデーション（0〜1 の位置と RGB の組）
  const COLOR_MAPS = {
    ocean: [[0, [5, 10, 30]], [0.3, [20, 80, 160]], [0.6, [80, 200, 220]], [1, [240, 255, 255]]],
    fire:  [[0, [0, 0, 0]], [0.35, [150, 20, 10]], [0.7, [250, 160, 20]], [1, [255, 255, 220]]],
    gray:  [[0, [0, 0, 0]], [1, [255, 255, 255]]],
    zebra: [[0, [245, 240, 225]], [1, [10, 10, 10]]],
  };

  // グラデーションの色の点から 256 段階の対応表を作る
  function makeColorMap(name) {
    const stops = COLOR_MAPS[name];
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

  // 一辺 N セルの濃度の配列を、canvas（width = height = N）に描く描画器を作る
  function createRenderer(canvas, N) {
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(N, N);
    let lut = makeColorMap('ocean'); // 濃度 → 色 の対応表（256段階）

    function draw(values) {
      const data = image.data;
      for (let i = 0; i < N * N; i++) {
        // v はおおむね 0〜0.4 の範囲なので、見やすいように引き伸ばす
        let t = values[i] * 2.5;
        if (t > 1) t = 1; else if (t < 0) t = 0;
        const c = (t * 255) | 0;
        data[i * 4]     = lut[c * 3];
        data[i * 4 + 1] = lut[c * 3 + 1];
        data[i * 4 + 2] = lut[c * 3 + 2];
        data[i * 4 + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    }

    function setColorMap(name) {
      lut = makeColorMap(name);
    }

    return { draw, setColorMap };
  }

  root.GrayScottRenderer = { createRenderer };
})(globalThis);
