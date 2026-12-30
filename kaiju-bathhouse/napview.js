/* napview.js — 鼻ちょうちんの絵。stage.js に足す。大きさとふるえは nap.js が決め、ここは見せるだけ */
(function (root) {
  'use strict';
  const T = root.THREE, B = root.KBody, C = root.KCore, K = root.KClay, R = root.KCrew, V = root.KStage.V, { clamp, lerp, sstep } = B, SP = root.KStage.Stage.prototype, NAP = root.KNap.NAP, UP = V(0, 1, 0);
  const radius = s => .55 + 4.0 * Math.pow(Math.max(0, s), .82), DIR = V(.86, .40, 0).normalize();
  const yen = v => '¥' + Math.round(v).toLocaleString('en-US');

  SP.makeNap = function () {
    const G = new T.Group(); G.visible = false; this.sc.add(G);
    const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uF: { value: 0 }, uA: { value: 1 } }, vertexShader: `
      varying vec3 vN, vP; varying vec3 vO; uniform float uT, uF;
      void main(){ vO = position; float w = sin(uT*37. + position.y*8.)*.040 + sin(uT*53. + position.x*10. + position.z*7.)*.034; float slow = sin(uT*2.1 + position.y*3.)*.014 + sin(uT*1.6 + position.x*4.)*.012;
        vec3 p = position * (1. + slow + w * uF); vec4 m = modelViewMatrix * vec4(p, 1.); vP = m.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * m; }`, fragmentShader: `
      varying vec3 vN, vP; varying vec3 vO; uniform float uT, uF, uA;
      void main(){ vec3 e = normalize(-vP), n = normalize(vN); float d = clamp(dot(n, e), 0., 1.), f = 1. - d;
        vec3 pas = .5 + .5 * cos(6.2831 * (vec3(.02, .36, .68) + f * 1.25 + vO.y * .22 + sin(vO.x * 2.4 + uT * .7) * .10));
        vec3 cool = mix(vec3(.72, .92, 1.), pas, .50), hot = mix(vec3(1., .60, .42), pas, .22), c = mix(cool, hot, smoothstep(.12, .85, uF));
        float a = mix(.10, .52, smoothstep(.25, .92, f)); float ink = smoothstep(.80, .90, f); c = mix(c, vec3(.075, .10, .19), ink); a = mix(a, .92, ink);
        vec3 h = normalize(vec3(-.42, .62, .66)); float s1 = smoothstep(.955, .972, dot(n, h)), s2 = smoothstep(.985, .992, dot(n, normalize(vec3(-.10, .82, .56)))); float band = smoothstep(.60, .68, f) * (1. - smoothstep(.74, .80, f)) * smoothstep(.1, .7, dot(n, normalize(vec3(.6, -.5, .4)))) ;
        c = mix(c, vec3(1.), max(max(s1, s2), band * .75)); a = max(a, max(max(s1, s2) * .95, band * .5)); gl_FragColor = vec4(c, a * uA); }` });
    const ball = new T.Mesh(new T.SphereGeometry(1, 56, 40), mat); ball.renderOrder = 7; G.add(ball);
    /* 中のお代。たまるほど、小判がふえて、うずを巻く */
    const cg = new T.CylinderGeometry(.42, .42, .10, 16); cg.rotateX(Math.PI / 2); const coin = new T.InstancedMesh(cg, K.paint('#ffce3a', { key: 'coin' }), 46); coin.frustumCulled = false; coin.castShadow = false; G.add(coin);
    const cv = document.createElement('canvas'); cv.width = 640; cv.height = 224; const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; const lab = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthTest: false, fog: false })); lab.renderOrder = 12; G.add(lab);
    const neck = new T.Mesh(new T.CylinderGeometry(.20, .46, 1, 16, 1, true), mat); neck.renderOrder = 6; this.sc.add(neck); neck.visible = false;
    /* 光るツボ */
    const dash = (c, col, r, w, n, o) => { c.strokeStyle = col; c.lineWidth = w; for (let i = 0; i < n; i++) { c.beginPath(); c.arc(0, 0, r, (i + (o || 0)) / n * 6.283, (i + .6 + (o || 0)) / n * 6.283); c.stroke(); } };
    const spot = this.napSpotMesh = (() => { const n = 5, m = 36, P = new Float32Array((n + 1) * (m + 1) * 3), U = new Float32Array((n + 1) * (m + 1) * 2), I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j, a = j / m * 6.28318; U[k * 2] = .5 + Math.cos(a) * .5 * i / n; U[k * 2 + 1] = .5 + Math.sin(a) * .5 * i / n; if (i < n && j < m) I.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setIndex(I); const t = K.tex(256, 256, c => { c.translate(128, 128); const q = c.createRadialGradient(0, 0, 6, 0, 0, 122); q.addColorStop(0, 'rgba(255,224,130,.95)'); q.addColorStop(.72, 'rgba(255,196,84,.55)'); q.addColorStop(1, 'rgba(255,190,80,0)'); c.fillStyle = q; c.fillRect(-128, -128, 256, 256); dash(c, 'rgba(255,255,240,.95)', 104, 9, 14); dash(c, 'rgba(236,140,40,.9)', 66, 8, 9, .5); });
      const ms = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, side: T.DoubleSide })); ms.frustumCulled = false; ms.renderOrder = 3; ms.visible = false; this.iw.roll.add(ms);
      ms.lay = (iw, x, th, r, lift, spin) => { const f = B.frame(x, th), sx = Math.hypot(...f.tx), sa = Math.max(.6, Math.hypot(...f.tt)); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const k = i * (m + 1) + j, a = j / m * 6.28318 + spin, q = r * i / n, p = iw.deform(B.pos(clamp(x + Math.cos(a) * q / sx, B.X0, B.X1), clamp(th + Math.sin(a) * q / sa, -1.7, 1.7), lift)); P[k * 3] = p[0]; P[k * 3 + 1] = p[1]; P[k * 3 + 2] = p[2]; } g.attributes.position.needsUpdate = true; }; return ms; })();
    /* ツボの上の光の柱と、足もとの矢じるし。はなれた所にいても、どこへ行けばいいか分かるように */
    const beam = new T.Mesh(new T.CylinderGeometry(NAP.R * .62, NAP.R * .5, 15, 32, 1, true), new T.MeshBasicMaterial({ map: K.tex(4, 64, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,214,110,0)'); g.addColorStop(1, 'rgba(255,214,110,.60)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false })); beam.renderOrder = 4; beam.visible = false; this.sc.add(beam);
    const as = new T.Shape(); [[0, 1.05], [.78, .05], [.30, .05], [.30, -.75], [-.30, -.75], [-.30, .05], [-.78, .05]].forEach((q, i) => i ? as.lineTo(q[0], q[1]) : as.moveTo(q[0], q[1])); as.closePath(); const ag = new T.ExtrudeGeometry(as, { depth: .16, bevelEnabled: true, bevelThickness: .08, bevelSize: .07, bevelSegments: 2 }); ag.rotateX(-Math.PI / 2); ag.rotateY(-Math.PI / 2); const arrow = new T.Mesh(ag, K.paint('#ffce3a', { key: 'coin' })); arrow.visible = false; this.sc.add(arrow);
    return this.nv = { beam, arrow, G, ball, mat, coin, cv, tx, lab, neck, spot, shown: 0, txt: '', c: V(), r: 0, up: 0, m: new T.Matrix4(), q: new T.Quaternion(), e: new T.Euler() };
  };
  /* 中の金額を書く */
  function label(v, txt, hot) {
    const k = txt + (hot ? 1 : 0), now = performance.now(); if (v.txt === k || (now - (v.at || 0) < 85 && v.hot === hot)) return; v.txt = k; v.at = now; v.hot = hot; /* 字の絵は、1秒に12回まで */ const c = v.cv.getContext('2d'); c.clearRect(0, 0, 640, 224); c.font = '400 118px "Dela Gothic One","Hiragino Kaku Gothic StdN","Noto Sans CJK JP",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 26; c.strokeStyle = '#131a30'; c.strokeText(txt, 320, 116, 600); c.fillStyle = hot ? '#ffdf6b' : '#ffffff'; c.fillText(txt, 320, 116, 600); v.tx.needsUpdate = true;
  }
  SP.drawNap = function (dt) {
    const n = this.n, q = n.nap; if (!q || this.soak) { const v = this.nv; if (v) { v.G.visible = v.neck.visible = v.spot.visible = v.beam.visible = v.arrow.visible = false; } return; }
    const v = this.nv || this.makeNap(), t = this.t, A = this.iw.nostril(-1), Z = this.iw.nostril(1), nose = A.clone().add(Z).multiplyScalar(.5), live = q.st === 'blow', watch = live && n.napWatch(); v.mat.uniforms.uT.value = t; v.mat.uniforms.uF.value = clamp(q.fear, 0, 1.1);
    v.spot.visible = q.st === 'doze' || live; if (v.spot.visible) { v.spot.material.opacity = .62 + .3 * Math.sin(t * 5); v.spot.lay(this.iw, q.x, q.th, NAP.R * (1 + .02 * Math.sin(t * 5)), .17 + (this.foamUp ? this.foamUp('nap', q.x, q.th, 3, dt) * .3 : 0), t * .3); }
    { const me = n.players.find(p => p.me), hop = me && me.mode === 'back', off = v.spot.visible && me && !hop && !n.napSpot(me), o = me && this.people.get(me.id); v.bk = (v.bk || 0) + ((off ? 1 : 0) - (v.bk || 0)) * (1 - Math.exp(-dt * 7)); v.beam.visible = v.spot.visible && v.bk > .02;
      if (v.beam.visible) { const f = B.frame(q.x, q.th), a = this.iw.deform(B.pos(q.x, q.th, 0)), nn = V(...f.n); v.beam.position.set(a[0], a[1], a[2]).addScaledVector(nn, 7.2); v.beam.quaternion.setFromUnitVectors(UP, nn); v.beam.material.opacity = v.bk * (.62 + .12 * Math.sin(t * 5)); }
      /* 自分の目じるし。ツボの上では真下を、はなれたらツボのほうを指す */
      // 見守る人の矢印を、相手の目印や自分が送った「！」に重ねない。
      const watching = watch && watch.p !== me && !off;
      v.arrow.visible = v.spot.visible && !!o && !(watching && o.sigT > 0); if (v.arrow.visible) { const C2 = V().copy(this.cam.position).sub(o.last).normalize(), d = off ? V(...this.iw.deform(B.pos(q.x, q.th, 0))).sub(o.last).normalize() : V(0, -1, 0), k = clamp(this.cam.position.distanceTo(o.last) / 26, .8, 1.6), b = .28 * Math.sin(t * 7); v.arrow.position.copy(o.last).addScaledVector(UP, 2.5 + 1.25 * k).addScaledVector(d, b); v.arrow.scale.setScalar(k * (watching ? .62 : 1.05)); this.orient(v.arrow, d, C2); } }
    if (q.st === 'doze') { v.G.visible = v.neck.visible = false; v.up = 0; return; }
    if (q.st === 'pop') { v.G.visible = v.neck.visible = false; return; }
    const br = 1 + .035 * Math.sin(t * 2.6) * (1 - clamp(q.fear, 0, 1)); let r = radius(q.s) * br; v.r += (r - v.r) * (1 - Math.exp(-dt * 12)); r = v.r;
    const jx = q.fear > .02 ? .10 * q.fear * r * .5 : 0; v.c.copy(nose).addScaledVector(DIR, r * .97); v.c.x += Math.sin(t * 61) * jx * .5; v.c.y += Math.cos(t * 73) * jx * .5; v.c.z += Math.sin(t * 57 + 1) * jx;
    if (q.st === 'calm') { v.up += dt; v.c.y += v.up * v.up * 2.6; v.c.x += v.up * 1.8; v.mat.uniforms.uA.value = 1 - sstep(1.5, 2.6, v.up); v.neck.visible = false; } else { v.mat.uniforms.uA.value = 1; v.neck.visible = true; const a = nose, b = v.c.clone().sub(nose).normalize(); v.neck.position.copy(a).addScaledVector(b, .15 + r * .06); v.neck.quaternion.setFromUnitVectors(UP, b.clone().negate()); v.neck.scale.set(1 + r * .1, .7 + r * .16, 1 + r * .1); }
    v.G.visible = true; v.G.position.copy(v.c); v.ball.scale.set(r, r * (1 - .03 * Math.sin(t * 2.6)), r);
    let stake = 0; for (let i = 0; i < n.players.length; i++) stake += q.u[i] ? n.potOf(q.u[i]) : 0; v.shown += (stake - v.shown) * (1 - Math.exp(-dt * 30)); if (Math.abs(stake - v.shown) < 8) v.shown = stake; const amt = Math.round(v.shown / 10) * 10;
    // 最後の一人は札で実額を示す。遅れて動く合計を同じお代に重ねない。
    v.lab.visible = amt >= 10 && live && !watch; if (v.lab.visible) { label(v, yen(amt), q.fear > .55); const w = Math.max(3.2, r * 1.72); v.lab.scale.set(w, w * .35, 1); }
    const N = q.st === 'blow' ? Math.min(46, Math.ceil(amt / 130)) : 0; for (let i = 0; i < 46; i++) { if (i < N) { const a = i * 2.399 + t * (.9 + (i % 5) * .12), h = ((i * .618) % 1) * 1.3 - .72, rr = Math.sqrt(Math.max(0, 1 - h * h)) * (.50 + .28 * ((i * .37) % 1)); v.e.set(t * 2 + i, t * 1.7 + i * 2, 0); v.q.setFromEuler(v.e); const s = clamp(r * .19, .22, .8); v.m.compose(V(Math.cos(a) * rr * r, (h * .72 - .1) * r, Math.sin(a) * rr * r), v.q, V(s, s, s)); } else v.m.makeScale(.0001, .0001, .0001); v.coin.setMatrixAt(i, v.m); } v.coin.instanceMatrix.needsUpdate = true;
  };
  /* 出来事 */
  SP.onNap = function (e) {
    const v = this.nv, P = this.bits; if (e.type === 'napBank') { const at = this.at(e.p).clone().add(V(0, 2.2, 0)), k = Math.min(14, 3 + e.v / 180); for (let i = 0; i < k; i++) P.add({ x: at.x + (this.rnd() - .5) * 1.4, y: at.y + this.rnd(), z: at.z + (this.rnd() - .5) * 1.4, vx: (this.rnd() - .5) * 4, vy: 5 + this.rnd() * 5, vz: (this.rnd() - .5) * 4, g: 13, life: .9, s0: .75, s1: .35, i: 14, vr: 5 }); }
    else if (e.type === 'napPop' && v) { const r = Math.max(1, radius(e.s || 1)), c = v.c, B2 = this.o.lite ? 26 : 52; for (let i = 0; i < B2; i++) { const a = i * 2.399, h = 1 - 2 * (i + .5) / B2, q = Math.sqrt(1 - h * h), d = V(Math.cos(a) * q, h, Math.sin(a) * q); P.add({ x: c.x + d.x * r, y: c.y + d.y * r, z: c.z + d.z * r, vx: d.x * 17, vy: d.y * 15 + 3, vz: d.z * 17, g: 15, drag: 1.1, life: .7 + this.rnd() * .5, s0: .5 + this.rnd() * .5, s1: .15, i: i % 3 ? 1 : 0 }); }
      const L = Math.min(34, 6 + v.shown / 160); for (let i = 0; i < L; i++) P.add({ x: c.x + (this.rnd() - .5) * r, y: c.y + (this.rnd() - .5) * r, z: c.z + (this.rnd() - .5) * r, vx: (this.rnd() - .5) * 15, vy: 7 + this.rnd() * 11, vz: (this.rnd() - .5) * 15, g: 20, life: 2, floor: .4, s0: 1, s1: .9, i: 14, vr: 8 });
      for (let i = 0; i < 3; i++) P.add({ x: c.x, y: c.y, z: c.z, life: .5 + i * .16, s0: r * 1.1, s1: r * (4 + i * 2.2), i: 6, c: [1, 1, 1], a: .95 - i * .2, fade: .9 }); P.add({ x: c.x, y: c.y, z: c.z, life: .22, s0: r * 2.6, s1: r * 5.4, i: 2, a: 1, fade: .9 }); this.shake = 1.5; const h = this.iw.S; h.wob = .5; v.shown = 0; }
    else if (e.type === 'napStart' && v) { v.shown = 0; v.r = 0; v.up = 0; }
  };
  root.KNapView = { radius, yen };
})(window);
