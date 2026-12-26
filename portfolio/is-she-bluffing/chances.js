// The exact chances of night 2. Pure functions: the page and Node use the same ones.
const Chances = (() => {
    /** A lady with a gift is right for 8 single cups in 10: d = 2 * Phi^-1(0.8) */
    const GIFT = 1.6832424671458286;

    const density = (z) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
    /** The chance that a standard normal value is below z: a series near the middle, a continued fraction in the tails */
    function below(z) {
        if (z < 0) return 1 - below(-z);
        if (z < 3) {
            let term = z;
            let sum = z;
            for (let n = 3; term > 1e-17 * sum; n += 2) {
                term *= (z * z) / n;
                sum += term;
            }
            return 0.5 + density(z) * sum;
        }
        let fraction = z;
        for (let n = 80; n >= 1; n -= 1) fraction = z + n / fraction;
        return 1 - density(z) / fraction;
    }
    function choose(n, k) {
        let ways = 1;
        for (let i = 1; i <= k; i += 1) ways = (ways * (n - k + i)) / i;
        return Math.round(ways);
    }
    /** A bluffer finds at least k of the m cups with the milk first among 2m */
    function bluffer(n, k) {
        const m = n / 2;
        let ways = 0;
        for (let r = k; r <= m; r += 1) ways += choose(m, r) ** 2;
        return ways / choose(n, m);
    }
    const kept = new Map();
    /** A lady with a gift does so: the k-th largest of her m milk values beats the (m-k+1)-th largest of the tea values */
    function gift(n, k, d = GIFT) {
        const m = n / 2;
        const key = `${n} ${k} ${d}`;
        if (kept.has(key)) return kept.get(key);
        const front = m * choose(m - 1, k - 1); // m! / ((m-k)! (k-1)!)
        const value = (x) => {
            const low = below(x - d);
            const tea = 1 - below(x);
            let atMost = 0;
            for (let j = 0; j <= m - k; j += 1) atMost += choose(m, j) * tea ** j * (1 - tea) ** (m - j);
            return front * low ** (m - k) * (1 - low) ** (k - 1) * density(x - d) * atMost;
        };
        // Simpson's rule, far enough into both tails
        const [from, to, steps] = [d - 9, d + 9, 1200];
        const h = (to - from) / steps;
        let sum = value(from) + value(to);
        for (let i = 1; i < steps; i += 1) sum += (i % 2 ? 4 : 2) * value(from + i * h);
        const chance = Math.min(1, (sum * h) / 3);
        kept.set(key, chance);
        return chance;
    }
    return { GIFT, below, choose, bluffer, gift };
})();
if (typeof module !== 'undefined') module.exports = Chances;
