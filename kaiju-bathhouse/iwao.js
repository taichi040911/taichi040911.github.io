/* iwao.js — 看板怪獣イワオの絵。山、1本松、頭の手ぬぐい。機嫌は、松・まぶた・しっぽに出る（第5集） */
(function (root) {
  'use strict';
  const T = root.THREE, B = root.KBody, C = root.KCore, K = root.KClay, { clamp, lerp, sstep } = B, V = (x, y, z) => new T.Vector3(x, y, z);

  const NOISE = `
    float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
    float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float fbm(vec3 p){ return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15; }
`;
  const HP = [12.4, 8.6, 0]; // 首のつけ根
  const DEFORM = `
    uniform mat3 uHead; uniform vec3 uTail; uniform float uBre; uniform vec4 uRip[4]; uniform float uT;
    vec3 bendP(vec3 p){
      float q = max(0., -13. - p.x); p.y += uTail.y * q * q * .02; p.z += uTail.x * q * q * .02;
      p.y *= 1. + uBre * smoothstep(-16., -4., p.x) * (1. - smoothstep(8., 14., p.x)); p.z *= 1. + uBre * .7;
      float w = smoothstep(11.2, 16.2, p.x); vec3 hp = vec3(${HP.map(v => v.toFixed(1)).join(',')}); return mix(p, hp + uHead * (p - hp), w); }
    vec3 bendN(vec3 n, vec3 p){ float w = smoothstep(11.2, 16.2, p.x); return normalize(mix(n, uHead * n, w)); }
`;

  function make(o) {
    o = o || {}; const cell = o.cell || .6, G = new T.Group(), roll = new T.Group(); G.add(roll); // roll：体ごと転がす
    const U = { uHead: { value: new T.Matrix3() }, uTail: { value: V(0, 0, 0) }, uBre: { value: 0 }, uRip: { value: [0, 1, 2, 3].map(() => new T.Vector4(0, 0, 0, 0)) }, uT: { value: 0 }, dirtMap: { value: null }, uGlow: { value: 0 }, uClean: { value: 0 }, uBlush: { value: 0 }, uFlash: { value: new T.Vector4(0, 0, 0, 0) } };

    /* 汚れの地図 → 絵の具。r 汚れ、g 泡、b ぬるぬる、a つや */
    const data = new Uint8Array(C.N * 4), map = new T.DataTexture(data, C.NA, C.NX); map.minFilter = map.magFilter = T.LinearFilter; U.dirtMap.value = map;
    const gloss = new Float32Array(C.N);

    const uv = (x, y, z) => { const m = B.toMap(x, y, z); return [(m[1] + C.GA) / (2 * C.GA), (x - C.GX0) / (C.GX1 - C.GX0)]; };
    const geo = K.sculpt(B.bodySdf, [-30, 0, -13.5], [25.5, 22.5, 13.5], cell, { uv });
    const bodyMat = K.paint('#ffffff', { key: 'iwao', hook: s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = 'varying vec2 vMuv; varying vec3 vObj; varying float vMab;\n' + DEFORM + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = bendN(vec3(normal), position);').replace('#include <begin_vertex>', `
        vMuv = uv; vMab = abs(uv.x - .5); vObj = position; vec3 transformed = bendP(position);
        for (int i = 0; i < 4; i++) { vec3 dv = position - uRip[i].xyz; float a = uRip[i].w; transformed += normal * a * exp(-dot(dv, dv) * .16) * sin(length(dv) * 2.4 - uT * 22.) * .22; }`);
      s.fragmentShader = 'varying vec2 vMuv; varying vec3 vObj; varying float vMab; uniform sampler2D dirtMap; uniform float uT, uGlow, uClean, uBlush; uniform vec4 uFlash;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `
        vec4 g = texture2D(dirtMap, clamp(vMuv, .012, .988)); vec3 q = vObj; float n1 = fbm(q * .55), n2 = fbm(q * 1.7 + 11.), drip = (fbm(vec3(q.x * .9, q.y * .16, q.z * .5) + 5.) - .42) * .34; float inG = smoothstep(-.02, .05, vMuv.x - drip * .8 - .03) * (1. - smoothstep(.95, 1.02, vMuv.x + drip * .8 + .03)) * (1. - smoothstep(.97, 1.03, vMuv.y + drip * .3)) * (1. - smoothstep(.62, .78, vMab));
        g.rgb *= inG; float st = fbm(vec3(q.x * .12, q.y * .9 + n1 * 1.6, q.z * .12));
        vec3 rock = mix(vec3(.36,.405,.50), vec3(.60,.64,.715), smoothstep(.30, .72, n1 * .5 + n2 * .35 + st * .25));
        rock = mix(rock, vec3(.76,.79,.85), smoothstep(.62, .70, n2) * .5); rock = mix(rock, rock * 1.22, uClean * .8); float crack = (1. - smoothstep(.0, .035, abs(vn(q * .8 + n1 * 2.) - .5))); rock *= 1. - crack * .22;
        float belly = (1. - smoothstep(3.0, 6.4, q.y)) * (1. - smoothstep(10., 14., q.x)); rock = mix(rock, vec3(.33,.365,.47), belly * .65);
        float hd = smoothstep(11.5, 15., q.x); rock = mix(rock, vec3(.565,.59,.665) * (.84 + .30 * n1), hd * .8);
        { vec3 bq = (vec3(q.xy, abs(q.z)) - vec3(18.6, 9.35, 4.3)) / vec3(1.25, .82, 1.4); float b2 = dot(bq, bq); rock = mix(rock, vec3(.95,.46,.40), (1. - smoothstep(.55, 1.0, b2)) * uBlush * .8); }
        /* 苔と泥 */
        vec3 mud = mix(vec3(.265,.185,.135), vec3(.47,.335,.225), smoothstep(.3, .7, n2)), moss = mix(vec3(.20,.335,.13), vec3(.45,.60,.205), smoothstep(.25, .72, n2 * .7 + n1 * .3));
        vec3 dirtC = mix(mud, moss, smoothstep(.43, .52, n1 + .06 * sin(q.x * .6)));
        float e = g.r * 1.30 - (1. - n2) * .42, m = smoothstep(.20, .27, e), lip = smoothstep(.10, .20, e) * (1. - m);
        vec3 col = mix(rock, dirtC, m); col = mix(col, vec3(.86,.83,.70), lip * .55);
        col = mix(col, dirtC * .62, smoothstep(.27, .33, e) * (1. - smoothstep(.33, .42, e)) * .55);
        /* ぬるぬる */
        float sl = smoothstep(.12, .4, g.b * (.7 + .6 * n2)); col = mix(col, vec3(.56,.80,.62), sl * .55); col += sl * smoothstep(.62, .66, vn(vec3(q.xz * 1.3, uT * .9))) * .35;
        /* 泡の膜 */
        float fo = smoothstep(.10, .42, g.g * (.55 + .9 * n2)); col = mix(col, vec3(.93,.965,1.), fo * .92);
        /* 汚れを光らせる */
        float pulse = .55 + .45 * sin(uT * 7. - q.x * .8); col = mix(col, vec3(.30,1.,.86), uGlow * m * (1. - fo) * (.30 + .42 * pulse)); col = mix(col, col * .45, uGlow * (1. - m) * .6);
        /* 仕上がりの光 */
        float fl = exp(-dot(q - uFlash.xyz, q - uFlash.xyz) * .012) * uFlash.w; col = mix(col, vec3(1.), clamp(fl, 0., 1.) * .8);
        diffuseColor.rgb = col; float kGloss = g.a * (1. - m) * (1. - fo) * (1. - hd * .8) + sl * 1.2;`)
        .replace('#include <opaque_fragment>', `
        { vec3 L = normalize((viewMatrix * vec4(.45, .85, .35, 0.)).xyz), Hv = normalize(L + normalize(vViewPosition)); float sp = pow(max(dot(normal, Hv), 0.), 60.); outgoingLight += vec3(1.,.97,.9) * smoothstep(.42, .62, sp) * .30 * clamp(kGloss, 0., 1.); }
        #include <opaque_fragment>`);
    } });
    const body = new T.Mesh(geo, bodyMat); body.castShadow = body.receiveShadow = true; roll.add(body);
    const inkBody = new T.Mesh(geo, K.inkMat(.045, { key: 'iwao', normal: 'bendN(vec3(normal), position)', hook: s => { Object.assign(s.uniforms, U); s.vertexShader = DEFORM + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = bendP(position);'); } })); roll.add(inkBody);
    /* 影も、同じ曲がり方にする */
    const dm = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); dm.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = DEFORM + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = bendP(position);'); }; body.customDepthMaterial = dm;

    /* ---- 足 ---- */
    const rockHook = (base, a) => s => { s.vertexShader = 'varying vec3 vObj;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj = position;'); s.fragmentShader = 'varying vec3 vObj;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `float n1 = fbm(vObj * .7 + ${a}), n2 = fbm(vObj * 1.9 + 4.); diffuseColor.rgb = mix(vec3(.36,.405,.50), vec3(.60,.64,.715), smoothstep(.3, .72, n1 * .6 + n2 * .4)) * ${base}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76,.79,.85), smoothstep(.62, .70, n2) * .4);`); };
    const legMat = K.paint('#ffffff', { key: 'rockleg', hook: rockHook('1.0', '1.') }), toeMat = K.paint('#efe6da');
    const legGeo = K.clay([['c', 0, 7.2, 0, 0, 1.9, 0, 2.7, 2.5, 0], ['e', .5, 1.15, 0, 3.0, 1.25, 2.9, 1.4]], .42), toeGeo = new T.SphereGeometry(1, 14, 10);
    const LEG = [[7.6, 6.6], [7.6, -6.6], [-9.6, 6.6], [-9.6, -6.6]], legs = LEG.map(([x, z]) => { const g = K.thing(legGeo, legMat, .045); g.position.set(x, 0, z); for (const dz of [-1.5, 0, 1.5]) { const t = K.thing(toeGeo, toeMat, .04); t.scale.set(.95, .8, .78); t.position.set(3.0 - Math.abs(dz) * .22, .85, dz); g.add(t); } roll.add(g); return g; });

    /* ---- 頭の部品 ---- */
    const head = new T.Group(); head.position.set(...HP); roll.add(head); const at = (g, x, y, z) => { g.position.set(x - HP[0], y - HP[1], z - HP[2]); head.add(g); return g; };
    const headRock = K.paint('#ffffff', { key: 'rockhead', hook: rockHook('1.04', '9.') }), jawRock = K.paint('#ffffff', { key: 'rockjaw', hook: rockHook('.94', '9.') }), mossMat = K.paint('#ffffff', { mat: { vertexColors: true }, key: 'moss' }), lidMat = K.paint('#8f96ab'), dark = K.paint('#1a1c2b', { rim: .2 }), pink = K.paint('#f08d86'), noseMat = K.paint('#6d6880');
    const jaw = new T.Group(); at(jaw, 16.9, 7.4, 0); const jawM = K.thing(K.clay([['e', 2.35, -.72, 0, 2.95, 1.05, 3.2, 0], ['e', .2, -.8, 0, 2.2, 1.4, 3.1, 1.2]], .34), jawRock, .045); jaw.add(jawM);
    const mouthIn = new T.Mesh(new T.SphereGeometry(1, 22, 14), new T.MeshBasicMaterial({ color: '#5b1f33' })); mouthIn.scale.set(2.65, .95, 2.8); mouthIn.position.set(1.95, -.10, 0); jaw.add(mouthIn);
    const tongue = K.thing(K.clay([['e', 0, 0, 0, 2.0, .45, 1.5, 0], ['e', 1.3, .1, 0, 1.0, .42, 1.3, .6]], .22), pink, 0); tongue.position.set(1.9, .45, 0); jaw.add(tongue);
    const nose = at(K.thing(K.clay([['e', 0, 0, 0, 1.25, 1.15, 2.25, 0], ['e', -.7, .35, 0, 1.5, 1.0, 1.7, .8]], .26), noseMat, .045), 22.15, 9.25, 0);
    for (const s of [-1, 1]) { const h = new T.Mesh(new T.SphereGeometry(1, 14, 10), new T.MeshBasicMaterial({ color: '#2a2233' })); h.scale.set(.34, .36, .5); h.position.set(1.02, -.02, s * 1.02); h.rotation.y = -s * .35; nose.add(h); }
    { // 鼻先の、錨の形の古いへこみ
      const a = new T.Mesh(new T.PlaneGeometry(1.15, 1.15), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: K.tex(128, 128, (c) => { c.strokeStyle = 'rgba(66,56,78,.85)'; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath(); c.arc(64, 26, 11, 0, 7); c.moveTo(64, 38); c.lineTo(64, 106); c.moveTo(42, 54); c.lineTo(86, 54); c.stroke(); c.beginPath(); c.arc(64, 68, 39, .35, Math.PI - .35); c.stroke(); }) })); a.position.set(.55, 1.02, 0); a.rotation.set(-Math.PI / 2, 0, -Math.PI / 2, 'YXZ'); a.rotation.set(0, 0, 0); a.lookAt(V(.9, 2, 0)); a.rotation.order = 'YXZ'; nose.add(a); a.rotation.set(-1.15, Math.PI / 2, 0); }
    // 閉じた目の線は顔から少し浮いている。真横から見ると頭の外に棒が出るので、正面を外れるほど縮めて消す
    const lineMat = new T.MeshBasicMaterial({ color: '#1a1c2b' }); lineMat.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed *= smoothstep(.16, .42, dot(normalize(normalMatrix * vec3(0., 0., 1.)), normalize(-(modelViewMatrix * vec4(0., 0., 0., 1.)).xyz)));'); };
    const eyes = [-1, 1].map(s => {
      const g = at(new T.Group(), 18.62, 11.28, s * 2.72); g.rotation.y = -s * .62; g.rotation.z = .06;
      const e = new T.Mesh(new T.SphereGeometry(.86, 22, 16), dark); e.scale.set(.66, 1, .96); g.add(e); g.ball = e;
      const hl = new T.Mesh(new T.SphereGeometry(.2, 10, 8), new T.MeshBasicMaterial({ color: '#ffffff' })); hl.position.set(.42, .34, .2 * s); g.add(hl); g.hl = hl;
      const lid = new T.Group(); const lm = K.thing(new T.SphereGeometry(1.0, 24, 14, 0, Math.PI * 2, 0, Math.PI * .5), lidMat, .03); lm.scale.set(.80, 1.02, 1.12); lid.add(lm); g.add(lid); g.lid = lid;
      const line = new T.Mesh(new T.TorusGeometry(.78, .11, 8, 20, Math.PI * .86), lineMat); line.position.set(.66, -.42, 0); line.rotation.set(0, Math.PI / 2, 0); line.rotateZ(Math.PI * .07); g.add(line); g.line = line;
      const brow = at(K.thing(K.clay([['c', 0, 0, -1.25, .05, .2, 1.1, .42, .5, 0], ['e', .1, -.05, -1.35, .5, .42, .5, .3], ['e', .12, .1, -.6, .56, .5, .5, .3], ['e', .1, .2, .3, .58, .54, .5, .3], ['e', .05, .12, 1.15, .52, .5, .55, .3], ['e', 0, -.25, 1.6, .36, .42, .34, .3]].map(b => s > 0 ? b : b.map((v, i) => (b[0] === 'e' ? i === 3 : i === 3 || i === 6) ? v : v)), .13, { color: (x, y, z, g) => new T.Color(g[1] > .3 ? '#9dbb58' : g[1] > -.3 ? '#74974a' : '#4f7340') }), mossMat, .035), 18.25, 12.45, s * 2.5); if (s < 0) brow.scale.z = -1; brow.rotation.y = -s * .62; g.brow = brow; g.s = s; return g; });
    const ears = [-1, 1].map(s => { const g = at(new T.Group(), 14.7, 11.7, s * 3.2), m = K.thing(K.clay([['e', 0, 0, s * 1.05, .55, .5, 1.25, 0], ['e', -.1, .1, s * .3, .7, .62, .8, .5]], .18), headRock, .04); g.add(m); g.s = s; return g; });
    /* 手ぬぐい */
    const towel = at(new T.Group(), 15.9, 12.95, 0); { const s = new T.Shape(), w = 1.75, h = 2.5, r = .4; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
      const g2 = new T.ExtrudeGeometry(s, { depth: .42, bevelEnabled: true, bevelSize: .16, bevelThickness: .16, bevelSegments: 3 }); g2.rotateX(-Math.PI / 2); const m = K.thing(g2, K.paint('#f7f3ea'), .04); towel.add(m); const m2 = K.thing(g2, K.paint('#f7f3ea'), .04); m2.scale.set(.96, .8, .5); m2.position.set(-.05, .55, .4); towel.add(m2);
      const t = K.tex(256, 384, (c, W, H) => { c.fillStyle = '#f7f3ea'; c.fillRect(0, 0, W, H); c.strokeStyle = '#e5502e'; c.lineWidth = 9; c.strokeRect(16, 16, W - 32, H - 32); c.fillStyle = '#e5502e'; c.font = '900 170px "Zen Maru Gothic","Hiragino Maru Gothic ProN","Noto Sans CJK JP",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('湯', W / 2, H / 2 + 8); });
      const d = new T.Mesh(new T.PlaneGeometry(2.5, 3.9), new T.MeshToonMaterial({ map: t, gradientMap: K.ramp })); d.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); d.position.y = .60; d.receiveShadow = true; towel.add(d); m2.visible = false; towel.rotation.z = -.05; }

    /* ---- 1本松：幹は1度だけ曲がる。葉は平たい段が3つ ---- */
    const pine = new T.Group(); pine.position.set(1.6, 19.55, 0); pine.scale.setScalar(1.28); roll.add(pine); {
      const cur = new T.CatmullRomCurve3([V(0, -.8, 0), V(.1, 1.2, .05), V(-.75, 2.7, .2), V(-.55, 4.2, .1), V(.25, 5.8, 0), V(.3, 7.0, 0)]); const g = new T.TubeGeometry(cur, 26, .52, 12, false), P = g.attributes.position; for (let i = 0; i <= 26; i++) for (let j = 0; j <= 12; j++) { const k = i * 13 + j, c = cur.getPointAt(i / 26), s = 1.35 - .95 * (i / 26); P.setXYZ(k, c.x + (P.getX(k) - c.x) * s, c.y + (P.getY(k) - c.y) * s, c.z + (P.getZ(k) - c.z) * s); } g.computeVertexNormals();
      pine.add(K.thing(g, K.paint('#8a5a3f'), .035)); for (const [a, b] of [[V(-.65, 3.4, .1), V(-2.6, 4.5, .9)], [V(-.1, 4.9, 0), V(2.0, 5.6, -.8)]]) { const c2 = new T.CatmullRomCurve3([a, a.clone().lerp(b, .5).add(V(0, -.25, 0)), b]); pine.add(K.thing(new T.TubeGeometry(c2, 8, .2, 8), K.paint('#8a5a3f'), .03)); } }
    const padGeo = r => { const L = [['e', 0, 0, 0, r, r * .30, r * .86, 0]]; const n = 7; for (let i = 0; i < n; i++) { const a = i / n * 6.283; L.push(['e', Math.cos(a) * r * .72, .12 * r * Math.sin(i * 2.4), Math.sin(a) * r * .62, r * .42, r * .27, r * .40, r * .22]); } L.push(['e', .1 * r, .3 * r, 0, r * .55, r * .24, r * .5, r * .25]); return K.clay(L, r * .11, { color: (x, y, z, g) => new T.Color(g[1] > .35 ? '#7cc27a' : g[1] > -.25 ? '#4f9f63' : '#2f6f55') }); };
    const leaf = K.paint('#ffffff', { mat: { vertexColors: true }, key: 'leaf' }), pads = [[-2.5, 4.9, .8, 2.3], [2.1, 6.0, -.7, 2.1], [.2, 7.6, .1, 2.7]].map(([x, y, z, r]) => { const g = K.thing(padGeo(r), leaf, .04); g.position.set(x, y, z); pine.add(g); g.home = g.position.clone(); return g; });

    /* ---- うしろ足の「ぼりぼり」：ムズムズのときだけ、のびて出てくる ---- */
    const scr = new T.Group(); scr.visible = false; roll.add(scr); const footG = K.thing(K.clay([['e', 0, 0, 0, 2.5, 1.7, 2.5, 0], ['c', 0, 0, 0, 0, 3.2, 0, 2.0, 2.0, 1.4], ['e', 1.5, -.5, 0, 2.0, 1.2, 2.3, 1.2]], .36), legMat, .045); for (const dz of [-1.45, 0, 1.45]) { const t = K.thing(toeGeo, toeMat, .04); t.scale.set(.95, .85, .8); t.position.set(3.1 - Math.abs(dz) * .22, -.7, dz); footG.add(t); } scr.add(footG);
    const tube = (() => { const n = 14, m = 14, g = new T.BufferGeometry(), P = new Float32Array((n + 1) * (m + 1) * 3), N = new Float32Array(P.length), I = []; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; I.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); } g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setIndex(I);
      const t = K.thing(g, legMat, .045); t.main.frustumCulled = t.ink.frustumCulled = false; scr.add(t);
      t.shape = (a, b, c) => { const cu = new T.QuadraticBezierCurve3(a, b, c), up = V(1, 0, 0); for (let i = 0; i <= n; i++) { const p = cu.getPoint(i / n), d = cu.getTangent(i / n), u = up.clone().cross(d).normalize(), w = d.clone().cross(u), r = 2.7 - .7 * i / n; for (let j = 0; j <= m; j++) { const q = j / m * 6.283, nx = u.clone().multiplyScalar(Math.cos(q)).addScaledVector(w, Math.sin(q)), k = (i * (m + 1) + j) * 3; P[k] = p.x + nx.x * r; P[k + 1] = p.y + nx.y * r; P[k + 2] = p.z + nx.z * r; N[k] = nx.x; N[k + 1] = nx.y; N[k + 2] = nx.z; } } g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; }; return t; })();

    /* ================= 動き ================= */
    const S = { hx: 0, hy: 0, hz: 0, jaw: 0, lid: .5, tail: 0, tailY: 0, bre: 0, sway: 0, ear: 0, blush: .3, roll: 0, wob: 0, look: null, blink: 0, nextBlink: 2 }, ax = { X: V(1, 0, 0), Y: V(0, 1, 0), Z: V(0, 0, 1) }, q1 = new T.Quaternion(), q2 = new T.Quaternion(), M4 = new T.Matrix4(), ripN = { i: 0 };
    const ease = (k, to, sp, dt) => { S[k] += (to - S[k]) * (1 - Math.exp(-dt * sp)); };
    function ripple(x, y, z, a) { const r = U.uRip.value[ripN.i = (ripN.i + 1) % 4]; r.set(x, y, z, a); }
    function flash(x, y, z) { U.uFlash.value.set(x, y, z, 1.4); }

    /* s: { t, dt, mood(0-100), purr, stiffen, giggle, itch, re:{id,ph,t,tell,dur}, side, glow, look:[x,y,z]|null, sweep:{x,th,side,u}|null, soak } */
    function update(s) {
      const t = s.t, dt = Math.min(.05, s.dt), happy = sstep(55, 82, s.mood), sad = sstep(45, 22, s.mood), re = s.re; U.uT.value = t; U.uGlow.value += ((s.glow ? 1 : 0) - U.uGlow.value) * (1 - Math.exp(-dt * 9));
      for (const r of U.uRip.value) r.w *= Math.exp(-dt * 4.5); U.uFlash.value.w *= Math.exp(-dt * 4.2);
      let hx = Math.sin(t * .5) * .03, hy = Math.sin(t * .33) * .07, hz = Math.sin(t * .42) * .02 - .03 * sad, jawTo = .02 + .015 * Math.sin(t * .9), lid = lerp(lerp(.30, .95, Math.max(happy * .55, s.purr * 1.0)), .12, sad), tailY = sad * 1.0 + Math.sin(t * .7) * .05, tail = Math.sin(t * lerp(.5, 1.5, happy)) * lerp(.12, .55, happy), sway = Math.sin(t * 1.15) * lerp(.008, .10, happy), ear = lerp(-.05, -.42, sad) + .14 * happy + Math.sin(t * 2.1) * .02, rollTo = 0, wob = 0, brow = -.25 * sad + .06 * happy, sp = 3.2;
      if (sad > .4) sway *= .15; if (s.stiffen > .3) { lid = Math.min(lid, .2); brow = -.3; hz -= .03; sway *= .2; }
      if (s.look) { const l = s.look, dx = l[0] - 16, dz = l[2], a = clamp(Math.atan2(-dz, Math.max(.5, dx)), -1.05, 1.05); hy = lerp(hy, a * .6, .85); if (dx < 0) hy = clamp((dz > 0 ? -1 : 1) * .85, -1, 1); }
      if (s.itch > .15) { hy += Math.sin(t * 9) * .05 * s.itch; lid = Math.min(lid, .34); }
      if (s.giggle > .05) { hz += Math.sin(t * 17) * .025 * s.giggle; lid = Math.max(lid, .8); jawTo = Math.max(jawTo, .10 + .06 * Math.sin(t * 17)); wob = .05 * s.giggle; }
      if (re) {
        const u = re.ph === 'tell' ? clamp(re.t / re.tell, 0, 1) : 1, v = re.ph === 'react' ? clamp(re.t / re.dur, 0, 1) : 0; sp = 7;
        if (re.id === 'sleepy_roll') { // 大あくび → 寝返り
          const y = re.ph === 'tell' ? sstep(0, .35, u) * (1 - sstep(.86, 1, u)) : 0; hz = .42 * y; jawTo = 1.05 * y; lid = re.ph === 'tell' ? lerp(.5, 1, sstep(.1, .4, u)) : 1; ear = -.3 * y; S.yawn = y;
          if (re.ph === 'react') { const k = sstep(0, .24, v) * (1 - sstep(.62, .96, v)); rollTo = s.side * 1.0 * k; sp = 14; hz = -.1; }
        } else if (re.id === 'giggle_shake') { const q = re.ph === 'tell' ? u : 1 - sstep(.75, 1, v); lid = .96; jawTo = .14 + .1 * Math.abs(Math.sin(t * 15)); wob = (re.ph === 'tell' ? .05 + .10 * u : .42 * q); hz = .08 * q; sway = Math.sin(t * 26) * .05 * q; ear = .2; }
        else if (re.id === 'tail_slap') { lid = .08; brow = -.34; tailY = re.ph === 'tell' ? 2.6 * sstep(0, 1, u) : lerp(-1.0, 0, sstep(.2, 1, v)); hz = -.06; ear = -.5; sp = re.ph === 'react' ? 26 : 5; }
      } else S.yawn = 0;
      if (s.dream && !re) { lid = 1; brow = .05; jawTo = .05 + .05 * Math.sin(t * 1.15); hz = -.05 + .03 * Math.sin(t * 1.15); ear = -.1; } // 夢の夜：立ったまま、うとうと
      if (s.soak) { const g = s.mood > 45; lid = g ? 1 : .30; brow = g ? .04 : -.22; sway = g ? Math.sin(t * .9) * .08 : .01; hz = g ? .05 : -.05; jawTo = .02; }
      /* まばたき */
      S.nextBlink -= dt; if (S.nextBlink < 0) { S.nextBlink = 2 + Math.random() * 4; S.blink = 1; } S.blink = Math.max(0, S.blink - dt * 7); const bl = Math.sin(Math.min(1, S.blink) * Math.PI);
      ease('hx', hx, sp, dt); ease('hy', hy, s.look ? 2.2 : sp, dt); ease('hz', hz, sp, dt); ease('jaw', jawTo, sp * 1.6, dt); ease('lid', lid, 9, dt); ease('tail', tail, 4, dt); ease('tailY', tailY, sp, dt); ease('ear', ear, 6, dt); ease('blush', .12 + .6 * Math.max(happy * .7, s.purr), 3, dt); ease('wob', wob, 12, dt); S.roll = re && re.id === 'sleepy_roll' ? rollTo : S.roll * Math.exp(-dt * 8); S.brow = lerp(S.brow || 0, brow, 1 - Math.exp(-dt * 8));
      S.bre = Math.sin(t * 1.05) * .010 + (s.purr > .1 ? Math.sin(t * 40) * .0022 * s.purr : 0);
      q1.setFromAxisAngle(ax.Y, S.hy).multiply(q2.setFromAxisAngle(ax.Z, S.hz)).multiply(q2.setFromAxisAngle(ax.X, S.hx)); head.quaternion.copy(q1); M4.makeRotationFromQuaternion(q1); U.uHead.value.setFromMatrix4(M4);
      U.uTail.value.set(S.tail, S.tailY, 0); U.uBre.value = S.bre; jaw.rotation.z = -S.jaw;
      const shut = clamp(Math.max(S.lid, bl), 0, 1); for (const e of eyes) { e.lid.rotation.z = lerp(1.05, -1.15, shut); e.ball.visible = e.hl.visible = shut < .9; e.line.visible = shut >= .9; e.lid.visible = shut < .9; e.hl.visible = shut < .5; e.brow.rotation.x = -e.s * S.brow * 1.6; e.brow.position.y = 12.45 - HP[1] - Math.max(0, -S.brow) * .9 + .12 * happy; }
      U.uBlush.value = S.blush; for (const e of ears) { e.rotation.x = -e.s * (.18 + S.ear * 1.5); e.rotation.y = e.s * .25; }
      pine.rotation.z = sway; pine.rotation.x = Math.sin(t * .9 + 1) * .4 * sway + S.wob * .12 * Math.sin(t * 24); pads.forEach((p, i) => { p.position.y = p.home.y + Math.sin(t * 1.15 - .5 - i * .5) * .12 * (.3 + happy); p.rotation.z = Math.sin(t * 1.15 - .6 - i * .5) * .05 * (.2 + happy); if (sad > .4) p.scale.set(.93, 1.12, .93); else p.scale.set(1, 1, 1); });
      towel.rotation.x = -S.hy * .06; towel.position.y = 12.95 - HP[1] + Math.abs(S.wob * Math.sin(t * 24)) * .6;
      /* 体ごと */
      roll.rotation.x = S.roll + S.wob * .22 * Math.sin(t * 21); roll.position.y = Math.abs(Math.sin(S.roll)) * 3.0 + Math.abs(S.wob * Math.sin(t * 21)) * .7; roll.position.z = -S.roll * 2.2; legs.forEach((l, i) => { l.rotation.x = -S.roll * .55 * (i % 2 ? 1.15 : .85); l.visible = true; const h = LEG[i]; if (s.walk != null) { const a = s.walk * Math.PI * 2 + [0, .5, .75, .25][i] * Math.PI * 2, u = Math.max(0, Math.sin(a)); l.position.set(h[0] + Math.cos(a) * -1.7, u * 2.0, h[1]); l.rotation.z = -Math.cos(a) * .10; } else { l.position.set(h[0], 0, h[1]); l.rotation.z = 0; } }); if (s.walk != null) { roll.position.y += Math.abs(Math.sin(s.walk * Math.PI * 4)) * .5; roll.rotation.x += Math.sin(s.walk * Math.PI * 2) * .035; roll.rotation.z = Math.sin(s.walk * Math.PI * 4 + .6) * .012; } else roll.rotation.z = 0;
      /* ぼりぼり */
      const w = s.sweep; scr.visible = !!w; if (w) { const leg = legs[w.side > 0 ? 2 : 3]; leg.visible = false; const f = V(...deform(B.pos(w.fx, w.th, w.lift))), hip = V(-10.5, 7.5, w.side * 7.6); tube.shape(hip, V((hip.x + f.x) / 2 - 3, Math.max(hip.y, f.y) + 1.5, w.side * (Math.abs(f.z) + 9)), f.clone().add(V(0, 1.2, w.side * 2.2))); footG.position.copy(f); footG.rotation.set(-w.side * .9 * Math.abs(w.th), Math.PI * 0, 0); footG.rotation.y = 0; }
      roll.updateMatrixWorld(true);
    }
    function deform(p) { // 絵と同じ曲がり方を、計算でも出す（人の足もとを合わせるため）
      let [x, y, z] = p; const q = Math.max(0, -13 - x), tl = U.uTail.value, br = U.uBre.value; y += tl.y * q * q * .02; z += tl.x * q * q * .02; y *= 1 + br * sstep(-16, -4, x) * (1 - sstep(8, 14, x)); z *= 1 + br * .7;
      const w = sstep(11.2, 16.2, x); if (w > 0) { const e = U.uHead.value.elements, a = x - HP[0], b = y - HP[1], c = z - HP[2]; x = lerp(x, HP[0] + e[0] * a + e[3] * b + e[6] * c, w); y = lerp(y, HP[1] + e[1] * a + e[4] * b + e[7] * c, w); z = lerp(z, HP[2] + e[2] * a + e[5] * b + e[8] * c, w); } return [x, y, z];
    }
    let pineA = 1;
    function fadePine(a) {
      a = Math.round(a * 20) / 20;
      if (a === pineA) return;
      pineA = a;
      pine.traverse(m => {
        if (!m.isMesh) return;
        const mat = m.material;
        if (mat.side === T.BackSide) { m.visible = a > .95; return; }
        // 不透明用の描画設定を使い続けないよう、透過の切り替え時だけ作り直す。
        const transparent = a < 1;
        if (mat.transparent !== transparent) {
          mat.transparent = transparent;
          mat.needsUpdate = true;
        }
        mat.opacity = a;
        mat.depthWrite = a > .6;
      });
    }
    const tmp = V(0, 0, 0); function place(x, th, h, out) { const p = deform(B.pos(x, th, h || 0)); return (out || tmp).set(p[0], p[1], p[2]).applyMatrix4(roll.matrixWorld); }
    function dirt(night, dt) { const d = night.dirt, f = night.foam, l = night.slick, k = 1 - Math.exp(-dt * 1.6); for (let i = 0; i < C.N; i++) { gloss[i] += ((d[i] < .08 ? 1 : 0) - gloss[i]) * k; data[i * 4] = d[i] * 255; data[i * 4 + 1] = f[i] * 255; data[i * 4 + 2] = l[i] * 255; data[i * 4 + 3] = gloss[i] * 255; } map.needsUpdate = true; }
    return { G, roll, head, fadePine, update, place, deform, dirt, ripple, flash, S, nose, eyes, pine, U, faceAt: () => head.localToWorld(V(9, 1.2, 0)), nostril: s => nose.localToWorld(V(1.4, 0, s)) };
  }
  root.KIwao = { make, NOISE };
})(window);
