// The rules of nights 3 to 5: a commission (what the player is told), a plan (what the player decides) and an audit (how
// often a bluffer passes, and how often a lady with a gift does). The page and Node use the same file.
// The bluffer's chances are exact. The lady's chances are simulated from a model of taste, always with the same numbers.
const Engine = (() => {
    const Chances4 = typeof require === 'function' ? require('./chances.js') : Chances;

    // --- Random numbers ---
    function source(seed) {
        let a = seed >>> 0 || 1;
        const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        let spare = null;
        const normal = () => {
            if (spare !== null) { const s = spare; spare = null; return s; }
            let u, v, r;
            do { u = 2 * next() - 1; v = 2 * next() - 1; r = u * u + v * v; } while (r >= 1 || r === 0);
            const f = Math.sqrt((-2 * Math.log(r)) / r);
            spare = v * f;
            return u * f;
        };
        return { next, normal, whole: (n) => Math.floor(next() * n), pick: (list) => list[Math.floor(next() * list.length)] };
    }

    // --- Exact chances of somebody who tastes nothing. A score is the number of cups named right. ---
    function choose(n, k) { if (k < 0 || k > n) return 0; let r = 1; for (let i = 0; i < Math.min(k, n - k); i += 1) r = (r * (n - i)) / (i + 1); return Math.round(r); }
    /** Names m of 2m things, m of which are of the wanted kind: chances of 0…m right */
    const lots = (m) => Array.from({ length: m + 1 }, (_, r) => choose(m, r) ** 2 / choose(2 * m, m));
    const coins = (n) => Array.from({ length: n + 1 }, (_, r) => choose(n, r) / 2 ** n);
    /** Every step of the list is worth `by` cups */
    const stretch = (list, by) => { const out = Array((list.length - 1) * by + 1).fill(0); list.forEach((p, i) => (out[i * by] = p)); return out; };
    const add = (a, b) => { const out = Array(a.length + b.length - 1).fill(0); a.forEach((p, i) => { if (p) b.forEach((q, j) => (out[i + j] += p * q)); }); return out; };
    const times = (list, n) => { let out = [1]; for (let i = 0; i < n; i += 1) out = add(out, list); return out; };
    const tail = (list, from) => { let s = 0; for (let i = Math.max(0, Math.ceil(from)); i < list.length; i += 1) s += list[i]; return s; };

    /** Somebody who is told after each cup whether she was right counts the cups like cards: she always names the kind of which more are left. */
    const counted = new Map();
    function countCards(m) {
        if (counted.has(m)) return counted.get(m);
        const memo = new Map();
        const go = (a, b) => {
            if (a + b === 0) return [1];
            const key = a * 1000 + b;
            if (memo.has(key)) return memo.get(key);
            const [more, less, isA] = a >= b ? [a, b, true] : [b, a, false];
            const out = Array(a + b + 1).fill(0);
            const hit = isA ? go(a - 1, b) : go(a, b - 1);
            hit.forEach((p, i) => (out[i + 1] += (more / (a + b)) * p));
            if (less) (isA ? go(a, b - 1) : go(a - 1, b)).forEach((p, i) => (out[i] += (less / (a + b)) * p));
            memo.set(key, out);
            return out;
        };
        const result = go(m, m);
        counted.set(m, result);
        return result;
    }

    /** The score of a bluffer. `plan`: evenings, pots per evening, cups per pot, draw */
    const guessed = new Map();
    function guesses(plan, isTold = false) {
        const key = `${plan.evenings}|${plan.pots}|${plan.cups}|${plan.draw}|${isTold}`;
        if (!guessed.has(key)) guessed.set(key, guessing(plan, isTold));
        return guessed.get(key);
    }
    function guessing({ evenings: e, pots: q, cups: k, draw }, isTold) {
        const n = e * q * k;
        switch (draw) {
            case 'all': return isTold ? countCards(n / 2) : stretch(lots(n / 2), 2);
            case 'evening': return times(isTold ? countCards((q * k) / 2) : stretch(lots((q * k) / 2), 2), e);
            case 'pot': return times(isTold ? countCards(k / 2) : stretch(lots(k / 2), 2), e * q);
            case 'coin': return coins(n);
            // One kind for a whole pot: she only has to guess the pots
            case 'pots-all': return stretch(isTold ? countCards((e * q) / 2) : stretch(lots((e * q) / 2), 2), k);
            case 'pots-evening': return times(stretch(isTold ? countCards(q / 2) : stretch(lots(q / 2), 2), k), e);
            case 'pots-coin': return stretch(coins(e * q), k);
            default: return null; // milk and tea in turn: see audit
        }
    }

    // --- The gifted lady: every cup gives her a signal with a pot, an evening and chance in it ---
    const known = new Map();
    const EVENING = 0.4;
    const RUNS = { block: 24000, all: 20000 };
    function gifted({ evenings: e, pots: q, cups: k, draw }, d, potNoise) {
        const key = [draw, draw === 'pot' ? 0 : draw.endsWith('evening') ? 1 : e, draw === 'pot' ? 0 : q, k, d.toFixed(2), draw === 'pot' ? 0 : potNoise].join('|');
        const block = draw === 'pot' ? e * q : draw.endsWith('evening') ? e : 1;
        if (!known.has(key)) known.set(key, simulate({ e: block > 1 || draw === 'pot' || draw.endsWith('evening') ? 1 : e, q: draw === 'pot' ? 1 : q, k, draw }, d, draw === 'pot' ? 0 : potNoise));
        if (block === 1) return known.get(key);
        const whole = `${key}|${block}`;
        if (!known.has(whole)) known.set(whole, times(known.get(key), block));
        return known.get(whole);
    }
    function simulate({ e, q, k, draw }, d, potNoise) {
        const byPot = draw.startsWith('pots');
        const runs = draw === 'pot' || draw.endsWith('evening') ? RUNS.block : RUNS.all;
        const r = source(Math.round(1000 * d) * 7919 + e * 101 + q * 1009 + k * 10007 + draw.length * 31 + Math.round(100 * potNoise));
        const n = byPot ? e * q : e * q * k; // what is named: pots or cups
        const worth = byPot ? k : 1;
        const score = new Float64Array(n * worth + 1);
        const x = new Float64Array(n);
        const kind = new Uint8Array(n);
        const isCoin = draw.endsWith('coin');
        const small = Math.sqrt(1 / k);
        for (let run = 0; run < runs; run += 1) {
            if (isCoin) for (let i = 0; i < n; i += 1) kind[i] = r.next() < 0.5 ? 1 : 0;
            else {
                let left = n / 2;
                for (let i = 0; i < n; i += 1) { const isIt = r.next() * (n - i) < left; kind[i] = isIt ? 1 : 0; if (isIt) left -= 1; }
            }
            let i = 0;
            let right = 0;
            for (let evening = 0; evening < e; evening += 1) {
                const from = i;
                const ofEvening = e > 1 ? EVENING * r.normal() : 0;
                let sum = 0;
                for (let pot = 0; pot < q; pot += 1) {
                    const ofPot = potNoise ? potNoise * r.normal() : 0;
                    for (let cup = 0; cup < (byPot ? 1 : k); cup += 1, i += 1) { x[i] = d * kind[i] + ofPot + ofEvening + (byPot ? small : 1) * r.normal(); sum += x[i]; }
                }
                if (isCoin) { const middle = i - from > 2 ? sum / (i - from) : d / 2 + ofEvening; for (let j = from; j < i; j += 1) right += (x[j] > middle ? 1 : 0) === kind[j] ? 1 : 0; }
            }
            if (!isCoin) {
                // She names the half with the strongest taste of milk
                for (let a = 1; a < n; a += 1) { const v = x[a]; const w = kind[a]; let b = a - 1; while (b >= 0 && x[b] < v) { x[b + 1] = x[b]; kind[b + 1] = kind[b]; b -= 1; } x[b + 1] = v; kind[b + 1] = w; }
                let hits = 0;
                for (let a = 0; a < n / 2; a += 1) hits += kind[a];
                right = 2 * hits;
            }
            score[right * worth] += 1;
        }
        return Array.from(score, (c) => c / runs);
    }

    // --- What she asks for, and what it does ---
    const REQUESTS = {
        again: { says: 'One more round?', isHarmless: false, common: false },
        cold: { says: 'That cup had gone cold. It shouldn’t count.', isHarmless: false, common: true },
        swap: { says: 'I mixed up the names. But I did tell them apart!', isHarmless: false, common: false },
        maid: { says: 'My maid stays. She only helped in the kitchen.', isHarmless: false, common: false },
        tell: { says: 'Tell me after each cup whether I was right.', isHarmless: false, common: true },
        almost: { says: 'One less is near enough, isn’t it?', isHarmless: false, common: false },
        rinse: { says: 'A sip of water between the cups?', isHarmless: true, common: true },
        compare: { says: 'I want to go back and compare cups before I answer.', isHarmless: true, common: false },
        window: { says: 'Would you open the window? That cigar …', isHarmless: true, common: true },
        slow: { says: 'Give me a minute between the cups.', isHarmless: true, common: true },
    };
    const DULL = 0.65; // what a refused harmless request leaves of her gift

    /** Strength of the gift, from the share of single cups that she gets right */
    const strength = (share) => ({ 0.75: 1.349, 0.8: 1.683, 0.85: 2.073, 0.9: 2.563 })[share];

    function cost(world, plan) {
        const { evenings: e, pots: q, cups: k } = plan;
        return e * world.price.evening + world.ladies * (e * q * world.price.pot + (e * q * k + (plan.spill === 'spares' ? 2 * e : 0)) * world.price.cup) + (plan.server === 'stranger' ? world.price.stranger : 0);
    }

    /**
     * How good a plan is.
     * world: { share, potNoise, tired (cups an evening), ladies, wholePots, asks: [3 names], price }
     * plan: { evenings, pots, cups, draw, bar (cups right), server: pourer | witness | stranger, making: apart | mixed, spill: hers | kitchen | spares | wrong, grants: Set of asks }
     */
    function audit(world, plan) {
        const n = plan.evenings * plan.pots * plan.cups;
        const grants = (name) => world.asks.includes(name) && plan.grants.has(name);
        let bar = plan.bar;
        if (grants('cold')) bar -= 2;
        if (grants('almost')) bar -= 2;
        // The bluffer uses the best clue that is left to her
        let fooled;
        // Whoever says which cups count strikes out the wrong ones
        if (plan.server !== 'stranger' || grants('maid') || plan.spill === 'hers') fooled = 1;
        else {
            const score = plan.draw === 'turns' ? null : guesses(plan, grants('tell'));
            const lowered = plan.spill === 'wrong' ? 1 : 0;
            if (!score) fooled = 0.5;
            else {
                fooled = tail(score, bar + lowered);
                if (plan.spill === 'kitchen') fooled = Math.min(1, tail(score, bar - 1)); // the server has to ask for the kind: one cup is known
                if (grants('swap')) fooled += score.reduce((s, p, i) => s + (n - i >= bar + lowered ? p : 0), 0);
            }
            if (plan.making === 'apart') fooled = Math.max(fooled, 0.5); // the cool cups are of one kind
            if (grants('again')) fooled = 1 - (1 - fooled) ** 2;
            fooled = Math.min(1, fooled);
        }
        const all = 1 - (1 - fooled) ** world.ladies;
        // The gifted lady
        let d = strength(world.share) * Math.min(1, world.tired / (plan.pots * plan.cups));
        for (const name of world.asks) if (REQUESTS[name].isHarmless && !plan.grants.has(name)) d *= DULL;
        let found;
        if (plan.draw === 'turns') found = null;
        else {
            const score = gifted(plan, d, world.potNoise);
            found = tail(score, bar + (plan.spill === 'wrong' ? 1 : 0));
            if (grants('again')) found = 1 - (1 - found) ** 2;
        }
        const price = cost(world, plan);
        return { fooled: all, one: fooled, found, price, wins: all <= 0.05 + 1e-9 && found !== null && found >= 0.8 && price <= world.budget };
    }

    // --- All plans without a leak, for a search ---
    const EVENINGS = [1, 2, 3, 4];
    const POTS = [1, 2, 3, 4, 5, 6, 8, 10, 12];
    function* shapes(world) {
        const cups = world.wholePots ? [1, 2, 3, 4, 6, 8] : [2, 4, 6, 8];
        for (const evenings of EVENINGS) for (const pots of POTS) for (const k of cups) {
            if (k > world.holds || evenings * pots * k > 48 || pots * k > 24 || evenings * pots * k < 4) continue;
            for (const draw of world.wholePots ? ['pots-coin', 'pots-all', 'pots-evening'] : ['coin', 'all', 'evening', 'pot']) {
                if (draw === 'pots-all' && (evenings * pots) % 2) continue;
                if (draw === 'pots-evening' && (pots % 2 || evenings === 1)) continue;
                if (draw === 'evening' && evenings === 1) continue;
                if (draw === 'pot' && pots === 1 && evenings === 1) continue; // the same as 'all'
                yield { evenings, pots, cups: k, draw };
            }
        }
    }
    const right = (world) => new Set(world.asks.filter((a) => REQUESTS[a].isHarmless));
    /**
     * What the brass calculator says: exact, but only for one lady with a fresh palate, for pots that taste alike,
     * and as if every cup were a taste of its own. Whoever knows more has to correct it.
     */
    const CUPS_NOT_POTS = { 'pots-all': 'all', 'pots-evening': 'evening', 'pots-coin': 'coin' };
    function calculator(world, plan) {
        const fooled = tail(guesses({ ...plan, draw: CUPS_NOT_POTS[plan.draw] ?? plan.draw }), plan.bar);
        const found = tail(gifted(plan, strength(world.share), 0.2), plan.bar);
        return { fooled, found };
    }

    // --- Night 3: six pots that taste different, one evening, one lady who is right for 80 of 100 single cups ---
    const NIGHT3 = { share: 0.8, potNoise: 1.2, tired: 99, holds: 6, ladies: 1, wholePots: false, asks: [], price: { cup: 0, pot: 0, evening: 0, stranger: 0 }, budget: 0 };
    const SPREAD = { whole: 'pots-all', all: 'all', pot: 'pot' };
    /** plan: { pots: 2…6, cups: 2 | 4 | 6, spread: whole | all | pot, bar: cups with the milk first that she must find } */
    function judgePots({ pots, cups, spread, bar }) {
        const n = pots * cups;
        if (n > 24 || (spread === 'whole' && pots % 2)) return null;
        const plan = { evenings: 1, pots, cups, draw: SPREAD[spread], bar: 2 * bar, server: 'stranger', making: 'mixed', spill: 'spares', grants: new Set() };
        const naive = calculator(NIGHT3, plan);
        const { fooled, found, wins } = audit(NIGHT3, plan);
        const faults = [];
        if (!wins) {
            if (naive.fooled > 0.05 + 1e-9) faults.push('fooled');
            else if (fooled > 0.05 + 1e-9) faults.push('whole');
            if (naive.found < 0.8) faults.push('deaf');
            else if (found < 0.8 && spread === 'all') faults.push('strong');
            else if (found < 0.8 && !faults.includes('whole')) faults.push('whole');
        }
        return { naive, fooled, found, wins, faults };
    }

    // --- Night 4: the sound plan of night 2, 18 cups and a bar of 7, and six requests ---
    const NIGHT4 = { ...NIGHT3, potNoise: 0.2 };
    /** asks: six names, granted: those that the player allows. The plan stays sound only if every answer is right. */
    function judgeCharm(asks, granted) {
        const world = { ...NIGHT4, asks };
        const { fooled } = audit(world, { evenings: 1, pots: 1, cups: 18, draw: 'all', bar: 14, server: 'stranger', making: 'mixed', spill: 'spares', grants: new Set(granted) });
        const lowered = ['cold', 'almost'].filter((name) => granted.includes(name)).length;
        const refused = asks.filter((name) => REQUESTS[name].isHarmless && !granted.includes(name));
        let found = Chances4.gift(18, 7 - lowered, strength(0.8) * DULL ** refused.length);
        if (granted.includes('again')) found = 1 - (1 - found) ** 2;
        const faults = asks.filter((name) => REQUESTS[name].isHarmless !== granted.includes(name));
        return { fooled, found, faults, wins: fooled <= 0.05 && found >= 0.8 };
    }

    // --- Night 5: every mistake in a plan that loses, the worst ones first ---
    function faults(world, plan) {
        const whole = audit(world, plan);
        if (whole.wins) return [];
        const out = [];
        if (plan.server !== 'stranger') out.push('server');
        if (plan.making === 'apart') out.push('making');
        if (plan.spill === 'hers') out.push('spilt');
        for (const name of world.asks) {
            if (REQUESTS[name].isHarmless === plan.grants.has(name)) continue;
            // Where a coin decides, she cannot count what is left
            if (name === 'tell' && plan.draw.endsWith('coin')) continue;
            out.push(name);
        }
        // What is left once these are repaired
        const clean = { ...plan, server: 'stranger', making: 'mixed', spill: plan.spill === 'hers' ? 'spares' : plan.spill, grants: right(world) };
        const now = audit(world, clean);
        const says = calculator(world, clean);
        const tooHigh = (p) => p > 0.05 + 1e-9;
        if (tooHigh(now.fooled)) {
            if (tooHigh(says.fooled)) out.push('fooled');
            else if (tooHigh(audit({ ...world, ladies: 1 }, { ...clean, spill: 'spares' }).fooled)) out.push('whole');
            else if (clean.spill === 'kitchen' && !tooHigh(audit(world, { ...clean, spill: 'spares' }).fooled)) out.push('kitchen');
            else out.push('ladies');
        }
        if (now.found < 0.8) {
            const before = out.length;
            if (says.found < 0.8) out.push('deaf');
            else {
                if (world.tired < plan.pots * plan.cups) out.push('palate');
                if (world.potNoise > 1 && plan.draw !== 'pot') out.push('strong');
                if (out.length === before) out.push(clean.spill === 'wrong' ? 'strict' : 'deaf');
            }
        }
        return out;
    }
    return { NIGHT3, judgePots, judgeCharm, faults, source, choose, add, tail, guesses, RUNS, gifted, REQUESTS, strength, cost, audit, EVENINGS, POTS, shapes, right, calculator };
})();
if (typeof module !== 'undefined') module.exports = Engine;
