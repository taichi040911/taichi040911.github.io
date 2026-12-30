/* clay.js — 粘土。やわらかくつないだ玉から、なめらかな形を作る道具と、絵の具（トゥーンの塗り、ふちどり） */
(function (root) {
  'use strict';
  const T = root.THREE, B = root.KBody, { smin, ell, cap, clamp, lerp, sstep } = B;

  /* ---- 形：f(x,y,z)<0 が中身。細かさ cell で面を張る（サーフェスネット） ---- */
  function sculpt(f, lo, hi, cell, o) {
    o = o || {};
    const nx = Math.ceil((hi[0] - lo[0]) / cell) + 1, ny = Math.ceil((hi[1] - lo[1]) / cell) + 1, nz = Math.ceil((hi[2] - lo[2]) / cell) + 1, S = 4;
    const v = new Float32Array(nx * ny * nz), id = (i, j, k) => (i * ny + j) * nz + k, far = cell * S * 1.9;
    for (let a = 0; a < nx; a += S) for (let b = 0; b < ny; b += S) for (let c = 0; c < nz; c += S) { // 遠い所は、まとめてとばす
      const d = f(lo[0] + (a + S / 2) * cell, lo[1] + (b + S / 2) * cell, lo[2] + (c + S / 2) * cell), skip = Math.abs(d) > far;
      for (let i = a; i < Math.min(nx, a + S); i++) for (let j = b; j < Math.min(ny, b + S); j++) for (let k = c; k < Math.min(nz, c + S); k++) v[id(i, j, k)] = skip ? d : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
    }
    const vi = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], e = cell * .35;
    const c8 = new Float32Array(8), grad = (x, y, z) => { const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(g[0], g[1], g[2]) || 1; return [g[0] / l, g[1] / l, g[2] / l, l / (2 * e)]; };
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) for (let k = 0; k < nz - 1; k++) {
      let m = 0; for (let q = 0; q < 8; q++) { c8[q] = v[id(i + (q >> 2 & 1), j + (q >> 1 & 1), k + (q & 1))]; if (c8[q] < 0) m |= 1 << q; }
      if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [a, b] of E) { const A = c8[a], Bq = c8[b]; if ((A < 0) === (Bq < 0)) continue; const t = A / (A - Bq); sx += lerp(a >> 2 & 1, b >> 2 & 1, t); sy += lerp(a >> 1 & 1, b >> 1 & 1, t); sz += lerp(a & 1, b & 1, t); n++; }
      vi[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / n) * cell, lo[1] + (j + sy / n) * cell, lo[2] + (k + sz / n) * cell);
    }
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
    for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) {
      const s = v[id(i, j, k)] < 0;
      if (s !== v[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], !s);
      if (s !== v[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], !s);
      if (s !== v[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], !s);
    }
    const nV = P.length / 3, NR = new Float32Array(P.length), C = o.color ? new Float32Array(P.length) : null, U = o.uv ? new Float32Array(nV * 2) : null;
    for (let q = 0; q < nV; q++) {
      let x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2];
      for (let r = 0; r < 2; r++) { const g = grad(x, y, z), d = f(x, y, z) / Math.max(.5, g[3]), m = clamp(d, -cell * .5, cell * .5); x -= g[0] * m; y -= g[1] * m; z -= g[2] * m; }
      const g = grad(x, y, z); P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z; NR[q * 3] = g[0]; NR[q * 3 + 1] = g[1]; NR[q * 3 + 2] = g[2];
      if (C) { const c = o.color(x, y, z, g); C[q * 3] = c.r; C[q * 3 + 1] = c.g; C[q * 3 + 2] = c.b; }
      if (U) { const u = o.uv(x, y, z); U[q * 2] = u[0]; U[q * 2 + 1] = u[1]; }
    }
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); G.setAttribute('normal', new T.BufferAttribute(NR, 3));
    if (C) G.setAttribute('color', new T.BufferAttribute(C, 3)); if (U) G.setAttribute('uv', new T.BufferAttribute(U, 2)); G.setIndex(I); return G;
  }
  /* 玉の集まりを f にする。list = [ ['e',cx,cy,cz,rx,ry,rz,k] | ['c',ax,ay,az,bx,by,bz,ra,rb,k] ]。k が負なら、けずる */
  function blobs(list) {
    return (x, y, z) => { let d = 1e9; for (const b of list) { const k = b[b.length - 1], q = b[0] === 'e' ? ell(x, y, z, [b[1], b[2], b[3], b[4], b[5], b[6]]) : cap(x, y, z, [b[1], b[2], b[3]], [b[4], b[5], b[6]], b[7], b[8]); d = d > 1e8 ? q : k < 0 ? -smin(-d, q, -k) : k === 0 ? Math.min(d, q) : smin(d, q, k); } return d; };
  }
  const Q = { cell: 1 }; // 1より大きいと、面が少なくなる（スマホ用）
  function clay(list, cell, o) { // 玉の集まりから、大きさを自動で決めて形にする
    cell *= Q.cell;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], add = (x, y, z, r) => { const p = [x, y, z], q = Array.isArray(r) ? r : [r, r, r]; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - q[i]); hi[i] = Math.max(hi[i], p[i] + q[i]); } };
    for (const b of list) { if (b[b.length - 1] < 0) continue; if (b[0] === 'e') add(b[1], b[2], b[3], [b[4], b[5], b[6]]); else { add(b[1], b[2], b[3], b[7]); add(b[4], b[5], b[6], b[8]); } }
    const m = cell * 3; return sculpt(blobs(list), lo.map(v => v - m), hi.map(v => v + m), cell, o);
  }

  /* ---- 絵の具 ---- */
  const ramp = (() => { // やわらかい陰のアニメ調：影、まん中、光の3段。境目は少しだけぼかす
    const n = 128, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const t = i / (n - 1); const v = lerp(lerp(.50, .78, sstep(.40, .50, t)), 1, sstep(.70, .80, t)); for (let c = 0; c < 3; c++) d[i * 4 + c] = v * 255; d[i * 4 + 3] = 255; }
    const x = new T.DataTexture(d, n, 1); x.minFilter = x.magFilter = T.LinearFilter; x.needsUpdate = true; return x;
  })();
  const RIM = { value: new T.Color('#9FC4FF') }, RIMK = { value: .55 };
  const rimCode = s => s.replace('#include <opaque_fragment>', `
      float rimV = 1.0 - saturate(dot(normalize(vViewPosition), normal)); rimV = smoothstep(.60, .86, rimV) * smoothstep(-.35, .55, (viewMatrix * vec4(0.,1.,0.,0.)).xyz.y * normal.y + .25);
      outgoingLight += rimC * rimK * rimV * (.35 + .65 * diffuseColor.rgb);
      #include <opaque_fragment>`).replace('#include <common>', '#include <common>\nuniform vec3 rimC; uniform float rimK;');
  function paint(col, o) { // トゥーンの塗り
    o = o || {}; const m = new T.MeshToonMaterial(Object.assign({ color: col, gradientMap: ramp }, o.mat || {}));
    m.onBeforeCompile = s => { s.uniforms.rimC = RIM; s.uniforms.rimK = o.rim == null ? RIMK : { value: o.rim }; s.fragmentShader = rimCode(s.fragmentShader); if (o.hook) o.hook(s, m); };
    m.customProgramCacheKey = () => 'toon' + (o.key || '') + (o.mat ? Object.keys(o.mat).join() : ''); return m;
  }
  const INK = '#131a30';
  function inkMat(w, o) { // ふちどり。法線の向きへ少しふくらませた、裏がえしの形
    o = o || {}; const m = new T.MeshBasicMaterial({ color: o.color || INK, side: T.BackSide, fog: true });
    m.onBeforeCompile = s => { s.uniforms.inkW = { value: w }; if (o.hook) o.hook(s, m); s.vertexShader = 'uniform float inkW;\n' + s.vertexShader.replace('#include <project_vertex>', `
      vec3 inkN = normalize(normalMatrix * ${o.normal || 'normal'});
      vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition; inkN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
      #endif
      mvPosition = modelViewMatrix * mvPosition; mvPosition.xyz += inkN * inkW * clamp(-mvPosition.z * .045, .35, 3.2); gl_Position = projectionMatrix * mvPosition;`); };
    m.customProgramCacheKey = () => 'ink' + (o.key || ''); return m;
  }
  const inks = {}; const ink = w => inks[w] || (inks[w] = inkMat(w));
  function thing(geo, mat, w) { // 形＋塗り＋ふちどり
    const g = new T.Group(), m = new T.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); g.main = m;
    if (w) { const k = new T.Mesh(geo, ink(w)); g.add(k); g.ink = k; } return g;
  }
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  const tex = (w, h, draw) => { const t = new T.CanvasTexture(canvas(w, h, draw)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

  root.KClay = { Q, sculpt, blobs, clay, paint, inkMat, ink, thing, canvas, tex, ramp, RIM, RIMK, INK };
})(window);
