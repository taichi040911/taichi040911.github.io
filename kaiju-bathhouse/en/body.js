/* body.js — イワオの体の形。画面を知らない計算だけ（node でも動く）
   体は「やわらかくつないだ玉」の集まり。そこから、歩くための地図（x＝前後、th＝背骨からの角度）を作る。
   1の長さ＝1メートル。x の大きい方が頭、z の大きい方が手前。 */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---- 形の道具 ---- */
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  function ell(x, y, z, c) { // c = [cx,cy,cz, rx,ry,rz]
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const ax = px / c[3], ay = py / c[4], az = pz / c[5];
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    if (k0 < 1e-6) return -Math.min(c[3], c[4], c[5]);
    const bx = ax / c[3], by = ay / c[4], bz = az / c[5];
    return k0 * (k0 - 1) / Math.sqrt(bx * bx + by * by + bz * bz);
  }
  function cap(x, y, z, a, b, ra, rb) { // 両はしの太さがちがう棒
    const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const h = clamp((px * bax + py * bay + pz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
    const dx = px - bax * h, dy = py - bay * h, dz = pz - baz * h;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - lerp(ra, rb, h);
  }

  /* ---- イワオ：なだらかな山が1つ。頂上は真ん中より少し前。足は短い柱、しっぽは平たく長い ---- */
  const BODY = [ // [中心, 半径, つなぎのやわらかさ]
    [[-2.0, 8.4, 0, 15.0, 6.2, 10.6], 0],
    [[1.6, 11.6, 0, 8.8, 8.4, 7.8], 6.0],
    [[-10.5, 7.4, 0, 7.4, 4.9, 8.4], 4.0],
    [[7.2, 8.0, 0, 7.0, 5.6, 8.4], 4.0],
    [[12.2, 8.6, 0, 4.2, 3.9, 4.8], 3.4]
  ];
  const TAIL = [[-15.5, 5.6, 3.3, 5.4], [-18.6, 4.5, 2.4, 4.7], [-21.4, 3.5, 1.8, 4.1], [-24.0, 2.6, 1.3, 3.4], [-26.0, 2.1, 0.9, 2.3]]; // x, 高さ, 半径（上下）, 半径（左右）
  const HEAD = [
    [[16.4, 9.4, 0, 3.7, 3.5, 4.1], 2.2],
    [[19.9, 8.4, 0, 3.0, 2.1, 3.9], 2.4]
  ];
  function bump(x, y, z) { // 岩らしい、ゆるいでこぼこ
    return 0.26 * Math.sin(x * 0.62 + 1.3) * Math.sin(y * 0.71 + z * 0.33) + 0.17 * Math.sin(x * 1.31 + z * 1.13) * Math.sin(y * 1.27 - 0.6) + 0.08 * Math.sin(x * 2.6 - z * 2.1 + 0.7) * Math.sin(y * 2.3 + z * 1.4);
  }
  function trunkSdf(x, y, z) {
    let d = ell(x, y, z, BODY[0][0]);
    for (let i = 1; i < BODY.length; i++) d = smin(d, ell(x, y, z, BODY[i][0]), BODY[i][1]);
    if (x < -10) for (const t of TAIL) d = smin(d, ell(x, y, z, [t[0], t[1], 0, 3.6, t[2], t[3]]), 2.4);
    return d;
  }
  function bodySdf(x, y, z) { // 頭をふくむ全身
    let d = trunkSdf(x, y, z);
    if (x > 8) for (const h of HEAD) d = smin(d, ell(x, y, z, h[0]), h[1]);
    const fade = 1 - sstep(12, 15, x);
    return d + bump(x, y, z) * (0.25 + 0.75 * fade);
  }

  /* ---- 歩くための地図 ---- */
  const X0 = -25, X1 = 19, TH = 100 * Math.PI / 180, MX = 177, MT = 81;
  const AX = [[-26, 2.1], [-24, 2.6], [-21.4, 3.5], [-18.6, 4.5], [-15, 5.7], [-9, 7.0], [0, 7.8], [8, 7.8], [12, 8.4], [16, 9.0], [19, 8.4], [22, 8.2]];
  function axisY(x) { for (let i = 1; i < AX.length; i++) if (x <= AX[i][0]) { const a = AX[i - 1], b = AX[i]; return lerp(a[1], b[1], sstep(0, 1, clamp((x - a[0]) / (b[0] - a[0]), 0, 1)) * .5 + .5 * clamp((x - a[0]) / (b[0] - a[0]), 0, 1)); } return AX[AX.length - 1][1]; }
  let R = null;
  function build() {
    if (R) return; R = new Float32Array(MX * MT);
    for (let i = 0; i < MX; i++) {
      const x = X0 + (X1 - X0) * i / (MX - 1), ay = axisY(x);
      for (let j = 0; j < MT; j++) {
        const th = -TH + 2 * TH * j / (MT - 1), c = Math.cos(th), s = Math.sin(th);
        let r = 0.2; for (let k = 0; k < 60; k++) { const d = bodySdf(x, ay + r * c, r * s); r -= d * 0.8; if (Math.abs(d) < 0.004) break; }
        R[i * MT + j] = r;
      }
    }
  }
  function radius(x, th) {
    const u = clamp((x - X0) / (X1 - X0) * (MX - 1), 0, MX - 1.001), v = clamp((th + TH) / (2 * TH) * (MT - 1), 0, MT - 1.001);
    const i = u | 0, j = v | 0, fu = u - i, fv = v - j, o = i * MT + j;
    return lerp(lerp(R[o], R[o + 1], fv), lerp(R[o + MT], R[o + MT + 1], fv), fu);
  }
  function pos(x, th, h, out) { // 体の上の点。h＝表面からの高さ（法線の向き）
    const r = radius(x, th), ay = axisY(x); out = out || [0, 0, 0];
    out[0] = x; out[1] = ay + r * Math.cos(th); out[2] = r * Math.sin(th);
    if (h) { const n = normal(x, th); out[0] += n[0] * h; out[1] += n[1] * h; out[2] += n[2] * h; }
    return out;
  }
  const E = 0.35, ET = 0.05;
  function frame(x, th) { // 接線2本と法線
    const a = pos(x + E, th), b = pos(x - E, th), c = pos(x, th + ET), d = pos(x, th - ET);
    const tx = [(a[0] - b[0]) / (2 * E), (a[1] - b[1]) / (2 * E), (a[2] - b[2]) / (2 * E)];
    const tt = [(c[0] - d[0]) / (2 * ET), (c[1] - d[1]) / (2 * ET), (c[2] - d[2]) / (2 * ET)];
    let n = [tt[1] * tx[2] - tt[2] * tx[1], tt[2] * tx[0] - tt[0] * tx[2], tt[0] * tx[1] - tt[1] * tx[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
    if (n[1] * Math.cos(th) + n[2] * Math.sin(th) < 0) n = [-n[0], -n[1], -n[2]];
    return { tx, tt, n, area: l };
  }
  function normal(x, th) { return frame(x, th).n; }
  function toMap(x, y, z) { // 空間の点 → 地図
    const ay = axisY(clamp(x, X0, X1)); return [x, Math.atan2(z, y - ay)];
  }
  function dist(x1, t1, x2, t2) { const a = pos(x1, t1), b = pos(x2, t2); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }

  /* ---- 部位（第4集の体の地図）。背中の上で歩ける11か所 ---- */
  const D = Math.PI / 180;
  const ZONES = [
    { id: 'head', ja: 'head', c: [16.2, 0] },
    { id: 'neck', ja: 'neck', c: [10.6, 0] },
    { id: 'shoulder_near', ja: 'near shoulder', c: [6, 58 * D] },
    { id: 'shoulder_far', ja: 'far shoulder', c: [6, -58 * D] },
    { id: 'back_upper', ja: 'upper back', c: [3.2, 0] },
    { id: 'back_mid', ja: 'middle of the back', c: [-3.8, 0] },
    { id: 'back_lower', ja: 'lower back', c: [-11, 0] },
    { id: 'flank_near', ja: 'near side', c: [-4, 60 * D] },
    { id: 'flank_far', ja: 'far side', c: [-4, -60 * D] },
    { id: 'hindleg', ja: 'hips', c: [-13, 60 * D] },
    { id: 'tail', ja: 'tail', c: [-20, 0] }
  ];
  function zoneAt(x, th) {
    const a = Math.abs(th) / D;
    if (x > 13.2) return 0;
    if (x < -16.2) return 10;
    const side = a > (x > 9 ? 44 : 36);
    if (x > 8.2 && !side) return 1;
    if (x > 1.2 && side) return th > 0 ? 2 : 3;
    if (side) return x < -9.4 ? 9 : (th > 0 ? 7 : 8);
    if (x > -0.4) return 4;
    if (x > -8) return 5;
    return 6;
  }

  root.KBody = { clamp, lerp, sstep, smin, ell, cap, bodySdf, trunkSdf, bump, build, radius, axisY, pos, frame, normal, toMap, dist, zoneAt, ZONES, X0, X1, TH, D, TAIL };
})(typeof globalThis !== 'undefined' ? globalThis : this);
