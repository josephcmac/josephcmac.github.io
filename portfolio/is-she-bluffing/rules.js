// Dealing and judging both nights. Pure functions: every random choice comes from the generator that is passed in.
const Rules = (() => {
    const C = typeof require === 'function' ? require('./chances.js') : Chances;
    const LEAKS = ['butler', 'mirror', 'order', 'steam', 'saucers', 'pianist'];
    const HARMLESS = ['nose', 'numbers', 'cat'];
    const CHANGES = 3;
    const CUPS = { min: 8, max: 20, step: 2 };
    const LIMITS = { bluff: 0.05, gift: 0.8 };

    /** Mulberry32: small, and the same everywhere */
    function generator(seed) {
        let a = seed >>> 0;
        return () => {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function shuffle(list, random) {
        const out = [...list];
        for (let i = out.length - 1; i > 0; i -= 1) {
            const j = Math.floor(random() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }
    const ALTERNATING = [true, false, true, false, true, false, true, false];
    const isTidy = (order) => order.every((milk, i) => i === 0 || milk !== order[i - 1]);
    /** Four cups of each kind, never strictly alternating, so that a shuffled order looks shuffled */
    function irregular(random) {
        let order;
        do order = shuffle(ALTERNATING, random);
        while (isTidy(order));
        return order;
    }
    const sameSet = (a, b) => Boolean(a && b) && a.length === b.length && a.every((one) => b.includes(one));

    /** Tonight's room: three leaks, eight things, and the one hidden order that everything in the room follows */
    function dealButler(random, previous = null) {
        let leaks;
        do leaks = shuffle(LEAKS, random).slice(0, CHANGES);
        while (sameSet(leaks, previous));
        const things = shuffle([...LEAKS, ...shuffle(HARMLESS, random).slice(0, 2)], random);
        const order = leaks.includes('order') ? [...ALTERNATING] : irregular(random);
        // The order that the shuffled cards give, if the player changes the order
        let cards;
        do cards = irregular(random);
        while (cards.every((milk, i) => milk === order[i]));
        // Red saucers that mean nothing go to two cups of each kind, whichever order is in use
        const pick = (kind, list) => shuffle(list.map((milk, i) => i).filter((i) => list[i] === kind), random).slice(0, 2);
        const blind = (list) => { const red = [...pick(true, list), ...pick(false, list)]; return list.map((_, i) => red.includes(i)); };
        return { leaks, things, order, cards, blind: blind(order), blindCards: blind(cards) };
    }
    const isLeak = (deal, id) => deal.leaks.includes(id);
    const openLeaks = (deal, changed) => deal.leaks.filter((id) => !changed.includes(id));
    /** What can be seen and heard of the eight cups */
    function cupsFor(deal, changed = []) {
        const isShuffled = changed.includes('order');
        const order = isShuffled ? deal.cards : deal.order;
        const steam = order.map((milk) => !(isLeak(deal, 'steam') && !changed.includes('steam') && milk));
        let red = order.map(() => false);
        if (!changed.includes('saucers')) red = isLeak(deal, 'saucers') ? [...order] : isShuffled ? deal.blindCards : deal.blind;
        const high = isLeak(deal, 'pianist') && !changed.includes('pianist') ? [...order] : null;
        return { order, steam, red: [...red], high };
    }
    const judgeButler = (deal, changed) => openLeaks(deal, changed).length === 0;
    /** She drinks eight cups. With a leak she knows; without one she picks four of them blindly. */
    function eveningButler(deal, changed, random) {
        const { order } = cupsFor(deal, changed);
        const open = openLeaks(deal, changed);
        const says = open.length ? [...order] : shuffle(ALTERNATING, random);
        const right = says.filter((milk, i) => milk === order[i]).length;
        const confess = open.length ? open[Math.floor(random() * open.length)] : null;
        return { order, says, right, open, confess, won: open.length === 0 };
    }

    function planBar(n, k) {
        const bluff = C.bluffer(n, k);
        const gift = C.gift(n, k);
        const bluffOk = bluff <= LIMITS.bluff;
        const giftOk = gift >= LIMITS.gift;
        return { bluff, gift, bluffOk, giftOk, sound: bluffOk && giftOk };
    }
    function normal(random) {
        return Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    }
    /** One evening at the bar: lots decide whether she has the gift, and then she names half of the cups */
    function eveningBar(n, k, random, gifted = random() < 0.5) {
        const m = n / 2;
        const milk = shuffle(Array.from({ length: n }, (_, i) => i < m), random);
        const tastes = milk.map((isMilk) => normal(random) + (gifted && isMilk ? C.GIFT : 0));
        const named = tastes.map((taste, i) => [taste, i]).sort((a, b) => b[0] - a[0]).slice(0, m).map(([, i]) => i);
        const r = named.filter((i) => milk[i]).length;
        const passes = r >= k;
        const truth = `${gifted ? 'gift' : 'bluff'}${passes ? 'Pass' : 'Fail'}`;
        return { gifted, milk, named, r, m, passes, truth, right: gifted === passes };
    }
    return { LEAKS, HARMLESS, CHANGES, CUPS, LIMITS, generator, shuffle, dealButler, openLeaks, cupsFor, judgeButler, eveningButler, planBar, eveningBar };
})();
if (typeof module !== 'undefined') module.exports = Rules;
