/* core.js — 夜の規則だけ。絵も音も知らない（node でも動く。Unity の Kaiju.Core にあたる部分）
   数値は GDD.md と balance.json の案をそのまま使い、足りない物だけ BAL に足した。どれも仮。 */
(function (root) {
  'use strict';
  const B = root.KBody, { clamp, lerp, sstep, D } = B;

  const BAL = {
    mood: { start: 50, irritatedBelow: 35, happyAbove: 70, idleDecayPerSecond: 0.05, idleAfterSeconds: 3 },
    /* 直した所：GDD の初期値（0.10 / 0.02 / 0.03 / 0 / 0.05）だと、読まなくても機嫌が100になり、全員が♨5になる。強さがちがうと少し下がる形にした */
    moodPerDirt: { sweetMatch: 0.09, sweetMismatch: -0.04, normalMatch: 0.03, normalMismatch: -0.04, ticklish: 0.01, ticklishFirm: -0.04 },
    crowd: { joyPow: 0.2, workPow: 0.16 }, // 人が多いほど、1人ぶんの気持ちよさと、落ちる速さを少しへらす（4人だと、だれでも♨5になったため）
    tawashi: { work: 0.55, speed: 5.2, call: 6 },
    ticklish: { wigglePerDirt: 2, wiggleThreshold: 100 },
    noTouch: { moodPerSecond: -4, angerAfterSeconds: 3, angerWindowSeconds: 10 },
    stiffness: { minZones: 1, maxZones: 2, moodMultiplier: 2, firstTouchBonus: 3 },
    reactions: { minGapSeconds: 8, sleepyRollMood: 75, secondRollMood: 92 },
    tells: { giggle_shake: [1.5, 1.5], sleepy_roll: [2.0, 3.0], tail_slap: [1.5, 1.5] },
    fall: { respawnSeconds: 4.1, spoutSec: 0.9 }, quiet: 14, netM: 4.5, bell: 3, // 落ちてから戻るまで約4秒。何も起きないまま14秒たったら、次のできごとを早める
    rating: { thresholds: [0.30, 0.50, 0.70, 0.85] },
    move: { run: 7.4, softMul: 0.85, firmMul: 0.65, accelSec: 0.12, stopSec: 0.10, holdSec: 0.10 },
    scrub: { radiusM: 1.6, passSoft: 1.75, passFirm: 2.3, handMul: 0.3, headPow: 0.78, base: 0.70, enough: 0.97, fit: 1.2, miss: 0.55 }, // fit と miss：強さの好みを読めていると、汚れもよく落ちる。でたらめに押すと、落ちない
    /* 番台の道具（第11集）。オケ丸が運んでくる。さわると、その場で使う */
    items: { firstSec: 24, everySec: 34, perNight: 3, flySec: 1.6, waitSec: 24, takeM: 2.1, yuzu: { sec: 30, joyMul: 1.5, badMul: 0.4 }, milk: { sec: 15, speedMul: 1.25 }, kiki: { sec: 14 } },
    ojama: {
      firstSec: 12, tellSec: 1.5, everySec: { few: 32, some: 21, many: 10 }, maxAtOnce: [0, 1, 1, 2, 2, 2, 3, 3, 3],
      kamome: { shadowSpeed: 5.6, missM: 2.4, carrySec: 7.5, speed: 5.2, grabM: 3.0, returnSec: 3 },
      muzumuzu: { waitSec: 11, sweepSec: 1.3, radiusM: 1.9, reachM: 5.2, scrubSec: 1.5, maxSweeps: 2, mood: 1, tsuboPerSec: 0.5, tsuboCap: 2 },
      mame: { runSec: 18, speed: 6.0, touchM: 2.3, washM: 3.4, washSec: 3.2, tumbleSec: 0.9, mood: 3, wakeM: 5, wakeNoise: 1.4, sleepMood: 0.05 },
      yubozu: { speed: 0.8, staySec: 17, fanM: 4.4, fanSec: 2.4, mood: 0.4, tsuboCap: 0.8 },
      akaname: { speed: 2.4, lickSec: 1.1, slickSec: 10, bites: 8, wiggle: 4, foamBitter: 0.34 }
    }
  };

  const KIND = { SWEET: 'SweetSpot', NORMAL: 'Normal', TICK: 'Ticklish', NO: 'NoTouch' };
  const IWAO = { // iwao.json のうち、背中の上で歩ける所
    head: ['NoTouch', 'gentle'], neck: ['SweetSpot', 'firm'], shoulder_near: ['SweetSpot', 'firm'], shoulder_far: ['Normal', 'firm'],
    back_upper: ['SweetSpot', 'gentle'], back_mid: ['Normal', 'firm'], back_lower: ['Normal', 'firm'],
    flank_near: ['Ticklish', 'gentle'], flank_far: ['Ticklish', 'gentle'], hindleg: ['Normal', 'firm'], tail: ['Normal', 'firm']
  };
  const STIFF = ['neck', 'shoulder_near', 'back_mid', 'back_lower', 'hindleg'];

  /* 汚れの地図：x に 88、角度に 44 のます */
  const NX = 88, NA = 44, GX0 = -25, GX1 = 19, GA = 88 * D, CX = (GX1 - GX0) / NX, CA = 2 * GA / NA, N = NX * NA;
  let GEO = null;
  function geo() { // ますごとの広さ、部位、縦横の長さ（1度だけ計算）
    if (GEO) return GEO; B.build();
    const area = new Float32Array(N), zone = new Int8Array(N), sx = new Float32Array(N), sa = new Float32Array(N), steep = new Float32Array(N);
    for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) {
      const x = GX0 + (i + .5) * CX, th = -GA + (j + .5) * CA, f = B.frame(x, th), k = i * NA + j;
      area[k] = f.area * CX * CA; zone[k] = B.zoneAt(x, th); sx[k] = Math.hypot(...f.tx); sa[k] = Math.hypot(...f.tt); steep[k] = f.n[1];
    }
    return GEO = { area, zone, sx, sa, steep };
  }
  const cellOf = (x, th) => clamp(((x - GX0) / CX) | 0, 0, NX - 1) * NA + clamp(((th + GA) / CA) | 0, 0, NA - 1);

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const PINE = { x: 1.6, th: 0, r: 1.15 };
  const EDGE = 74 * D; // ここから先は急すぎて立てない
  const MODES = ['run', 'hold', 'air', 'swim', 'back', 'tumble', 'carried'], ACTS = ['none', 'soft', 'firm'], RES = ['giggle_shake', 'sleepy_roll', 'tail_slap'], OJK = ['kamome', 'muzumuzu', 'mame', 'akaname', 'yubozu'], ITEM = ['yuzu', 'milk', 'kiki'];
  const WIN = { sleepy_roll: [.3, 2.0], giggle_shake: [.08, 1.1], tail_slap: [.08, 1.1] }; // 飛ばされる時間。ゆれ始めからの秒
  const COUNT = ['held', 'saved', 'missed', 'regained', 'itchClear', 'mame', 'akaname', 'yubozu', 'stolen', 'items', 'falls', 'sweeps', 'tumbles', 'match', 'mis']; // 注文、お礼、朝刊が数える物。番台の数を、みんなの写しに入れる。足す時は最後に（前の版と順番を合わせる）
  const BUSY = new Set(['tell', 'react', 'oj', 'itemFly', 'itemIn', 'item', 'zone', 'itchTell', 'itchFound', 'itchPop', 'gullDive', 'gullBonk', 'gullSteal', 'gullGrab', 'mameWashed', 'mameWake', 'mameSleep', 'yuPop', 'akaSplash', 'dream', 'dark', 'fling', 'napStart']); // 「何か起きた」と数える物
  const away = p => p.mode === 'air' || p.mode === 'swim' || p.mode === 'back' || p.mode === 'carried'; // 背中の上にいない
  const edgeAt = x => x < -14 ? lerp(74, 62, sstep(-14, -20, x)) * D : x > 13 ? 58 * D : EDGE;

  /* ================= 特別な夜（第11集の案。数値は仮） =================
     kinds：出るおじゃま　first / every：最初と、次までの秒　cap：1人、2人、3人、4人からの、同時に出る上限 */
  const NIGHTS = {
    usual: { ja: 'いつもの夜' }, yukkuri: { ja: 'ゆっくりの夜' },
    kamome: { ja: 'カモメの夜', kinds: ['kamome'], first: 7, every: 8.5, cap: [2, 2, 3, 3] },
    teiden: { ja: '停電の夜', dark: 7 },
    komori: { ja: '子守の夜', kinds: ['mame'], first: 4, every: 3, cap: [1, 1, 1, 1], wake: 24 },
    akaname: { ja: 'アカナメの夜', kinds: ['akaname'], first: 7, every: 8.5, cap: [2, 3, 3, 3] },
    yuge: { ja: '湯気の夜', kinds: ['yubozu'], first: 9, every: 11, cap: [1, 1, 2, 2], fog: 1 },
    kayugari: { ja: 'かゆがりの夜', kinds: ['muzumuzu'], first: 6, every: 8, cap: [2, 2, 3, 3], wait: .7 },
    yume: { ja: '夢の夜', dream: 20, roll: 34 }
  };

  class Night {
    constructor(o) {
      o = Object.assign({ seed: 1, people: 1, tawashi: 2, sims: 0, sec: 150, reactions: true, ojama: 'some', kinds: { kamome: true, muzumuzu: true, mame: true, akaname: true }, shuffle: false, skill: 0.6, dirtHeads: 0, nap: false }, o); o.up = Object.assign({}, o.up);
      const W = this.w = NIGHTS[o.night] || NIGHTS.usual; if (W.kinds) { o.kinds = {}; for (const k of OJK) o.kinds[k] = W.kinds.includes(k); if (o.ojama === 'none') o.ojama = 'some'; }
      this.o = o; this.rnd = rng(o.seed * 7919 + 13); this.t = 0; this.ev = []; this.over = false; this.phase = 'wash';
      const g = this.g = geo();
      this.dirt = new Float32Array(N); this.foam = new Float32Array(N); this.slick = new Float32Array(N); this.glow = 0; this.ftm = new Uint8Array(N); // ftm：泡を立てた班（湯くらべの絵に使う）
      /* 好み。shuffle のときは、割合を変えずに場所だけ入れかえる */
      this.zones = B.ZONES.map(z => ({ id: z.id, ja: z.ja, kind: IWAO[z.id][0], likes: IWAO[z.id][1], stiff: false, touched: false, points: 0, left: 0, per: 0, done: false }));
      if (o.shuffle) {
        const free = this.zones.filter(z => z.kind !== KIND.NO && z.kind !== KIND.TICK), ord = free.map(z => [this.rnd(), z]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
        ord.forEach((z, i) => { z.kind = i < 3 ? KIND.SWEET : KIND.NORMAL; z.likes = this.rnd() < .5 ? 'gentle' : 'firm'; });
      }
      const cand = STIFF.slice().map(id => [this.rnd(), id]).sort((a, b) => a[0] - b[0]).slice(0, 1 + (this.rnd() < .5 ? 1 : 0));
      if (o.reactions) for (const c of cand) this.zones.find(z => z.id === c[1]).stiff = true;
      /* 汚れをまく。苔と泥のかたまり */
      const bl = []; for (let i = 0; i < 90; i++) bl.push([GX0 + this.rnd() * (GX1 - GX0), (this.rnd() * 2 - 1) * GA, 1.4 + this.rnd() * 3.2, .5 + this.rnd() * .6]);
      for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) {
        const k = i * NA + j, z = this.zones[g.zone[k]]; if (z.kind === KIND.NO) continue;
        const x = GX0 + (i + .5) * CX, th = -GA + (j + .5) * CA; let v = .28;
        for (const b of bl) { const dx = (x - b[0]) * g.sx[k], da = (th - b[1]) * g.sa[k], q = (dx * dx + da * da) / (b[2] * b[2]); if (q < 1) v += b[3] * (1 - q); }
        const e = Math.abs(th) - edgeAt(x); v = Math.min(1, v) * (e > 0 ? clamp(1 - e / (10 * D), 0, 1) : 1);
        if (Math.hypot(x - PINE.x, Math.sin(th) * 12) < PINE.r + .2) v = 0;
        this.dirt[k] = v; z.points += v * g.area[k];
      }
      for (const z of this.zones) { z.per = z.points > 0 ? 100 / z.points : 0; z.left = z.points > 0 ? 100 : 0; }
      this.total = this.zones.reduce((s, z) => s + z.left, 0); this.left = this.total;
      this.k = { mood: BAL.mood.start, wiggle: 0, anger: 0, angerT: 0, purr: 0, stiffen: 0, giggle: 0, lastScrub: 0, re: null, gap: 0, rolls: W.roll ? 9 : 0, queue: [], gaze: null, itch: 0, side: 1, dream: 0, rollT: (W.roll || 0) * .7 };
      this.items = []; this.fx = { yuzu: 0, kiki: null }; this.itNext = BAL.items.firstSec; this.itN = 0; this.players = []; this.oj = []; this.tsubo = null; this.ojNext = W.first || BAL.ojama.firstSec; this.ojTime = 0; this.ojId = 1; this.ojLast = '';
      this.st = { falls: 0, held: 0, tells: 0, stolen: 0, saved: 0, regained: 0, missed: 0, itchClear: 0, sweeps: 0, mame: 0, akaname: 0, yubozu: 0, items: 0, slips: 0, tumbles: 0, match: 0, mis: 0, idle: 0 };
      const cols = ['shu', 'seiji', 'ai', 'shiro', 'yuzu', 'shobu', 'momo', 'matcha'];
      this.book = {}; // お客さま帳：人が見つけた好み。タワシは、これを見てまねる
      const hum = o.people + o.sims; this.joyMul = Math.pow(Math.max(1, hum), -BAL.crowd.joyPow); this.workMul = Math.pow(Math.max(1, hum), -BAL.crowd.workPow) ; this.heads = (o.dirtHeads || Math.max(1, hum + o.tawashi * BAL.tawashi.work)) * (o.work || 1);
      for (let i = 0; i < hum; i++) this.addPlayer({ id: i, bot: i >= o.people ? 'sim' : null, col: cols[i % 8] });
      for (let i = 0; i < o.tawashi; i++) this.addPlayer({ id: hum + i, bot: 'tawashi', col: 'tawashi' + i });
      if (o.seats) o.seats.forEach((h, i) => this.reseat(i, !h)); // 途中から入った人の機械で、いまの席に合わせる
      if (o.up.yuzu) this.fx.yuzu = 40;
      if (o.up.book) { const L = this.zones.map((z, i) => [this.rnd(), i]).filter(a => ![KIND.NO, KIND.TICK].includes(this.zones[a[1]].kind)).sort((a, b) => a[0] - b[0]).slice(0, 3); for (const [, i] of L) this.book[i] = this.zones[i].likes === 'firm' ? 'firm' : 'soft'; }
    }
    addPlayer(q) {
      const i = this.players.length, side = i % 2 ? -1 : 1, bot = q.bot;
      const p = { id: q.id, col: q.col, name: q.name || '', bot: bot ? this.makeBot(i, bot) : null, tawashi: bot === 'tawashi', remote: !!q.remote,
        x: -6 + i * 2.6, th: side * 16 * D, vx: 0, vy: 0, vz: 0, dir: [1, 0, 0], sp: 0, mode: 'run', t: 0, act: 'none', holdT: 0, brush: true, brushT: 0,
        p3: [0, 0, 0], up: [0, 1, 0], in: { x: 0, z: 0, soft: false, firm: false, hold: false, glow: false }, was: { hold: false }, trav: 0, sig: null, sigT: 0,
        s: { dirt: 0, sweet: 0, falls: 0, held: 0, saved: 0, regained: 0, itch: 0, mame: 0, aka: 0, foam: 0, match: 0, mis: 0 }, cueT: 0, slip: 0 };
      this.place(p); this.players.push(p); return p;
    }
    /* 席の入れかえ。抜けた人の席にはタワシがすわり、途中で来た人はタワシと代わる。人数はいつも同じなので、つり合いは変わらない */
    reseat(i, taw, remote) {
      const p = this.players[i]; if (!p || p.tawashi === !!taw) return p; p.tawashi = !!taw; p.col = taw ? 'tawashi' + i % 3 : ['shu', 'seiji', 'ai', 'shiro', 'yuzu', 'shobu', 'momo', 'matcha'][i % 8]; p.bot = taw ? this.makeBot(i, 'tawashi') : null; p.nap = null; p.to = null; p.gone = 0; p.remote = !!remote;
      p.act = 'none'; p.brush = true; p.brushT = p.holdT = p.sp = p.slip = p.milk = p.sigT = 0; p.vx = p.vy = p.vz = 0; p.in = { x: 0, z: 0, soft: false, firm: false, hold: false, glow: false }; for (const k in p.s) p.s[k] = 0; if (!Number.isFinite(p.x) || away(p)) { p.mode = 'run'; p.x = clamp(p.x || 0, -10, 8); p.th = clamp(p.th || 0, -.6, .6); } p.t = 0; this.place(p); return p;
    }
    /* 番台を引きつぐ。写しで動いていた夜を、ここから自分の機械で進める。前の番台しか知らなかった事は、安全なほうに決めなおす */
    takeover() { this.took = 1;
      const k = this.k; this.o.client = false; k.re = null; k.queue = []; k.gap = 3; k.anger = k.angerT = 0; this.oj = []; this.ojId = 1000 + this.ojId; this.ojNext = 7; this.itNext = 14; this.items = this.items.map(q => Object.assign({}, q));
      for (const z of this.zones) z.left = 0; for (let c = 0; c < N; c++) { const z = this.zones[this.g.zone[c]]; if (z.per) z.left += this.dirt[c] * this.g.area[c] * z.per; } this.left = 0; for (const z of this.zones) { z.done = z.points > 0 && z.left < 6; this.left += z.left; }
      for (const [i, p] of this.players.entries()) if (p.tawashi) { p.remote = false; p.to = null; p.bot = this.makeBot(i, 'tawashi'); p.nap = null; if (away(p)) { p.mode = 'run'; p.t = 0; p.x = clamp(p.x, -10, 8); p.th = clamp(p.th, -.6, .6); this.place(p); } }
      for (const p of this.players) if (!p.brush) p.brushT = BAL.ojama.kamome.returnSec; // 取り返す相手のカモメは、もういない
      if (this.nap && this.napTake) this.napTake();
    }
    say(type, d) { if (BUSY.has(type)) this.lastEv = this.t; this.ev.push(Object.assign({ type, t: this.t }, d)); }
    drain() { const e = this.ev; this.ev = []; return e; }
    place(p) { const f = B.frame(p.x, p.th); B.pos(p.x, p.th, 0, p.p3); p.up = f.n; p.f = f; }
    clean() { return 1 - this.left / this.total; }
    score() { return this.clean() * this.k.mood / 100; }
    onsen() { const s = this.score(); return 1 + BAL.rating.thresholds.filter(v => s >= v).length; }
    band() { const m = this.k.mood; return m < BAL.mood.irritatedBelow ? -1 : m > BAL.mood.happyAbove ? 1 : 0; }
    addMood(v) { this.k.mood = clamp(this.k.mood + v, 0, 100); }

    /* ================= 毎こま ================= */
    step(dt) {
      if (this.over) return; this.t += dt; const k = this.k; if (this.rally > 0) this.rally -= dt;
      this.glow = Math.max(0, this.glow - dt); if (this.w.dark && !this.dk && this.t > this.w.dark) { this.dk = 1; this.say('dark', {}); }
      for (const p of this.players) { if (p.remote) { this.follow(p, dt); continue; } if (p.mercy > 0) p.mercy -= dt; if (p.bot) { if (this.nap) this.napThink(p, dt); else this.think(p, dt); } this.move(p, dt); if (!(p.x > -24.5 && p.x < 18.5 && Math.abs(p.th) < 1.45) && !away(p)) this.rescue(p); }
      this.dirtStep(dt); if (this.nap) { if (this.o.client) { this.clientStep(dt); this.napClient(dt); } else this.napStep(dt); } else if (this.o.client) this.clientStep(dt); else { this.kaiju(dt); if (this.o.ojama !== 'none') this.ojama(dt); if (this.o.items) this.itemStep(dt); }
      if (this.fx.yuzu > 0) this.fx.yuzu = Math.max(0, this.fx.yuzu - dt); if (this.fx.kiki && (this.fx.kiki.t -= dt) <= 0) this.fx.kiki = null; for (const p of this.players) if (p.milk > 0) p.milk = Math.max(0, p.milk - dt);
      k.purr = Math.max(0, k.purr - dt * 1.4); k.stiffen = Math.max(0, k.stiffen - dt * 2); k.giggle = Math.max(0, k.giggle - dt * 1.2);
      if (!this.o.client && !this.nap && !this.waitNap) {
        const lead = this.o.nap && this.planNap ? this.leadNap : 0;
        if (this.t + lead >= this.o.sec || this.clean() > BAL.scrub.enough) {
          if (this.o.nap) this.napPhase('doze');
          else { this.over = true; this.say('end', { onsen: this.onsen() }); }
        }
      }
    }

    /* 見張り：人や道具が、背中の外へ出てしまったら、すぐ戻す。ふつうは起きない */
    rescue(p) { p.from = p.p3.map(v => Number.isFinite(v) ? clamp(v, -60, 60) : 6); p.x = clamp(p.x || 0, -10, 8); p.th = clamp(p.th || 0, -.6, .6); p.mode = 'back'; p.t = 0; p.sp = 0; p.act = 'none'; p.slip = 0; this.place(p); this.say('back', { p: p.id }); }
    /* ---- 番台の道具 ---- */
    itemStep(dt) {
      const I = BAL.items, hum = this.players.filter(p => !p.tawashi); this.itNext -= dt;
      if (this.itNext <= 0 && this.itN < I.perNight && this.t < this.o.sec - 18 && !this.k.re) { this.itNext = I.everySec; this.dropItem(); }
      for (const q of this.items) { q.t += dt; if (!(q.x > -20 && q.x < 16) && q.st === 'wait') { q.x = clamp(q.x || 0, -12, 9); q.th = clamp(q.th || 0, -.6, .6); } if (q.st === 'fly') { if (q.t > I.flySec) { q.st = 'wait'; q.t = 0; this.say('itemIn', { kind: q.kind, x: q.x, th: q.th }); } continue; } if (q.st === 'wait') { if (q.t > I.waitSec) { q.st = 'home'; q.t = 0; continue; } const p = hum.find(p => (p.mode === 'run' || p.mode === 'hold') && B.dist(p.x, p.th, q.x, q.th) < I.takeM); if (p) this.useItem(q, p); } else if (q.t > 1.2) q.gone = true; }
      this.items = this.items.filter(q => !q.gone);
    }
    dropItem(kind, at) { const hum = this.players.filter(p => !p.tawashi), p = hum[(this.rnd() * hum.length) | 0], left = ITEM.filter(k => k !== this.itLast); kind = kind || left[(this.rnd() * left.length) | 0]; this.itLast = kind; this.itN++; const x = at ? at.x : clamp(p.x + (this.rnd() < .5 ? -1 : 1) * (4 + this.rnd() * 4), -13, 9.5), q = { id: this.ojId++, kind, st: 'fly', t: 0, x, th: at ? at.th : clamp(p.th + (this.rnd() - .5) * .9, -38 * D, 38 * D) }; if (Math.hypot(q.x - PINE.x, Math.sin(q.th) * 12) < PINE.r + 1.4) q.x += q.x < PINE.x ? -3 : 3; this.items.push(q); this.say('itemFly', { kind, id: q.id }); return q; }
    useItem(q, p) {
      const I = BAL.items; q.st = 'home'; q.t = 0; this.st.items++; if (q.kind === 'yuzu') this.fx.yuzu = I.yuzu.sec; else if (q.kind === 'milk') p.milk = I.milk.sec;
      else { const L = this.zones.map((z, i) => [z, i]).filter(a => a[0].kind === KIND.SWEET && a[0].left > 12).sort((a, b) => b[0].left - a[0].left), z = L[0]; const i = z ? z[1] : 5, c = B.ZONES[i].c; this.fx.kiki = { z: i, x: c[0], th: c[1], t: I.kiki.sec }; }
      this.say('item', { kind: q.kind, p: p.id, x: q.x, th: q.th });
    }

    /* ---- 見習い ---- */
    move(p, dt) {
      const I = p.in, M = BAL.move; p.t += dt; p.cueT = Math.max(0, p.cueT - dt); if (p.sigT > 0) p.sigT -= dt;
      if (I.glow && !p.was.glow) { this.glow = 2.2; this.say('glow', { p: p.id }); } p.was.glow = I.glow;
      if (!p.brush && p.brushT > 0) { p.brushT -= dt; if (p.brushT <= 0) { p.brush = true; this.say('brushBack', { p: p.id }); } }
      if (p.mode === 'carried') { p.act = 'none'; return; }
      if (p.mode === 'air') { // 飛んでいる。向きを少しだけ変えられる
        p.vx += I.x * 6 * dt; p.vz += I.z * 6 * dt; p.vy -= 19 * dt; p.p3[0] += p.vx * dt; p.p3[1] += p.vy * dt; p.p3[2] += p.vz * dt; p.act = 'none';
        if (p.p3[1] < 0.6) { p.mode = 'swim'; p.t = 0; p.p3[1] = 0.6; this.say('splash', { p: p.id, at: p.p3.slice() }); }
        return;
      }
      if (p.mode === 'swim') { p.act = 'none'; p.p3[0] += I.x * 2 * dt; p.p3[2] += I.z * 2 * dt; if (p.t > BAL.fall.respawnSeconds - 2.9) { p.from = p.p3.slice(); const s = p.p3[2] >= 0 ? 1 : -1; p.x = clamp(p.p3[0], -13, 9); p.th = s * 52 * D; p.mode = 'back'; p.t = 0; p.sp = 0; this.place(p); this.say('back', { p: p.id }); } return; }
      if (p.mode === 'back') { p.act = 'none'; if (p.t > BAL.fall.spoutSec) { p.mode = 'run'; p.t = 0; p.mercy = 1.2; } return; }
      if (p.mode === 'tumble' && !I.hold) { p.act = 'none'; p.sp *= Math.exp(-dt * 2.2); this.slide(p, p.dir, p.sp * dt); if (p.t > BAL.ojama.mame.tumbleSec) { p.mode = 'run'; p.t = 0; p.mercy = 1.2; } return; }
      /* つかまる：押して0.1秒。ちょんと押しただけでも、0.3秒はつかまる（押したのに数えられない、を起こさない） */
      const grip = I.hold || (p.was.hold && p.mode === 'hold' && p.holdT < .3);
      if (grip && !p.was.hold) this.say('grab', { p: p.id });
      p.was.hold = grip;
      if (grip) { if (p.mode === 'tumble') p.mercy = 1.2; /* 転んだまま、つかまって起きた人にも同じ守り */ p.holdT += dt; p.mode = 'hold'; p.act = 'none'; p.sp = 0; p.slip = 0; return; }
      p.holdT = 0; p.mode = 'run';
      const want = I.firm ? 'firm' : I.soft ? 'soft' : 'none'; p.act = want;
      const mag = Math.min(1, Math.hypot(I.x, I.z));
      const c = cellOf(p.x, p.th), slick = this.slick[c] > .15;
      let top = (p.tawashi ? BAL.tawashi.speed / M.softMul : M.run) * (want === 'firm' ? M.firmMul : want === 'soft' ? M.softMul : 1) * mag * (p.milk > 0 ? BAL.items.milk.speedMul : 1) * (p.tawashi ? (this.rally > 0 ? 1.7 : 1) : this.o.up.soap && this.foam[cellOf(p.x, p.th)] > .3 ? 1.4 : 1); // 棚：すべる石けん（泡の上で速く、広くこすれる）、呼び鈴（タワシが全力）
      if (mag > .08) {
        const w = [I.x / mag, 0, I.z / mag], turn = slick ? 2.2 : 16; // ぬるぬるの上は、曲がりにくい
        for (let i = 0; i < 3; i++) p.dir[i] = lerp(p.dir[i], w[i], 1 - Math.exp(-dt * turn));
        const l = Math.hypot(...p.dir) || 1; p.dir = p.dir.map(v => v / l);
      }
      const rate = slick ? 1.4 : (top > p.sp ? 1 / M.accelSec : 1 / M.stopSec) * 1.6;
      p.sp += (top - p.sp) * (1 - Math.exp(-dt * rate));
      if (slick) { // 坂の下へすべる
        p.slip = Math.min(1, p.slip + dt * 2.5); const dn = p.th >= 0 ? 1 : -1; this.slide(p, [0, -.4, dn], 3.4 * p.slip * Math.abs(Math.sin(p.th)) * dt);
        if (Math.abs(p.th) > edgeAt(p.x) - 2 * D && p.slip > .5) { this.st.slips++; this.say('slip', { p: p.id }); this.fling(p, [0, 3.5, dn * 6], 'slick'); return; }
      } else p.slip = Math.max(0, p.slip - dt * 3);
      const d = p.sp * dt, x0 = p.x, th0 = p.th; if (d > 1e-5) this.slide(p, p.dir, d); p.trav += d;
      if (!p.bot) p.wall = d > .01 && Math.abs(p.th) > edgeAt(p.x) - .02 && B.dist(x0, th0, p.x, p.th) < d * .35 ? (p.wall || 0) + dt : 0; // 背中のふちで、足が止まっている秒数。画面の向きを変えて、進めるようにする
      if (want !== 'none') this.scrub(p, want, dt, d);
    }
    slide(p, w, d) { // 世界の向き w へ、体の上を d メートル
      const f = p.f || B.frame(p.x, p.th), a = f.tx, b = f.tt;
      const aa = a[0] * a[0] + a[1] * a[1] + a[2] * a[2], bb = b[0] * b[0] + b[1] * b[1] + b[2] * b[2], ab = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const aw = a[0] * w[0] + a[1] * w[1] + a[2] * w[2], bw = b[0] * w[0] + b[1] * w[1] + b[2] * w[2], det = aa * bb - ab * ab || 1e-6;
      let dx = (aw * bb - bw * ab) / det, dt = (bw * aa - aw * ab) / det;
      const vx = a[0] * dx + b[0] * dt, vy = a[1] * dx + b[1] * dt, vz = a[2] * dx + b[2] * dt, l = Math.hypot(vx, vy, vz); if (l < 1e-6) return;
      dx *= d / l; dt *= d / l; let x = clamp(p.x + dx, -23.6, 17.6), th = p.th + dt; const e = edgeAt(x); th = clamp(th, -e, e);
      const px = (x - PINE.x), pz = Math.sin(th) * 12, q = Math.hypot(px, pz); if (q < PINE.r) { const m = PINE.r / (q || 1); x = PINE.x + px * m; th = Math.asin(clamp(pz * m / 12, -1, 1)); }
      p.x = x; p.th = th; this.place(p);
    }
    fling(p, v, why) { if (p.mercy > 0 && why !== 'nap') return; /* 戻った直後の1.2秒は、続けて飛ばされない */
      if (away(p)) return;
      p.mode = 'air'; p.t = 0; p.vx = v[0]; p.vy = v[1]; p.vz = v[2]; p.p3[1] += .4; p.act = 'none'; p.slip = 0; this.st.falls++; p.s.falls++; this.say('fling', { p: p.id, why });
    }
    push(p, w, sp) { if (p.mode !== 'run' || p.mercy > 0) return false; /* 起きた直後も、続けてははねられない */ p.mode = 'tumble'; p.t = 0; p.dir = w.slice(); p.sp = sp; this.st.tumbles++; this.say('tumble', { p: p.id }); return true; }
    safe(p) { return (p.mode === 'hold' && p.holdT >= BAL.move.holdSec) || (!!this.o.up.net && !this.nap && this.players.some(q => q !== p && q.mode === 'hold' && B.dist(p.x, p.th, q.x, q.th) < BAL.netM)); } // 棚：港の網。つかまった人のそばは、飛ばされない

    /* ---- こする ---- */
    scrub(p, how, dt, d) {
      const g = this.g, S = BAL.scrub, firm = how === 'firm', hand = p.brush ? 1 : S.handMul, moving = clamp(d / dt / 3, .3, 1);
      const still = !!this.nap, rate = (still ? 0 : 1) * (firm ? S.passFirm : S.passSoft) * S.base * Math.pow(this.heads, -S.headPow) * this.workMul * hand * moving * (p.tawashi ? BAL.tawashi.work * (this.rally > 0 ? 2.2 : 1) * 1.3 : 1) * dt, rad = S.radiusM * (firm ? 1.1 : 1) * (p.brush ? 1 : .6) * (this.o.up.soap && !p.tawashi && this.foam[cellOf(p.x, p.th)] > .3 ? 1.14 : 1);
      const z0 = this.zones[g.zone[cellOf(p.x, p.th)]], fit = !this.o.reactions || z0.kind === KIND.NO ? 1 : z0.kind === KIND.TICK ? (firm ? S.miss : 1) : (z0.likes === (firm ? 'firm' : 'gentle')) !== (this.k.dream > 0) ? S.fit : this.fx.yuzu > 0 ? (S.miss + 1) / 2 : S.miss;
      const ci = ((p.x - GX0) / CX) | 0, cj = ((p.th + GA) / CA) | 0, c0 = cellOf(p.x, p.th), ri = Math.ceil(rad / (CX * g.sx[c0])) + 1, rj = Math.ceil(rad / Math.max(.05, CA * g.sa[c0])) + 1;
      const got = {}, ghost = this.o.client && p.remote; let sum = 0;
      for (let i = Math.max(0, ci - ri); i <= Math.min(NX - 1, ci + ri); i++) for (let j = Math.max(0, cj - rj); j <= Math.min(NA - 1, cj + rj); j++) {
        const k = i * NA + j, dx = (GX0 + (i + .5) * CX - p.x) * g.sx[c0], da = (-GA + (j + .5) * CA - p.th) * g.sa[c0], q = (dx * dx + da * da) / (rad * rad); if (q >= 1) continue;
        const f = 1 - q * q, zi = g.zone[k], z = this.zones[zi], cut = ghost ? 0 : Math.min(this.dirt[k], rate * f * fit);
        if (cut > 0) { this.dirt[k] -= cut; const pt = cut * g.area[k] * z.per; z.left = Math.max(0, z.left - pt); this.left = Math.max(0, this.left - pt); got[zi] = (got[zi] || 0) + pt; sum += pt; }
        if (p.team) this.ftm[k] = p.team; if (z.kind !== KIND.NO) this.foam[k] = Math.min(1, this.foam[k] + f * dt * 3.2 * moving * (hand < 1 ? .4 : 1)); this.slick[k] = Math.max(0, this.slick[k] - f * dt * 2.4);
      }
      if (ghost || still) return; p.s.dirt += sum; this.k.lastScrub = this.t;
      const zi = g.zone[c0], z = this.zones[zi], flip = this.k.dream > 0, likes = (z.likes === (firm ? 'firm' : 'gentle')) !== flip, R = this.o.reactions; // 夢の間は、好みが入れかわる
      if (!R) { if (sum > 0) this.zoneDone(zi); return; }
      if (z.kind === KIND.NO) { // さわるな
        this.addMood(BAL.noTouch.moodPerSecond * dt); this.k.angerT = BAL.noTouch.angerWindowSeconds; this.k.anger += dt; this.cue(p, 'growl');
        if (this.k.anger >= BAL.noTouch.angerAfterSeconds) { this.k.anger = 0; this.react('tail_slap'); } return;
      }
      if (z.stiff && !z.touched && sum > 0) { z.touched = true; this.addMood(BAL.stiffness.firstTouchBonus); this.say('sigh', { z: zi, p: p.id }); }
      for (const zk in got) {
        const zz = this.zones[zk], pt = got[zk], m = BAL.moodPerDirt, mul = zz.stiff ? BAL.stiffness.moodMultiplier : 1, ok = (zz.likes === (firm ? 'firm' : 'gentle')) !== flip; let v = 0;
        if (zz.kind === KIND.SWEET) v = ok ? m.sweetMatch : m.sweetMismatch; else if (zz.kind === KIND.NORMAL) v = ok ? m.normalMatch : m.normalMismatch; else v = firm ? m.ticklishFirm : m.ticklish;
        if (v > 0) v *= this.joyMul * (this.fx.yuzu > 0 ? BAL.items.yuzu.joyMul : 1); else if (this.fx.yuzu > 0) v *= BAL.items.yuzu.badMul; this.addMood(v * pt * mul); if (zz.kind === KIND.SWEET && ok) p.s.sweet += v * pt * mul;
        if (zz.kind === KIND.TICK) { this.k.wiggle += BAL.ticklish.wigglePerDirt * pt; this.k.giggle = Math.min(1, this.k.giggle + dt * 3); }
      }
      if (this.k.wiggle >= BAL.ticklish.wiggleThreshold) { this.k.wiggle = 0; this.react('giggle_shake'); }
      if (z.left > 1 || z.kind === KIND.TICK) {
        if (z.kind === KIND.TICK) this.cue(p, 'giggle');
        else if (likes) { p.s.match += dt; this.st.match += dt; if (z.kind === KIND.SWEET) { this.k.purr = Math.min(1, this.k.purr + dt * 4); this.cue(p, 'purr'); } else this.cue(p, 'nod'); }
        else if (!firm && this.oj.some(o => o.kind === 'mame' && o.st === 'run' && B.dist(p.x, p.th, o.x, o.th) < BAL.ojama.mame.washM)) { /* マメを洗う時は、どこでも「やさしく」が正しい。ちがう強さの合図は出さない */ }
        else { p.s.mis += dt; this.st.mis += dt; this.k.stiffen = Math.min(1, this.k.stiffen + dt * 4); this.cue(p, 'tense'); }
      }
      const T = this.tsubo; if (T && T.got < T.cap && B.dist(p.x, p.th, T.x, T.th) < 3) { const v = BAL.ojama.muzumuzu.tsuboPerSec * dt; T.got += v; this.addMood(v); this.k.purr = 1; this.cue(p, 'purr'); }
      if (sum > 0) this.zoneDone(zi);
    }
    zoneDone(zi) { const z = this.zones[zi]; if (this.o.client) return; if (!z.done && z.points > 0 && z.left < 6) { z.done = true; this.say('zone', { z: zi }); } }
    cue(p, kind) {
      if (p.cueT > 0) return; p.cueT = kind === 'purr' ? .55 : .7; this.say('cue', { p: p.id, kind, x: p.x, th: p.th });
      const zi = this.g.zone[cellOf(p.x, p.th)]; if (!p.tawashi) { // 読むのは、いつも人の仕事
        const like = kind === 'purr' || kind === 'nod' ? p.act : null; // 合ったときだけ、帳面にのる。ちがったときは、自分で気づいて変える
        if (like && !this.o.client && this.k.dream <= 0 && this.book[zi] !== like) { this.book[zi] = like; this.say('book', { z: zi, like, sweet: kind === 'purr', p: p.id }); }
      } if (p.bot) p.bot.heard = { kind, z: this.g.zone[cellOf(p.x, p.th)], act: p.act, t: this.t }; }
    dirtStep(dt) { const f = Math.exp(-dt / 4.5), n = this.foam, s = this.slick; for (let i = 0; i < N; i++) { if (n[i] > .002) n[i] *= f; else n[i] = 0; if (s[i] > 0) s[i] = Math.max(0, s[i] - dt / BAL.ojama.akaname.slickSec); } }

    /* ---- 怪獣の心と、大きな反応 ---- */
    kaiju(dt) {
      const k = this.k; if (!this.o.reactions) { k.mood = 50; return; }
      if (this.t - k.lastScrub > BAL.mood.idleAfterSeconds) { this.addMood(-BAL.mood.idleDecayPerSecond * dt); this.st.idle += dt; }
      if (k.angerT > 0) { k.angerT -= dt; if (k.angerT <= 0) k.anger = 0; }
      if (k.rolls === 0 && k.mood >= BAL.reactions.sleepyRollMood) { k.rolls = 1; this.react('sleepy_roll'); }
      else if (k.rolls === 1 && k.mood >= BAL.reactions.secondRollMood) { k.rolls = 2; this.react('sleepy_roll'); }
      const W = this.w; if (k.dream > 0) { k.dream -= dt; if (k.dream <= 0) { k.dream = 0; this.say('dream', { on: 0 }); } }
      if (W.roll && !k.re && this.t < this.o.sec - 14) { k.rollT -= dt; if (k.rollT <= 0) { k.rollT = W.roll; this.react('sleepy_roll'); } }
      k.gap = Math.max(0, k.gap - dt);
      if (!k.re && k.queue.length && k.gap <= 0) { // 足の払いは、予兆ごと「ムズムズ」が受けもつ
        const id = k.queue.shift(), T = BAL.tells[id]; if (this.oj.some(o => o.kind === 'muzumuzu' && (o.st === 'tell' || o.st === 'sweep'))) { k.queue.unshift(id); k.gap = .5; return; }
        k.re = { id, ph: 'tell', t: 0, tell: T[0], dur: T[1], hit: {} }; k.side = this.rnd() < .5 ? 1 : -1; this.st.tells++; this.say('tell', { id }); this.warn();
      }
      const r = k.re; if (!r) return; r.t += dt;
      if (r.ph === 'tell') { if (r.t >= r.tell) { r.ph = 'react'; r.t = 0; this.say('react', { id: r.id, side: k.side }); } return; }
      if (r.t < r.dur) { this.judge(r); return; }
      this.bear(r); k.re = null; k.gap = BAL.reactions.minGapSeconds; this.say('calm', { id: r.id }); if (W.dream && r.id === 'sleepy_roll') { k.dream = W.dream; this.say('dream', { on: 1 }); }
    }
    /* 大きな反応の間、つかまっていない人は飛ぶ。飛ばすのは、自分の機械の人だけ。最後まで飛ばなければ「耐えた」。押したばかりの人は、飛ばさない */
    judge(r) {
      const [a, z] = WIN[r.id]; if (r.t <= a) return; if (r.t >= z) { this.bear(r); return; }
      for (const p of this.players) { if (r.hit[p.id]) continue; if (away(p)) { r.hit[p.id] = 1; continue; } if (!this.inReach(p, r.id)) continue; if (p.mode === 'hold') { (r.ok || (r.ok = {}))[p.id] = 1; continue; } if (p.remote) continue; if (this.safe(p)) { (r.net || (r.net = {}))[p.id] = 1; continue; } r.hit[p.id] = 1; this.throwOff(p, r.id); }
    }
    bear(r) { if (r.done) return; r.done = 1; for (const p of this.players) { if (r.hit[p.id]) continue; if (r.ok && r.ok[p.id]) { p.s.held++; this.st.held++; this.say('held', { p: p.id }); } else if (r.net && r.net[p.id]) this.say('netted', { p: p.id }); } }
    /* この人に、いま届くゆれがあるか。0 ない、1 これから、2 いま */
    risk(p) { const r = this.k.re; let v = 0; if (r && !r.done && !r.hit[p.id] && this.inReach(p, r.id)) v = r.ph === 'tell' ? 1 : 2; for (const o of this.oj) if (o.kind === 'muzumuzu' && !o.done && (o.st === 'tell' || o.st === 'sweep') && !(o.hit && o.hit[p.id]) && this.inSweep(p, o)) v = Math.max(v, o.st === 'tell' ? 1 : 2); return v; }
    /* いま、この人に来ている物の名前。無ければ空。見分け方は risk と同じ */
    peril(p) { const r = this.k.re; if (r && !r.done && !r.hit[p.id] && this.inReach(p, r.id)) return r.id; return this.oj.some(o => o.kind === 'muzumuzu' && !o.done && (o.st === 'tell' || o.st === 'sweep') && !(o.hit && o.hit[p.id]) && this.inSweep(p, o)) ? 'itch' : ''; }
    inReach(p, id) { const z = this.g.zone[cellOf(p.x, p.th)]; if (id === 'tail_slap') return z === 10 || z === 6 || z === 0; if (id === 'giggle_shake') return z !== 0 && z !== 10; return z !== 10; }
    throwOff(p, id) {
      const k = this.k, n = p.up, side = id === 'sleepy_roll' ? k.side : (Math.abs(p.th) > .12 ? Math.sign(p.th) : (this.rnd() < .5 ? 1 : -1));
      const out = id === 'sleepy_roll' ? 9.5 : 8.2, up = id === 'sleepy_roll' ? 9.5 : 11; this.fling(p, [n[0] * 3 + (this.rnd() - .5) * 5, up + this.rnd() * 2, side * (out + this.rnd() * 2.5)], id);
    }
    react(id) { const k = this.k; if ((k.re && k.re.id === id) || k.queue.includes(id)) return; if (id === 'sleepy_roll') k.queue.unshift(id); else k.queue.push(id); }
    warn() { for (const p of this.players) if (p.bot && !p.tawashi) { const s = p.bot.skill; p.bot.danger = this.rnd() < .35 + s * .55 ? this.t + .25 + this.rnd() * (1.5 - s * .8) : 0; } }
    signal(p, kind) { p.sig = kind; p.sigT = 1.8; this.say('signal', { p: p.id, kind }); if (kind === 'here' && this.o.up.bell && this.players.some(q => q.tawashi) && !this.o.client && !p.tawashi && !this.nap && !(this.rally > 0) && this.bellN !== 0) { this.bellN = (this.bellN == null ? BAL.bell : this.bellN) - 1; this.rally = 10; this.say('rally', { p: p.id, left: this.bellN }); } for (const q of this.players) if (q.bot && q !== p) { if (kind === 'danger') q.bot.danger = Math.min(q.bot.danger || 1e9, this.t + .15 + this.rnd() * .3); if (kind === 'here' || kind === 'come') q.bot.goal = { x: p.x + (this.rnd() - .5) * 3, th: p.th + (this.rnd() - .5) * .2, until: this.t + 3 }; } }
    anyTell() { return (this.k.re && this.k.re.ph === 'tell') || this.oj.some(o => o.st === 'tell'); }

    /* ================= おじゃま ================= */
    ojama(dt) {
      const O = BAL.ojama, W = this.w; let busy = false; if (W.kinds) this.k.itch = 0;
      for (const o of this.oj) { o.t += dt; o.age += dt; this[o.kind](o, dt); if (o.busy) busy = true; }
      this.oj = this.oj.filter(o => !o.gone); if (busy) this.ojTime += dt;
      this.ojNext -= dt; if (this.t - (this.lastEv || 0) > BAL.quiet && this.t > BAL.ojama.firstSec) this.ojNext = Math.min(this.ojNext, 0); if (this.ojNext > 0 || this.t > this.o.sec - 9) return;
      const hum = this.players.filter(p => !p.tawashi).length, cap = W.cap ? W.cap[clamp(hum - 1, 0, 3)] : O.maxAtOnce[Math.min(8, Math.max(1, hum))] + (this.o.ojama === 'many' ? 1 : 0), live = this.oj.filter(o => !o.calm).length;
      if (live >= cap || (this.k.re)) { this.ojNext = 1; return; }
      const c = Object.keys(this.o.kinds).filter(k => this.o.kinds[k] && (W.kinds || !this.oj.some(o => o.kind === k)) && !(k === 'mame' && this.st.mameIn >= 1) && !(k === this.ojLast && Object.values(this.o.kinds).filter(Boolean).length > 1));
      if (!c.length) { this.ojNext = 2; return; }
      const w = { kamome: 1.3, muzumuzu: 1.1, mame: 1.0, akaname: .9 }; let s = c.reduce((a, k) => a + w[k], 0) * this.rnd(), kind = c[0]; for (const k of c) { s -= w[k]; if (s <= 0) { kind = k; break; } }
      if (this.spawn(kind)) { this.ojLast = kind; this.ojNext = (W.every || O.everySec[this.o.ojama]) * (.75 + this.rnd() * .5); } else this.ojNext = 1.5;
    }
    spawn(kind, at) {
      const o = { id: this.ojId++, kind, st: 'tell', t: 0, age: 0, busy: true, calm: false, gone: false, x: 0, th: 0, h: 0, dx: 1, dz: 0 };
      if (kind === 'kamome') {
        const c = this.players.filter(p => p.mode === 'run' && p.brush && p.x > -21 && p.x < 12 && Math.abs(p.th) < 60 * D && !this.oj.some(q => q.kind === 'kamome' && q.p === p.id && !q.calm)); if (!c.length) return null;
        const hu = c.filter(p => !p.bot), p = at && at.p != null ? this.players[at.p] : (hu.length && this.rnd() < .6 ? hu[(this.rnd() * hu.length) | 0] : c[(this.rnd() * c.length) | 0]);
        o.p = p.id; o.x = p.x; o.th = p.th; o.h = 14; if (p.bot) p.bot.gull = this.rnd() < .3 + p.bot.skill * .5 ? this.t + .3 + this.rnd() * .8 : 0;
      } else if (kind === 'muzumuzu') {
        const p = this.players[(this.rnd() * this.players.length) | 0]; o.st = 'hide'; o.x = at ? at.x : clamp(p.x + (this.rnd() - .5) * 14, -13, 10); o.th = at ? at.th : (this.rnd() < .5 ? -1 : 1) * (16 + this.rnd() * 34) * D; o.prog = 0; o.sweeps = 0; o.busy = false; o.side = o.th >= 0 ? 1 : -1; o.found = false;
      } else if (kind === 'mame') { this.st.mameIn = 1; o.x = -22; o.th = 0; o.wash = 0; o.way = null; o.scare = 0; o.tick = 0; o.joy = 0; o.dirx = 1; o.dirt = 1; }
      else if (kind === 'akaname') { const s = this.rnd() < .5 ? 1 : -1; o.x = at ? at.x : -10 + this.rnd() * 16; o.th = at ? at.th : s * 66 * D; o.bites = 0; o.bitter = 0; o.side = s; }
      else if (kind === 'yubozu') { const p = this.players[(this.rnd() * this.players.length) | 0]; o.x = at ? at.x : clamp(p.x + (this.rnd() < .5 ? -1 : 1) * (5 + this.rnd() * 5), -12, 9); o.th = at ? at.th : (this.rnd() - .5) * 50 * D; o.h = 7; o.prog = 0; o.sw = this.rnd() * 6; }
      this.oj.push(o); this.say('oj', { kind, id: o.id }); return o;
    }
    walk(o, x, th, sp, dt) { // おじゃまも、体の上を歩く
      const a = B.pos(o.x, o.th), b = B.pos(clamp(x, -21, 12), clamp(th, -edgeAt(o.x), edgeAt(o.x))), w = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...w); if (l < .05) return l;
      const q = { x: o.x, th: o.th, p3: [0, 0, 0] }; this.slide(q, w.map(v => v / l), Math.min(sp * dt, l)); o.x = q.x; o.th = q.th; o.dx = lerp(o.dx, w[0] / l, 1 - Math.exp(-dt * 8)); o.dz = lerp(o.dz, w[2] / l, 1 - Math.exp(-dt * 8)); return l;
    }
    /* いま、そばで洗っている人の番号 */
    washers(o, r, act, bare) { return this.players.filter(p => (act ? p.act === act : p.act !== 'none') && (bare || p.brush) && !away(p) && B.dist(p.x, p.th, o.x, o.th) < r).map(p => p.id); }
    near(o, r, f) { let best = null, bd = r; for (const p of this.players) { if (away(p) || (f && !f(p))) continue; const d = B.dist(p.x, p.th, o.x, o.th); if (d < bd) { bd = d; best = p; } } return best; }

    kamome(o, dt) {
      const G = BAL.ojama.kamome, p = this.players.find(q => q.id === o.p);
      if (o.st === 'tell') { // 影が足もとへ。1.5秒
        if (!p || (p.mode !== 'run' && p.mode !== 'hold') || !p.brush) { o.st = 'away'; o.t = 0; return; }
        this.walk(o, p.x, p.th, G.shadowSpeed, dt); o.h = lerp(15, 7, sstep(0, 1, o.t / BAL.ojama.tellSec));
        if (o.t >= BAL.ojama.tellSec) { o.st = 'dive'; o.t = 0; this.say('gullDive', { p: p.id }); } return;
      }
      if (o.st === 'dive') {
        o.h = lerp(7, .6, clamp(o.t / .32, 0, 1)); if (o.t < (p.remote ? .55 : .32)) return; o.t = 0; // 遠くの人は、知らせが届くまで少し待つ
        if (this.safe(p)) { o.st = 'bonk'; p.s.saved++; this.st.saved++; if (p.mode === 'hold') { p.s.held++; this.st.held++; } /* カモメも、つかまって耐えたら1回 */ this.say('gullBonk', { p: p.id, ok: p.mode === 'hold' ? 1 : 0 }); }
        else if (B.dist(p.x, p.th, o.x, o.th) > G.missM) { o.st = 'bonk'; p.s.saved++; this.st.missed++; this.say('gullMiss', { p: p.id }); }
        else { o.st = 'carry'; if (p.tawashi) { p.mode = 'carried'; p.t = 0; } else p.brush = false; p.brushT = 0; this.st.stolen++; this.say('gullSteal', { p: p.id }); o.a = this.rnd() * 6.28; o.sw = this.rnd() < .5 ? 1 : -1; }
        return;
      }
      if (o.st === 'carry') { // ブラシをぶら下げて、背中の上をぐるぐる。下でつかまると取り返せる
        o.a += dt * .62 * o.sw; const x = -2.5 + Math.cos(o.a) * 8.5, th = Math.sin(o.a) * 40 * D; this.walk(o, x, th, G.speed, dt); o.h = 2.9 + Math.sin(o.t * 3.2) * .5;
        if (p.tawashi) B.pos(o.x, o.th, Math.max(.2, o.h - 1.5), p.p3);
        const q = this.near(o, G.grabM, s => s.mode === 'hold' && s.holdT < .5);
        if (q) { if (p.tawashi) { p.x = o.x; p.th = o.th; p.mode = 'run'; p.sp = 0; this.place(p); } p.brush = true; q.s.regained++; this.st.regained++; this.say('gullGrab', { p: q.id, of: p.id }); o.st = 'bonk'; o.t = 0; return; }
        if (o.t > G.carrySec) { if (p.tawashi) { p.mode = 'air'; p.t = 0; p.vx = 2; p.vy = 5; p.vz = (p.p3[2] >= 0 ? 1 : -1) * 11; this.st.falls++; p.s.falls++; } else p.brushT = G.returnSec; this.say('gullDrop', { p: p.id }); o.st = 'away'; o.t = 0; }
        return;
      }
      if (o.st === 'bonk') { o.calm = true; o.busy = false; o.h = Math.max(0, o.h - dt * 6); if (o.t > 2.6) { o.st = 'away'; o.t = 0; } return; }
      if (o.st === 'away') { o.calm = true; o.busy = false; o.h += dt * (3 + o.t * 6); o.x += dt * 5; if (o.t > 2.4) o.gone = true; }
    }
    muzumuzu(o, dt) {
      const M = BAL.ojama.muzumuzu, k = this.k;
      if (o.st === 'pop') { o.calm = true; o.busy = false; if (o.t > 2.6) o.gone = true; return; }
      if (this.glow > 0 && !o.found) { o.found = true; this.say('itchFound', { id: o.id }); }
      let hit = 0, last = null; for (const p of this.players) if (p.act !== 'none' && p.brush && B.dist(p.x, p.th, o.x, o.th) < M.radiusM + .8) { hit += p.act === 'firm' ? 1 : .3; if (!last || !p.tawashi) last = p; } if (last) o.last = last;
      if (hit && o.st !== 'sweep') { o.prog += hit * dt / M.scrubSec; if (o.prog >= 1) { o.st = 'pop'; o.t = 0; this.st.itchClear++; o.last.s.itch++; this.addMood(this.w.kinds ? .4 : M.mood); this.tsubo = { x: o.x, th: o.th, got: 0, cap: this.w.kinds ? .6 : M.tsuboCap }; k.itch = 0; this.say('itchPop', { x: o.x, th: o.th, p: o.last.id, by: this.washers(o, M.radiusM + .8) }); return; } }
      const wait = M.waitSec * (this.w.wait || 1), foot = this.w.kinds && this.oj.some(q => q !== o && q.kind === 'muzumuzu' && (q.st === 'tell' || q.st === 'sweep')); if (o.st === 'hide') { o.busy = false; k.itch = Math.max(this.w.kinds ? k.itch : 0, sstep(wait * .3, wait, o.t) * .7); if (o.t > wait && !k.re && !foot) { o.st = 'tell'; o.t = 0; o.hit = {}; o.busy = true; this.st.tells++; this.say('itchTell', { x: o.x, th: o.th }); this.warn(); } }
      else if (o.st === 'tell') { k.itch = 1; if (o.t > BAL.ojama.tellSec) { o.st = 'sweep'; o.t = 0; o.hit = {}; o.ok = {}; o.net = {}; o.done = 0; o.sweeps++; this.st.sweeps++; this.say('itchSweep', { x: o.x, th: o.th, side: o.side }); } }
      else if (o.st === 'sweep') { // 後ろ足で、ぼりぼり
        this.judgeSweep(o);
        if (o.t > M.sweepSec) { this.bear(o); o.done = 0; k.itch = 0; o.st = o.sweeps >= M.maxSweeps ? 'pop' : 'hide'; o.t = o.sweeps >= M.maxSweeps ? 0 : 2; if (o.st === 'pop') { o.self = true; this.say('itchGone', { id: o.id }); } }
      }
    }
    inSweep(p, o) { const R = BAL.ojama.muzumuzu.reachM * .72; for (let u = 0; u < .97; u += .06) if (B.dist(p.x, p.th, o.x + lerp(-5.5, 5.5, u), o.th) < R) return true; return false; } // 足が通る所
    judgeSweep(o) { const M = BAL.ojama.muzumuzu, u = clamp(o.t / M.sweepSec, 0, 1), fx = o.x + lerp(-5.5, 5.5, u); if (u > .96) { this.bear(o); return; } for (const p of this.players) { if (o.hit[p.id]) continue; if (away(p)) { o.hit[p.id] = 1; continue; } if (B.dist(p.x, p.th, fx, o.th) >= M.reachM * .72) continue; if (p.mode === 'hold') { (o.ok || (o.ok = {}))[p.id] = 1; continue; } if (p.remote) continue; if (this.safe(p)) { (o.net || (o.net = {}))[p.id] = 1; continue; } o.hit[p.id] = 1; this.fling(p, [4 + this.rnd() * 3, 11 + this.rnd() * 2, (p.th * o.side > -.2 ? o.side : -o.side) * (7 + this.rnd() * 3)], 'itch'); } }
    judgeMame(o) { const M = BAL.ojama.mame; for (const p of this.players) if (!p.remote && p.mode === 'run' && p.act !== 'soft' && B.dist(p.x, p.th, o.x, o.th) < M.touchM) { const a = p.p3, b = B.pos(o.x, o.th), w = [a[0] - b[0], 0, a[2] - b[2]], l = Math.hypot(w[0], w[2]) || 1; if (this.push(p, [w[0] / l, 0, w[2] / l], 7.5)) this.say('mameBump', { p: p.id }); } }
    mame(o, dt) {
      const M = BAL.ojama.mame;
      if (o.st === 'tell') { o.h = Math.max(0, 5 * (1 - o.t / .9)) * Math.abs(Math.cos(o.t * 3)); if (o.t > BAL.ojama.tellSec) { o.st = 'run'; o.t = 0; o.h = 0; } return; }
      if (o.st === 'sleep') { // 子守の夜だけ：そばで「しっかり」こすると、起きる
        o.calm = true; o.busy = false; const wake = this.w.wake; if (!wake) return; let loud = 0; for (const p of this.players) if (p.act === 'firm' && !p.tawashi && B.dist(p.x, p.th, o.x, o.th) < M.wakeM) loud++;
        o.noise = clamp((o.noise || 0) + (loud ? loud : -.5) * dt, 0, 9); this.addMood(M.sleepMood * dt); const still = this.t - (this.lastEv || 0) > BAL.quiet; /* 何も起きないまま14秒たったら、早めに起きる。ほかの夜の決まり（quiet）と同じ */ if (o.t < wake && !still && o.noise < M.wakeNoise) return; const why = o.noise >= M.wakeNoise ? 'noise' : 'time';
        o.st = 'run'; o.t = 0; o.wash = .3; o.noise = 0; o.way = null; o.joy = o.tick = 0; o.scare = .7; o.by = null; o.busy = true; o.calm = false; this.say('mameWake', { why }); return;
      }
      if (o.st === 'toBed') { o.calm = true; o.busy = false; const l = this.walk(o, PINE.x - 3.6, 9 * D, 2.6, dt); if (l < .5 || o.t > 9) { o.st = 'sleep'; o.t = 0; this.say('mameSleep', {}); } return; }
      if (o.st === 'home') { o.calm = true; o.busy = false; this.walk(o, -21, 0, 7, dt); if (o.t > 4) o.gone = true; return; }
      /* 洗われている？ やさしくなら、くすぐったくて止まる。しっかりだと、いやがって走る */
      let soft = 0, hard = 0, who = null; for (const p of this.players) if (p.act !== 'none' && p.brush && B.dist(p.x, p.th, o.x, o.th) < M.washM) { if (p.act === 'soft') { soft++; if (!who || !p.tawashi) who = p; } else hard++; }
      if (hard && !soft && o.scare <= 0) { o.scare = 1.8; this.say('mameNo', {}); }
      if (soft && o.scare <= 0) { if (o.tick <= 0) this.say('mameTick', {}); o.tick = .35; o.wash = Math.min(1, o.wash + soft * dt / M.washSec); if (o.wash >= 1) { o.st = 'toBed'; o.t = 0; this.st.mame++; who.s.mame++; this.addMood(this.st.mame > 1 ? 1 : M.mood); this.say('mameWashed', { p: who.id, by: this.washers(o, M.washM, 'soft') }); return; } }
      o.tick = Math.max(0, o.tick - dt); o.scare = Math.max(0, o.scare - dt); if (o.tick > 0) return;
      if (o.t > M.runSec && !this.w.wake) { o.st = 'home'; o.t = 0; this.say('mameHome', {}); return; }
      /* 泡が大好き。泡の多い所へ飛びこむ */
      if (!o.way || o.t > o.wayT || B.dist(o.x, o.th, o.way[0], o.way[1]) < 1) { let b = null, bs = -1; for (let i = 0; i < 9; i++) { const x = -15 + this.rnd() * 25, th = (this.rnd() * 2 - 1) * 48 * D, s = this.foam[cellOf(x, th)] * 1.6 + this.rnd() - B.dist(o.x, o.th, x, th) * .02; if (s > bs) { bs = s; b = [x, th]; } } o.way = b; o.wayT = o.t + 3.2; }
      if (o.joy > 0) { o.joy -= dt; return; }
      if (this.foam[cellOf(o.x, o.th)] > .5 && this.rnd() < dt * 1.4) { o.joy = 1.3; this.say('mameJoy', {}); return; }
      this.walk(o, o.way[0], o.way[1], M.speed * (o.scare > 0 ? 1.5 : 1), dt); o.h = Math.abs(Math.sin(o.t * 7)) * .35;
      this.judgeMame(o);
    }
    /* 湯ぼうず：湯気が固まったいたずら者。いると、前と鏡がくもる。近くで大きくこすると、あおがれて小さくなる */
    yubozu(o, dt) {
      const Y = BAL.ojama.yubozu; if (o.st === 'pop') { o.calm = true; o.busy = false; o.h = Math.max(1.2, o.h - dt * .9); if (o.t > 2.8) o.gone = true; return; }
      if (o.st === 'tell') { o.h = lerp(7, 2.6, sstep(0, 1, o.t / BAL.ojama.tellSec)); if (o.t > BAL.ojama.tellSec) { o.st = 'sit'; o.t = 0; this.say('yuSit', { id: o.id }); } return; }
      let fan = 0, who = null; for (const p of this.players) if (p.act !== 'none' && p.brush && !away(p) && B.dist(p.x, p.th, o.x, o.th) < Y.fanM) { fan += p.act === 'firm' ? 1 : .7; if (!who || !p.tawashi) who = p; }
      o.fan = fan; o.prog = clamp(o.prog + (fan ? Math.min(2.2, fan) / Y.fanSec : -.2) * dt, 0, 1); o.h = 2.6 + Math.sin(o.t * 1.3 + o.sw) * .5; this.walk(o, o.x + Math.cos(o.t * .5 + o.sw) * 3, o.th + Math.sin(o.t * .7 + o.sw) * .3, Y.speed, dt);
      if (o.prog >= 1) { o.st = 'pop'; o.t = 0; this.st.yubozu++; who.s.yu = (who.s.yu || 0) + 1; this.addMood(Y.mood); this.tsubo = { x: o.x, th: o.th, got: 0, cap: Y.tsuboCap }; this.say('yuPop', { x: o.x, th: o.th, p: who.id, by: this.washers(o, Y.fanM) }); return; }
      if (o.t > Y.staySec) { o.st = 'pop'; o.t = 0; o.self = true; this.say('yuGone', {}); }
    }
    akaname(o, dt) {
      const A = BAL.ojama.akaname;
      if (o.st === 'tell') { o.h = 0; this.walk(o, o.x, o.side * 40 * D, 1.6, dt); if (o.t > BAL.ojama.tellSec) { o.st = 'seek'; o.t = 0; } return; }
      if (o.st === 'flee') { o.calm = true; o.busy = false; this.walk(o, o.x, o.side * 80 * D, 6.5, dt); if (o.t > 1.6) { o.gone = true; this.say('akaSplash', { at: B.pos(o.x, o.th) }); } return; }
      if (o.st === 'bitter') { if (o.t > 1.5) { o.st = 'flee'; o.t = 0; } return; }
      if (o.st === 'seek') {
        if (!o.way) { let b = null, bs = -9; for (let i = 0; i < 14; i++) { const x = clamp(o.x + (this.rnd() - .5) * 11, -14, 11), th = clamp(o.th + (this.rnd() - .5) * .9, -58 * D, 58 * D), c = cellOf(x, th), s = this.dirt[c] * 1.4 - this.foam[c] * .3 - B.dist(o.x, o.th, x, th) * .05; if (s > bs) { bs = s; b = [x, th]; } } o.way = b; }
        const l = this.walk(o, o.way[0], o.way[1], A.speed, dt); if (l < 1.1 || o.t > 5) { o.st = 'lick'; o.t = 0; this.say('lick', { x: o.x, th: o.th }); } return;
      }
      if (o.st === 'lick') { // 汚れを先になめる。跡は、ぬるぬる。泡をなめると、にがい
        const m = o.way || [o.x, o.th], c0 = cellOf(m[0], m[1]), g = this.g; let foam = 0, n = 0;
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const k = c0 + i * NA + j; if (k < 0 || k >= N) continue; const q = Math.hypot(i * CX * g.sx[c0], j * CA * g.sa[c0]) / 2.0; if (q > 1) continue; foam += this.foam[k]; n++; const z = this.zones[g.zone[k]], cut = Math.min(this.dirt[k], dt * 1.1 * (1 - q * q)); if (cut > 0) { this.dirt[k] -= cut; const pt = cut * g.area[k] * z.per; z.left = Math.max(0, z.left - pt); this.left = Math.max(0, this.left - pt); } this.slick[k] = Math.max(this.slick[k], 1 - q * q * .5); }
        if (n && foam / n > A.foamBitter && o.t > .3) { o.st = 'bitter'; o.t = 0; this.st.akaname++; const p = this.near(o, 7, s => s.act !== 'none'); if (p) p.s.aka++; this.say('akaBitter', { p: p ? p.id : -1, by: this.washers(o, 7, '', true) }); return; }
        if (o.t > A.lickSec) { o.bites++; o.way = null; if (this.o.reactions) { this.k.wiggle += A.wiggle; this.k.giggle = 1; if (this.k.wiggle >= BAL.ticklish.wiggleThreshold) { this.k.wiggle = 0; this.react('giggle_shake'); } } o.st = o.bites >= A.bites ? 'flee' : 'seek'; o.t = 0; if (o.st === 'flee') this.say('akaFull', {}); }
      }
    }

    /* ================= つくもの手伝い（自動の仲間） ================= */
    makeBot(i, type) { return { type, skill: clamp(this.o.skill + (this.rnd() - .5) * .25, 0, 1), like: {}, goal: null, danger: 0, gull: 0, heard: null, flipT: 0, firm: this.rnd() < .5, wander: this.rnd() * 9, job: null, pause: 0, i }; }
    think(p, dt) {
      const b = p.bot, I = p.in, k = this.k; I.soft = I.firm = I.hold = I.glow = false; I.x = I.z = 0; if (p.mode !== 'run' && p.mode !== 'hold') return;
      if (p.tawashi) return this.thinkTawashi(p, dt);
      if (this.o.up.bell && this.bellN !== 0 && !(this.rally > 0) && this.t > 10 && this.rnd() < dt * .12 * b.skill) this.signal(p, 'here');
      const re = k.re, sweep = this.oj.find(o => o.kind === 'muzumuzu' && (o.st === 'tell' || o.st === 'sweep')), gull = this.oj.find(o => o.kind === 'kamome' && o.p === p.id && (o.st === 'tell' || o.st === 'dive'));
      /* 予兆を見たら、つかまる */
      if ((re || sweep) && b.danger && this.t >= b.danger) { I.hold = true; if (!b.called) { b.called = 1; if (this.rnd() < .3 + b.skill * .5) this.signal(p, 'danger'); } return; }
      if (!re && !sweep) { b.danger = 0; b.called = 0; }
      if (gull && b.gull && this.t >= b.gull) { I.hold = true; return; }
      const go = (x, th) => { const a = p.p3, c = B.pos(x, th), w = [c[0] - a[0], c[2] - a[2]], l = Math.hypot(w[0], w[1]) || 1; I.x = w[0] / l; I.z = w[1] / l; return B.dist(p.x, p.th, x, th); };
      if (!p.brush) { const o = this.oj.find(q => q.kind === 'kamome' && q.st === 'carry' && q.p === p.id); if (o) { const l = go(o.x, o.th); if (l < 2.2 && this.rnd() < dt * (1 + b.skill * 3)) { I.hold = true; b.pause = .2; } if (b.pause > 0) { b.pause -= dt; I.hold = true; } return; } }
      /* おじゃまの手当て。気づいた人が1人行く */
      const mine = o => { if (o.by == null) { if (this.rnd() < dt * (.25 + b.skill * .7)) o.by = p.id; return false; } return o.by === p.id; };
      for (const o of this.oj) {
        if (o.kind === 'mame' && o.st === 'run' && mine(o)) { const l = go(o.x, o.th); I.soft = l < 4.2; return; }
        if (o.kind === 'akaname' && (o.st === 'lick' || o.st === 'seek') && mine(o)) { const w = o.way || [o.x, o.th], l = go(w[0] + Math.sin(this.t * 5) * 1.2, w[1]); if (l < 4) I.soft = true; return; }
        if (o.kind === 'yubozu' && o.st === 'sit' && mine(o)) { const l = go(o.x + Math.sin(this.t * 4) * 1.4, o.th); I.firm = l < 3.4; return; }
        if (o.kind === 'muzumuzu' && o.st === 'hide' && (o.found || o.t > 6) && mine(o)) { const l = go(o.x + Math.sin(this.t * 7) * .8, o.th); I.firm = l < 2.6; if (!o.found && l < 6) I.glow = true; return; }
      }
      if (this.o.ojama !== 'none' && this.oj.some(o => o.kind === 'muzumuzu' && o.st === 'hide' && !o.found && o.t > 3) && this.rnd() < dt * .16 * b.skill) I.glow = true;
      const it = this.o.items && this.items.find(q => q.st === 'wait' && (q.by == null || q.by === p.id) && B.dist(p.x, p.th, q.x, q.th) < 11); if (it) { it.by = p.id; go(it.x, it.th); I[b.like[this.g.zone[cellOf(p.x, p.th)]] || 'soft'] = true; return; }
      this.roam(p, b, dt, go); // ふだんの洗い
      const zi = this.g.zone[cellOf(p.x, p.th)], z = this.zones[zi]; if (z.kind === KIND.NO) { I.x = -1; I.z = 0; return; }
      const h = b.heard; if (h && h.t > b.flipT) { b.flipT = this.t; if (h.kind === 'tense' && this.rnd() < b.skill * .8) b.like[h.z] = h.act === 'firm' ? 'soft' : 'firm'; else if (h.kind === 'purr' || h.kind === 'nod') b.like[h.z] = h.act; }
      const how = this.w.wake && b.skill > .4 && this.oj.some(o => o.kind === 'mame' && o.st === 'sleep' && B.dist(p.x, p.th, o.x, o.th) < 5.6) ? 'soft' : b.like[zi] || (b.firm ? 'firm' : 'soft'); I[how] = true;
    }
    roam(p, b, dt, go) { // 汚れの多い方へ
      if (b.goal && b.goal.until && this.t < b.goal.until) { if (go(b.goal.x, b.goal.th) < 2) b.goal = null; return; }
      if (!b.goal || this.t > b.next || B.dist(p.x, p.th, b.goal.x, b.goal.th) < .7) {
        let best = null, bs = -9; for (let i = 0; i < 16; i++) { const far = i > 10, x = clamp(p.x + (this.rnd() - .5) * (far ? 26 : 9), -21, 12.6), th = clamp(p.th + (this.rnd() - .5) * (far ? 2 : .75), -edgeAt(x), edgeAt(x)); let s = this.dirt[cellOf(x, th)] + this.dirt[cellOf((x + p.x) / 2, (th + p.th) / 2)] * .8 - B.dist(p.x, p.th, x, th) * .035; for (const q of this.players) if (q !== p && B.dist(q.x, q.th, x, th) < 4) s -= .35; if (p.team && (p.team === 1) !== (th > 0)) s -= 9; if (s > bs) { bs = s; best = { x, th }; } }
        b.goal = best; b.next = this.t + 1.9;
      }
      go(b.goal.x, b.goal.th);
    }
    /* タワシ三兄弟：よくこするが、機嫌は読めない。いつもは「しっかり」。人が見つけた好みは、まねる。「あぶない」の合図で、体にしがみつく */
    thinkTawashi(p, dt) {
      const b = p.bot, I = p.in, go = (x, th) => { const a = p.p3, c = B.pos(x, th), w = [c[0] - a[0], c[2] - a[2]], l = Math.hypot(w[0], w[1]) || 1; I.x = w[0] / l; I.z = w[1] / l; return B.dist(p.x, p.th, x, th); };
      if (b.danger) { if (this.t > b.danger + 2.6 && !this.anyTell() && !this.k.re) b.danger = 0; else if (this.t >= b.danger) { I.hold = true; return; } }
      this.roam(p, b, dt, go); const zi = this.g.zone[cellOf(p.x, p.th)]; if (this.zones[zi].kind === KIND.NO) { I.x = -1; I.z = 0; return; } I[this.book[zi] || 'firm'] = true;
    }
    signalBot(p, kind) { p.sig = kind; p.sigT = 1.6; this.say('signal', { p: p.id, kind, bot: true }); }

    /* ================= 友だちと入る（番台の機械が夜を決め、ほかは写しを受けとる） ================= */
    follow(p, dt) { // 遠くの人を、届いた場所へなめらかに動かす
      const q = p.to; p.t += dt; if (p.sigT > 0) p.sigT -= dt; if (!this.o.client && !p.brush && p.brushT > 0 && (p.brushT -= dt) <= 0) { p.brush = true; this.say('brushBack', { p: p.id }); } /* 取られたブラシは、番台が時間でもどす */ if (!q) return; const m = MODES[q[0]], was = p.mode;
      if (m !== was) { p.mode = m; p.t = 0; if (m === 'air') { this.st.falls++; p.s.falls++; this.say('fling', { p: p.id }); p.act = 'none'; } else if (m === 'swim') this.say('splash', { p: p.id, at: [q[6], .6, q[8]] }); else if (m === 'back') { p.from = p.p3.slice(); this.say(this.nap ? 'gather' : 'back', { p: p.id }); } else if (m === 'tumble') this.say('tumble', { p: p.id }); else if (m === 'hold') { p.holdT = 0; this.say('grab', { p: p.id }); } if (was === 'back' || was === 'swim' || was === 'air') { p.x = q[2]; p.th = q[3]; } }
      const k = 1 - Math.exp(-dt * 11); p.dir = [Math.cos(q[4]), 0, Math.sin(q[4])]; p.sp = q[5];
      if (m === 'air' || m === 'swim' || m === 'carried') { for (let i = 0; i < 3; i++) p.p3[i] = lerp(p.p3[i], q[6 + i], k); p.act = 'none'; return; }
      p.x = lerp(p.x, q[2], k); p.th = lerp(p.th, q[3], k); this.place(p); if (m === 'hold') p.holdT += dt; p.act = m === 'run' ? ACTS[q[1]] : 'none'; if (p.act !== 'none') this.scrub(p, p.act, dt, p.sp * dt);
    }
    pose(p) { const r = v => Math.round(v * 100) / 100; return [MODES.indexOf(p.mode), ACTS.indexOf(p.act), r(p.x), Math.round(p.th * 1000) / 1000, r(Math.atan2(p.dir[2], p.dir[0])), r(p.sp), r(p.p3[0]), r(p.p3[1]), r(p.p3[2])]; }
    clientStep(dt) { const k = this.k, r = k.re; if (k.dream > 0) k.dream = Math.max(.01, k.dream - dt); for (const q of this.items) q.t += dt; if (r) { r.t += dt; if (r.ph === 'react') this.judge(r); } for (const o of this.oj) { o.t += dt; const a = 1 - Math.exp(-dt * 9); o.x = lerp(o.x, o.tx, a); o.th = lerp(o.th, o.tth, a); o.h = lerp(o.h, o.tht, a); if (o.kind === 'muzumuzu' && o.st === 'sweep') { o.hit = o.hit || {}; this.judgeSweep(o); } if (o.kind === 'mame' && o.st === 'run' && !(o.tick > 0) && !(o.joy > 0)) this.judgeMame(o); } if (k.itch) k.itch = Math.max(0, k.itch); }
    pack() {
      const k = this.k, r = v => Math.round((v || 0) * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
      return { t: r(this.t), c: COUNT.map(q => r(this.st[q])), k: [r(k.mood), r(k.purr), r(k.stiffen), r(k.giggle), r(k.itch), k.side], g: r(this.glow), re: k.re ? [RES.indexOf(k.re.id), k.re.ph === 'tell' ? 0 : 1, r(k.re.t)] : 0, dr: r(k.dream), it: this.o.items ? [this.items.map(q => [q.id, ITEM.indexOf(q.kind), q.st === 'fly' ? 0 : q.st === 'wait' ? 1 : 2, r(q.t), r(q.x), r3(q.th)]), r(this.fx.yuzu), this.fx.kiki ? [this.fx.kiki.z, r(this.fx.kiki.t)] : 0, this.players.map(p => Math.round(p.milk || 0))] : 0, ts: this.tsubo ? [r(this.tsubo.x), r3(this.tsubo.th), r(this.tsubo.got), this.tsubo.cap] : 0, left: this.left, z: this.zones.map(z => Math.round(z.left)), np: this.napPack ? this.napPack() : 0, b: this.zones.map((z, i) => this.book[i] === 'soft' ? 1 : this.book[i] === 'firm' ? 2 : 0).join(''), nb: this.players.map(p => p.brush ? 0 : 1).join(''), tw: this.players.filter(p => p.tawashi).map(p => this.pose(p)),
        oj: this.oj.map(o => { const a = [o.id, OJK.indexOf(o.kind), o.st, r(o.t), r(o.x), r3(o.th), r(o.h), r(o.dx), r(o.dz)]; if (o.kind === 'kamome') a.push(o.p); else if (o.kind === 'muzumuzu') a.push(o.found ? 1 : 0, r(o.prog), o.side, o.self ? 1 : 0); else if (o.kind === 'mame') a.push(r(o.wash), r(o.tick), r(o.joy), r(o.scare)); else if (o.kind === 'yubozu') a.push(r(o.prog), r(o.fan), o.self ? 1 : 0); else a.push(o.side, o.way ? r(o.way[0]) : 0, o.way ? r3(o.way[1]) : 0); return a; }) };
    }
    unpack(w) {
      const k = this.k; if (Math.abs(this.t - w.t) > .25) this.t = w.t; [k.mood, k.purr, k.stiffen, k.giggle, k.itch, k.side] = w.k; this.glow = Math.max(this.glow, w.g); k.dream = w.dr || 0; if (w.it) { const [L, y, ki, mk] = w.it, old = this.items; this.items = L.map(a => { let q = old.find(z => z.id === a[0]); const st = ['fly', 'wait', 'home'][a[2]]; if (!q) q = { id: a[0], kind: ITEM[a[1]], t: a[3], x: a[4], th: a[5], st }; if (q.st !== st) { q.st = st; q.t = a[3]; } return q; }); this.fx.yuzu = y; this.fx.kiki = ki ? { z: ki[0], x: B.ZONES[ki[0]].c[0], th: B.ZONES[ki[0]].c[1], t: ki[1] } : null; mk.forEach((v, i) => { const p = this.players[i]; if (p && Math.abs((p.milk || 0) - v) > .9) p.milk = v; }); } if (w.re) { const id = RES[w.re[0]], ph = w.re[1] ? 'react' : 'tell'; if (!k.re || k.re.id !== id) k.re = { id, ph, t: w.re[2], tell: BAL.tells[id][0], dur: BAL.tells[id][1], hit: {} }; else if (k.re.ph !== ph) { k.re.ph = ph; k.re.t = w.re[2]; } } else k.re = null;
      this.tsubo = w.ts ? { x: w.ts[0], th: w.ts[1], got: w.ts[2], cap: w.ts[3] || 2 } : null; this.left = 0; w.z.forEach((v, i) => { this.zones[i].left = v; this.left += v; });
      // 部位の整数を足すと、同じ瞬間でも清掃率が1ポイントずれる。合計のない旧版だけ部位の和を使う。
      if (Number.isFinite(w.left) && w.left >= 0 && w.left <= this.total) this.left = w.left;
      [...w.b].forEach((c, i) => { if (c !== '0') this.book[i] = c === '1' ? 'soft' : 'firm'; }); [...w.nb].forEach((c, i) => { if (this.players[i]) { this.players[i].brush = c === '0'; this.players[i].brushT = 0; } });
      if (w.np && this.napUnpack) this.napUnpack(w.np);
      if (w.tw) this.players.filter(p => p.tawashi).forEach((p, i) => { if (w.tw[i]) p.to = w.tw[i]; });
      const old = this.oj; this.oj = w.oj.map(a => { let o = old.find(q => q.id === a[0]); if (!o) o = { id: a[0], kind: OJK[a[1]], x: a[4], th: a[5], h: a[6], t: a[3], age: 0, st: a[2] }; if (o.st !== a[2]) { o.st = a[2]; o.t = a[3]; o.hit = {}; o.ok = {}; o.net = {}; o.done = 0; } else if (Math.abs(o.t - a[3]) > .3) o.t = a[3]; o.tx = a[4]; o.tth = a[5]; o.tht = a[6]; o.dx = a[7]; o.dz = a[8]; o.calm = ['bonk', 'away', 'pop', 'toBed', 'sleep', 'home', 'flee'].includes(o.st); o.busy = !o.calm && !(o.kind === 'muzumuzu' && o.st === 'hide'); if (o.kind === 'kamome') o.p = a[9]; else if (o.kind === 'muzumuzu') { o.found = !!a[9]; o.prog = a[10]; o.side = a[11]; o.self = !!a[12]; } else if (o.kind === 'mame') { o.wash = a[9]; o.tick = a[10]; o.joy = a[11]; o.scare = a[12]; } else if (o.kind === 'yubozu') { o.prog = a[9]; o.fan = a[10]; o.self = !!a[11]; } else { o.side = a[9]; o.way = a[10] || a[11] ? [a[10], a[11]] : null; } return o; });
      if (Array.isArray(w.c)) COUNT.forEach((q, i) => { if (Number.isFinite(w.c[i])) this.st[q] = w.c[i]; }); // 自分の画面で足した分に重ねないよう、いちばん最後に入れる
    }
    packDirt() { const W = NX / 2, H = NA / 2, b = new Uint8Array(W * H / 2); for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { const k = i * 2 * NA + j * 2, v = Math.round((this.dirt[k] + this.dirt[k + 1] + this.dirt[k + NA] + this.dirt[k + NA + 1]) / 4 * 15), q = i * H + j; b[q >> 1] |= q & 1 ? v << 4 : v; } let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); }
    unpackDirt(t) { const W = NX / 2, H = NA / 2, s = atob(t); for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { const q = i * H + j, c = s.charCodeAt(q >> 1), h = (q & 1 ? c >> 4 : c & 15) / 15, k = i * 2 * NA + j * 2, I = [k, k + 1, k + NA, k + NA + 1], l = (this.dirt[I[0]] + this.dirt[I[1]] + this.dirt[I[2]] + this.dirt[I[3]]) / 4; if (h < l - .035) { const m = h / l; for (const z of I) this.dirt[z] *= m; } else if (h > l + .2) for (const z of I) this.dirt[z] = Math.min(1, this.dirt[z] + (h - l)); } }

    /* ---- 1晩のまとめ ---- */
    report() {
      const s = this.st, r1 = v => Math.round(v * 10) / 10;
      return { sec: r1(this.t), clean: Math.round(this.clean() * 100), mood: Math.round(this.k.mood), onsen: this.onsen(), falls: s.falls, held: s.held, tells: s.tells, stolen: s.stolen, saved: s.saved + s.missed, regained: s.regained, itch: s.itchClear, sweeps: s.sweeps, mame: s.mame, akaname: s.akaname, yubozu: s.yubozu, items: s.items, night: this.o.night || 'usual', tumbles: s.tumbles, read: Math.round(100 * s.match / Math.max(.1, s.match + s.mis)), ojShare: Math.round(100 * this.ojTime / Math.max(1, this.t)), wash: this.washPay ? this.washPay() : 0, nap: this.napPay ? this.napPay() : null,
        who: this.players.map(p => ({ id: p.id, col: p.col, bot: !!p.bot, tawashi: p.tawashi, dirt: Math.round(p.s.dirt), sweet: r1(p.s.sweet), falls: p.s.falls, held: p.s.held, saved: p.s.saved, regained: p.s.regained, itch: p.s.itch, mame: p.s.mame, aka: p.s.aka, yu: p.s.yu || 0 })) };
    }
  }

  root.KCore = { Night, NIGHTS, BAL, KIND, NX, NA, N, GX0, GX1, GA, CX, CA, cellOf, geo, PINE, edgeAt, rng };
})(typeof globalThis !== 'undefined' ? globalThis : this);
