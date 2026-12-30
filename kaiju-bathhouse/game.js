/* game.js — 画面、指とキー、カメラ、助けの札、朝刊、くらべる記録 */
(async function () {
  'use strict';
  if (!window.THREE || !window.KStage || !window.KSound) { document.getElementById('loadt').textContent = '部品を読みこめませんでした。ページを開きなおしてください。'; return; }
  const $ = id => document.getElementById(id), T = THREE, B = KBody, C = KCore, { clamp, lerp, sstep } = B, V = KStage.V, mix = (a, b, k) => a + (b - a) * k;
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const touchFirst = matchMedia('(pointer:coarse)').matches, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const cfg = Object.assign({ ojama: 'some', kamome: true, muzumuzu: true, mame: true, akaname: true, yubozu: false, night: 'usual', items: true, react: true, taw: 2, sec: 150, shuffle: true, help: true, latch: false, sens: 1, inv: false, keys: {}, shake: !still, gfx: 'auto', snd: true, bgm: true }, store.get('ks-ojama-cfg', {}));
  let recs = store.get('ks-ojama-rec', []); if (!Array.isArray(recs)) recs = []; const seen = store.get('ks-ojama-tip', {});
  const NAME = { kamome: 'カモメ隊', muzumuzu: 'ムズムズ', mame: 'マメ', akaname: 'アカナメ', yubozu: '湯ぼうず' };
  /* 特別な夜（第11集）。名前、ひとこと、絵、始まりの札 */
  const NIGHT = {
    usual: ['いつもの夜', 'おじゃまは、いろいろ。まずはここから', 'iwao'],
    yukkuri: ['ゆっくりの夜', 'おじゃまは来ません。10分か、全部きれいになるまで', 'oke', '今夜はおじゃまなし。ゆっくりどうぞ'], // 「1晩だけ」でだけ選べる。時間に追われずに洗いたい人のため
    kamome: ['カモメの夜', 'カモメが次々に来る。守る人と、洗う人に分かれる', 'kamome', '今夜はカモメがたくさん。影が来たら「つかまる」'],
    teiden: ['停電の夜', 'ちょうちんが消えて、まっくら。光るのは、泡と、イワオのふちだけ', 'dark', 'もうすぐ停電。「光らせる」で、まわりが少し見えます'],
    komori: ['子守の夜', 'イワオの孫のマメを、寝かせながら洗う。そばで強くこすると、起きる', 'mame', 'マメは、「やさしく」洗うと寝ます。寝たら、そばで「しっかり」は使わない'],
    akaname: ['アカナメの夜', '垢をなめる妖怪が、何匹も出る。泡で追い返す', 'akaname', '今夜はアカナメがたくさん。まわりをこすって泡だらけにすると、にがくて帰ります'],
    yuge: ['湯気の夜', '湯ぼうずが出て、鏡がくもる。湯ぼうずのそばで洗い続けると、消える', 'yubozu', '鏡がくもります。こまめにふいて'],
    kayugari: ['かゆがりの夜', 'かゆい虫が大ふえ。イワオが足でかく前に、「光らせる」で見つけて、こすって落とす', 'muzumuzu', '今夜はかゆがり。こまめに「光らせる」で、虫をさがして'],
    yume: ['夢の夜', '寝返りのあと20秒、「やさしく」と「しっかり」の好みが反対になる', 'dream', '寝返りのあと、イワオは夢を見ます。その間は「やさしく」と「しっかり」の好みが反対']
  }; if (!NIGHT[cfg.night]) cfg.night = 'usual';

  /* ================= したく ================= */
  const bar = (v, t) => { $('bar').style.width = v + '%'; if (t) $('loadt').textContent = t; return new Promise(r => setTimeout(r, 16)); };
  await bar(12, '湯をわかしています');
  try { await Promise.race([Promise.all([document.fonts.load('900 60px "Zen Maru Gothic"', '湯ゆドック'), document.fonts.load('400 60px "Dela Gothic One"', '怪獣銭湯おじゃまの夜')]), new Promise(r => setTimeout(r, 2600))]); } catch (e) {}
  await bar(34, 'イワオをよんでいます');
  const lite = cfg.gfx === 'low' || (cfg.gfx === 'auto' && (touchFirst || (navigator.hardwareConcurrency || 8) <= 4)); let dprMax = Math.min(window.devicePixelRatio || 1, lite ? 1.6 : 2), dpr = dprMax, S;
  try { S = new KStage.Stage({ canvas: $('view'), w: innerWidth, h: innerHeight, lite, dpr, film: !!window.KFILM }); } catch (e) { $('loadt').textContent = 'この端末では、3Dの絵を出せませんでした。別のブラウザか、パソコンで開いてください。'; $('bar').parentNode.hidden = true; return; }
  S.calm = !cfg.shake; await bar(72, 'のれんを出しています');
  let n = null, me = null, mode = 'title', snd = null, ac = null, tScale = 1, slowT = 0, stopT = 0, acc = 0, last = performance.now(), tm = 0, evs = [];
  const demo = () => { n = new C.Night({ seed: (Math.random() * 1e6) | 0, people: 0, sims: 3, tawashi: 1, sec: 400, ojama: 'some', skill: .55 }); for (const p of n.players) p.x -= 0; S.bind(n); S.iw.G.position.y = 0; S.soak = false; S.celebrate = false; };
  demo(); for (let i = 0; i < 240; i++) { n.step(1 / 30); n.drain(); } S.frame(.03, []);
  const face = {}; for (const [k, bg] of [['kamome', '#3f6fc0'], ['muzumuzu', '#4b8f7d'], ['mame', '#d98a5a'], ['akaname', '#5a4d94'], ['yubozu', '#4a6fb5'], ['taw0', '#4fb3a9'], ['iwao', '#2e4684'], ['oke', '#3f6fc0']]) { try { face[k] = S.portrait(k, 128, bg).toDataURL('image/jpeg', .9); } catch (e) { face[k] = ''; } }
  await bar(100);

  /* ================= カメラ ================= */
  const cam = { yaw: 0, pitch: .60, dist: 8.8, man: 0, pos: V(0, 20, 20), at: V(), up: V(0, 1, 0), intro: 0, pine: 1, cine: 0, ctl: null, lift: 0 }; let camReady = false;
  const ang = a => { while (a > Math.PI) a -= 6.28319; while (a < -Math.PI) a += 6.28319; return a; };
  const fwd = V();
  /* 松が、じゃまになっていないか。画面の35か所と、自分の体の3か所へ線を引き、幹（太さのある折れ線）と葉（だ円）に当たる割合を見る。体がかくれるか、画面の1割をこえたら、松をうすくする */
  const PINE = { seg: [[[0, -.8, 0], [.1, 1.2, .05], .78, .66], [[.1, 1.2, .05], [-.75, 2.7, .2], .66, .56], [[-.75, 2.7, .2], [-.55, 4.2, .1], .56, .46], [[-.55, 4.2, .1], [.25, 5.8, 0], .46, .36], [[.25, 5.8, 0], [.3, 7, 0], .36, .26], [[-.65, 3.4, .1], [-2.6, 4.5, .9], .24, .24], [[-.1, 4.9, 0], [2, 5.6, -.8], .24, .24]], pad: [[-2.5, 4.9, .8, 2.3], [2.1, 6, -.7, 2.1], [.2, 7.6, .1, 2.7]], M: new THREE.Matrix4(), o: V(), d: V(), e: V() };
  function pineHit(o, d, far) { // o から d（長さ1）の向きへ、far までに松に当たるか。松の座標で計算する
    for (const [x, y, z, r] of PINE.pad) { const a = r * 1.1, b = r * .5, c = r * .98, ox = (o.x - x) / a, oy = (o.y - y) / b, oz = (o.z - z) / c, dx = d.x / a, dy = d.y / b, dz = d.z / c, A = dx * dx + dy * dy + dz * dz, B2 = ox * dx + oy * dy + oz * dz, C2 = ox * ox + oy * oy + oz * oz - 1, q = B2 * B2 - A * C2; if (q <= 0) continue; const t1 = (-B2 + Math.sqrt(q)) / A, t0 = (-B2 - Math.sqrt(q)) / A; if (t1 > .1 && t0 < far) return true; }
    for (const [a, b, r0, r1] of PINE.seg) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = o.x - a[0], wy = o.y - a[1], wz = o.z - a[2], A = ux * ux + uy * uy + uz * uz, B2 = ux * d.x + uy * d.y + uz * d.z, D = ux * wx + uy * wy + uz * wz, E = d.x * wx + d.y * wy + d.z * wz, q = A - B2 * B2, k = clamp(q > 1e-5 ? (D - B2 * E) / q : 0, 0, 1), t = clamp(B2 * k - E, .1, far), x = wx + d.x * t - ux * k, y = wy + d.y * t - uy * k, z = wz + d.z * t - uz * k; if (x * x + y * y + z * z < lerp(r0, r1, k) ** 2) return true; }
    return false;
  }
  function pineShow(c, body) {
    const M = PINE.M.copy(S.iw.pine.matrixWorld).invert(), o = PINE.o.copy(c.position).applyMatrix4(M), k = 1 / 1.28; for (const h of [.35, 1.1, 1.9]) { const e = PINE.e.copy(body).addScaledVector(cam.up, h).applyMatrix4(M).sub(o), l = e.length(); if (pineHit(o, PINE.d.copy(e).divideScalar(l || 1), l - .3 * k)) return .14; }
    // 5列×7行のまま、1行ごとに半マスずらす。縦に伸びた幹が、線と線の間に抜けないようにする。
    let hit = 0;
    for (let j = 0; j < 7; j++) {
      const offset = j % 2 ? .75 : .25;
      for (let i = 0; i < 5; i++) {
        const e = PINE.e.set((i + offset) * 2 / 5 - 1, (j + .5) * 2 / 7 - 1, .5).unproject(c).applyMatrix4(M).sub(o);
        if (pineHit(o, PINE.d.copy(e).normalize(), 15)) hit++; // 遠くの松は景色なので残す
      }
    }
    return mix(1, .14, sstep(.08, .24, hit / 35));
  }
  /* 背中の丸み、頭、まゆの苔、手ぬぐいが、自分の前に来ていないか。来ていたら、見えるようになるまで、上から見る */
  const HID = [[18.3, 12.5, 2.6, 2, 1, 2.2], [18.3, 12.5, -2.6, 2, 1, 2.2], [15.95, 13.1, 0, 2.3, .65, 3], [14.9, 11.9, 4.1, 1.2, 1, 1.9], [14.9, 11.9, -4.1, 1.2, 1, 1.9]];
  const veiled = (a, b) => { const L = a.distanceTo(b); for (let i = 1; i < 14; i++) { const u = i / 14; if ((1 - u) * L < 1) return false; const x = lerp(a.x, b.x, u), y = lerp(a.y, b.y, u), z = lerp(a.z, b.z, u); if (B.bodySdf(x, y, z) < -.12) return true; if (x > 12) for (const q of HID) if (((x - q[0]) / q[3]) ** 2 + ((y - q[1]) / q[4]) ** 2 + ((z - q[2]) / q[5]) ** 2 < 1) return true; } return false; };
  function playCam(dt) {
    const v = S.people.get(me.id), p = v.last, re = n.k.re, away = me.mode === 'air' || me.mode === 'swim' || (me.mode === 'back' && !n.nap), portrait = innerHeight > innerWidth * 1.1;
    cam.man = Math.max(0, cam.man - dt); let dist = portrait ? 10.2 : 8.8, up = 1.5, fov = portrait ? 60 : 52;
    if (away) { const s = Math.atan2(-p.z, clamp(-2 - p.x, -8, 8) * .6); cam.yaw += ang(s - cam.yaw) * (1 - Math.exp(-dt * 2.6)); dist = 13; cam.pitch = mix(cam.pitch, .30, 1 - Math.exp(-dt * 2)); } else if (n.nap && n.nap.st !== 'calm') { dist = portrait ? 9.4 : 8.4; up = 1.9; fov = portrait ? 64 : 56; if (cam.man <= 0) { const a = Math.atan2(-p.z, 22 - p.x) * .8; cam.yaw += ang(a - cam.yaw) * (1 - Math.exp(-dt * (n.nap.st === 'doze' ? 5 : 1.9))); cam.pitch = mix(cam.pitch, .36, 1 - Math.exp(-dt * 1.6)); } } else {
      if (cam.man <= 0 && me.mode === 'run' && me.sp > 1.5) { const d = ang(Math.atan2(me.dir[2], me.dir[0]) - cam.yaw); cam.yaw += d * (1 - Math.exp(-dt * 1.35 * (1 - Math.abs(d) / Math.PI) * 1.4)); }
      if (me.wall > .3 && cam.man <= 0) { const a = Math.atan2(me.dir[2], me.dir[0]), to = me.x < -10 || (me.x < 8 && Math.abs(ang(a)) < 1.5708 - me.x * .03) ? 0 : Math.PI, d = ang(to - a); cam.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 1.7); }
      if (re && re.ph === 'tell' && cam.man <= 0) cam.yaw += clamp(ang(Math.atan2(-p.z, 24 - p.x) - cam.yaw), -.17, .17) * dt * 1.6; if (cam.man <= 0) { const tall = n.oj.some(o => o.kind === 'yubozu' && o.st === 'sit' && B.dist(me.x, me.th, o.x, o.th) < 10); cam.pitch = mix(cam.pitch, tall ? (portrait ? .32 : .12) : .60, 1 - Math.exp(-dt * (tall ? 1.6 : .8))); } /* 背の高い湯ぼうずのそばでは、少し見上げる。顔が、上の欄の裏にかくれないように */
    } if (re && re.ph === 'react') dist += re.id === 'sleepy_roll' ? 9 : 5; else if (re) dist += 2; if (me.mode === 'hold' && !re) dist -= 1.2; cam.dist = mix(cam.dist, dist, 1 - Math.exp(-dt * 5));
    const f = V(Math.cos(cam.yaw), 0, Math.sin(cam.yaw)), at = V(p.x, p.y + up, p.z); cam.up.lerp(away ? V(0, 1, 0) : V(0, 1, 0).lerp(v.up, .85), 1 - Math.exp(-dt * 3)); const cu = cam.up.clone().normalize(), eye = k => at.clone().addScaledVector(f, -cam.dist * Math.cos(k)).addScaledVector(cu, cam.dist * Math.sin(k)); { let want = 0; if (!away && !n.nap && cam.intro <= 0) { const chest = p.clone().addScaledVector(v.up, 1.2); for (want = 0; want < .8 && veiled(eye(Math.min(1.35, cam.pitch + want)), chest); want += .2); } cam.lift += (want - cam.lift) * (1 - Math.exp(-dt * (want > cam.lift ? 7 : 1.5))); } const to = eye(Math.min(1.35, cam.pitch + cam.lift)); if (away) { const o = -f.z * (p.z < 0 ? -1 : 1), room = o > .05 ? (33 - Math.abs(p.z)) / o : 99; if (room < cam.dist * Math.cos(cam.pitch)) { const g = Math.max(3.2, room), L = Math.max(8.5, g / Math.cos(cam.pitch)); to.set(at.x - f.x * g, at.y + Math.sqrt(L * L - g * g), at.z - f.z * g); } } /* 落ちた時、カメラが湯舟のふちの中に入らないように、近くから見る */ S.keepOut(to, at); const k = camReady ? 1 - Math.exp(-dt * 9) : 1; cam.pos.lerp(to, k); cam.at.lerp(at, camReady ? 1 - Math.exp(-dt * 14) : 1); camReady = true; const c = S.cam; if (cam.intro > 0) { cam.intro -= dt; const u = sstep(0, 1, 1 - cam.intro / 2.4), a = V(33, 13.5, 13), b = V(16, 9.6, 0); c.position.lerpVectors(a, cam.pos, u); { const q = Math.sin(Math.PI * u); c.position.y += q * 6; c.position.z += q * 15; } S.keepOut(c.position, cam.at); c.lookAt(b.lerp(cam.at, sstep(0, 1, Math.min(1, (1 - cam.intro / 2.4) * 1.45)))); /* 目は先に自分へ向ける。たて長の画面でも、始まる前に自分が見える */ c.fov = mix(38, fov, u); } else { c.position.copy(cam.pos); c.lookAt(cam.at.clone().addScaledVector(f, 1.6)); c.fov = mix(c.fov, fov + (tScale < 1 ? 3 : 0), 1 - Math.exp(-dt * 6)); }
    { const q = n.nap, on = !!q; cam.cine = clamp(cam.cine + (on ? dt / 1.15 : -dt / .7), 0, 1); if (!q) cam.cine = 0; cam.ctl = null;
      if (cam.cine > 0) { const k = sstep(0, 1, cam.cine), g = clamp(q.s, 0, 1.6), up2 = q.st === 'pop' ? sstep(0, .5, q.t) * 2.2 : q.st === 'calm' ? sstep(0, 1.6, q.t) * (portrait ? 3 : 5) : 0, far = portrait ? 1.12 : 1, sw = Math.sin(tm * .22) * .05 + (portrait ? .66 : .92), A = portrait ? V(19.6 + g * 1.9, 8.9 - g * .5 + up2, -.4) : V(17.2 + g * 1.7, 13.4 - g * .1 + up2, .4), L = V(Math.cos(sw), 0, Math.sin(sw)).multiplyScalar((24.5 + g * (portrait ? 6 : 4.6) + up2 * 1.5) * far); if (!portrait && usingTouch) A.add(V(Math.sin(sw), 0, -Math.cos(sw)).multiplyScalar(4)); L.y = (7.6 + g * 1.2) * (portrait ? 1.7 : 1) + up2 * .2; const P = A.clone().add(L); fwd.set(0, 0, -1).applyQuaternion(c.quaternion); const a0 = c.position.clone().addScaledVector(fwd, 14); c.position.lerp(P, k); S.keepOut(c.position, A); c.lookAt(a0.lerp(A, k)); c.fov = mix(c.fov, portrait ? 66 : 46, k); fwd.set(0, 0, -1).applyQuaternion(c.quaternion); cam.ctl = Math.atan2(fwd.z, fwd.x); } } 
    c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld(); { const show = pineShow(c, S.people.get(me.id).last); cam.pine = mix(cam.pine, show, 1 - Math.exp(-dt * (show < cam.pine ? 14 : 4))); S.iw.fadePine(cam.pine); }
  }
  function titleCam(t) { const c = S.cam, w = innerWidth, h = innerHeight, wide = w > h * 1.15, a = wide ? .62 + Math.sin(t * .07) * .34 : .34 + Math.sin(t * .07) * .20; c.position.set(8 + Math.cos(a) * (wide ? 38 : 42), 13.5 + Math.sin(t * .11) * 2.4, Math.sin(a) * 38); c.lookAt(wide ? V(6, 10.5, 0) : V(10, 11.5, 0)); c.fov = wide ? 40 : 54; if (wide) c.setViewOffset(w, h, -w * .17, 0, w, h); else c.setViewOffset(w, h, 0, -h * .03, w, h); c.updateProjectionMatrix(); }
  function soakCam(t) { const c = S.cam, u = sstep(0, 1, t / 4), wide = innerWidth > innerHeight * 1.15; c.clearViewOffset(); c.position.set(lerp(43, 39, u), lerp(14, 11, u), lerp(24, 17, u)); c.lookAt(V(11, 8.2, 0)); c.fov = wide ? 40 : 62; c.updateProjectionMatrix(); }

  /* ================= 入力 ================= */
  const key = {}, hold = { soft: 0, firm: 0, hold: 0 }, mouse = { soft: false, firm: false }, stick = { x: 0, y: 0, id: null, bx: 0, by: 0 }, latch = { soft: false, firm: false }, used = {}; let once = {}, usingTouch = touchFirst, pads = 0;
  const showPad = v => { usingTouch = v; $('pad').hidden = !v || mode !== 'play'; $('keys').hidden = v; $('hud').classList.toggle('touch', v); };
  /* キー。設定で変えられる。すでに使っているキーを選ぶと、入れかわる */
  const ACT = [['up', '前へ', 'KeyW'], ['down', 'うしろへ', 'KeyS'], ['left', '左へ', 'KeyA'], ['right', '右へ', 'KeyD'], ['soft', 'やさしく', 'KeyJ'], ['firm', 'しっかり', 'KeyK'], ['hold', 'つかまる', 'Space'], ['glow', '光らせる', 'KeyE'], ['wipe', '鏡をふく', 'KeyF'], ['tl', '左を見る', 'KeyQ'], ['tr', '右を見る', 'KeyR'], ['danger', '「あぶない」', 'Digit1'], ['here', '「ここ」', 'Digit2'], ['come', '「来て」', 'Digit3'], ['thanks', '「ありがとう」', 'Digit4']], ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyZ: 'soft', KeyX: 'firm', KeyL: 'hold', ShiftLeft: 'hold', Tab: 'glow' };
  let bind = {}; const keyOf = a => (cfg.keys || {})[a] || ACT.find(q => q[0] === a)[2], keyJa = c => c.startsWith('Key') ? c.slice(3) : c.startsWith('Digit') ? c.slice(5) : { Space: 'スペース', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: '左Shift', ShiftRight: '右Shift', ControlLeft: '左Ctrl', Tab: 'Tab', Enter: 'Enter' }[c] || c;
  const mapKeys = () => { bind = Object.assign({}, ALT); for (const [a] of ACT) bind[keyOf(a)] = a; for (const e of document.querySelectorAll('#keys kbd[data-a]')) e.textContent = e.dataset.a.split(' ').map(a => a === 'ml' ? '左' : a === 'mr' ? '右' : keyJa(keyOf(a))).join(e.dataset.a.startsWith('up') ? ' ' : ' / '); }; mapKeys();
  addEventListener('keydown', e => { if (mode !== 'play' || e.metaKey || e.ctrlKey) return; const b = bind[e.code]; if (b) e.preventDefault(); if (e.repeat) return; if (b) used[b] = 1; key[e.code] = true; if (usingTouch) showPad(false); if ((b === 'soft' || b === 'firm') && cfg.latch) toggle(b); if (b === 'glow') once.glow = 1; if (b === 'wipe') doWipe(); if (['danger', 'here', 'come', 'thanks'].includes(b)) once.sig = b; if (e.code === 'Escape') { if (document.pointerLockElement) document.exitPointerLock(); else quit(); } });
  addEventListener('keyup', e => { key[e.code] = false; }); addEventListener('blur', resetInput); addEventListener('pagehide', resetInput);
  /* 画面を離れた時は、押している物をまとめて空にする。指の対応表とスティックの番号も消さないと、遅れて届いた指離れで数がずれ、次の一押しが効かない。押しっぱなしの設定（latch）は残す */
  const fingers = new Map(), stickUp = () => { stick.id = null; stick.x = stick.y = 0; $('nub').style.transform = $('stick').style.left = $('stick').style.bottom = ''; };
  function resetInput() {
    for (const k in key) key[k] = false; mouse.soft = mouse.firm = false; hold.soft = hold.firm = hold.hold = 0; fingers.clear(); drag = null; stickUp();
    for (const b of document.querySelectorAll('.btn')) b.classList.toggle('on', !!(cfg.latch && latch[b.dataset.k]));
  }
  const toggle = k => { const o = k === 'soft' ? 'firm' : 'soft'; latch[k] = !latch[k]; if (latch[k]) latch[o] = false; $('b-' + k).classList.toggle('on', latch[k]); $('b-' + o).classList.remove('on'); };
  const vw = $('view'); vw.addEventListener('contextmenu', e => e.preventDefault());
  let drag = null; vw.addEventListener('pointerdown', e => { if (mode !== 'play') return; if (e.pointerType === 'mouse') { if (usingTouch) showPad(false); if (document.pointerLockElement !== vw && vw.requestPointerLock) { try { const q = vw.requestPointerLock(); if (q && q.catch) q.catch(() => {}); } catch (x) {} } if (e.button === 0) mouse.soft = true; if (e.button === 2) mouse.firm = true; } else { if (!usingTouch) showPad(true); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; } });
  const turn = (dx, dy, k) => { k *= cfg.sens || 1; cam.yaw += dx * k; cam.pitch = clamp(cam.pitch + dy * k * .8 * (cfg.inv ? -1 : 1), -.05, 1.25); cam.man = 1.6; used.look = 1; };
  /* 片方を押したままの、もう片方の押し離しは、pointerdown ではなく pointermove で届く */
  addEventListener('pointermove', e => { if (mode !== 'play') return; if (e.pointerType === 'mouse') { if (mouse.soft || mouse.firm) { mouse.soft = !!(e.buttons & 1); mouse.firm = !!(e.buttons & 2); } if (document.pointerLockElement === vw || e.target === vw) turn(e.movementX, e.movementY, .0032); } else if (drag && drag.id === e.pointerId) { turn(e.clientX - drag.x, e.clientY - drag.y, .0072); drag.x = e.clientX; drag.y = e.clientY; } });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse') mouse.soft = mouse.firm = false; if (drag && drag.id === e.pointerId) drag = null; }); addEventListener('pointercancel', e => { if (drag && drag.id === e.pointerId) drag = null; });
  { const z = $('stickzone'), st = $('stick'), nub = $('nub'), R = 52, set = (x, y) => { let dx = x - stick.bx, dy = y - stick.by, l = Math.hypot(dx, dy) || 1, m = Math.min(1, l / R); dx /= l; dy /= l; stick.x = dx * m; stick.y = -dy * m; nub.style.transform = `translate(${dx * m * R}px,${dy * m * R}px)`; };
    z.addEventListener('pointerdown', e => { if (stick.id != null) return; e.preventDefault(); stick.id = e.pointerId; try { z.setPointerCapture(e.pointerId); } catch (x) {} const r = z.getBoundingClientRect(); stick.bx = e.clientX; stick.by = e.clientY; st.style.left = e.clientX - r.left + 'px'; st.style.bottom = r.bottom - e.clientY - 62 + 'px'; set(e.clientX, e.clientY); });
    z.addEventListener('pointermove', e => { if (e.pointerId === stick.id) set(e.clientX, e.clientY); }); const up = e => { if (e.pointerId === stick.id) stickUp(); }; for (const k of ['pointerup', 'pointercancel']) addEventListener(k, up); z.addEventListener('lostpointercapture', up);
    /* ボタンの間は、指を離さずにすべらせて移れる */
    const on = fingers, press = (id, k) => { const o = on.get(id); if (o === k) return; if (o) { if (o in hold) hold[o]--; if (!(cfg.latch && o !== 'hold') && ![...on].some(([i, q]) => i !== id && q === o)) $('b-' + o).classList.remove('on'); } if (k) { on.set(id, k); if (k in hold) { if (cfg.latch && k !== 'hold') { if (!o) toggle(k); } else $('b-' + k).classList.add('on'); hold[k]++; } else if (k === 'glow') { once.glow = 1; $('b-glow').classList.add('on'); } else { once.sig = k; $('b-' + k).classList.add('on'); } } else on.delete(id); };
    for (const b of document.querySelectorAll('.btn')) { b.addEventListener('pointerdown', e => { e.preventDefault(); if (b.hasPointerCapture && b.hasPointerCapture(e.pointerId)) b.releasePointerCapture(e.pointerId); press(e.pointerId, b.dataset.k); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
    addEventListener('pointermove', e => { if (!on.has(e.pointerId)) return; const q = document.elementFromPoint(e.clientX, e.clientY), b = q && q.closest && q.closest('.btn'); if (b && b.dataset.k in hold && on.get(e.pointerId) in hold) press(e.pointerId, b.dataset.k); }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (on.has(e.pointerId)) press(e.pointerId, null); }); }
  function gamepad() { let g = null; try { g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(q => q && q.connected); } catch (e) {} if (!g) return null; const b = i => g.buttons[i] && g.buttons[i].value > .3, z = v => Math.abs(v) < .16 ? 0 : v; const o = { x: z(g.axes[0] || 0), y: -z(g.axes[1] || 0), lx: z(g.axes[2] || 0), ly: z(g.axes[3] || 0), rt: b(7), lt: b(6), rb: b(5) || b(0), x3: b(2), y4: b(3), up: b(12), rt2: b(15) }; const p = gamepad.p || {}; if (o.y4 && !p.y4) once.glow = used.glow = 1; if (o.x3 && !p.x3) { used.wipe = 1; doWipe(); } if (o.up && !p.up) { once.sig = 'danger'; used.danger = 1; } if (o.rt2 && !p.rt2) { once.sig = 'here'; used.here = 1; } gamepad.p = o; if (o.lx || o.ly) turn(o.lx * 9, o.ly * 7, .0052); if (usingTouch && (o.x || o.y || o.rt)) showPad(false); return o; }
  function readInput(I) {
    let x = stick.x, y = stick.y; const dn = k => Object.keys(bind).some(q => bind[q] === k && key[q]); if (dn('right')) x += 1; if (dn('left')) x -= 1; if (dn('up')) y += 1; if (dn('down')) y -= 1; const g = gamepad(); if (g) { x += g.x; y += g.y; } if (dn('tl')) turn(-7, 0, .005); if (dn('tr')) turn(7, 0, .005); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const cy = cam.ctl == null ? cam.yaw : cam.ctl, c = Math.cos(cy), s = Math.sin(cy); I.x = c * y - s * x; I.z = s * y + c * x;
    I.hold = hold.hold > 0 || dn('hold') || !!(g && g.rb); const lt = cfg.latch; I.firm = lt ? latch.firm : hold.firm > 0 || dn('firm') || mouse.firm || !!(g && g.rt && g.lt); I.soft = !I.firm && (lt ? latch.soft : hold.soft > 0 || dn('soft') || mouse.soft || !!(g && g.rt)); I.glow = !!once.glow; if (once.sig) { n.signal(me, once.sig); if (net) net.sig = [once.sig, (net.sig ? net.sig[1] : 0) + 1]; } once = {};
  }

  /* ================= 助けの札（同じ札は2回まで） ================= */
  const ico = { move: '<svg viewBox="0 0 48 48" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 6v36M6 24h36M18 12l6-6 6 6M18 36l6 6 6-6M12 18l-6 6 6 6M36 18l6 6-6 6"/></svg>', brush: document.querySelector('#b-firm svg').outerHTML, hold: document.querySelector('#b-hold svg').outerHTML, glow: document.querySelector('#b-glow svg').outerHTML, note: '<svg viewBox="0 0 48 48" fill="#ffd98a"><ellipse cx="15" cy="36" rx="8" ry="6"/><ellipse cx="36" cy="32" rx="8" ry="6"/><path d="M20 36V12l24-5v25h-3V15l-18 4v17z"/></svg>', dark: '<svg viewBox="0 0 48 48" fill="none" stroke="#f5f1e8" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h12M18 40h12M16 12c-7 6-7 18 0 24h16c7-6 7-18 0-24zM12 20h24M12 28h24"/><path d="M6 42L42 6" stroke="#e5502e" stroke-width="5"/></svg>', dream: '<svg viewBox="0 0 48 48" fill="none" stroke="#d9b3ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M27 30a14 14 0 11-9-20 11 11 0 009 20z" fill="#ffe9a8" stroke="#ffe9a8"/><path d="M29 10h8l-8 10h8M38 24h6l-6 8h6"/></svg>', zig: '<svg viewBox="0 0 48 48" fill="none" stroke="#9db4ff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 30l9-14 9 15 9-15 10 14"/></svg>' };
  /* 札は1枚ずつ、読み終わるだけ出す。「まだ役に立つか」を ok で持ち、済んだら下げる。先の札が出ている間は、ok を持つ札だけが列で待つ。
     わりこめるのは、いますぐ要る札（8から上）だけ。途中でどかされた札は、数えずに列へもどす。大きな「つかまって！」の間は、時計ごと止める */
  let tipT = 0, tipPri = 0, tipUp = 0, tipGap = 0, tipNow = '', tipCur = null; const tipRun = {}, tipQ = [];
  function tip(id, text, icon, pri, sec, ok, again) {
    if (!cfg.help) return; pri = pri || 1; if (n && n.nap && (pri < 12 || !$('watch').hidden)) return;
    if (!again && ((seen[id] || 0) >= 2 || tipRun[id]) || tipQ.some(q => q.id === id) || (tipT > 0 && tipNow === id)) return;
    const q = { id, text, icon, pri, sec: sec || 4.2, ok, again }, rush = pri >= 8 && (tipT <= 0 || pri > tipPri);
    if (!rush && (tipT > 0 || tipGap > 0 || tipQ.length)) { if (ok) tipWait(q); return; }
    if (tipT > 0 && tipUp < 2.4) { const c = tipCur; if (!c.again) seen[c.id]--; delete tipRun[c.id]; if (c.ok) tipWait(c); }
    tipOn(q);
  }
  const tipDrop = q => { if (!q.again) delete tipRun[q.id]; };
  function tipWait(q) { tipRun[q.id] = 1; tipQ.push(q); if (tipQ.length > 4) tipDrop(tipQ.splice(tipQ.reduce((a, c, i) => c.pri <= tipQ[a].pri ? i : a, 0), 1)[0]); } // いっぱいなら、いちばん急がない札をやめる
  function tipOn(q) {
    tipRun[q.id] = 1; if (!q.again) { seen[q.id] = (seen[q.id] || 0) + 1; store.set('ks-ojama-tip', seen); }
    const i = $('tipi'); i.innerHTML = ico[q.icon] || ''; i.style.backgroundImage = face[q.icon] && !ico[q.icon] ? `url(${face[q.icon]})` : ''; $('tipt').textContent = wb(keyed(q.text)); $('tip').classList.add('on');
    tipT = q.sec; tipPri = q.pri; tipUp = 0; tipNow = q.id; tipCur = q;
  }
  function tipStep(dt) {
    if (tipT > 0) { tipT -= dt; tipUp += dt; if (tipUp > 1 && tipCur.ok && !tipCur.ok(false)) tipT = Math.min(tipT, .25); if (tipT <= 0) { $('tip').classList.remove('on'); tipGap = .3; } return; }
    if (tipGap > 0) { tipGap -= dt; return; }
    while (tipQ.length) { const q = tipQ.splice(tipQ.reduce((a, c, i) => c.pri > tipQ[a].pri ? i : a, 0), 1)[0]; if (q.ok(true)) { tipOn(q); return; } tipDrop(q); }
  }
  function tipClear() { tipQ.length = 0; tipT = tipGap = 0; $('tip').classList.remove('on'); }
  /* 札の中の {glow} は、いまのキーの名前になる（キーは設定で変えられるので、文には書かない）。かっこの中の {glow} は、指で遊ぶ時、かっこごと消える */
  const keyed = t => (usingTouch ? t.replace(/ ?[（(]\{\w+\}[）)]/g, '') : t).replace(/\{(\w+)\}/g, (m, a) => ({ soft: '左ボタン / ', firm: '右ボタン / ' }[a] || '') + keyJa(keyOf(a)));
  const wb = t => t.replace(/([をがはにでとのもてへや])(?=[一-龠ァ-ヶ「0-9０-９])/g, '$1\u200b'); // 言葉のまん中で折り返さないように、文節の切れ目に印を入れる
  let sayT = 0; function say(t) { if (mode === 'paper') { const p = $('p-say'); p.textContent = t; p.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { p.hidden = true; }, 5000); return; } /* 朝刊の間は、遊ぶ画面ごとかくれているので、朝刊の上に出す */ const e = $('say'); e.classList.remove('on'); e.style.fontSize = ''; e.textContent = t; const w = e.offsetWidth, m = innerWidth * .9 - 8; if (w > m) e.style.fontSize = parseFloat(getComputedStyle(e).fontSize) * m / w + 'px'; e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => e.classList.remove('on'), 1700); }
  const w2 = (a, b) => usingTouch ? a : b;

  /* ================= お客さま帳：体の地図 ================= */
  const ZP = { tail: 'M6 54 Q24 38 50 37 L50 67 Q24 68 6 54Z', hindleg: 'M50 10h31v25H50zM50 69h31v25H50z', back_lower: 'M50 35h35v34H50z', back_mid: 'M85 35h33v34H85z', back_upper: 'M118 35h29v34h-29z', flank_far: 'M81 6h42v29H81z', flank_near: 'M81 69h42v29H81z', shoulder_far: 'M123 6h36v29h-36z', shoulder_near: 'M123 69h36v29h-36z', neck: 'M147 35h28v34h-28z', head: 'M175 28h45v48h-45z' }, ZC = { tail: [33, 53], hindleg: [65, 22], back_lower: [67, 52], back_mid: [101, 52], back_upper: [132, 52], flank_far: [101, 22], flank_near: [101, 82], shoulder_far: [139, 23], shoulder_near: [139, 81], neck: [161, 52], head: [194, 52] };
  const mapXY = p => { const f = [[-25, 4], [-16, 50], [-8, 85], [0, 118], [8, 150], [13, 175], [19, 206]]; let x = 206; for (let i = 1; i < f.length; i++) if (p.x < f[i][0]) { x = lerp(f[i - 1][1], f[i][1], clamp((p.x - f[i - 1][0]) / (f[i][0] - f[i - 1][0]), 0, 1)); break; } return [x, 52 + clamp(p.th / 1.35, -1, 1) * 42]; };
  function mapInit() { $('map').innerHTML = '<defs><clipPath id="cp"><path d="M4 53 Q28 34 48 32 Q58 7 104 7 Q150 7 164 24 Q172 30 178 30 Q214 26 216 52 Q214 78 178 74 Q172 74 164 80 Q150 97 104 97 Q58 97 48 72 Q28 70 4 53Z"/></clipPath></defs><g clip-path="url(#cp)">' + n.zones.map(z => `<path d="${ZP[z.id]}" id="z-${z.id}" stroke="#2a1f12" stroke-width="1.6"/>`).join('') + '</g><path d="M4 53 Q28 34 48 32 Q58 7 104 7 Q150 7 164 24 Q172 30 178 30 Q214 26 216 52 Q214 78 178 74 Q172 74 164 80 Q150 97 104 97 Q58 97 48 72 Q28 70 4 53Z" fill="none" stroke="#2a1f12" stroke-width="3.4"/><g id="zi"></g><g id="zd"></g>'; mapT = 0; }
  const star = (x, y, r) => { let d = ''; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? r * .45 : r; d += (i ? 'L' : 'M') + (x + Math.sin(a) * q).toFixed(1) + ' ' + (y - Math.cos(a) * q).toFixed(1); } return d + 'Z'; };
  const shared = () => net && net.board && net.board.shown;
  const cleanText = pct => { $('clean').textContent = 'きれい ' + pct + '%'; };
  function boardHud(pct, sec, count) {
    cleanText(pct); clockText(sec);
    if (count != null) askHud(false, count);
  }
  let mapT = 0, sweetKnown = {}; function mapDraw(dt) {
    mapT -= dt; if (mapT > 0) return; mapT = .12; if (!shared() && n.t > 3 && !n.nap) askHud(); let ic = ''; const mixc = (a, b, k) => 'rgb(' + a.map((v, i) => Math.round(lerp(v, b[i], k))).join() + ')';
    n.zones.forEach((z, i) => { const e = $('z-' + z.id); if (!e) return; if (z.kind === 'NoTouch') { e.setAttribute('fill', '#c9c3d6'); const [x, y] = ZC.head; ic += `<path d="M${x - 8} ${y}q8 7 16 0" fill="none" stroke="#5b5570" stroke-width="3" stroke-linecap="round"/>`; return; } const d = clamp(z.left / 100, 0, 1); e.setAttribute('fill', mixc([224, 240, 236], [126, 104, 66], sstep(0, 1, d))); const [x, y] = ZC[z.id], k = n.book[i]; if (n.k.dream > 0) { if (k) ic += `<circle cx="${x}" cy="${y}" r="9" fill="#8f5fd0" stroke="#fff" stroke-width="2"/><path d="M${x - 3} ${y - 2.5}a3.2 3.2 0 114.6 2.9c-1 .6-1.4 1.1-1.4 2.2M${x + .2} ${y + 5.4}v.2" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`; return; } if (sweetKnown[i]) ic += `<path d="${star(x + 11, y - 9, 7)}" fill="#f3b431" stroke="#2a1f12" stroke-width="1.4"/>`; if (k === 'soft') ic += `<circle cx="${x}" cy="${y}" r="8.5" fill="#2f9d92" stroke="#fff" stroke-width="2"/>`; else if (k === 'firm') ic += `<rect x="${x - 8}" y="${y - 8}" width="16" height="16" rx="2" fill="#e5502e" stroke="#fff" stroke-width="2"/>`; });
    $('zi').innerHTML = ic; let dt2 = ''; for (const o of n.oj) if (!o.calm && (o.kind !== 'muzumuzu' || o.found)) { const [x, y] = mapXY(o); dt2 += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="#ff7f9d" stroke="#2a1f12" stroke-width="1.6"/>`; } if (n.nap && (n.nap.st === 'doze' || n.nap.st === 'blow')) { const [x, y] = mapXY({ x: n.nap.x, th: n.nap.th }), r = 10 + 2.5 * Math.sin(performance.now() / 130); dt2 += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#ffce3a" fill-opacity=".55" stroke="#fff" stroke-width="3"/>`; } for (const p of n.players) { if (p.mode === 'air' || p.mode === 'swim' || p.mode === 'carried') continue; const [x, y] = mapXY(p); dt2 += p === me ? `<path d="M${x.toFixed(1)} ${(y - 9).toFixed(1)}l7 9-7 9-7-9z" fill="${KCrew.COL[p.col]}" stroke="#131a30" stroke-width="2.4"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.4" fill="${p.tawashi ? '#8a5a31' : KCrew.COL[p.col]}" stroke="#fff" stroke-width="1.4"/>`; } $('zd').innerHTML = dt2; if (!shared()) cleanText(Math.round(n.clean() * 100));
  }
  /* 鏡と月 */
  const mirror = { x: 0, y: 0, s: 130 }; const inset = (() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) 0 0'; document.body.append(d); return () => { const c = getComputedStyle(d); return [parseFloat(c.paddingTop) || 0, parseFloat(c.paddingRight) || 0]; }; })();
  function layout() { const w = innerWidth, h = innerHeight; S.size(w, h, dpr); const [it, ir] = inset(), s = Math.round(clamp(Math.min(w, h) * .25, 96, 176)); mirror.s = s; mirror.x = w - s - 24 - ir; mirror.y = 24 + it; const r = $('ring').style; r.left = mirror.x + 'px'; r.top = mirror.y + 'px'; r.width = r.height = s + 'px'; } addEventListener('resize', layout); layout();
  let ckS = -1;
  function clockText(s) {
    if (s === ckS) return;
    ckS = s; $('clock').textContent = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0');
    $('clock').classList.toggle('last', s <= 20);
  }
  function clock() {
    const u = n.t / n.o.sec;
    if (!shared()) clockText(Math.ceil(Math.max(0, n.o.sec - n.t)));
    $('arc').setAttribute('stroke-dasharray', (100 * (1 - u)).toFixed(2) + ' 100'); const a = (1 - u) * 6.28318 - Math.PI / 2; $('moon').setAttribute('transform', `translate(${(Math.cos(a) * 57).toFixed(1)} ${(Math.sin(a) * 57).toFixed(1)})`);
  }

  /* 画面の外にいるおじゃまは、画面のふちに、顔と矢印で出す。取られたブラシ、いちばん近いおじゃま2匹まで */
  const EG = [0, 1, 2].map(() => { const e = document.createElement('div'); e.className = 'eg'; e.hidden = true; e.innerHTML = '<u></u><i></i>'; $('edges').append(e); return { e, k: '', x: 0, y: 0, on: false }; }), egv = V();
  /* 印の中心が入ってはいけない所。向きを少しずつ左右へずらし、それでもだめなら内がわへ寄せて、空いた所をさがす */
  const EUI = ['book', 'ring', 'quit', 'mic', 'rent', 'fx', 'tip', 'say', 'warnt', 'stick', 'b-hold', 'b-soft', 'b-firm', 'b-glow', 'b-danger', 'b-here']; let edgeUI = [], edgeT = 0;
  function edgeSpot(dx, dy, cx, cy, X1, Y0, Y1, q) {
    const a0 = Math.atan2(dy, dx), at = (a, k) => { const c = Math.cos(a), s = Math.sin(a), l = Math.min((X1 - cx) / Math.max(.001, Math.abs(c)), (s > 0 ? Y1 - cy : cy - Y0) / Math.max(.001, Math.abs(s))) * k; return [cx + c * l, cy + s * l]; };
    for (const k of [1, .85, .7, .55, .4]) for (let i = 0; i < 15; i++) for (const g of i ? [q.g || 1, -(q.g || 1)] : [1]) { const p = at(a0 + g * i * .13, k); if (edgeUI.every(r => p[0] < r[0] || p[0] > r[2] || p[1] < r[1] || p[1] > r[3])) { if (i) q.g = g; return p; } }
    return at(a0, 1);
  }
  function edgeHud(dt) {
    const top = innerHeight > innerWidth ? .52 : .8, L = [], off = q => { q.project(S.cam); const back = q.z > 1, x = back ? -q.x : q.x, y = back ? -q.y : q.y; return !back && Math.abs(x) < .94 && y > -.98 && y < top ? null : { x, y, back }; }; // たて長の画面は、上の欄の裏も「見えない所」
    if (!n.nap && cam.intro <= 0 && cfg.help) {
      for (const q of n.items || []) if (q.st === 'wait') { S.iw.place(q.x, q.th, 1.4, egv); const d = egv.distanceTo(S.people.get(me.id).last), a = off(egv); if (a) L.push(Object.assign(a, { k: 'oke', d: 60 + d })); }
      const ki = n.fx.kiki; if (ki) { S.iw.place(ki.x, ki.th, 3, egv); const d = egv.distanceTo(S.people.get(me.id).last), a = off(egv); if (a) L.push(Object.assign(a, { k: 'note', d: 50 + d })); }
    }
    if (!n.nap && cam.intro <= 0 && cfg.help) for (const o of n.oj) { const v = S.ojv.get(o.id); if (!v || o.gone || o.calm || !(o.kind === 'muzumuzu' ? o.found || o.st === 'tell' || o.st === 'sweep' : o.busy || o.st === 'tell')) continue; const hot = o.kind === 'kamome' && o.p === me.id; if (o.kind === 'muzumuzu') S.iw.place(o.x, o.th, .4, egv); else egv.copy(v.G.position); const d = egv.distanceTo(S.people.get(me.id).last); if (d > 30 && !hot) continue; const a = off(egv); if (a) L.push(Object.assign(a, { k: o.kind, d: hot ? -1 : d, hot })); }
    if (L.length && (edgeT -= dt) <= 0) { edgeT = .2; edgeUI = EUI.map(i => $(i)).filter(e => e && (e.checkVisibility ? e.checkVisibility({ opacityProperty: true }) : e.getClientRects().length > 0)).map(e => { let b = e; if (e.id === 'warnt') { b = document.createRange(); b.selectNodeContents(e); } const r = b.getBoundingClientRect(), g = e.id === 'ring' ? 40 : 25; return [r.left - g, r.top - g, r.right + g, r.bottom + g]; }); { const q = egv.copy(S.people.get(me.id).last); q.y += 1.3; q.project(S.cam); const x = (q.x + 1) * innerWidth / 2, y = (1 - q.y) * innerHeight / 2; edgeUI.push([x - 58, y - 66, x + 58, y + 66]); } } // 自分の体の上にも置かない
    L.sort((a, b) => a.d - b.d); const w = innerWidth, h = innerHeight, tall = h > w, X0 = 34, X1 = w - 34, Y0 = tall ? h * .37 : 120, Y1 = tall ? h * .72 : h - 130, cx = w / 2, cy = tall ? h * .5 : (Y0 + Y1) / 2;
    EG.forEach((q, i) => { const a = L[i]; if (!a) { if (q.on) { q.on = false; q.e.hidden = true; } return; } let dx = a.x * w / 2, dy = -a.y * h / 2; if (a.back && Math.abs(dx) < w * .2) dx = dx < 0 ? -w : w; const [x, y] = edgeSpot(dx, dy, cx, cy, X1, Y0, Y1, q), u = q.on && q.k === a.k ? 1 - Math.exp(-dt * 14) : 1; q.x += (x - q.x) * u; q.y += (y - q.y) * u; if (q.k !== a.k) { q.k = a.k; if (a.k === 'note' && !face.note && S.pin) face.note = S.pin.material.map.image.toDataURL(); q.e.lastChild.style.backgroundImage = face[a.k] ? `url(${face[a.k]})` : ''; } if (!q.on) { q.on = true; q.e.hidden = false; } q.e.classList.toggle('hot', !!a.hot); q.e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; q.e.firstChild.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`; });
  }

  /* 番台の道具：効いている間の札 */
  const IT = { yuzu: ['ゆず玉', '湯にゆずがうかぶ30秒、機嫌が上がりやすく、下がりにくい', '<svg viewBox="0 0 48 48"><circle cx="24" cy="27" r="16" fill="#ffd23a" stroke="#2a1f12" stroke-width="3"/><path d="M25 12c2-6 8-8 14-7-1 6-7 10-14 7z" fill="#5b9a45" stroke="#2a1f12" stroke-width="2.4"/></svg>'], milk: ['風呂上がりの牛乳', '飲んだ人だけ15秒、足が速くなる', '<svg viewBox="0 0 48 48"><path d="M19 13h10v6c0 3 6 5 6 11v11a4 4 0 01-4 4H17a4 4 0 01-4-4V30c0-6 6-8 6-11z" fill="#fbf8ee" stroke="#2a1f12" stroke-width="3"/><path d="M13 29h22v7H13z" fill="#4fb3a9"/><path d="M17 5h14v8H17z" fill="#e5502e" stroke="#2a1f12" stroke-width="3"/></svg>'], kiki: ['聞き筒', 'のどの音で、残っている大好きな所が分かる', '<svg viewBox="0 0 48 48"><path d="M10 34L32 12l8 8-22 22z" fill="#b9c86a" stroke="#2a1f12" stroke-width="3" stroke-linejoin="round"/><path d="M18 26l8 8M25 19l8 8" stroke="#6f8238" stroke-width="3"/></svg>'] };
  const NOBRUSH = `<span class="bad"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"><path d="M37 6L22 25M10 25l21 8-3 7L7 32zM10 34l-2 6M17 37l-2 6M24 40l-1 5"/><path d="M8 8l32 32" stroke="#e5502e" stroke-width="6"/></svg>ブラシなし</span>`;
  let fxK = ''; function fxDraw() { const L = []; if (n.fx.yuzu > 0) L.push(['yuzu', n.fx.yuzu]); if (me.milk > 0) L.push(['milk', me.milk]); if (n.fx.kiki) L.push(['kiki', n.fx.kiki.t]); const k = L.map(a => a[0] + Math.ceil(a[1])).join() + (me.brush ? '' : '!'); if (k === fxK) return; fxK = k; $('fx').innerHTML = (me.brush ? '' : NOBRUSH) + L.map(([a, s]) => `<span aria-label="${IT[a][0]} あと${Math.ceil(s)}秒">${IT[a][2]}${Math.ceil(s)}秒</span>`).join(''); }
  /* 湯気の夜：鏡がくもる。指でこするか、F を押すと晴れる */
  const FG = 30, fg = new Float32Array(FG * FG), fcv = $('fog'), fcx = fcv.getContext('2d'), fim = fcx.createImageData(FG, FG), fno = fg.map((v, i) => { const x = i % FG, y = i / FG | 0; return 1 + .42 * Math.sin(x * .31 + 1.2) * Math.cos(y * .27 + .6) + .2 * Math.sin(x * .6 + y * .5); }); let wipe = 0, rubId = null, fgMx = 0; for (let i = 0; i < FG * FG; i++) { fim.data[i * 4] = 226; fim.data[i * 4 + 1] = 235; fim.data[i * 4 + 2] = 250; }
  function rub(e) { const r = fcv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * FG, y = (e.clientY - r.top) / r.height * FG; let any = 0; for (let i = 0; i < FG * FG; i++) { const d = Math.hypot(i % FG + .5 - x, (i / FG | 0) + .5 - y); if (d < 7) { if (fg[i] > .2) any = 1; fg[i] *= sstep(3, 7, d) * .9; } } if (any && snd && ac.state === 'running' && Math.random() < .25) snd.play('squeak', ac.currentTime, 1); }
  fcv.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); rubId = e.pointerId; rub(e); }); addEventListener('pointermove', e => { if (e.pointerId === rubId) rub(e); }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (e.pointerId === rubId) rubId = null; });
  const doWipe = () => { if (fcv.hidden || wipe > 0) return; wipe = .42; if (snd && ac.state === 'running') { snd.play('squeak', ac.currentTime, 1); snd.play('squeak', ac.currentTime + .16, 1); } };
  function fogStep(dt) {
    const yu = n.oj.some(o => o.kind === 'yubozu' && o.st === 'sit'), to = yu ? 1 : n.w.fog ? .94 : 0, rate = yu ? .34 : .075; let mx = 0; const a = 1 - wipe / .42; if (wipe > 0) { wipe = Math.max(0, wipe - dt); const b = 1 - wipe / .42; for (let i = 0; i < FG * FG; i++) { const s = (i % FG + (i / FG | 0) * .7) / (FG * 1.7); if (s > a - .24 && s < b + .06) fg[i] *= .12; } }
    if (!to && fcv.hidden) return; for (let i = 0; i < FG * FG; i++) { const q = fg[i]; fg[i] = to > q ? Math.min(to, q + dt * rate * fno[i]) : Math.max(to, q - dt * .4); if (fg[i] > mx) mx = fg[i]; fim.data[i * 4 + 3] = 246 * sstep(.02, .95, fg[i]); } fcx.putImageData(fim, 0, 0); fcv.hidden = mx < .03; $('k-wipe').hidden = !to && fcv.hidden; fgMx = mx; if (mx > .75) tip('fog', w2('鏡がくもりました。指でこすって、ふく', '鏡がくもりました。{wipe} を押すと、ふけます'), 'yubozu', 4, 4.6, () => fgMx > .3 && !fcv.hidden);
  }

  /* ================= 夜を始める、終える ================= */
  let net = null, meet = null, quitT = 0, endT = 0, best = null, snapQ = null, rec = null, lastRep = null, day = recs.length + 1;
  const mist = f => { $('mist').classList.add('on'); setTimeout(() => { f(); $('mist').classList.remove('on'); }, 330); };
  function condText(c) { if (c.night === 'yukkuri') c = Object.assign({}, c, { sec: 600, ojama: 'none' }); const oj = { none: 'なし', few: 'すこし', some: 'ふつう', many: 'たくさん' }[c.ojama]; return `今夜：${NIGHT[c.night][0]}　${C.NIGHTS[c.night].kinds ? '' : `おじゃま：${oj}　`}反応：${c.react ? 'あり' : 'なし'}　タワシ：${c.taw}体　${c.sec}秒`; }
  const optsOf = () => Object.assign({ people: 1, tawashi: cfg.taw, sec: cfg.sec, reactions: cfg.react, ojama: cfg.ojama, kinds: { kamome: cfg.kamome, muzumuzu: cfg.muzumuzu, mame: cfg.mame, akaname: cfg.akaname, yubozu: cfg.yubozu }, night: cfg.night, items: cfg.items && cfg.react, shuffle: cfg.shuffle, nap: cfg.react }, cfg.night === 'yukkuri' ? { sec: 600, ojama: 'none' } : null); // ゆっくりの夜は、札の長さとおじゃまを上書きする
  /* ================= 家賃の日まで：3晩ごとに家賃を払う（規則は week.js） ================= */
  const KW = window.KWeek, yen = KNapView.yen, book = { wk: null, best: 0, top: 0 }; let wk = null, till = null, votes = {};
  /* 週の記録。書きかえる前に、1つ前の物を残す。読めない時は、そちらから始める */
  { let raw = null, b = null, bad = false; try { raw = localStorage.getItem('ks-ojama-week'); b = JSON.parse(raw); } catch (e) { bad = true; } if (b && typeof b === 'object' && !Array.isArray(b)) { for (const k of ['best', 'top']) if (typeof b[k] === 'number' && isFinite(b[k]) && b[k] >= 0) book[k] = b[k]; book.wk = KW.mend(b.wk); if (b.wk != null && !book.wk) bad = true; } else if (raw && raw !== 'null') bad = true; if (bad) { const o = store.get('ks-ojama-week-1', null); if (o && typeof o === 'object') { book.wk = KW.mend(o.wk); book.best = Math.max(book.best, +o.best || 0); book.top = Math.max(book.top, +o.top || 0); } } }
  const keep = () => { if (!net) book.wk = wk; const o = store.get('ks-ojama-week', null); if (o && (o.wk == null || KW.mend(o.wk))) store.set('ks-ojama-week-1', o); store.set('ks-ojama-week', book); }, copyWk = w => JSON.parse(JSON.stringify(w));
  const weekOpts = people => Object.assign(optsOf(), KW.night(wk), { people: people || 1, tawashi: Math.max(0, Math.min(2, 6 - (people || 1))), kinds: { kamome: true, muzumuzu: true, mame: true, akaname: true, yubozu: false }, wk: copyWk(wk) });
  const nameOf = w => w.tawashi ? 'タワシ' + ['1号', '2号', '3号'][+w.col.slice(-1)] : me && w.id === me.id ? 'あなた' : { shu: '朱', seiji: '青緑', ai: '藍', shiro: '白', yuzu: '黄', shobu: '紫', momo: '桃', matcha: '抹茶' }[w.col];
  const rentOk = w => { const more = Math.ceil((w.rent * 1.5 - w.money) / 10) * 10; return w.money < w.rent ? '' : more > 0 ? '家賃OK。大入りまで ' + yen(more) : '家賃OK。大入り！'; }; // 家賃がたまった後は「あと ¥0」と書かず、次の目当てを書く
  function rentHud() { const e = $('rent'); e.hidden = !wk; if (!wk) return; $('rw').textContent = `${wk.w}週目・${wk.d}晩め`; $('rm').textContent = rentOk(wk) || '家賃まで ' + yen(wk.rent - wk.money); $('rb').style.width = Math.min(100, 100 * wk.money / wk.rent) + '%'; askHud(true); }
  /* 鼻ちょうちんの間だけ出る、自分の分の札 */
  const moreHint = () => { const e = $('paper'); $('p-more').hidden = !(e.scrollHeight - e.scrollTop - e.clientHeight > 36); }; $('p-more').onclick = () => $('paper').scrollTo({ top: 9999, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); $('paper').addEventListener('scroll', moreHint, { passive: true });
  let nbK = '', wnK = '', akK = '';
  /* 大きな字のすぐ下に、何が来るかを毎回出す。回数の限りが無いので、続けて2つ来ても、わけが分かる */
  const PERIL = { sleepy_roll: 'あくびは、寝返りの合図', giggle_shake: '笑いだしたら、ゆれる合図', tail_slap: 'しっぽが来ます', itch: '後ろ足が来ます', gull: 'カモメが、ブラシをねらっています' };
  function warnHud(why, stay) { const k = why ? why + (stay ? 1 : 0) : ''; if (k === wnK) return; wnK = k; $('warn').classList.toggle('on', !!k); $('warn').classList.toggle('stay', !!stay); if (k) { $('warnb').textContent = stay ? 'はなさないで！' : 'つかまって！'; $('warnw').textContent = PERIL[why]; } }
  const napHot = () => { const q = n.nap; return !!q && q.st === 'blow' && q.fear > .45 && me.mode !== 'hold' && (q.u[n.players.indexOf(me)] || 0) > .3; };
  /* 注文が、いまいくつ進んだか */
  const askNow = () => { const A = wk && KW.ASK[wk.now.ask]; if (!A || !A.now) return null; const q = A.now(n); if (net && !net.host) { if (n.askNow == null) return null; q[0] = n.askNow; } return q; };
  function askHud(first, count) { if (!wk) return; const A = KW.ASK[wk.now.ask], q = first ? null : askNow(); if (q && count != null) q[0] = count; const k = A ? wk.now.ask + (q ? q[0] : '') : ''; if (!first && k === akK) return; if (!first && q && q[0] > 0 && !q[2] && akK) { const e = $('rk'); e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); } const was = akK; akK = k; const done = !!q && q[0] >= q[1], u = q && q[2] || ''; if (done && !u && was && was !== wk.now.ask && !$('rk').classList.contains('done') && snd && ac.state === 'running') snd.play('coins', ac.currentTime + .18, .8); /* 数がそろった時に、1回だけ */ $('rk').textContent = A ? wb(`お客の注文：${A.ja}${q ? `　${Math.min(q[0], q[1])}${u}/${q[1]}${u}` : ''}　+${yen(A.pay * (wk.up.note ? 2 : 1))}`) : ''; $('rk').classList.toggle('done', done); }
  // 通知を見逃しても、番台の最後の写しから誰のいくらかを描き直す。
  let watchCall = null;
  const markOf = p => p.tawashi ? '#8a5a31' : KCrew.COL[p.col]; // 人の色。タワシは3体とも茶色
  function watchSignal(e) {
    // タワシの自発的な声は頭上に残す。札の操作案内を替えるのは人の合図だけ。
    if (e.kind !== 'danger' || e.bot) return;
    const w = n.napWatch(), from = n.players.find(p => p.id === e.p);
    if (w && w.kept === null && from && !from.tawashi && from !== w.p) {
      watchCall = { to: w.p, from, col: from.col, until: n.t + 1.6 };
    }
  }
  function watchHud() {
    const el = $('watch'), q = n.nap;
    const w = q && q.st !== 'calm' && n.napWatch(), live = w && w.kept === null;
    if (!w && el.hidden && !watchCall) return;
    if (!live || (watchCall && (watchCall.to !== w.p || watchCall.from.col !== watchCall.col || n.t > watchCall.until))) watchCall = null;
    if (el.hidden !== !w) {
      el.hidden = !w; $('hud').classList.toggle('watching', !!w);
    }
    const other = live && w.p !== me;
    $('b-danger').classList.toggle('call', !!(other && cfg.help));
    if (!w) return;
    const mine = w.p === me, lost = !live && w.v - w.kept;
    const state = live ? mine ? 'self' : 'live' : lost ? 'lost' : 'kept';
    const label = live ? '泡の中' : w.kept ? '受けとった' : 'もらえなかった';
    const name = other ? '最後は ' + nameOf(w.p) : live ? 'あなたが最後！' : nameOf(w.p);
    let hint = '', msg;
    // 先にもらってから手を離せば、人が飛んでもその分は残る。
    if (!live && !lost) msg = q.st === 'pop' ? 'お代は無事！' : 'つかまった！';
    else if (!live) msg = w.kept ? yen(lost) + 'は湯へ' : '空へ飛んだ！';
    else if (watchCall) msg = nameOf(watchCall.from) + '「あぶない！」';
    else if (mine) msg = 'まだこする？ つかまる？';
    else if (cfg.help) {
      hint = usingTouch ? '!' : keyJa(keyOf('danger')) + (gamepad.p ? ' / ↑' : '');
      msg = '「あぶない」の合図';
    } else msg = 'まだいく？';
    const amount = live ? w.v : w.kept || w.v;
    const set = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
    if (el.dataset.state !== state) el.dataset.state = state;
    const pin = $('watch-pin'), color = markOf(w.p);
    if (pin.getAttribute('fill') !== color) pin.setAttribute('fill', color);
    set('watch-name', name); set('watch-key', hint); set('watch-msg', msg);
    const key = $('watch-key'), cash = $('watch-money');
    if (key.hidden !== !hint) key.hidden = !hint;
    key.classList.toggle('alert', hint === '!');
    if (cash.hidden !== (live && mine)) cash.hidden = live && mine;
    if (!cash.hidden) {
      set('watch-label', label);
      if (cash.amount !== amount) { cash.amount = amount; set('watch-value', yen(amount)); }
    }
  }
  /* 棚の品が、いま自分のお代に効いている分。名前と倍率 */
  function napGain(q) { const up = n.o.up || {}, held = n.players.filter(p => !p.gone && p.mode === 'hold').length; if (q.st !== 'blow' || me.mode === 'hold') return ''; return [up.drum && q.solo === me.id && `${KW.SHELF.drum[0]} ×2`, up.tip && held && `${KW.SHELF.tip[0]} ×${Math.round(10 + 2 * held) / 10}`].filter(Boolean).map(t => `<em>${t}</em>`).join(''); }
  function napHud() {
    watchHud();
    const q = n.nap, on = !!q && (q.st === 'blow' || q.st === 'doze'); $('napbar').hidden = !on; $('hud').classList.toggle('nap', !!q); $('clock').hidden = !!q; if (!on) return; const i = n.players.indexOf(me), u = q.u[i] || 0, v = u ? n.potOf(u) : 0, got = q.got[i] || 0, rub = me.act !== 'none' && n.napSpot(me); if (q.age > .4 && q.t < 3) tip('nap', 'みんなで、足もとのツボをこする。鼻ちょうちんの中に、みんなのお代がたまります', 'iwao', 12, 4.2); if (q.st === 'blow') { if (v >= 150) tip('nap2', '「つかまる」（{hold}）で、自分の分をもらえます。割れたら、つかまっていない人は飛びます', 'hold', 12, 5.4, () => !!n.nap && n.nap.st === 'blow' && !(n.nap.got[n.players.indexOf(me)] > 0)); else if (q.t > 4.5 && !got && !v) tip('nap3', w2('「しっかり」を押しながら動くと、自分の分がたまります', 'ボタンを押しながら動くと、自分の分がたまります'), 'brush', 13, 4.4); } const hot = napHot(), txt = q.st === 'doze' ? '光るツボで、こする' : me.mode === 'hold' ? '割れても、とばされない' : hot ? 'ふるえてきた。割れるかも' : v ? w2('「つかまる」で、自分の分をもらう', keyed('{hold}で、自分の分をもらう')) : got ? n.players.every((p, j) => q.got[j] > 0 && !q.u[j]) ? 'みんな、つかまった' : 'これは無事。こすれば、また増える' : rub ? 'たまっています' : 'ツボをこすると、たまる', gain = napGain(q), k = v + '/' + got + txt + gain;
    if (k === nbK) return; nbK = k; $('nv').textContent = yen(got && !v ? got : v); $('nl').innerHTML = (!got ? '自分の分' : v ? `もらった ${yen(got)}・つぎの分` : 'もらった') + gain; $('nh').textContent = txt; $('napbar').classList.toggle('safe', q.st === 'blow' && me.mode === 'hold'); $('napbar').classList.toggle('hot', hot); $('napbar').classList.toggle('sh', hot && cfg.shake);
  }
  function bankPop(e) {
    const w = n.napWatch();
    if (w && w.p.id === e.p && w.kept === e.v) return;
    const p = n.players.find(q => q.id === e.p); if (!p) return; const d = document.createElement('div'); d.innerHTML = '<u></u><span></span><b></b>'; d.children[0].style.background = markOf(p); d.children[1].textContent = nameOf(p) + 'の分'; d.children[2].textContent = '+' + yen(e.v); if (p === me) d.className = 'me'; $('pops').append(d); setTimeout(() => d.remove(), 2300); while ($('pops').children.length > 5) $('pops').firstChild.remove(); }
  function audioOn() { if (!cfg.snd) { if (ac) ac.suspend(); return; } if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); snd = new KSound(ac); } catch (e) { ac = null; return; } } if (ac.state === 'suspended') ac.resume(); if (snd) snd.musicOn = cfg.bgm; }
  /* 招待リンクで入った人は、何も押さないうちに音の用意が済み、止まったままになる。最初に触った時に鳴らす */
  for (const t of ['pointerdown', 'pointerup', 'keydown']) addEventListener(t, () => { if (ac && ac.state === 'suspended') audioOn(); }, true);
  function startNight(o, mine) {
    n = new C.Night(Object.assign({ seed: (Math.random() * 1e9) | 0 }, o || optsOf())); wk = o && o.wk ? o.wk : null; till = null; me = n.players[mine || 0]; me.me = true; S.bind(n); S.soak = S.celebrate = false; S.iw.G.position.y = 0; S.calm = !cfg.shake; sweetKnown = {}; mapInit(); best = null; snapQ = null; for (const k in tipRun) delete tipRun[k]; tipClear(); $('warn').classList.remove('on'); wnK = ''; latch.soft = latch.firm = false; for (const b of document.querySelectorAll('.btn')) b.classList.remove('on'); mode = 'play'; camReady = false; cam.yaw = 0; cam.pitch = .60; cam.man = 0; cam.cine = 0; cam.ctl = null; cam.intro = 2.4; acc = 0; tScale = 1; ckS = -1; tm = 0; quitT = 0; for (const i of ['title', 'paper', 'p-say', 'opts', 'recs', 'hows', 'nites', 'logs', 'pick', 'shot']) $(i).hidden = true; $('hud').hidden = false; $('napbar').hidden = true; watchCall = null; watchHud(); $('pops').innerHTML = ''; nbK = ''; $('hud').classList.remove('nap'); $('clock').hidden = false; rentHud(); fg.fill(0); wipe = 0; fcv.hidden = true; fxK = ''; $('fx').innerHTML = ''; $('k-wipe').hidden = !n.w.fog; const nt = n.o.night || 'usual'; if (!recs.length && nt === 'usual') { n.ojNext = 20; n.lastEv = 6; } /* 静けさの14秒も、ここまで延ばす。24秒には番台の道具が来るので、札が重ならないように少し前 */ showPad(usingTouch); $('keys').classList.remove('late'); knownKeys(); const st = n.zones.find(z => z.stiff); say(wk && wk.d === 1 && wk.now.night === 'usual' && wk.w === 1 ? '3晩で、家賃をかせぐ' : nt !== 'usual' ? NIGHT[nt][0] : st ? `今夜のこりは、${st.ja}` : 'イワオ、ご来湯'); if (snd) { snd.next = null; snd.play('kane', ac.currentTime + .05, .7); } if (S.wt < 25) S.wt = 25;
  }
  function toTitle() { resetInput(); S.iw.fadePine(1); if (net) { net.leave(); net = null; } mode = 'title'; if (document.exitPointerLock) document.exitPointerLock(); demo(); for (const i of ['hud', 'pad', 'paper', 'p-say', 'opts', 'recs', 'hows', 'nites', 'logs', 'pick', 'shot']) $(i).hidden = true; $('title').hidden = false; wk = null; titleText(); $('rec').hidden = true; tm = 0; me = null; }
  function titleText() { const b = book.wk; $('start-t').textContent = b ? 'つづきから' : 'のれんをくぐる'; $('fresh').hidden = !b; $('cond').textContent = b ? `${b.w}週目・${b.d}晩め。` + (b.pend === 'paid' ? '家賃を払いました。棚からえらべます' : b.money >= b.rent ? `家賃 ${yen(b.rent)} は、もうたまりました` : `家賃 ${yen(b.rent)} まで、あと ${yen(b.rent - b.money)}`) : `3晩かせいで、家賃 ${yen(KW.rentOf(1))} を払う。${book.best ? `いちばん長くて、${book.best}週` : '払えたら、次の週へ'}`; }
  /* 湯につかる場面は、もう1度おせば朝刊へ。始まってすぐの押し離しは数えない */
  /* 湯につかる場面は、1人の夜なら押して飛ばせる。友だちとの夜は、みんなで同じ時に朝刊を見る。
     朝刊が出てすぐの押しは、朝刊のボタンに渡さない。連打で、読む前に次の夜が始まらないように（連打の間はのびる。長くても2秒） */
  let soakTap = 0, opened = -1e9, shut = -1e9; const skipSoak = () => { if (mode === 'soak' && endT > 1.2 && !net) paper(); }, tooSoon = () => { const t = performance.now(); if (mode !== 'paper' || t > shut) return false; shut = Math.min(opened + 2000, Math.max(shut, t + 450)); return true; };
  addEventListener('pointerdown', () => { soakTap = mode === 'soak' && endT > .8 ? 1 : 0; }, true); addEventListener('pointerup', () => { if (soakTap) { soakTap = 0; skipSoak(); } }, true); addEventListener('click', e => { if (e.isTrusted && tooSoon()) { e.preventDefault(); e.stopPropagation(); } }, true); // iPhone は、絵の上の click を窓まで届けない事があるので、指が離れた時に見る
  addEventListener('keydown', e => { if (!['Space', 'Enter', 'Escape'].includes(e.code) || !(mode === 'soak' || tooSoon())) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) skipSoak(); }); // 同じ押しを、朝刊の「Enterで次へ」に渡さない
  function quit() { if (mode !== 'play') return; if (quitT > 0) { mist(toTitle); return; } quitT = 2.6; say('もう1回おすと、のれんへ'); }
  function finish() { if (mode !== 'play') return; mode = 'soak'; S.iw.fadePine(1); endT = 0; lastRep = n.report(); if (wk) { till = KW.settle(wk, lastRep); if (till.end !== 'shut') { wk.pend = till.end; if (till.end === 'paid') wk.gift = till.gift; } /* 番台を引きつぐ人も、棚と大入りの続きから始められる */ if (!net || net.host) { if (till.end === 'shut') { book.best = Math.max(book.best, wk.w - 1); book.top = Math.max(book.top, wk.all); const w = wk; wk = null; keep(); wk = w; } else { if (till.end === 'paid') book.best = Math.max(book.best, wk.w); keep(); } } } $('napbar').hidden = true; dispatchEvent(new Event('ks-end')); if (document.exitPointerLock) document.exitPointerLock(); $('pad').hidden = true; $('hud').hidden = true; S.soak = true; S.celebrate = true; S.tags = false; for (const p of n.players) { if (p.mode !== 'run') { p.mode = 'run'; p.x = clamp(p.x, -10, 8); p.th = clamp(p.th, -.7, .7); n.place(p); } p.act = 'none'; p.sp = 0; } n.k.re = null; n.k.itch = 0; n.oj = n.oj.filter(o => o.kind === 'mame' && o.st === 'sleep'); if (snapQ) { const q = snapQ; snapQ = null; if (!best || rate(q.kind) > rate(best.kind)) snapNow(q.kind, q.who); } if (!best) snapNow('plain'); if (snd) { const t = ac.currentTime; snd.play('kane', t, 1); snd.play('kane', t + .7, .7); } }
  /* 写真：いちばん笑える瞬間を1枚 */
  const YUP = 'M15 9c-4.4 4.6 4.4 8.6 0 14M24 4.5c-5 5.6 5 10.6 0 17M33 9c-4.4 4.6 4.4 8.6 0 14M9.6 22.5C2.6 32.5 10 42.5 24 42.5s21.4-10 14.4-20', YU = `<svg class="yu" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5.2" stroke-linecap="round" aria-hidden="true"><path d="${YUP}"/></svg>`; // ゆじるし。字だと、機種によって絵文字になる
  const shotCv = document.createElement('canvas'); shotCv.width = 720; shotCv.height = 450; const score = { fling: 4, roll: 6, steal: 5, joy: 3, bitter: 3, sweep: 5, wash: 4, yu: 4, plain: 1, nap: 12, napok: 9, calm: 7 };
  const STAR = { kamome: 'steal', komori: 'wash', akaname: 'bitter', yuge: 'yu', kayugari: 'sweep' }, rate = k => score[k] + (STAR[n.o.night] === k ? 5 : 0); // 特別な夜は、その夜の主役を1面に
  function snap(kind, who, d) { if (best && rate(best.kind) >= rate(kind)) return; if (snapQ && rate(snapQ.kind) >= rate(kind)) return; snapQ = { kind, who, t: d }; }
  function snapNow(kind, who) { const q = who != null && S.people.get(who) ? S.people.get(who).last.clone() : V(2, 18, 0), s = q.z >= 0 ? 1 : -1; let pos, at; if (kind === 'plain') { pos = V(38, 17, 20); at = V(7, 10.5, 0); } else if (kind === 'nap') { const L = n.players.filter(p => p.mode === 'air').map(p => S.people.get(p.id).last).concat([V(23, 11, 0), V(12, 17, 0)]), lo = V(99, 99, 99), hi = V(-99, -99, -99); for (const a of L) { lo.min(a); hi.max(a); } at = lo.clone().add(hi).multiplyScalar(.5); pos = at.clone().add(V(Math.cos(.86), .16, Math.sin(.86)).multiplyScalar(Math.max(15, lo.distanceTo(hi) * .5 / Math.tan(.37) * .98))); S.keepOut(pos, at); } else if (kind === 'calm' || kind === 'napok') { at = V(17, 14.5, 0); pos = V(43, 17, 19); } else if (kind === 'steal' || kind === 'joy' || kind === 'bitter' || kind === 'wash' || kind === 'yu') { const o = n.oj.find(z => z.kind === { steal: 'kamome', joy: 'mame', bitter: 'akaname', wash: 'mame', yu: 'yubozu' }[kind] && (kind !== 'yu' || z.st === 'pop') && (kind !== 'steal' || z.st === 'carry')) || n.oj.find(z => z.kind === { steal: 'kamome', joy: 'mame', bitter: 'akaname', wash: 'mame', yu: 'yubozu' }[kind]), v = o && S.ojv.get(o.id), c = v ? v.pos.clone() : q; at = c.clone().lerp(q, kind === 'steal' ? .5 : .15).add(V(0, .8, 0)); pos = at.clone().add(V(10, 3.2, 7 * s)); S.keepOut(pos, at); } else { at = q.clone().lerp(V(6, 14, 0), .34); pos = V(clamp(q.x + 17, 14, 36), Math.max(9, q.y + 1), q.z + s * 13); } S.photo(shotCv, pos, at, kind === 'plain' ? 40 : 44); best = { kind, who }; }
  const HEAD = { nap: r => [`鼻ちょうちん、割れる。${r.nap.fell}人、空へ`, r.nap.lost ? `${yen(r.nap.lost)}、湯の中へ` : '割れる音、港の外まで'], napok: r => ['鼻ちょうちん、割れる。全員、無事', `大きな音。${yen(r.nap.got)} は、もう手の中`], calm: r => [r.nap.near >= 80 ? '割れる寸前。全員、つかまる' : '鼻ちょうちん、月へのぼる', `泡のお代 ${yen(r.nap.got)}、ぶじに持ち帰る`], roll: ['イワオ、寝返り。見習いら宙を舞う', '大あくびのあと、背中が坂になる'], fling: ['見習い、月へ向かって飛ぶ', '湯船へ一直線。5秒で復帰'], steal: ['カモメ、ブラシを持ち去る', '空飛ぶブラシ、港で目撃'], sweep: ['イワオ、ぼりぼり。背中は大さわぎ', '後ろ足、背中に届く'], joy: ['マメ、泡に飛びこむ', '孫のマメ、背中で大はしゃぎ'], wash: ['マメ、ついに洗われる', '風呂ぎらいのマメ、うたた寝'], bitter: ['垢をなめる妖怪、泡ににがい顔', '泡は苦手。妖怪が証言'], yu: ['湯ぼうず、あおがれて小さくなる', '湯気の正体は、湯ぼうず'], plain: ['静かな夜、イワオ長湯', '今夜も湯けむり、よく立つ'] }, CAP = { nap: '割れた瞬間。つかまっていた人は、無事', napok: '割れた瞬間。全員が、つかまっていた', calm: '月へのぼる、鼻ちょうちん', roll: '寝返りの瞬間。背中にいた人は、だいたい飛んだ', fling: '飛んだ見習い。けがはない', steal: '持ち去りの瞬間。カモメは黙秘', sweep: 'かゆい所に、足が届いた', joy: '泡が大好き。風呂はきらい', wash: '洗いたてのマメ。頭に手ぬぐい', bitter: '泡をなめた直後の表情', yu: 'あおいだ直後。頭に手ぬぐい', plain: '洗い終わりの一枚' };
  const NHEAD = { teiden: ['港じゅう停電。背中の泡だけが光る', 'まっくらの銭湯、手さぐりで営業'], yume: ['イワオ、寝言をいう。内容は不明', '夢の中では、好みが反対と判明'] };
  function paper() {
    $('paper').classList.toggle('wk', !!wk);
    mode = 'paper'; const r = lastRep, k0 = best ? best.kind : 'plain', k = k0.startsWith('nap') && r.nap ? (r.nap.fell ? 'nap' : 'napok') : k0; opened = performance.now(); shut = opened + 900; $('paper').hidden = false; $('paper').scrollTop = 0; $('pday').textContent = till ? `${till.w}週目・${till.d}晩め　${NIGHT[n.o.night || 'usual'][0]}` : `第${day}号　${!n.o.reactions ? 'くらべ用の夜' : (n.o.night || 'usual') !== 'usual' ? NIGHT[n.o.night][0] : '怪獣予報 晴れのちおじゃま'}`; $('phead').textContent = NHEAD[n.o.night] && !k.startsWith('nap') ? NHEAD[n.o.night][(day + r.falls) % 2] : r.onsen === 5 && k === 'plain' ? 'イワオ、極楽。松ぼっくりを置いて帰る' : [].concat(typeof HEAD[k] === 'function' ? HEAD[k](r) : HEAD[k])[(day + r.falls) % 2]; if (till && till.end !== 'next') $('phead').textContent = till.end === 'paid' ? `家賃 ${yen(till.rent)}、払いきる` : `怪獣銭湯、${till.w}週目で店じまい`; $('pcap').textContent = CAP[k]; $('photo').getContext('2d').drawImage(shotCv, 0, 0); if (k === 'calm') moonShot($('photo').getContext('2d')); const y = $('yus'); y.innerHTML = `<i>${YU}</i>`.repeat(5); y.setAttribute('aria-label', `印 5つのうち${r.onsen}つ`);
    [...y.children].forEach((e, i) => { if (i < r.onsen) setTimeout(() => { e.classList.add('on'); if (snd && mode === 'paper') snd.play('stamp', ac.currentTime, .8); }, 500 + i * 330); }); const row = [['きれい', r.clean + '%'], ['イワオの機嫌', n.o.reactions ? (r.mood > 88 ? 'とろとろ' : r.mood > 70 ? 'ごきげん' : r.mood >= 45 ? 'ふつう' : r.mood >= 35 ? 'もやもや' : 'いらいら') : '—'], ['強さが合った', n.o.reactions ? r.read + '%' : '—'], ['みんなで落ちた', r.falls + '回'], ['みんなで耐えた', r.held + '回']]; if (r.saved + r.stolen) row.push(['カモメを防いだ', `${r.saved + r.regained} / ${r.saved + r.stolen}`]); if (n.o.ojama !== 'none') row.push( ['おじゃまを止めた', (r.itch + r.mame + r.akaname + (r.yubozu || 0) + r.saved + r.regained) + '回']); if (r.items) row.push(['使った道具', r.items + 'つ']); if (n.w.wake) row.push(['マメを寝かせた', r.mame + '回']); $('pstat').innerHTML = row.map(a => `<div><dt>${a[0]}</dt><dd>${a[1]}</dd></div>`).join('');
    if (r.nap) r.who.forEach((w, i) => { w.nap = r.nap.by[i] || 0; }); const nm = nameOf, T2 = [['nap', 'かせぎ頭', 300], ['falls', '落ち名人', 2], ['held', 'しがみつき名人', 2], ['sweet', 'ツボさがし', 2], ['dirt', '泡の名人', 60], ['saved', '鳥よけ', 1], ['regained', '取り返し屋', 1], ['itch', 'かゆい所に手', 1], ['mame', '子守', 1], ['aka', '妖怪の先生', 1], ['yu', '湯ぼうず消し', 1]], used = {}, L = []; for (const [f, name, min] of T2) { const w = r.who.filter(q => (q[f] || 0) >= min && (used[q.id] || 0) < 2).sort((a, b) => b[f] - a[f])[0]; if (w) { used[w.id] = (used[w.id] || 0) + 1; L.push(`<li><u style="background:${w.tawashi ? '#8a5a31' : KCrew.COL[w.col]}"></u>${name}：${nm(w)}</li>`); } } $('aw').innerHTML = L.slice(0, 7).join('');
    rec = { d: Date.now(), c: { items: !!n.o.items, night: n.o.night || 'usual', ojama: n.o.ojama, react: n.o.reactions, taw: n.o.tawashi, sec: n.o.sec, kinds: Object.keys(n.o.kinds).filter(q => n.o.kinds[q]), shuffle: n.o.shuffle, people: n.o.people }, r: { onsen: r.onsen, clean: r.clean, mood: r.mood, read: r.read, falls: r.falls, held: r.held, stolen: r.stolen, saved: r.saved, regained: r.regained, itch: r.itch, mame: r.mame, akaname: r.akaname, yubozu: r.yubozu, ojShare: r.ojShare }, v: [] }; recs.push(rec); if (recs.length > 80) recs.shift(); store.set('ks-ojama-rec', recs); day++;
    $('voices').innerHTML = ['笑った', 'もう1回やりたい', '機嫌が読めた', 'いらっとした', 'むずかしい'].map(v => `<button aria-pressed="false">${v}</button>`).join(''); for (const b of $('voices').children) b.onclick = () => { const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); rec.v = [...$('voices').children].filter(q => q.getAttribute('aria-pressed') === 'true').map(q => q.textContent); store.set('ks-ojama-rec', recs); }; tillDraw(); againText(); for (const i of ['p-nite', 'p-opt']) $(i).hidden = !!till; $('p-rec').hidden = $('ask').hidden = true; $('p-mates').hidden = !!net || !meet; setTimeout(() => paperFit(true), 60);
  }
  /* 朝刊の大きいボタンの字。番台を引きついだ時にも、書き直す */
  function againText() { const guest = isGuest(); $('again').textContent = till ? (guest ? (till.end === 'shut' ? '番台を待つ' : '行きたい夜を伝える') : { next: '次の夜へ', paid: '棚からえらぶ', shut: 'もう1回、はじめから' }[till.end]) : guest ? '番台を待つ' : 'もう1回'; }
  /* 「月へのぼる、鼻ちょうちん」の写真に、月と、鼻からのぼっていく泡を焼きこむ。場所は、建物と壁の絵の間の夜空（720×450 の写真の中） */
  function moonShot(x) {
    const orb = (cx, cy, r, stops) => { const g = x.createRadialGradient(cx - r * .3, cy - r * .3, r * .1, cx, cy, r); for (const [t, c] of stops) g.addColorStop(t, c); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
    x.save(); orb(372, 46, 62, [[0, 'rgba(255,236,176,.55)'], [1, 'rgba(255,236,176,0)']]); orb(372, 46, 27, [[0, '#fff8dc'], [1, '#ffdf8a']]);
    for (const [cx, cy, r] of [[356, 122, 31], [398, 186, 11], [430, 226, 7]]) { orb(cx, cy, r, [[0, 'rgba(255,255,255,.62)'], [.6, 'rgba(190,226,255,.26)'], [1, 'rgba(236,246,255,.6)']]); x.lineWidth = Math.max(1.6, r * .09); x.strokeStyle = 'rgba(255,255,255,.95)'; x.stroke(); x.beginPath(); x.arc(cx, cy, r * .68, 3.5, 4.5); x.lineWidth = Math.max(1.4, r * .13); x.stroke(); }
    x.restore();
  }
  /* 週の朝刊は、下のボタンの帯が中身にかぶさる。写真を低くするか、内わけより先にして、今夜のお代を帯の上へ出す。とちゅうで切れる行は帯の下へかくす */
  function paperFit(first) {
    const P = $('paper'), A = P.querySelector('article'), c = $('photo'), row = P.querySelector('.row'), box = e => e.getBoundingClientRect(); if (mode !== 'paper' || P.scrollTop > 4) return;
    c.style.height = row.style.paddingTop = ''; $('till').classList.remove('sum'); if (!till) { moreHint(); return; } A.style.animation = 'none'; $('p-more').hidden = true; const full = c.offsetHeight, low = (min, ok) => { for (let k = 1; k >= min; k -= .05) { c.style.height = Math.round(full * k) + 'px'; if (ok()) return true; } c.style.height = ''; return false; };
    if (!low(.6, () => P.scrollHeight <= P.clientHeight)) { $('p-more').hidden = false; const upto = i => low(.4, () => box($(i)).bottom <= box(row).top + 6), last = $('radv').textContent ? 'radv' : 'rmsg'; if (!upto(last)) { $('till').classList.add('sum'); upto(last) || upto('rmsg') || upto('tt'); } /* 「家賃まであと」と、店じまいの夜の助言までを、帯の上に出す */ const t = box(row).top, end = ['radv', 'rmsg', 'tt'].map(i => box($(i))).find(b => b.bottom > b.top && b.bottom <= t + 6), cut = [...P.querySelectorAll('.cap,#yus,#tl li,#rbar,#rmsg,#radv,#pstat div,#aw li')].map(box).filter(b => b.top < t + 12 && b.bottom > t + 6); if (cut.length) row.style.paddingTop = 14 + Math.max(0, t - Math.max(end ? end.bottom - 2 : 0, Math.min(...cut.map(b => b.top)) - 12)) + 'px'; }
    if (first) A.style.animation = ''; moreHint();
  }
  addEventListener('resize', () => paperFit());

  /* お代の札 */
  function tillDraw() {
    const b = $('till'), r = lastRep; b.hidden = !till && !r.nap; $('rbox').hidden = true; if (b.hidden) return; const L = [['洗い', yen(r.wash)]]; if (r.nap) L.push(['鼻ちょうちん', yen(r.nap.got), r.nap.lost ? `割れなければ、あと ${yen(r.nap.lost)}` + (wk && wk.up.rope ? '<br>命づなで、半分のこった' : '') : '']);
    if (till && till.thanks) L.push(['お礼の鉢', yen(till.thanks)]); if (till) { if (till.mul !== 1) L.push(['夜の倍率', '×' + till.mul]); if (KW.ASK[till.ask]) L.push(['注文', till.hit ? '+' + yen(till.bonus) : 'できず', KW.ASK[till.ask].ja + (till.bonus > KW.ASK[till.ask].pay ? '<br>注文帳で2倍' : ''), till.hit ? 'ok' : 'no']); }
    $('tl').innerHTML = L.map(([a, v, d, c]) => `<li class="${c || ''}"><span>${a}${d ? `<small>${d}</small>` : ''}</span><b>${v}</b></li>`).join(''); $('tt').textContent = yen(till ? till.total : r.wash + (r.nap ? r.nap.got : 0)); $('rbox').hidden = !till; if (!till) return;
    const bill = till, pc = v => Math.min(100, 100 * v / (bill.rent * 1.5));
    const start = pc(bill.before), gain = Math.max(0, pc(bill.money) - start);
    $('rb0').style.width = $('rb1').style.left = start + '%';
    $('rb1').style.width = '0%';
    // 次の夜へすぐ進んだら、前の朝刊のゲージは動かさない。
    setTimeout(() => {
      if (mode !== 'paper' || till !== bill) return; $('rb1').style.width = gain + '%';
      if (!snd || ac.state !== 'running') return; const at = ac.currentTime;
      if (bill.end === 'shut') snd.play('sigh', at, 1); else if (gain || bill.end === 'paid') { snd.play('coins', at, bill.end === 'paid' ? 1 : .5); if (bill.gift > 1) snd.play('coins', at + .34, 1); }
    }, 700);
    const left = till.rent - till.money, more = Math.ceil((till.rent * 1.5 - till.money) / 10) * 10; $('radv').textContent = till.end === 'shut' ? `${hint(lastRep)} かせいだ合計は ${yen(wk.all)}` : ''; $('rmsg').textContent = till.end === 'shut' ? `家賃 ${yen(till.rent)} に、${yen(left)} 足りませんでした` : till.end === 'paid' ? (till.gift > 1 ? '大入り！ 棚から、ほうびを2つえらべます。次の週のお代は、¥0 から' : `家賃を払えました。棚から、ほうびを1つえらべます。次の週のお代は、¥0 から`) : left > 0 ? `のこり${KW.NIGHTS - till.d}晩。家賃 ${yen(till.rent)} まで、あと ${yen(left)}` : more > 0 ? `家賃は、もうたまりました。週の終わりに、ほうびを1つえらべます。あと ${yen(more)} で、2つ` : '大入り！ 週の終わりのほうびは2つ、もう決まり';
  }
  /* 次の夜、棚をえらぶ。友だちと入っている時は、番台が決め、ほかの人は行きたい方を伝える */
  let pk = null; const isGuest = () => !!net && !net.host;
  /* 棚を開けるのは、家賃を払った週に1回だけ（wk.pend が 'paid' の間）。選び終えたら週を1つ進め、もう開けない */
  function shelfDone() { KW.nextWeek(wk); wk.pend = 'next'; keep(); pick('night'); }
  function pick(kind) {
    const done = kind === 'shelf' && wk.pend !== 'paid'; let w = wk;
    // 棚は番台が選ぶ。ほかの人には、自分の週を進めずに、次の週の夜だけを見せる。
    if (kind === 'night' && wk.pend === 'paid') { w = copyWk(wk); KW.nextWeek(w); }
    pickShow(kind, w, done);
  }
  function pickShow(kind, wk, done) {
    const L = kind === 'shelf' ? (done ? (till && till.took) || [] : KW.shelf(wk, n.players.every(p => !p.tawashi))).map(k => ({ k, t: KW.SHELF[k][0], d: KW.SHELF[k][1] })) : KW.offer(wk).map(o => ({ k: o.night, o, t: NIGHT[o.night][0], d: NIGHT[o.night][1], m: KW.mulOf(wk, o), a: KW.ASK[o.ask], ap: KW.ASK[o.ask].pay * (wk.up.note ? 2 : 1), f: NIGHT[o.night][2] })); if (!L.length) { if (done) pick('night'); else shelfDone(); return; }
    pk = { kind, L, i: -1, done, own: Object.keys(wk.up).filter(k => KW.SHELF[k]).map(k => KW.SHELF[k][0]).join('、') }; $('pkh').textContent = done ? 'えらんだ物' : kind === 'shelf' ? (wk.gift > 1 ? '棚から2つ。1つめ' : till && (till.took || []).length ? '棚から2つ。2つめ' : '棚から、1つ') : `${wk.w}週目・${wk.d}晩め。どちらの夜にする？`; $('pks').textContent = kind === 'shelf' ? (!done && wk.gift > 1 ? '1つえらぶと、次の3つが出ます。どれも、店が閉まるまで効きます' : '店が閉まるまで、ずっと効きます') : (rentOk(wk) || `家賃 ${yen(wk.rent)} まで、あと ${yen(wk.rent - wk.money)}`).replace(/ (?=[¥ま])/g, '\u00a0'); pickDraw(); $('pick').hidden = false;
  }
  function pickDraw() {
    $('pkn').textContent = (isGuest() ? '決めるのは番台です。行きたい方をおすと、番台に伝わります。' : '') + (pk.own ? '棚にある物：' + pk.own : ''); $('pkgo').hidden = isGuest();
    const c = id => { let q = 0; for (const k in votes) if (votes[k] === id) q++; return q ? `<em aria-label="行きたい人 ${q}人">${'●'.repeat(q)}</em>` : ''; }; $('pkl').className = pk.kind; $('pkl').innerHTML = pk.L.map((q, i) => `<button data-i="${i}" aria-pressed="${pk.done || pk.i === i}"${pk.done ? ' disabled' : ''}>${q.f ? `<i${face[q.f] ? ` style="background-image:url(${face[q.f]})"` : ''}>${face[q.f] ? '' : ico[q.f] || ''}</i>` : ''}<b>${q.t}${c(q.k)}</b><small>${q.d}</small>${q.m ? `<span class="mul">お代 ×${q.m}</span><span class="ask2">お客の注文：${q.a.ja}　<b>+${yen(q.ap)}</b></span>` : ''}</button>`).join(''); $('pkgo').setAttribute('aria-disabled', !pk.done && pk.i < 0); $('pkgo').textContent = pk.done ? '次の夜へ' : pk.i < 0 ? (pk.kind === 'shelf' ? 'どれか1つえらぶ' : 'どちらかをえらぶ') : pk.kind === 'shelf' ? 'これにする' : 'この夜へ';
  }
  $('pkl').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !pk) return; pk.i = +b.dataset.i; if (isGuest() && net.vote) net.vote(pk.L[pk.i].k); pickDraw(); $('pkl').children[pk.i].focus({ preventScroll: true }); if (snd && ac.state === 'running') snd.play('pon', ac.currentTime, .7); });
  $('pkgo').onclick = () => { if (!pk) return; if (pk.done) { pick('night'); return; } if (pk.i < 0) { for (const e of $('pkl').children) { e.classList.remove('try'); void e.offsetWidth; e.classList.add('try'); } return; } const q = pk.L[pk.i]; if (pk.kind === 'shelf') { KW.take(wk, q.k); if (till) (till.took = till.took || []).push(q.k); wk.gift = (wk.gift || 1) - 1; if (snd && ac.state === 'running') snd.play('stamp', ac.currentTime, 1); if (wk.gift > 0 && KW.shelf(wk).length) { keep(); pick('shelf'); return; } shelfDone(); return; } wk.now = q.o; wk.pend = null; keep(); $('pick').hidden = true; go(); };
  $('pkx').onclick = () => { $('pick').hidden = true; if (mode === 'title') toTitle(); };
  /* 今の週の、次にする事へ進む */
  function go() { audioOn(); if (net) { if (net.host) net.begin(); return; } const o = weekOpts(1); mist(() => startNight(o)); }
  function resume(fresh) { if (fresh || !book.wk) wk = KW.fresh(); else wk = copyWk(book.wk); if (wk.pend === 'paid') pick('shelf'); else if (wk.pend === 'next') pick('night'); else go(); }
  function onAgain() { if ($('mist').classList.contains('on')) return; /* 次の夜へ移っている間の連打 */ if (till) { if (isGuest()) { if (till.end !== 'shut') pick('night'); return; } if (till.end === 'shut') { wk = KW.fresh(); go(); } else pick(till.end === 'paid' ? 'shelf' : 'night'); return; } if (net) { if (net.host) net.begin(); return; } audioOn(); mist(() => startNight()); }

  /* ================= 札をえらぶ ================= */
  const Q = [['ojama', 'おじゃま', 'あり・なしで、遊びくらべます', [['none', 'なし'], ['few', 'すこし'], ['some', 'ふつう'], ['many', 'たくさん']]], ['kinds', '出るおじゃま', '', null], ['react', 'イワオの反応', 'なしは、くらべるための夜です。機嫌も寝返りもありません', [[true, 'あり'], [false, 'なし']]], ['taw', 'タワシ三兄弟', 'よくこすります。機嫌は読めません。あなたが見つけた好みを、まねします', [[0, 'なし'], [1, '1体'], [2, '2体'], [3, '3体']]], ['items', '番台の道具', 'オケ丸が、1晩に3つまで運んできます', [[true, 'あり'], [false, 'なし']]], ['sec', '夜の長さ', '', [[90, '90秒'], [150, '2分半'], [240, '4分']]], ['shuffle', '好みの場所', '', [[true, '毎晩かわる'], [false, 'いつも同じ']]], ['help', '助けの札', '遊び方と、つかまる時の知らせ', [[true, 'あり'], [false, 'なし']]], ['latch', 'こすり方', '', [[false, '押している間'], [true, '1回押すと続く']]], ['shake', '画面のゆれ', '', [[true, 'あり'], [false, 'なし']]], ['sens', '視点の速さ', '', [[.6, 'ゆっくり'], [1, 'ふつう'], [1.6, 'はやい']]], ['inv', '視点の上下', '', [[false, 'そのまま'], [true, '逆']]], ['snd', '音', '', [[true, 'あり'], [false, 'なし']]], ['bgm', '音楽', '', [[true, 'あり'], [false, 'なし']]], ['gfx', '絵のこまかさ', '開きなおすと変わります', [['auto', 'おまかせ'], ['low', '軽い'], ['high', 'きれい']]]], KD = { kamome: 'ブラシをさらう。つかまれば取られない', muzumuzu: '肌の虫。光らせて、しっかりこする', mame: '泡が大好き。やさしくこすると止まる', akaname: '垢をなめる妖怪。泡はにがい', yubozu: '前と鏡をくもらせる。近くでこすって、あおぐ' };
  function opts() { const fix = !!C.NIGHTS[cfg.night].kinds, off = k => fix && (k === 'ojama' || k === 'kinds'); $('optl').innerHTML = (fix ? `<p style="margin:0 0 8px;color:var(--usu)">「${NIGHT[cfg.night][0]}」は、出るおじゃまが決まっています。</p>` : '') + Q.map(([k, t, d, a]) => k === 'kinds' ? `<div class="q${off(k) ? ' off' : ''}" style="grid-template-columns:minmax(0,1fr)"><b>${t}</b><div class="fudas">${Object.keys(NAME).map(q => `<button data-k="${q}" aria-pressed="${!!cfg[q]}"><i style="background-image:url(${face[q]})"></i><span><b>${NAME[q]}</b><small>${KD[q]}</small></span></button>`).join('')}</div></div>` : `<div class="q${off(k) ? ' off' : ''}"><b>${t}${d ? `<small>${d}</small>` : ''}</b><div class="seg">${a.map(([v, l], i) => `<button data-k="${k}" data-i="${i}" aria-pressed="${cfg[k] === v}">${l}</button>`).join('')}</div></div>`).join('') + (touchFirst ? '' : `<div class="q" style="grid-template-columns:minmax(0,1fr)"><b>キー<small>変えたい所をおしてから、使いたいキーをおします</small></b><div class="keyset">${ACT.map(([a, t]) => `<button data-key="${a}"><span>${t}</span><kbd>${ask === a ? '……' : keyJa(keyOf(a))}</kbd></button>`).join('')}<button data-key=""><span>はじめにもどす</span></button></div></div>`); $('opts').hidden = false; }
  let ask = null; addEventListener('keydown', e => { if (!ask) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape') { const K = cfg.keys = Object.assign({}, cfg.keys), old = keyOf(ask), who = ACT.find(q => q[0] !== ask && keyOf(q[0]) === e.code); if (who) K[who[0]] = old; K[ask] = e.code; store.set('ks-ojama-cfg', cfg); mapKeys(); } ask = null; opts(); }, true);
  $('optl').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.key != null) { if (b.dataset.key) ask = b.dataset.key; else { ask = null; cfg.keys = {}; store.set('ks-ojama-cfg', cfg); mapKeys(); } const y = $('opts').firstElementChild.scrollTop; opts(); $('opts').firstElementChild.scrollTop = y; return; } const k = b.dataset.k; if (k in NAME) { cfg[k] = !cfg[k]; b.setAttribute('aria-pressed', cfg[k]); } else { const q = Q.find(z => z[0] === k); cfg[k] = q[3][+b.dataset.i][0]; for (const c of b.parentNode.children) c.setAttribute('aria-pressed', c === b); } store.set('ks-ojama-cfg', cfg); $('ncond').textContent = condText(cfg); S.calm = !cfg.shake; if (k === 'snd' || k === 'bgm') audioOn(); if (k === 'help' && cfg.help) for (const z in seen) delete seen[z]; });
  $('optx').onclick = () => { ask = null; $('opts').hidden = true; }; $('opt').onclick = $('p-opt').onclick = opts; for (const i of ['opts', 'recs', 'hows', 'nites', 'logs', 'shot']) $(i).addEventListener('click', e => { if (e.target === $(i)) $(i).hidden = true; });

  /* ================= 今夜をえらぶ ================= */
  function nites() { $('nitl').innerHTML = Object.keys(NIGHT).map(k => { const [t, d, i] = NIGHT[k]; return `<button data-n="${k}" aria-pressed="${cfg.night === k}"><i${face[i] ? ` style="background-image:url(${face[i]})"` : ''}>${face[i] ? '' : ico[i] || ''}</i><b>${t}</b><small>${d}</small></button>`; }).join(''); $('nitgo').hidden = !!net && !net.host; $('ncond').textContent = condText(cfg); $('nites').hidden = false; }
  $('nitl').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; cfg.night = b.dataset.n; store.set('ks-ojama-cfg', cfg); for (const c of $('nitl').children) c.setAttribute('aria-pressed', c === b); $('ncond').textContent = condText(cfg); });
  $('nite').onclick = $('p-nite').onclick = nites; $('nitx').onclick = () => { $('nites').hidden = true; }; $('nitgo').onclick = () => { $('nites').hidden = true; if (net) { if (net.host) net.begin(); return; } audioOn(); mist(() => startNight()); };

  $('how').onclick = () => { const L = [['iwao', '夜の終わりは、鼻ちょうちん', '光るツボをこすると、イワオの鼻ちょうちんがふくらみ、お代がたまります。「つかまる」と、自分の分をもらえます。割れた時につかまっていないと、空へ飛んで、もらっていない分は湯に落ちます。割れる大きさは、毎晩ちがいます。'], ['oke', '3晩ごとに、家賃', '払えたら、棚から1つ選んで次の週へ。家賃は毎週上がります。家賃の1.5倍かせぐと大入りで、棚から2つ選べます。'], ['brush', 'こする', '「やさしく」か「しっかり」を押しながら動きます。強さの好みは、場所ごとにちがいます。'], ['iwao', '機嫌を読む', '♪が出たら大好きな所。ぴきっと出たら、強さがちがいます。右上の鏡に、顔がうつります。'], ['taw0', 'タワシ三兄弟', 'よくこすりますが、機嫌は読めません。あなたが見つけた好みを、まねします。鼻ちょうちんでは、1号がよくばり、2号がこわがり、3号はあなたのまね。「あぶない」の合図で、みんなつかまります。'], ['hold', 'つかまる', 'あくび、笑い声、上がったしっぽは、大きく動く前ぶれ。つかまらないと、湯船まで飛びます。'], ['glow', '光らせる', '残った汚れと、かゆい所の虫が見えます。'], ['oke', '合図', '「あぶない」で、タワシも体にしがみつきます。「ここ」で、集まってきます。'], ...Object.keys(NAME).map(k => [k, NAME[k], { kamome: '足もとに影が来たら、つかまる。取られたら、カモメが真上に来た時につかまると、取り返せます。', muzumuzu: '肌がぴくぴくしたら、光らせる。見つけた虫は、しっかりこすって払います。', mame: 'イワオの孫。泡が大好き。やさしくこすると止まり、洗い終わると眠ります。', akaname: '垢を先になめて、足もとをぬるぬるにします。近くを泡だらけにすると、にがくて帰ります。', yubozu: '湯気の夜に出ます。前と鏡をくもらせます。近くで大きくこすると、あおがれて小さくなります。' }[k]])]; L.push(['oke', '番台の道具', Object.keys(IT).map(k => `${IT[k][0]}：${IT[k][1]}。`).join('')]); $('howl').innerHTML = L.map(([i, t, d]) => `<li><i${face[i] ? ` style="background-image:url(${face[i]})"` : ''}>${ico[i] || ''}</i><div><b>${t}</b><span>${d}</span></div></li>`).join(''); $('hows').hidden = false; }; $('howx').onclick = () => { $('hows').hidden = true; };

  /* 店じまいの時：わけのあとに、次に変えられる事を1つ */
  const hint = r => r.nap && r.nap.lost > 600 ? '鼻ちょうちんは、割れる前につかまると、のこります。' : r.falls >= 4 ? '前ぶれが見えたら、すぐつかまると、洗う時間がふえます。' : r.clean < 60 ? '黒い汚れがかたまった所から洗うと、早くきれいになります。' : '倍率の高い夜をえらぶと、お代がふえます。';
  /* 更新の記録。新しい物を上に。できていない物の日付は書かない */
  const LOG = [['12月30日', ['洗い終えた所が光ると、イワオがよろこびます。「1晩だけ」に、おじゃまの来ない「ゆっくりの夜」を足しました。', 'はじめの画面で、2つの遊び方のちがいを、ボタンの中に出しました。小さい画面でも、字が読みやすくなりました。', '案内の札を、1枚ずつ、読み終わるまで出します。やり終えた事の札は、すぐ下がります。', '「つかまって！」の下に、何が来るのかを毎回出します。湯に落ちた時も、わけを毎回出します。']], ['12月29日', ['横向きのスマホで、はじめの画面の家賃と更新の記録が、下に切れないようにしました。']], ['12月24日', ['「つかまって！」は、ゆれが自分に届く時だけ出ます。耐えたら「耐えた！」と出て、注文の数がふえます。ちょんと押しただけでも、つかまれます。', '強さがちがう時は、合うほうのボタンがゆれます。好みを知っている所では、合うボタンに輪がつきます。', '画面の外にいるおじゃまを、画面のふちの顔と矢印で教えます。松が前をふさぐ時は、すけて見えます。', '棚の物を、数字がふえるだけの物から、する事が変わる物に入れかえました。石けんは泡の道をすべり、枕は1回だけ割れるのをふせぎ、呼び鈴はタワシを全力にします。', '湯に落ちてからもどるまでを、5秒から4秒に縮めました。もどった直後に、続けて飛ばされる事もなくなりました。', 'キー、視点の速さと上下の向きを変えられます。ゲームパッドだけでも、のれんから遊べます。']]], NEXT = ['帽子や名札など、自分らしくできる物をふやします。'];
  $('news').textContent = `更新 ${LOG[0][0]}`; $('news').onclick = () => { $('logl').innerHTML = LOG.map(([d, L]) => `<h3>${d}</h3><ul>${L.map(t => `<li>${t}</li>`).join('')}</ul>`).join('') + `<h3>次に直す物</h3><ul>${NEXT.map(t => `<li>${t}</li>`).join('')}</ul>`; $('logs').hidden = false; }; $('logx').onclick = () => { $('logs').hidden = true; };

  /* のれんや札の画面を、ゲームパッドと Enter だけで動かす */
  const front = () => { for (const i of ['shot', 'pick', 'opts', 'recs', 'hows', 'nites', 'logs']) if (!$(i).hidden) return $(i); const l = [...document.querySelectorAll('body>.sheet')].find(e => !e.id && !e.hidden); return l || (mode === 'paper' ? $('paper') : mode === 'title' ? $('title') : null); }, pads2 = e => [...e.querySelectorAll('button,a[href]')].filter(b => !b.disabled && b.offsetParent !== null), main = e => { const g = e.querySelector('.go'); return g ? (g.hidden || g.offsetParent === null ? null : g) : pads2(e)[0]; }; // 始めるボタンがかくれている間（番台を待つ待合、など）は、何も押さない。前は「もどる」を押して、部屋から出ていた
  function padMenu() { let g = null; try { g = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(q => q && q.connected); } catch (e) {} if (!g) return; const b = i => !!(g.buttons[i] && g.buttons[i].value > .5), ax = (g.axes[0] || 0), ay = (g.axes[1] || 0), o = { a: b(0) || b(9), b: b(1), n: b(13) || b(15) || ax > .6 || ay > .6, p: b(12) || b(14) || ax < -.6 || ay < -.6 }, w = padMenu.w || {}; padMenu.w = o; if (mode === 'soak') { if (o.a && !w.a) skipSoak(); return; } const e = front(); if (!e) return; const L = pads2(e), i = L.indexOf(document.activeElement); if (o.n && !w.n) (L[i + 1] || L[0] || document.body).focus(); if (o.p && !w.p) (L[i - 1] || L[L.length - 1] || document.body).focus(); if (o.a && !w.a && !tooSoon()) { const t = i >= 0 ? L[i] : main(e); if (t) t.click(); } if (o.b && !w.b) { const x = e.querySelector('header .sub'); if (x) x.click(); } }
  addEventListener('keydown', e => {
    if (e.repeat || e.isComposing || mode === 'play' || ask) return; const f = front(), a = document.activeElement;
    if (e.code === 'Escape') { if (a && a.tagName === 'INPUT') { a.blur(); return; } const x = f && f.querySelector('header .sub'); if (x) { e.preventDefault(); x.click(); } return; } // 「もどる」と同じ。字を打っている間は、打つのをやめるだけ
    if (e.code !== 'Enter' || (a && a !== document.body)) return; const t = f && main(f); if (t) { e.preventDefault(); t.click(); }
  });

  /* 朝刊を1枚の絵にして、保存する */
  let saver = null; if (window.claude && claude.use) claude.use('downloads').then(d => { saver = d; $('p-save').hidden = !d; }).catch(() => {});
  const site = () => (window.claude && claude.site) || ''; // 公開の住所。組み立ての時だけ入る（web/site.json）
  function card() { const r = lastRep, W = 1200, H = 900, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), f = (w, s, d) => { x.font = d ? `400 ${s}px "Dela Gothic One",sans-serif` : `${w} ${s}px "Zen Maru Gothic","Hiragino Maru Gothic ProN",sans-serif`; }; x.fillStyle = '#f7f2e4'; x.fillRect(0, 0, W, H); x.fillStyle = '#241d18'; x.textBaseline = 'alphabetic'; f(900, 30); x.fillText('湯気ヶ浦日報', 60, 76); x.textAlign = 'right'; x.fillText($('pday').textContent, W - 60, 76); x.textAlign = 'left'; x.fillRect(60, 94, W - 120, 5); x.fillRect(60, 104, W - 120, 2); let s = 66; do { f(0, s, 1); s -= 2; } while (x.measureText($('phead').textContent).width > W - 120); x.fillText($('phead').textContent, 60, 186); x.drawImage(shotCv, 60, 216, 760, 475); x.strokeStyle = '#241d18'; x.lineWidth = 3; x.strokeRect(60, 216, 760, 475); f(700, 24); x.fillText($('pcap').textContent, 60, 728); f(900, 58); for (let i = 0; i < 5; i++) { x.fillStyle = i < r.onsen ? '#e5502e' : 'rgba(36,29,24,.16)'; x.save(); x.translate(848 + i * 60, 230); x.scale(1.12, 1.12); x.strokeStyle = x.fillStyle; x.lineWidth = 5.4; x.lineCap = 'round'; x.stroke(new Path2D(YUP)); x.restore(); } x.fillStyle = '#241d18'; let y = 340; for (const d of $('pstat').querySelectorAll('dt')) { f(700, 25); x.fillText(d.textContent, 852, y); f(900, 27); x.textAlign = 'right'; x.fillText(d.nextElementSibling.textContent, W - 60, y); x.textAlign = 'left'; y += 48; } fit([...$('aw').children].slice(0, 4).map(q => q.textContent).join('　'), 24, 60, 780, W - 120);
    // いちばん下：どこで遊べるか。題名の幅は言葉で変わるので、測ってから隣に置く。部屋の合言葉は入れない。
    const at = site(), base = at ? 840 : 852, name = '怪獣銭湯', mark = '© TAKABIKO';
    f(0, 40, 1); x.fillStyle = '#e5502e'; x.fillText(name, 60, base);
    const left = 60 + x.measureText(name).width + 28;
    f(700, 22); x.fillStyle = '#6a5d4e';
    const markW = x.measureText(mark).width;
    x.fillText(mark, W - 60 - markW, base - 2);
    fit('ブラウザですぐ遊べます　無料　1人で遊ぶ', 22, left, base - 2, W - 60 - markW - 28 - left);
    if (at) fit(at, 22, 60, 880, W - 120);
    return c;
    function fit(t, size, px, py, max) { do f(700, size); while (x.measureText(t).width > max && (size -= 1) > 9); x.fillText(t, px, py); }
  }
  $('p-save').onclick = () => {
    if (!saver) return;
    const c = card(), r = lastRep, filename = `湯気ヶ浦日報_第${day - 1}号.png`;
    c.toBlob(async data => {
      try { await saver.save({ filename, data }); }
      // 公開版で、残せたと言えない時だけ、絵をその場に出す。返事を待つ間に夜へ進んでいたら出さない。
      catch (e) { if (saver.pub && mode === 'paper' && lastRep === r) showCard(c); }
    }, 'image/png');
  };
  function showCard(c) {
    $('shoti').src = c.toDataURL('image/png');
    $('shotm').textContent = touchFirst ? '長押しで保存できます' : '右クリックで保存できます';
    $('shot').hidden = false;
  }
  $('shotx').onclick = () => { $('shot').hidden = true; };

  /* ================= くらべる ================= */
  function showRecs() {
    const L = recs, avg = (a, f) => a.length ? a.reduce((s, q) => s + f(q), 0) / a.length : 0, has = (q, v) => q.v && q.v.includes(v) ? 1 : 0, pct = v => Math.round(v * 100) + '%', bars = (t, A, B2, la, lb, rows) => { if (!A.length || !B2.length) return `<div><h3>${t}</h3><p>${A.length ? lb : la}の夜を遊ぶと、くらべられます。</p></div>`; return `<div><h3>${t}<small style="font-weight:500">　${la} ${A.length}夜 ／ ${lb} ${B2.length}夜</small></h3>${rows.map(([l, f]) => { const a = avg(A, f), b = avg(B2, f); return `<div style="margin:7px 0 9px">${l}<div class="bar"><span>${la}</span><i style="width:${Math.round(a * 100)}%"></i><b>${pct(a)}</b></div><div class="bar no"><span>${lb}</span><i style="width:${Math.round(b * 100)}%"></i><b>${pct(b)}</b></div></div>`; }).join('')}</div>`; };
    const by = {}; for (const q of L) (by[q.c.night || 'usual'] = by[q.c.night || 'usual'] || []).push(q); const nights = Object.keys(NIGHT).filter(k => by[k]).map(k => `<tr><td>${NIGHT[k][0]}</td><td>${by[k].length}</td><td>${avg(by[k], q => q.r.onsen).toFixed(1)}</td><td>${avg(by[k], q => q.r.falls).toFixed(1)}</td><td>${pct(avg(by[k], q => has(q, '笑った')))}</td><td>${pct(avg(by[k], q => has(q, 'もう1回やりたい')))}</td><td>${pct(avg(by[k], q => has(q, 'いらっとした')))}</td></tr>`).join('');
    const usual = L.filter(q => (q.c.night || 'usual') === 'usual'), R = usual.filter(q => q.c.react), oj = R.filter(q => q.c.ojama !== 'none'), no = R.filter(q => q.c.ojama === 'none'), nr = usual.filter(q => !q.c.react), rr = no.length ? no : R, nm = { none: 'なし', few: 'すこし', some: 'ふつう', many: 'たくさん' };
    $('recl').innerHTML = `<p>遊んだ夜は、この端末の中にだけ残ります。同じ人が、あり・なしを同じ数ずつ遊ぶと、ちがいが見えます。</p><div class="pair">${bars('おじゃまは、面白くするか（H13〜H15）', oj, no, 'おじゃまあり', 'おじゃまなし', [['笑った', q => has(q, '笑った')], ['ゆじるし4つ以上', q => q.r.onsen >= 4 ? 1 : 0], ['いらっとした', q => has(q, 'いらっとした')]])}${bars('反応を読むのは、面白いか（H1）', rr, nr, '反応あり', '反応なし', [['もう1回やりたい', q => has(q, 'もう1回やりたい')], ['笑った', q => has(q, '笑った')]])}</div><div class="scroll"><table><thead><tr><th>どんな夜</th><th>遊んだ数</th><th aria-label="ゆじるし">${YU}</th><th>落ちた</th><th>笑った</th><th>もう1回</th><th>いらっとした</th></tr></thead><tbody>${nights}</tbody></table></div><div class="scroll" style="margin-top:18px"><table><thead><tr><th>夜</th><th>どんな夜</th><th>おじゃま</th><th>反応</th><th aria-label="ゆじるし">${YU}</th><th>きれい</th><th>落ちた</th><th>声</th></tr></thead><tbody>${L.map((q, i) => `<tr><td>${i + 1}</td><td>${NIGHT[q.c.night || 'usual'] ? NIGHT[q.c.night || 'usual'][0] : ''}</td><td>${nm[q.c.ojama]}</td><td>${q.c.react ? 'あり' : 'なし'}</td><td>${q.r.onsen}</td><td>${q.r.clean}%</td><td>${q.r.falls}</td><td>${(q.v || []).join('、') || '—'}</td></tr>`).reverse().join('')}</tbody></table></div><div class="row" style="margin-top:16px"><button class="sub" id="cp-json">記録を写す</button><button class="sub" id="cp-bal">数値を写す</button><button class="sub" id="cp-del">記録を消す</button><span id="cp-m"></span></div>`; $('recs').hidden = false;
    const copy = async t => { try { await navigator.clipboard.writeText(t); $('cp-m').textContent = '写しました'; } catch (e) { $('cp-m').textContent = '写せませんでした'; } }; $('cp-json').onclick = () => copy(JSON.stringify(recs, null, 1)); $('cp-bal').onclick = () => copy(JSON.stringify(C.BAL, null, 2)); let sure = 0; $('cp-del').onclick = () => { if (!sure) { sure = 1; $('cp-m').textContent = 'もう1回おすと、消えます'; return; } recs.length = 0; store.set('ks-ojama-rec', recs); showRecs(); };
  }
  $('rec').onclick = $('p-rec').onclick = showRecs; $('recx').onclick = () => { $('recs').hidden = true; };
  /* のれんをくぐる：題名の4文字を染めたのれんが下りて、頭の上を通りすぎる。湯気に重ねる飾りで、進み方は変えない */
  const noren = () => { const n = $('noren'); if (!n.firstChild) { const t = $('title').querySelector('h1').firstChild.data.trim(); for (const c of t.length === 4 ? t : String.fromCharCode(12422).repeat(4)) n.append(Object.assign(document.createElement('i'), { textContent: c })); n.lastChild.onanimationend = () => { n.className = ''; }; } n.className = ''; void n.offsetWidth; n.className = 'pass'; }; $('start').addEventListener('click', noren);
  $('start').onclick = () => { audioOn(); resume(); }; $('fresh').onclick = () => { audioOn(); resume(true); }; $('again').onclick = onAgain; $('p-home').onclick = () => mist(toTitle); $('quit').onclick = quit;
  /* 1人の夜のあとに、友だちを呼ぶ。週の続きは finish と棚の画面がもう保存しているので、題名へ戻るだけでよい。
     ここでは払いも保存もしない。友だちとの夜は別の週で、1人の週（book.wk）には書かない。
     次の夜へ移る湯気が出ている間は動かない。待ち合わせの裏で、1人の夜が始まらないように */
  $('p-mates').onclick = () => { if (mode !== 'paper' || $('mist').classList.contains('on')) return; toTitle(); meet(); };

  /* ================= 出来事を、画面と札に ================= */
  /* 落ちたわけと、次にする事。わけごとに1枚 */
  const WHY = { giggle_shake: ['くすぐったくて、ゆれました。笑い声が聞こえたら、つかまる', 'iwao'], sleepy_roll: ['寝返りです。あくびが見えたら、つかまる', 'iwao'], tail_slap: ['今のは、しっぽです。しっぽが上がったら、つかまる', 'iwao'], itch: ['虫をけった足です。後ろ足が上がったら、つかまる', 'muzumuzu'], slick: ['ぬれた所で、すべりました。ふちから、はなれて', 'akaname'] };
  const zoneMe = () => n.g.zone[C.cellOf(me.x, me.th)], oj = (k, f) => n.oj.some(o => o.kind === k && f(o)), buzz = v => { if (navigator.vibrate) try { navigator.vibrate(v); } catch (x) {} };
  const helped = e => e.p === me.id || (e.by || []).includes(me.id); // いっしょに洗った人みんな
  const heldUp = w => { say(w || '耐えた！'); if (snd && ac.state === 'running') snd.play('stamp', ac.currentTime, .7); buzz(25); };
  function react(e) {
    const mine = e.p === me.id, near = e.x == null || B.dist(clamp(e.x, -24, 18), clamp(e.th || 0, -1.6, 1.6), me.x, me.th) < 12;
    switch (e.type) {
      case 'cue': if (mine && (e.kind === 'purr' || e.kind === 'nod')) staleTense(1); if (mine && e.kind === 'tense' && (me.act === 'firm' || !hush())) { const soft = me.act === 'firm'; const z = tenseZ = zoneMe(); if (cfg.help) nudge(soft ? 'soft' : 'firm'); tip(soft ? 'tense-s' : 'tense-f', soft ? 'ぴきっ。ここは、強すぎます。「やさしく」（{soft}）が好き' : 'ぴきっ。ここは、弱すぎます。「しっかり」（{firm}）が好き', 'zig', 3, 4.2, late => !late || zoneMe() === z && !n.book[z]); } if (mine && e.kind === 'purr') tip('purr', '♪が出たら、そこが大好き。仲間のタワシたちも、まねします', 'note', 3, 4.2, () => true); if (mine && e.kind === 'giggle') tip('gig', 'わき腹はくすぐったい。こすりすぎると、ゆれます', 'iwao', 2, 4.2, late => !late || n.zones[zoneMe()].kind === 'Ticklish'); if (mine && e.kind === 'growl') tip('gro', '頭は「さわるな」。はなれて', 'iwao', 4, 4.2, () => n.zones[zoneMe()].kind === 'NoTouch'); break;
      case 'book': if (e.sweet) sweetKnown[e.z] = 1; break;
      case 'held': if (mine) heldUp(); break; case 'netted': if (mine) heldUp('港の網が、守った！'); break; case 'signal': watchSignal(e); if (mine) { $('tip').classList.add('dim'); clearTimeout(dimT); dimT = setTimeout(() => $('tip').classList.remove('dim'), 1700); } break;
      case 'tell': if (!n.inReach(me, e.id) && me.mode === 'run') tip('far', 'いまのゆれは、ここには来ません。つかまらなくても平気です', 'iwao', 6, 2.6); break; case 'react': slowT = .15; if (e.id === 'sleepy_roll') snap('roll', me.id, .75); break;
      case 'fling': if (mine && e.why !== 'nap') { snap(e.why === 'itch' ? 'sweep' : 'fling', me.id, .45); { const w = WHY[e.why]; if (w) tip('why-' + e.why, w[0], w[1], 10, 3.6, null, true); else tip('fall', '落ちても、湯の柱ですぐ戻れます', 'oke', 5, 3); } buzz(60); } break; case 'zone': stopT = .08; if (!n.nap) { say(`${B.ZONES[e.z].ja}、ぴかぴか！`); $('say').style.fontSize = 'clamp(22px,3.4vw,36px)'; buzz(30); /* 長いので、地図と鏡の間に収まる大きさに */ } break;
      case 'oj': if (e.kind === 'mame') tip('mame', '孫のマメが来ました。そばで「やさしく」こすると、洗えます', 'mame', 5, 5, () => oj('mame', o => !o.calm)); else if (e.kind === 'akaname') tip('aka', 'アカナメが来ました。なめた所は、すべります。まわりをこすって泡だらけにすると、にがくて帰ります', 'akaname', 4, 5, () => oj('akaname', o => !o.calm && o.st !== 'bitter')); else if (e.kind === 'muzumuzu') setTimeout(() => { const itchy = () => oj('muzumuzu', o => o.id === e.id && o.st === 'hide' && !o.found); if (mode === 'play' && itchy()) { if (cfg.help) nudge('glow'); tip('itch', '肌がぴくぴくしています。「光らせる」（{glow}）で、かゆい所をさがして', 'muzumuzu', 5, 5, itchy); } }, 3600); break;
      case 'mameBump': if (mine) tip('bump', 'マメに、はねられました。「やさしく」こすると、止まります', 'mame', 8, 3, () => oj('mame', o => !o.calm)); break; case 'gullSteal': snap('steal', e.p, .5); if (mine) tip('steal', 'ブラシを取られました。カモメが真上に来た時に「つかまる」（{hold}）と、取り返せます。待っても、もどります', 'kamome', 8, 6, () => !me.brush, true); break;
      case 'gullBonk': if (mine) heldUp(e.ok ? '' : '港の網が、守った！'); break; case 'gullMiss': if (mine) say('かわした！'); break; case 'gullGrab': if (mine || e.of === me.id) say(n.players.some(q => q.id === e.of && q.tawashi) ? 'タワシ、助けた！' : 'ブラシ、取り返した！'); break; case 'brushBack': if (mine) say('ブラシ、もどった'); break;
      case 'itchFound': tip('itch2', 'いました。「しっかり」こすって、払って', 'muzumuzu', 6, 4, () => oj('muzumuzu', o => !o.calm && o.found)); break; case 'itchPop': if (helped(e)) say('虫を、払った！'); break;
      case 'itemIn': tip('item', 'オケ丸が、道具を運んできました。近づくと使えます', 'oke', 5, 4.4, () => (n.items || []).some(q => q.st === 'wait')); break; case 'item': if (mine && seen.item !== 2) { seen.item = 2; store.set('ks-ojama-tip', seen); } if (wnK === '') say(IT[e.kind][0]); if (e.kind !== 'milk' || mine) tip('it-' + e.kind, { yuzu: 'ゆず湯です。30秒、機嫌が上がりやすくなります', milk: '15秒、足が速くなります', kiki: '♪の札が立った所に、まだ洗っていない大好きな所があります' }[e.kind], 'oke', 6, 3.6, () => ({ yuzu: n.fx.yuzu, milk: me.milk, kiki: n.fx.kiki && n.fx.kiki.t }[e.kind] || 0) > 3); break;
      case 'dark': say('停電'); if (cfg.help) nudge('glow'); tip('dark', 'まっくら。「光らせる」（{glow}）で、灯りが強くなります', 'glow', 6, 4.4, () => true); break; case 'dream': if (e.on) { say('夢の中。好みは反対'); tip('dream', 'イワオは夢の中。いつもと反対の強さでこすって', 'dream', 7, 4.6, () => n.k.dream > 2); } else say('目がさめた'); break;
      case 'yuSit': tip('yu', '湯ぼうずが来ました。そばでイワオをこすり続けると、消えます', 'yubozu', 6, 4.6, () => oj('yubozu', o => !o.calm)); break; case 'yuPop': snap('yu', e.p, .55); if (helped(e)) say('湯ぼうず、消えた！'); break; case 'mameSleep': if (n.w.wake) say('マメ、寝た！'); break; case 'mameWake': if (e.why === 'noise') tip('wake', '強くこする音で、マメが起きました。寝たら、そばは「やさしく」', 'mame', 6, 4.6, () => oj('mame', o => !o.calm)); break;
      case 'napStart': cam.cine = 1; tipClear(); say(n.clean() > C.BAL.scrub.enough ? 'ぴかぴか！ 早めに、うとうと' : 'うとうと……'); break;
      case 'napBank': bankPop(e); if (mine) { rentPop = .5; if (e.w >= 88) say('ぎりぎり！'); } break; case 'napCalm': if (e.all) { say('お代は、ぜんぶ無事！'); snap('calm', me.id, 1.4); } else say('お客さん、ねむった'); break;
      case 'napSolo': if (n.nap && n.nap.legacy && n.players.length > 1) say(mine ? 'あなたが最後！' : nameOf(n.players.find(q => q.id === e.p) || me) + '、まだいく！'); break;
      case 'napSave': say('ぷすっ！ 次は、割れる'); slowT = .5; if (snd && ac.state === 'running') snd.play('pon', ac.currentTime, 1); break; case 'rally': say(e.left ? `タワシ、全力！ あと${e.left}回` : 'タワシ、全力！'); if (snd && ac.state === 'running') snd.play('kane', ac.currentTime, .5); break;
      case 'napPop': say('パチン！'); stopT = .07; slowT = .62; snap(n.players.some(p => p.mode === 'air') ? 'nap' : 'napok', me.id, n.players.some(p => p.mode === 'air') ? .95 : .35); buzz([90, 40, 160]); break;
      case 'mameJoy': snap('joy', me.id, .3); break; case 'mameWashed': snap('wash', me.id, 1.1); if (helped(e)) say('マメ、ぴかぴか！'); break; case 'akaBitter': snap('bitter', me.id, .5); if (helped(e)) say('アカナメ、にげた！'); break; case 'end': if (!net || (net.host && !net.endAt)) finish(); break;
    }
  }
  let rentPop = 0, dimT = 0, bestK = ''; const btnOf = k => [$('b-' + k), document.querySelector(`#keys kbd[data-a$="${k}"]`)];
  function nudge(k) { for (const e of btnOf(k)) if (e) { e.classList.remove('try'); void e.offsetWidth; e.classList.add('try'); clearTimeout(e.tryT); e.tryT = setTimeout(() => e.classList.remove('try'), 1250); } }
  /* 夜の22秒目から、もう使ったキーだけをうすくする。まだ使っていないキーは、明るいまま。覚えたかどうかは、札と同じ所に残す */
  const KNOW = { move: () => me.trav > 14, look: () => used.look, soft: () => me.act === 'soft', firm: () => me.act === 'firm', hold: () => me.mode === 'hold', glow: () => used.glow, wipe: () => used.wipe, danger: () => used.danger, here: () => used.here }, knowT = {};
  const knownKeys = () => { for (const e of document.querySelectorAll('#keys [data-k]')) e.classList.toggle('known', !!seen['k-' + e.dataset.k]); };
  function keyWatch(dt) { if (usingTouch) return; $('keys').classList.toggle('late', n.t > 22); for (const k in KNOW) { if (seen['k-' + k] || !KNOW[k]()) continue; if ((knowT[k] = (knowT[k] || 0) + dt) < (k === 'soft' || k === 'firm' ? 2 : 0)) continue; seen['k-' + k] = 1; store.set('ks-ojama-tip', seen); knownKeys(); } }
  const hush = () => !!n.w.wake && n.oj.some(o => o.kind === 'mame' && o.st === 'sleep' && B.dist(me.x, me.th, o.x, o.th) < C.BAL.ojama.mame.wakeM + 1); // 寝ているマメのそば。「しっかり」だと起きる
  function bestHud() { const z = me.mode === 'run' && !n.nap && n.k.dream <= 0 && cfg.help ? n.g.zone[C.cellOf(me.x, me.th)] : -1, k = z >= 0 && n.zones[z].left > 4 && n.zones[z].kind !== 'NoTouch' ? n.book[z] && hush() ? 'soft' : n.book[z] || '' : ''; if (k === bestK) return; bestK = k; for (const q of ['soft', 'firm']) for (const e of btnOf(q)) if (e) e.classList.toggle('best', q === k); }
  /* 「強すぎます」の札は、♪が出たか、ちがう強さが光ったら下げる。所を移った時は、読み終わるだけ残す */
  let tenseZ = -1; function staleTense(purr) { const k = { 'tense-s': 'soft', 'tense-f': 'firm' }[tipNow]; if (!k || tipT <= 0) return; if (purr && me.act === k) tipT = Math.min(tipT, Math.max(.01, 2.2 - tipUp)); /* 札のとおりにして♪が出た。読み終わる分だけ残す */ else if (purr || (bestK && bestK !== k)) { tipT = Math.min(tipT, .01); tipPri = 0; } else if (n.g.zone[C.cellOf(me.x, me.th)] !== tenseZ) tipT = Math.min(tipT, 1.2); }
  const nearOf = id => { if (!me || id === me.id) return 1; const a = S.people.get(me.id), b = S.people.get(id); if (!a || !b) return .4; return clamp(1.15 - a.last.distanceTo(b.last) / 26, .12, .8); };

  /* ================= まわす ================= */
  let fpsT = 0, fpsN = 0, fpsS = 0; function pace(ms) { fpsS += ms; fpsN++; fpsT += ms; if (fpsT < 1500) return; const a = fpsS / fpsN; fpsT = fpsN = fpsS = 0; if (a > 25 && dpr > .8) { dpr = Math.max(.8, dpr - .2); layout(); } else if (a < 14 && dpr < dprMax) { dpr = Math.min(dprMax, dpr + .1); layout(); } }
  function loop(now) {
    requestAnimationFrame(loop); const raw = now - last; last = now; if (document.hidden || KG.frozen) return; const real = Math.min(.05, raw / 1000); if (raw < 120) pace(raw); tm += real; step(real);
  }
  function step(real) {
    let dt = real; if (stopT > 0) { stopT -= real; dt = real * .05; } else if (slowT > 0) { slowT -= real; dt = real * .28; tScale = .5; } else tScale = 1; const ev = []; const H = 1 / 60;
    if (mode === 'play') { if (cam.intro > .3) { me.in.x = me.in.z = 0; } else { readInput(me.in); acc += dt; let g = 0; while (acc >= H && g++ < 6) { acc -= H; n.step(H); if (net) net.step(H); } for (const e of n.drain()) ev.push(e); if (net) net.pump(ev); } }
    if (mode !== 'play') padMenu();
    if (mode === 'title') { acc += dt; let g = 0; while (acc >= H && g++ < 6) { acc -= H; n.step(H); } for (const e of n.drain()) ev.push(e); if (n.over) demo(); }
    S.clear = mode === 'play' && cam.intro <= 0 && !n.nap; if (mode === 'play') for (const e of ev) react(e); S.frame(dt, ev);
    if (mode === 'play') { playCam(real); if (snapQ && (snapQ.t -= real) <= 0) { const q = snapQ; snapQ = null; snapNow(q.kind, q.who); } mapDraw(real); clock(); if (quitT > 0) quitT -= real; const gl = n.oj.some(o => o.kind === 'kamome' && o.p === me.id && (o.st === 'tell' || o.st === 'dive')), up = me.mode === 'run' || me.mode === 'hold' || me.mode === 'tumble', danger = cfg.help && up && !n.nap ? gl ? 'gull' : n.peril(me) : ''; warnHud(danger, danger && me.mode === 'hold'); if (!danger) tipStep(real); $('b-hold').classList.toggle('now', (danger && me.mode !== 'hold') || napHot()); fogStep(real); fxDraw(); napHud(); bestHud(); staleTense(); edgeHud(real); if (n.t > .4 && cam.intro <= 0 && NIGHT[n.o.night || 'usual'][3]) tip('n-' + n.o.night, NIGHT[n.o.night][3], NIGHT[n.o.night][2], 2, 4.4); if (n.t > 1 && cam.intro <= 0) { if (me.trav < 2.5) tip('move', w2('左がわに指を置いて、動かす', 'WASDで動く。マウスで見まわす'), 'move', 1, 3.4, () => me.trav < 3); if (n.t > 5 && me.s.dirt < .6) tip('scrub', w2('「やさしく」か「しっかり」を押しながら動くと、汚れがよく落ちます', 'マウスの左ボタンか右ボタンを押しながら動くと、汚れがよく落ちます'), 'brush', 1, 4.4, () => me.s.dirt < 1.5); if (n.t > 26 && !n.w.fog) tip('mirror', '右上の鏡は、お客の怪獣イワオの顔。好きな強さでこするほど、にこにこします', 'iwao', 1, 4.6); } keyWatch(real); S.tags = true; S.draw(n.nap ? null : mirror); }
    else if (mode === 'soak' || mode === 'paper') { endT = net && net.endAt ? Math.max(0, (Date.now() - net.endAt) / 1000) : endT + real; const g = S.iw.G.position; g.y = -3.6 * sstep(.3, 2.4, endT); soakCam(endT); S.draw(); if (mode === 'soak' && endT > 4.6) paper(); } else { titleCam(tm + 9); S.tags = true; S.draw(); }
    if (snd && ac.state === 'running') { const at = ac.currentTime, w = { speed: 0, act: 'none', clean: 0, purr: 0, tell: false, fun: false }; if (mode === 'play') { w.speed = me.sp; w.act = me.mode === 'run' ? me.act : 'none'; w.clean = 1 - n.dirt[C.cellOf(me.x, me.th)]; w.purr = n.k.purr * .8; w.nap = !!n.nap; w.tell = n.anyTell() || (!!n.nap && (n.nap.fear > .5 || n.nap.st === 'pop')); w.fun = n.oj.some(o => o.busy); for (const e of ev) snd.on(e, at + .005, nearOf); if (n.glow > 2.15) snd.play('shine', at, .4); } else if (mode === 'soak') w.purr = sstep(1, 2.5, endT) * .7; snd.nose(at, n.nap ? n.nap.s : 0, n.nap ? n.nap.fear : 0, mode === 'play' && !!n.nap && n.nap.st === 'blow'); snd.tick(at, real, w); }
  }
  addEventListener('visibilitychange', () => { if (document.hidden) resetInput(); last = performance.now(); if (ac) document.hidden ? ac.suspend() : cfg.snd && ac.resume(); });
  window.KG = { S, cfg, card: () => card(), get n() { return n; }, get me() { return me; }, get mode() { return mode; }, get net() { return net; }, step, startNight, finish, paper, opts, showRecs, key, hold, cam, face, set mode(v) { mode = v; }, stick, once: o => { once = o; }, optsOf, toTitle, mist, condText, get wk() { return wk; }, get till() { return till; }, book, resume, pick, weekOpts };

  /* ================= 友だちと入る ================= */
  if (window.KNet) KNet.open({ $, C, W: KW, cfg, boardHud, ac: () => ac, askCount: () => { const q = askNow(); return q ? q[0] : null; }, optsOf, nightOpts: k => wk ? weekOpts(k) : optsOf(), weekOn: w => { if (!wk) wk = w || KW.fresh(); }, soloWeek: () => !!book.wk, canMeet: f => { meet = f; }, setVotes: v => { votes = v; if (pk && !$('pick').hidden) pickDraw(); }, mist, audioOn, startNight, toTitle, finish, setNet: v => { net = v; votes = {}; }, say, heir: () => { if (isGuest()) votes = {}; if (mode !== 'paper') return; againText(); if ($('pick').hidden) return; if (isGuest() ? pk.kind === 'shelf' : wk.pend === 'paid') pick(isGuest() ? 'night' : 'shelf'); else pickDraw(); }, reseat: (k, taw, remote) => { const p = n.reseat(k, taw, remote), v = p && S.people.get(p.id); if (v) { S.sc.remove(v.o.G, v.tag); S.people.delete(p.id); } }, getNight: () => n, getMe: () => me, getMode: () => mode }).catch(() => {});

  toTitle(); requestAnimationFrame(t => { last = t; requestAnimationFrame(loop); }); setTimeout(() => { $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 520); }, 60); window.ready = 1;
})();
