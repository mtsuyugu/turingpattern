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

  // 上下の位置で地の色が変わる色の付け方。
  //   ground：地の色を、画面の上端（0）から下端（1）までのグラデーションで決める
  //   ink：模様の色
  //   amount：濃度（0〜1）に対して、地に模様の色をどれだけ混ぜるか（0：地のまま、1：模様の色）
  const VERTICAL_MAPS = {
    // 鯖：上が背中側の濃い青緑、下が腹側の銀白。その上に黒い波模様を重ねる
    saba: {
      ground: [[0, [30, 95, 120]], [0.35, [60, 150, 160]], [0.65, [150, 190, 195]], [1, [235, 240, 242]]],
      ink: [5, 12, 20],
      amount: [[0, [0]], [0.2, [0.4]], [0.5, [0.8]], [1, [1]]],
    },
    // バンビ：上（背中側）の濃い茶色から下（腹側）の明るい茶色へゆっくり変わる地に、白い斑点を重ねる
    bambi: {
      ground: [[0, [95, 50, 25]], [0.5, [150, 85, 40]], [1, [200, 145, 90]]],
      ink: [250, 245, 235],
      amount: [[0, [0]], [0.2, [0.4]], [0.5, [0.85]], [1, [1]]],
    },
  };

  // グラデーション stops の位置 t（0〜1）での値（色なら RGB の配列）を、前後の点の直線補間で求める
  function interpolate(stops, t) {
    let j = 0;
    while (j < stops.length - 2 && t > stops[j + 1][0]) j++;
    const [t0, c0] = stops[j];
    const [t1, c1] = stops[j + 1];
    const s = (t - t0) / (t1 - t0);
    return c0.map((v, c) => v + (c1[c] - v) * s);
  }

  // 色の対応表を作る。濃度を 256 段階に分け、段階ごとの RGB を並べる。
  // 上下で色が変わる付け方では、行（rows 行）ごとに 256 段階の表を作って縦に並べる
  function makeColorMap(name, rows) {
    const vertical = VERTICAL_MAPS[name];
    const tableRows = vertical ? rows : 1;
    const table = new Uint8Array(tableRows * 256 * 3);
    for (let y = 0; y < tableRows; y++) {
      const ground = vertical && interpolate(vertical.ground, y / (rows - 1));
      for (let i = 0; i < 256; i++) {
        const t = i / 255;
        let color;
        if (vertical) {
          const [a] = interpolate(vertical.amount, t);
          color = ground.map((g, c) => g + (vertical.ink[c] - g) * a);
        } else {
          color = interpolate(COLOR_MAPS[name], t);
        }
        table.set(color, (y * 256 + i) * 3);
      }
    }
    return { table, vertical: Boolean(vertical) };
  }

  // 一辺 N セルの濃度の配列を、canvas（width = height = N）に描く描画器を作る
  function createRenderer(canvas, N) {
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(N, N);
    let lut = makeColorMap('ocean', N); // 濃度 → 色 の対応表

    function draw(values) {
      const data = image.data;
      const table = lut.table;
      // 行ごとの表があるときは、そのセルの行（i / N の整数部分）の表を使う
      const rowStride = lut.vertical ? 256 * 3 : 0;
      for (let i = 0; i < N * N; i++) {
        // v はおおむね 0〜0.4 の範囲なので、見やすいように引き伸ばす
        let t = values[i] * 2.5;
        if (t > 1) t = 1; else if (t < 0) t = 0;
        const c = ((i / N) | 0) * rowStride + ((t * 255) | 0) * 3;
        data[i * 4]     = table[c];
        data[i * 4 + 1] = table[c + 1];
        data[i * 4 + 2] = table[c + 2];
        data[i * 4 + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    }

    function setColorMap(name) {
      lut = makeColorMap(name, N);
    }

    return { draw, setColorMap };
  }

  root.GrayScottRenderer = { createRenderer };
})(globalThis);
