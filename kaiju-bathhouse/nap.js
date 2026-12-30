/* nap.js — 夜の終わりの「鼻ちょうちん」。規則だけ（絵も音も知らない。node でも動く）
   決まりは3つ。
   1 光るツボをこすると、イワオの鼻ちょうちんがふくらみ、こすった人のお代が、その中にたまる
   2 つかまると、自分の分をもらえる。もう1度こすれば、また増やせる
   3 割れた時、つかまっていない人は空へ飛び、中のお代は湯に落ちる
   割れる大きさは毎晩ちがう。ふるえが前ぶれ。大きさを決めるのは番台の機械だけ。飛ぶかどうかは、自分の機械で決める（core.js と同じ考え方） */
(function (root) {
  'use strict';
  const C = root.KCore, B = root.KBody, { clamp, lerp, sstep, D } = B, NP = C.Night.prototype;
  const NAP = {
    X: 10.0, TH: 0, R: 4.6,      // ツボの場所と広さ（首のうしろ。鼻ちょうちんが目の前に見える）
    DOZE: 1.7, WAIT: 9,          // うとうとする秒数と、だれも来ない時に待つ秒数
    K: .086, B0: .006, B1: .0012, // 全員でこすった時の、1秒のふくらみ。だれもこすらなくても、息で少しずつふくらむ
    LO: .52, HI: 1.5,            // 割れる大きさ。毎晩、この間のどこか
    GROW: .30, PAY: 80,          // こすり続けるほど、お代の増え方が速くなる
    HELP: .5, HAND: .2,          // 手伝いがふくらませる速さ。人が洗った分が0ならこの速さ、全体の2割で、いつもの速さ
    CALM: 1.5, POP: 3.4, END: 2.6 // 全員がもらい終わって、しぼむまで。割れたあと、しぼんだあとに見せる秒数
  };
  const STG = ['doze', 'blow', 'pop', 'calm'], away = p => p.mode === 'air' || p.mode === 'swim' || p.mode === 'back' || p.mode === 'carried';
  const TAW = [{ at: .74, sd: .13 }, { at: .20, sd: .08 }, { at: .90, sd: .10, copy: 1 }]; // いち：よくばり　に：こわがり　さん：まねっこ

  Object.assign(NP, {
    potOf(u) { return Math.round(NAP.PAY * 4 / Math.max(1, this.players.length) * (Math.pow(1 + NAP.GROW * u, 2) - 1) / 10) * 10; },
    /* 時間が来たら、夜は「うとうと」に変わる。おじゃまは帰り、大きな反応は止まる */
    napStart() {
      const k = this.k, r = this.rnd; this.phase = 'nap'; k.re = null; k.queue = []; k.itch = 0; k.anger = 0; if (k.dream) k.dream = 0; this.tsubo = null; this.fx.kiki = null; this.items = [];
      this.oj = this.oj.filter(o => o.kind === 'mame' && o.st === 'sleep'); for (const p of this.players) { p.brush = true; p.brushT = 0; if (p.mode === 'carried') { p.mode = 'run'; p.t = 0; p.x = clamp(p.x, -10, 8); p.th = clamp(p.th, -.6, .6); this.place(p); } }
      const mood = this.o.reactions ? k.mood : 60, T = lerp(NAP.LO, NAP.HI, r()) * lerp(.80, 1.18, mood / 100); // 機嫌がいいほど、深くねむって、大きくふくらむ
      // m：ふるえの出やすさ。.85 より下だと、「割れるかも」の札が出ないまま割れる夜ができる
      this.nap = { st: 'doze', t: 0, age: 0, s: 0, T, m: Math.max(.85, 1 + (r() - .5) * 2 * Math.min(.36, .24 + .025 * (this.o.hard || 0))), fear: 0, x: NAP.X, th: NAP.TH, u: this.players.map(() => 0), got: this.players.map(() => 0), lost: 0, fell: 0, quiet: 0, hot: 0, wait: null, near: 0, help: this.napHelp() };
      for (const p of this.players) if (p.bot) this.napPlan(p); this.say('napStart', {}); for (const p of this.players) this.napGather(p);
    },
    // 何もしなくても手伝いだけで家賃が払えてしまわないように。途中で番台をついだ人は、前の分を知らないので、いつもの速さ
    napHelp() { const sum = L => L.reduce((a, p) => a + p.s.dirt, 0), all = sum(this.players); return this.took || all <= 0 ? 1 : lerp(NAP.HELP, 1, clamp(sum(this.players.filter(p => !p.tawashi)) / all / NAP.HAND, 0, 1)); },
    /* 夜の終わりは、全員がツボのまわりへ、ひととびで集まる。さがし歩かせない。ここがいちばん笑える所なので、みんなの顔をそろえる */
    napGather(p) {
      const q = this.nap, i = this.players.indexOf(p); if (p.gone || p.remote || (!away(p) && B.dist(p.x, p.th, q.x, q.th) < NAP.R * .8)) return;
      p.from = p.p3.slice(); p.x = q.x + (p.bot ? -1.4 + (i % 3) * 1.5 : 1.6); p.th = (i % 2 ? -1 : 1) * (p.bot ? 9 + 5 * ((i / 2) | 0) : 8 + 9 * ((i / 2) | 0)) * D; p.mode = 'back'; p.t = 0; p.sp = 0; p.act = 'none'; p.slip = 0; p.holdT = 0; p.dir = [1, 0, 0]; this.place(p); this.say('gather', { p: p.id });
    },
    napSpot(p) { const q = this.nap; return !away(p) && B.dist(p.x, p.th, q.x, q.th) < NAP.R; },
    /* ツボの輪から、うっかり出ないようにする。ここで迷うのは、欲ばるか、つかまるかだけでいい */
    napFence(p) { const q = this.nap; if (p.gone || p.remote || p.mode !== 'run') return; const d = B.dist(p.x, p.th, q.x, q.th), R = NAP.R * .86; if (d <= R || d > NAP.R * 1.5) return; const k = R / d; p.x = q.x + (p.x - q.x) * k; p.th = q.th + (p.th - q.th) * k; this.place(p); },
    // 通信時だけ番台が次の場面を予告する。操作は止めず、境目でお代を二重に数えない。
    napPhase(st, result) {
      // 最初のひとこすりから、見た目が切り替わるのを待たずにお代を数える。
      if (st === 'blow') { this.nap.t = 0; this.nap.s = .1; }
      if (this.planNap) { this.planNap(st, result); return; }
      this.napApply(st, result);
    },
    napApply(st, result) {
      if (st === 'doze') return this.napStart();
      if (st === 'pop') return this.napPop();
      const q = this.nap;
      q.st = st;
      if (st === 'blow') this.say('napBlow', {});
      else { q.t = 0; this.say('napCalm', result); }
    },
    // 手元の人の移動は自分の画面で開始。お代はあくまで次の番台の写しを待つ。
    napShow(st) {
      const q = this.nap;
      if (!q && st === 'doze') {
        const empty = () => this.players.map(() => 0);
        this.napUnpack([0, 0, 0, 0, empty(), empty(), 0, 0, 0, -1, 0, 0]);
      } else if (q && (q.st === 'doze' || q.st === 'blow') && st !== 'doze' && q.st !== st) {
        const a = this.napPack();
        a[0] = STG.indexOf(st); a[1] = 0;
        if (st === 'blow') a[2] = .1;
        this.napUnpack(a);
      }
    },
    napStep(dt) {
      // 割れるのを待つ0.4秒も、つかまった人は受け取れる。ちょんと押して離した分を、湯に落とさない。
      if (this.waitNap === 'pop') this.players.forEach((p, i) => this.napGrip(p, i));
      if (this.waitNap && this.waitNap !== 'blow') return;
      const rising = this.waitNap === 'blow';
      const q = this.nap, k = this.k; q.t += dt; q.age += dt; k.purr = Math.max(0, k.purr - dt * 1.4); k.stiffen = Math.max(0, k.stiffen - dt * .8); k.giggle = Math.max(0, k.giggle - dt * .9);
      if (q.st === 'pop') { // 遠くの人が、本当に飛んだかを待ってから、落とした分を数える
        if (q.wait) for (const p of this.players) if (q.wait[p.id] && (p.mode === 'hold' || away(p) || q.t > 1)) { if (away(p)) { const keep = this.o.up.rope ? Math.round(q.wait[p.id] / 20) * 10 : 0; q.fell++; q.got[this.players.indexOf(p)] += keep; q.lost += q.wait[p.id] - keep; } else { q.got[this.players.indexOf(p)] += q.wait[p.id]; } q.wait[p.id] = 0; }
        if (q.t > NAP.POP) this.napEnd(); return;
      }
      if (q.st === 'calm') { if (q.t > NAP.END) this.napEnd(); return; }
      let sum = 0, stake = 0; const tip = this.o.up.tip ? 1 + .2 * this.players.filter(p => !p.gone && p.mode === 'hold').length : 1, n = this.players.filter(p => !p.gone).length || 1; for (const p of this.players) this.napFence(p);
      this.players.forEach((p, i) => {
        const on = !p.gone && p.mode === 'run' && p.act !== 'none' && this.napSpot(p), r = on ? clamp(p.sp / 2.4, .35, 1) : 0;
        if (!rising && q.st === 'doze') { if (on && q.t > NAP.DOZE) q.go = 1; return; }
        q.u[i] += r * dt * (this.o.up.drum && q.solo === p.id ? 2 : 1) * tip * (p.tawashi ? q.help ?? 1 : 1); sum += r; this.napGrip(p, i); stake += q.u[i];
      });
      if (!rising && q.st === 'doze') {
        if (q.go) this.napPhase('blow');
        else if (q.t > NAP.WAIT) this.napPhase('calm', { all: 0 });
        return;
      }
      const live = this.players.filter(p => !p.gone), held = live.filter(p => p.mode === 'hold').length;
      const z = live.find(p => p.mode !== 'hold' && !away(p)), i = this.players.indexOf(z);
      const id = live.length > 1 && held === live.length - 1 && z && q.u[i] > .5 ? z.id : -1;
      if (id !== q.solo) { q.solo = id; if (id >= 0) this.say('napSolo', { p: id }); }
      // 太鼓の倍付けは、これまで通り実際につかまっている人数で決める。
      // 札では受け取って指を離した人も見守り役。再びこすり始めたら数に戻す。
      const pending = live.filter(p => {
        const j = this.players.indexOf(p);
        return p.mode !== 'hold' && (!q.got[j] || q.u[j] > 0);
      });
      const last = live.length > 1 && pending.length === 1 && pending[0], j = this.players.indexOf(last);
      if (last && !away(last) && q.u[j] > .5) {
        const a = q.last;
        if (!a || a.i !== j || a.col !== last.col || a.before !== q.got[j]) {
          q.last = { i: j, col: last.col, before: q.got[j] };
        }
        q.last.v = this.potOf(q.u[j]);
      } else if (q.last) {
        const a = q.last, p = this.players[a.i], paid = q.got[a.i] > a.before;
        // つかまり始めから入金までは札を残す。前にもらった分は今回の金額に含めない。
        if (!p || p.gone || p.col !== a.col || live.length < 2 || pending.some(other => other !== p || paid)) q.last = null;
      }
      q.s += dt * (NAP.B0 + NAP.B1 * q.t + NAP.K * sum / n); q.hot = sum; const w = q.s / q.T; q.near = w; q.fear = Math.pow(clamp((w * q.m - .42) / .55, 0, 1.1), 1.4);
      if (w >= 1) { if (this.o.up.nose && !q.saved) { q.saved = 1; q.s = q.T * .72; this.say('napSave', {}); for (const p of this.players) if (p.bot && p.nap && this.rnd() < .7) p.nap.cut = 1; } else { this.napPhase('pop'); return; } } // 棚：ねむり草の枕。1晩に1回だけ、割れずにちぢむ
      q.quiet = stake < .01 && sum === 0 ? q.quiet + dt : 0; if (q.quiet > NAP.CALM) this.napPhase('calm', { all: 1, w: Math.round(w * 100) });
    },
    napGrip(p, i) { if (p.mode === 'hold' && (p.remote || p.holdT >= C.BAL.move.holdSec) && this.nap.u[i] > .3) this.napBank(p, i); },
    napBank(p, i) { const q = this.nap, v = this.potOf(q.u[i]); q.u[i] = 0; if (v < 10) return; q.got[i] += v; q.best = Math.max(q.best || 0, q.near); this.say('napBank', { p: p.id, v, w: Math.round(q.near * 100) }); },
    napPop() {
      const q = this.nap, fly = []; q.st = 'pop'; q.t = 0; q.wait = {};
      this.players.forEach((p, i) => { if (p.gone) return; const v = this.potOf(q.u[i]); if (p.remote) { q.wait[p.id] = v; q.u[i] = 0; return; } if (p.mode === 'hold' || away(p)) { if (v) q.got[i] += v; } else { const keep = this.o.up.rope ? Math.round(v / 20) * 10 : 0; q.got[i] += keep; q.lost += v - keep; q.fell++; fly.push(p); } q.u[i] = 0; }); fly.forEach((p, k) => this.napFling(p, k, fly.length));
      this.k.stiffen = 1; this.k.giggle = 1; this.say('napPop', { s: Math.round(q.s * 100) / 100, n: fly.length });
    },
    napFling(p, k, n) { const r = this.rnd, u = n > 1 ? k / (n - 1) : r(); this.fling(p, [lerp(.5, 8.5, u) + (r() - .5) * 2, 17.5 + r() * 4, 5.4 + r() * 3.4], 'nap'); }, // 頭をこえて、顔の前の湯へ。みんなの画面のまん中を、扇の形に飛ぶ
    napEnd() { if (this.over) return; const q = this.nap; if (q.wait) for (const p of this.players) if (q.wait[p.id]) { q.lost += q.wait[p.id]; q.wait[p.id] = 0; } this.over = true; this.say('end', { onsen: this.onsen() }); },

    /* ---- 手伝いの仲間 ---- */
    napPlan(p) {
      const g = () => { let s = 0; for (let i = 0; i < 6; i++) s += this.rnd(); return (s - 3) / .71; }, i = this.players.indexOf(p), k = p.tawashi ? TAW[+p.col.slice(-1) || 0] : null, at = this.o.napAt;
      p.nap = { at: k ? clamp(k.at + g() * k.sd, .04, 1.2) : at == null ? clamp(.45 + g() * .2, .05, 1.1) : at, copy: k && k.copy, lag: p.tawashi ? .28 : .3, see: [], ph: this.rnd() * 6, seat: [(i % 2 ? -1 : 1) * (9 + 5 * ((i / 2) | 0)) * D, -1.4 + (i % 3) * 1.5], rest: 0, cut: 0 };
    },
    napThink(p, dt) {
      if (!p.nap) this.napPlan(p); const q = this.nap, b = p.bot, a = p.nap, I = p.in; I.soft = I.firm = I.hold = I.glow = false; I.x = I.z = 0; if (p.mode !== 'run' && p.mode !== 'hold') return;
      const go = (x, th) => { const m = p.p3, c = B.pos(x, th), w = [c[0] - m[0], c[2] - m[2]], l = Math.hypot(w[0], w[1]) || 1; I.x = w[0] / l; I.z = w[1] / l; return B.dist(p.x, p.th, x, th); };
      if (q.st === 'pop' || q.st === 'calm') return; a.see.push(q.fear); const fear = a.see.length > a.lag / dt ? a.see.shift() : 0;
      if (p.tawashi && b.danger && this.t >= b.danger) { a.cut = 1; b.danger = 0; } // 「あぶない」と言われたら、すぐつかまる
      if (a.copy) { const L = this.players.filter(z => z !== p && !z.tawashi && !z.gone), h = L.filter(z => z.mode === 'hold').length; a.co = h * 2 >= L.length && h ? (a.co || 0) + dt : 0; if (a.co > .35) a.cut = 1; }
      if (a.cut || fear >= a.at) { I.hold = true; if (!a.told && !p.tawashi && this.rnd() < .5) this.signal(p, 'danger'); else if (!a.told && p.tawashi && !a.copy && q.st === 'blow') this.signalBot(p, 'danger'); a.told = 1; a.cut = 1; return; }
      a.ph += dt * 5.2; const osc = Math.sin(a.ph) * 1.25, l = go(q.x + a.seat[1] + osc, q.th + a.seat[0]); I[b.firm && !p.tawashi ? 'firm' : 'soft'] = l < NAP.R; if (l < .5) { I.x *= .4; I.z *= .4; }
    },

    // kept が null の間はまだ鼻ちょうちんの中。0 は全額が湯に落ちた結果。
    napWatch() {
      const q = this.nap, a = q && q.last, p = a && this.players[a.i];
      if (!p || p.gone || p.col !== a.col || (q.wait && q.wait[p.id])) return null;
      if (q.st === 'pop' && q.u[a.i] > 0) return null;
      const kept = q.got[a.i] - a.before;
      if (!(kept >= 0 && kept <= a.v)) return null;
      return { p, v: a.v, kept: q.st === 'pop' || kept > 0 ? kept : null };
    },

    /* ---- 通信：番台の写しを受けとる側 ---- */
    napPack() {
      const q = this.nap, r = v => Math.round(v * 100) / 100;
      if (!q) return 0;
      // こすった時間を小数2桁に丸めると10円ずれる。元の9項目の順番は変えない。
      const a = q.last, wait = q.wait && this.players.map(p => q.wait[p.id] || 0);
      return [STG.indexOf(q.st), r(q.t), r(q.s), r(q.fear), q.u.slice(), q.got.slice(), q.lost, q.fell, r(q.near),
        q.solo ?? -1, a ? [a.i, a.col, a.v, a.before] : 0, wait || 0];
    },
    napUnpack(a) {
      if (!a) return; if (!this.nap) { this.phase = 'nap'; this.k.re = null; this.tsubo = null; this.items = []; this.nap = { st: 'doze', t: 0, age: 0, s: 0, fear: 0, x: NAP.X, th: NAP.TH, u: [], got: [], lost: 0, fell: 0, near: 0 }; for (const p of this.players) { p.brush = true; if (a[0] === 0 && a[1] < 1.2) this.napGather(p); } }
      const q = this.nap, st = STG[a[0]] || 'doze', was = q.st; q.st = st; if (st !== was || Math.abs(q.t - a[1]) > .4) q.t = a[1]; q.to = a[2]; if (Math.abs(q.s - a[2]) > .3) q.s = a[2]; q.fearTo = a[3]; q.u = a[4]; q.got = a[5]; q.lost = a[6]; q.fell = a[7]; q.near = a[8];
      q.legacy = a.length < 10;
      q.solo = Number.isInteger(a[9]) && this.players[a[9]] ? a[9] : -1;
      const last = a[10], money = v => Number.isSafeInteger(v) && v >= 0 && v % 10 === 0;
      q.last = Array.isArray(last) && Number.isInteger(last[0]) && this.players[last[0]] && money(last[2]) && money(last[3])
        ? { i: last[0], col: last[1], v: last[2], before: last[3] } : null;
      // 遠くの人が飛んだかどうかを待つ間に番台が交代しても、預かった分を失わない。
      q.wait = null;
      if (st === 'pop' && Array.isArray(a[11])) {
        q.wait = {};
        this.players.forEach((p, i) => { if (money(a[11][i])) q.wait[p.id] = a[11][i]; });
      }
      if (st === 'pop' && was !== 'pop') { this.k.stiffen = 1; this.k.giggle = 1; this.players.forEach((p, i) => { if (!p.remote && p.mode !== 'hold' && !away(p)) this.napFling(p, i, this.players.length); }); }
    },
    /* 番台が代わった時：割れる大きさは、いまの怖さから逆に数えなおす */
    napTake() {
      const q = this.nap; q.u = q.u.slice(); q.got = q.got.slice();
      while (q.u.length < this.players.length) { q.u.push(0); q.got.push(0); }
      q.T = q.near > .08 ? q.s / q.near : lerp(NAP.LO, NAP.HI, this.rnd());
      q.m = 1; q.quiet = q.hot = 0; q.go = 0; q.to = q.fearTo = null;
      q.wait = q.st === 'pop' ? q.wait || {} : null;
      // 破裂の時刻だけ受け取って番台が抜けたら、残った分を預かり、飛んだかを確かめる。
      this.players.forEach((p, i) => {
        if (q.wait && q.u[i] > 0 && !p.gone) {
          q.wait[p.id] = this.potOf(q.u[i]); q.u[i] = 0;
        }
        if (p.bot) this.napPlan(p);
      });
    },
    napClient(dt) { const q = this.nap; if (!q) return; q.t += dt; q.age += dt; if (q.st === 'doze' || q.st === 'blow') for (const p of this.players) this.napFence(p); const k = 1 - Math.exp(-dt * 10); if (q.to != null) q.s = lerp(q.s, q.to, k); if (q.fearTo != null) q.fear = lerp(q.fear, q.fearTo, k); },
    /* お代：洗った分と、鼻ちょうちんの分 */
    washPay() { return Math.round((400 + 3800 * Math.pow(this.score(), 1.6)) / 10) * 10; },
    napPay() { const q = this.nap; return q ? { got: q.got.reduce((a, v) => a + v, 0), lost: q.lost, fell: q.fell, pop: q.st === 'pop' ? 1 : 0, near: Math.round((q.near || 0) * 100), by: q.got.slice() } : null; }
  });
  root.KNap = { NAP, STG, TAW };
})(typeof globalThis !== 'undefined' ? globalThis : this);
