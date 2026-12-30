/* week.js — 「家賃の日まで」。3晩かせいで家賃を払い、棚から1つ選んで、次の週へ。家賃は毎週上がる。規則だけ（画面を知らない。node でも動く） */
(function (root) {
  'use strict';
  const C = root.KCore, NIGHTS = 3;
  /* 夜の倍率。むずかしい夜ほど、お代が高い */
  const MUL = { usual: 1, komori: 1.15, kayugari: 1.2, yuge: 1.25, kamome: 1.25, akaname: 1.3, teiden: 1.35, yume: 1.4 };
  /* 棚。家賃を払うたびに、3つの中から1つ。大入りなら2つ。組み合わせで強くなる
     数字を足すだけの物は置かない。持つと、する事か、ねらいが変わる物だけ。
     洗いを伸ばす物、鼻ちょうちんを伸ばす物、注文やおじゃまをお代に変える物。どれが得かは、持っている物と、選べる夜で変わる */
  const SHELF = {
    soap: ['すべる石けん', '泡の上では、すべって速く、広くこすれる。泡の道を作って進む'], yuzu: ['ゆずの木箱', '毎晩、はじめの40秒がゆず湯。機嫌が上がりやすい'], book: ['先代の帳面', '毎晩、イワオの体の3か所は、合う強さがはじめから分かる'], bell: ['呼び鈴', '「ここ」の合図をすると、仲間のタワシが10秒、全力で洗う。1晩に3回'],
    nose: ['ねむり草の枕', '1晩に1回だけ、鼻ちょうちんが割れずに、ぷすっとちぢむ'], tip: ['招き猫', '鼻ちょうちんで、だれかがつかまるたび、まだこすっている人のお代が、20%速くたまる'], rope: ['命づな', '割れて飛んでも、自分の分の半分はもらえる'], drum: ['一番太鼓', 'ほかの全員がつかまっている間、最後の1人のお代が、2倍の速さでたまる'],
    net: ['港の網', '背中がゆれた時、つかまっている人のすぐそばなら、落ちない'], bowl: ['お礼の鉢', 'おじゃまを止めるたび、お代 +¥110。カモメも、虫も、アカナメも'], note: ['注文帳', '注文の上乗せが、2倍'], lamp: ['夜回りの提灯', 'お代が ×1 より多い夜は、さらに +0.2（×1.2 なら ×1.4）'], dawn: ['一番風呂の札', '週の1晩めは、お代が1.4倍']
  };
  /* 客の注文。かなえると、上乗せ。n は、出してよい夜（無ければ、どの夜でも） */
  const ASK = {
    match: { ja: '好みの強さで、75%以上こする', pay: 900, now: n => [Math.round(100 * n.st.match / Math.max(.1, n.st.match + n.st.mis)), 75, '%'], ok: r => r.read >= 75 }, held: { ja: 'みんなの合計で、ゆれに4回耐える', pay: 800, now: n => [n.st.held, 4], ok: r => r.held >= 4 },
    shine: { ja: 'きれい95%以上', pay: 700, ok: r => r.clean >= 95 }, onsen: { ja: 'ほぼ全部洗い、機嫌も最高にして、朝刊の印を5つもらう', pay: 1100, ok: r => r.onsen >= 5 },
    brave: { ja: '鼻ちょうちんを8割より大きくして、割らない', pay: 1500, ok: r => !!r.nap && !r.nap.pop && r.nap.near >= 80 && r.nap.got > 0 }, all: { ja: '鼻ちょうちんで、だれも飛ばない', pay: 700, ok: r => !!r.nap && r.nap.fell === 0 && r.nap.got > 0 },
    gull: { ja: 'カモメを5回ふせぐ', pay: 900, now: n => [n.st.saved + n.st.missed + n.st.regained, 5], n: ['kamome'], ok: r => r.saved + r.regained >= 5 }, mame: { ja: 'マメを3回寝かせる', pay: 900, now: n => [n.st.mame, 3], n: ['komori'], ok: r => r.mame >= 3 }, itch: { ja: 'かゆい虫を7回はらう', pay: 900, now: n => [n.st.itchClear, 7], n: ['kayugari'], ok: r => r.itch >= 7 }, aka: { ja: 'アカナメを8回追い返す', pay: 900, now: n => [n.st.akaname, 8], n: ['akaname'], ok: r => r.akaname >= 8 }, yu: { ja: '湯ぼうずを6回消す', pay: 900, now: n => [n.st.yubozu, 6], n: ['yuge'], ok: r => r.yubozu >= 6 }
  };
  const rentOf = w => Math.round(11000 * Math.pow(1.3, w - 1) / 100) * 100, rnd = (wk, k) => C.rng(((wk.seed * 31 + wk.w * 977 + wk.d * 131 + k * 17) >>> 0) || 1), pick = (r, L) => L[(r() * L.length) | 0];
  const fresh = seed => ({ v: 1, seed: (seed == null ? Math.random() * 1e9 : seed) | 0, w: 1, d: 1, money: 0, rent: rentOf(1), all: 0, up: {}, now: { night: 'usual', mul: 1, ask: 'held' } });
  /* 近い9晩に出た「夜と注文」の組。10晩の中で、同じ組は2度出さない */
  const PAST = 9, pair = (night, ask) => night + '/' + ask;
  /* 次の夜の候補を2つ。ちがう種類、ちがう注文 */
  function offer(wk) {
    const r = rnd(wk, 1), past = [...(wk.log || []), pair(wk.now.night, wk.now.ask)], out = [], ks = Object.keys(MUL).filter(k => k !== wk.now.night && (k !== 'usual' || wk.w === 1)); while (out.length < 2) { const night = pick(r, ks); if (out.some(o => o.night === night)) continue; const own = Object.keys(ASK).filter(k => ASK[k].n && ASK[k].n.includes(night)), free = Object.keys(ASK).filter(k => !ASK[k].n), L = own.length && r() < .5 ? own : free, ask = pick(r, L); if (out.some(o => o.ask === ask) || past.includes(pair(night, ask))) continue; out.push({ night, mul: MUL[night], ask }); }
    return out.sort((a, b) => a.mul - b.mul);
  }
  const shelf = (wk, noTawashi) => { const r = rnd(wk, 2), L = Object.keys(SHELF).filter(k => !wk.up[k] && !(noTawashi && k === 'bell')) /* 6人の夜は、呼ぶタワシがいない */.map(k => [r(), k]).sort((a, b) => a[0] - b[0]); return L.slice(0, 3).map(a => a[1]); };
  /* その夜の決まり。週が進むほど、汚れは落ちにくく、おじゃまは多く、ねむったふりがうまくなる */
  const night = wk => ({ night: wk.now.night, nap: true, items: true, reactions: true, shuffle: true, up: Object.assign({}, wk.up), hard: wk.w - 1, work: 1.6 + .4 * (wk.w - 1), sec: 150, ojama: wk.w >= 3 ? 'many' : 'some' });
  const mulOf = (wk, o) => Math.round(100 * (o.mul + (wk.up.lamp && o.mul > 1 ? .2 : 0)) * (wk.up.dawn && wk.d === 1 ? 1.4 : 1)) / 100;
  /* 1晩のお代を数え、進める。返すのは { wash, nap, mul, ask, bonus, total, end: 'next' | 'paid' | 'shut', gift } */
  function settle(wk, r) {
    const nap = r.nap ? r.nap.got : 0, A = ASK[wk.now.ask], hit = !!A && !!A.ok(r), bonus = hit ? A.pay * (wk.up.note ? 2 : 1) : 0, thanks = wk.up.bowl ? 110 * ((r.itch || 0) + (r.mame || 0) + (r.akaname || 0) + (r.yubozu || 0) + (r.saved || 0) + (r.regained || 0)) : 0, mul = mulOf(wk, wk.now), total = Math.round((r.wash + nap + thanks) * mul / 10) * 10 + bonus, o = { wash: r.wash, nap, thanks, mul, ask: wk.now.ask, hit, bonus, total, w: wk.w, d: wk.d, rent: wk.rent, before: wk.money };
    wk.log = [...(wk.log || []), pair(wk.now.night, wk.now.ask)].slice(-PAST); wk.money += total; wk.all += total; o.money = wk.money; if (wk.d < NIGHTS) { wk.d++; o.end = 'next'; } else if (wk.money >= wk.rent) { o.end = 'paid'; o.gift = wk.money >= wk.rent * 1.5 ? 2 : 1; } else o.end = 'shut'; return o;
  }
  /* 記録を読む時に、形を確かめる。大事な数がこわれていたら null（1つ前の記録を使う） */
  function mend(w) {
    const ok = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b, has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k); if (!w || typeof w !== 'object' || w.v !== 1 || !ok(w.seed, -1e10, 1e10) || !ok(w.w, 1, 999) || !ok(w.d, 1, 3) || !ok(w.money, 0, 1e9) || !ok(w.rent, 1, 1e12)) return null;
    const up = {}, n = w.now && typeof w.now === 'object' ? w.now : {}; if (w.up && typeof w.up === 'object') for (const k in SHELF) if (w.up[k]) up[k] = 1; const night = has(MUL, n.night) ? n.night : 'usual';
    const o = { v: 1, seed: w.seed | 0, w: w.w | 0, d: w.d | 0, money: w.money, rent: w.rent, all: ok(w.all, 0, 1e12) ? w.all : w.money, up, now: { night, mul: MUL[night], ask: has(ASK, n.ask) ? n.ask : 'held' } }; if (['next', 'paid'].includes(w.pend)) o.pend = w.pend; if (ok(w.gift, 0, 2)) o.gift = w.gift | 0; if (Array.isArray(w.log)) o.log = w.log.filter(s => { const [a, b, c] = String(s).split('/'); return c === undefined && has(MUL, a) && has(ASK, b); }).slice(-PAST); return o;
  }
  const take = (wk, k) => { if (SHELF[k]) wk.up[k] = 1; };
  const nextWeek = wk => { wk.w++; wk.d = 1; wk.money = 0; wk.rent = rentOf(wk.w); };
  root.KWeek = { NIGHTS, MUL, SHELF, ASK, rentOf, fresh, offer, shelf, night, mulOf, settle, take, nextWeek, mend };
})(typeof globalThis !== 'undefined' ? globalThis : this);
