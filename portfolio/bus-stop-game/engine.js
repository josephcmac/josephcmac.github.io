// The model behind the Bus Stop Game: how the crowd behaves, and what the crowd says about the bus.
//
// Some people at the stop are watchers, who can see the road. The others are followers, who look at their phones and at
// the other people. At first everybody sits. At each step one person, picked at random, looks up and decides anew. A
// watcher has a reason to stand if the bus is there, and a follower if enough of the others stand. A person with a
// reason stands with the chance `high`, and a person without one with the chance `low`.
//
// This file knows nothing about the page, and all of its randomness comes from outside. So Node can test it.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.BusStopEngine = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    /**
     * What describes a crowd:
     *   people     how many people are at the stop
     *   watchers   how many of them can see the road
     *   enough     how many of the others must stand before a follower has a reason to stand
     *   high       the chance that a person with a reason stands
     *   low        the chance that a person without a reason stands all the same
     *   prior      how often the bus is there
     *   looks      how often each person has looked up, on average, when the visitor sees the crowd
     *   marked     whether the visitor can see who is a watcher
     */
    const COMMON = Object.freeze({ people: 20, high: 0.9, low: 0.1, prior: 0.5, looks: 20, marked: false });

    /** One new idea in each level. The easy ones are short. The pages say what each level shows, with exact numbers. */
    const LEVELS = Object.freeze(
        [
            { rounds: 5, watchers: 20, enough: 10 },
            { rounds: 5, watchers: 10, enough: 10 },
            { rounds: 10, watchers: 3, enough: 5 },
            { rounds: 10, watchers: 3, enough: 12 },
            { rounds: 5, watchers: 0, enough: 6 },
            { rounds: 10, watchers: 3, enough: 5, marked: true },
        ].map(({ rounds, ...own }) => Object.freeze({ rounds, settings: Object.freeze({ ...COMMON, ...own }) })),
    );

    const LIMITS = Object.freeze({
        people: Object.freeze({ min: 10, max: 40, step: 1 }),
        watchers: Object.freeze({ min: 0, max: 40, step: 1 }),
        enough: Object.freeze({ min: 1, max: 39, step: 1 }),
        high: Object.freeze({ min: 0.5, max: 1, step: 0.05 }),
        low: Object.freeze({ min: 0, max: 0.5, step: 0.05 }),
        prior: Object.freeze({ min: 0.1, max: 0.9, step: 0.05 }),
        looks: Object.freeze({ min: 1, max: 100, step: 1 }),
    });

    /** The nearest settings that make sense: within the limits, and with no more watchers than people. */
    function fit(settings) {
        const fitted = { marked: Boolean(settings.marked) };
        for (const [name, { min, max, step }] of Object.entries(LIMITS)) {
            const steps = Math.round((Math.min(max, Math.max(min, settings[name])) - min) / step);
            // Rounded, so that 0.1 + 0.2 is 0.3 and equal settings are the same settings.
            fitted[name] = Number((min + steps * step).toFixed(2));
        }
        fitted.watchers = Math.min(fitted.watchers, fitted.people);
        fitted.enough = Math.min(fitted.enough, fitted.people - 1);
        return fitted;
    }

    // --- Chance ---

    /** Equal numbers for equal seeds, evenly spread from 0 up to 1. This is the generator sfc32. */
    function createRandom(seed) {
        let a = 0x9e3779b9;
        let b = 0x243f6a88;
        let c = seed | 0;
        let counter = 1;
        const random = () => {
            const sum = (((a + b) | 0) + counter) | 0;
            counter = (counter + 1) | 0;
            a = b ^ (b >>> 9);
            b = (c + (c << 3)) | 0;
            c = (c << 21) | (c >>> 11);
            c = (c + sum) | 0;
            return (sum >>> 0) / 4294967296;
        };
        // The first numbers of similar seeds are similar.
        for (let i = 0; i < 16; i += 1) {
            random();
        }
        return random;
    }

    // --- One round ---

    /**
     * Plays one round: the bus is there or not, the watchers get places at random, and the crowd takes its steps.
     *
     * `stands` is the crowd that the visitor sees. `changes` tells how it came about: each entry says that at this step
     * this person got up or sat down. Steps count from 1 to `steps`.
     */
    function playRound(settings, random) {
        const { people, watchers, enough, high, low, prior, looks } = settings;
        const bus = random() < prior;

        const watches = new Uint8Array(people).fill(1, 0, watchers);
        for (let last = people - 1; last > 0; last -= 1) {
            const other = Math.floor(random() * (last + 1));
            [watches[last], watches[other]] = [watches[other], watches[last]];
        }

        const steps = looks * people;
        const stands = new Uint8Array(people);
        const changes = [];
        let standing = 0;
        for (let step = 1; step <= steps; step += 1) {
            const person = Math.floor(random() * people);
            const hasReason = watches[person] ? bus : standing - stands[person] >= enough;
            const next = random() < (hasReason ? high : low) ? 1 : 0;
            if (next !== stands[person]) {
                stands[person] = next;
                standing += next ? 1 : -1;
                changes.push({ step, person, stands: next === 1 });
            }
        }
        return { bus, watches, stands, changes, steps };
    }

    /** How many watchers and how many followers stand */
    function countStanding({ watches, stands }) {
        let watchers = 0;
        let followers = 0;
        stands.forEach((standing, person) => {
            watchers += standing && watches[person];
            followers += standing && !watches[person] ? 1 : 0;
        });
        return { watchers, followers, all: watchers + followers };
    }

    // --- Exact chances ---

    /**
     * The exact chance of every pair (watchers standing, followers standing) after all steps, with or without the bus.
     *
     * The rules treat all watchers alike and all followers alike. So the pair is a Markov chain by itself, with only
     * (watchers + 1) × (followers + 1) states, and adding up its transitions step by step gives the exact chances.
     * The table is a list of rows, one for each number of watchers standing.
     */
    function pairLaw({ people, watchers, enough, high, low, looks }, bus) {
        const followers = people - watchers;
        // A border of zeros around the table keeps the inner loop free of conditions.
        const width = followers + 3;
        const size = (watchers + 3) * width;
        const at = (w, f) => (w + 1) * width + f + 1;
        const [stay, fromFewerWatchers, fromMoreWatchers, fromFewerFollowers, fromMoreFollowers] = Array.from(
            { length: 5 },
            () => new Float64Array(size),
        );
        const chanceOfWatcher = bus ? high : low;
        const chanceOfFollower = (others) => (others >= enough ? high : low);
        for (let w = 0; w <= watchers; w += 1) {
            for (let f = 0; f <= followers; f += 1) {
                const here = at(w, f);
                const watcherUp = ((watchers - w) / people) * chanceOfWatcher;
                const watcherDown = (w / people) * (1 - chanceOfWatcher);
                const followerUp = ((followers - f) / people) * chanceOfFollower(w + f);
                const followerDown = f === 0 ? 0 : (f / people) * (1 - chanceOfFollower(w + f - 1));
                stay[here] = 1 - watcherUp - watcherDown - followerUp - followerDown;
                fromFewerWatchers[here + width] = watcherUp;
                fromMoreWatchers[here - width] = watcherDown;
                fromFewerFollowers[here + 1] = followerUp;
                fromMoreFollowers[here - 1] = followerDown;
            }
        }

        let law = new Float64Array(size);
        let next = new Float64Array(size);
        law[at(0, 0)] = 1;
        for (let step = looks * people; step > 0; step -= 1) {
            for (let w = 0; w <= watchers; w += 1) {
                for (let here = at(w, 0), end = here + followers; here <= end; here += 1) {
                    next[here] =
                        law[here] * stay[here] +
                        law[here - width] * fromFewerWatchers[here] +
                        law[here + width] * fromMoreWatchers[here] +
                        law[here - 1] * fromFewerFollowers[here] +
                        law[here + 1] * fromMoreFollowers[here];
                }
            }
            [law, next] = [next, law];
        }
        return Array.from({ length: watchers + 1 }, (_, w) => Array.from(law.subarray(at(w, 0), at(w, followers) + 1)));
    }

    /** From this distance on, two chances count as different. It is far above the rounding errors of the sums. */
    const TIE = 1e-9;

    /** The better guess for a chance of the bus: true for "bus", false for "no bus", null if both are equally good */
    function bestGuess(chance) {
        return Math.abs(chance - 0.5) < TIE ? null : chance > 0.5;
    }

    /**
     * What an exact calculation can say about a crowd.
     *
     *   counts       for no bus and for the bus: the chance of each number of people standing
     *   watching     the same for the number of watchers standing
     *   chanceOfBus  the chance of the bus, by Bayes' rule, for what the visitor sees
     *   best         how often somebody is right who always makes the better guess: in all rounds, in the rounds with the
     *                bus, and in those without it. Between two equally good guesses, that person tosses a coin.
     */
    function analyse(settings) {
        const { people, prior, marked } = settings;
        const laws = [pairLaw(settings, false), pairLaw(settings, true)];
        const counts = laws.map((law) => {
            const chances = new Array(people + 1).fill(0);
            law.forEach((row, w) => row.forEach((chance, f) => (chances[w + f] += chance)));
            return chances;
        });
        const watching = laws.map((law) => law.map((row) => row.reduce((sum, chance) => sum + chance, 0)));

        const bayes = (without, withBus) => (prior * withBus) / (prior * withBus + (1 - prior) * without);
        const chanceOfBus = ({ watchers, followers }) =>
            marked
                ? bayes(laws[0][watchers][followers], laws[1][watchers][followers])
                : bayes(counts[0][watchers + followers], counts[1][watchers + followers]);

        const sights = marked ? laws.map((law) => law.flat()) : counts;
        let withBus = 0;
        let without = 0;
        sights[0].forEach((_, sight) => {
            const chance = bayes(sights[0][sight], sights[1][sight]);
            // A sight that never happens has no chance of the bus, and does not count.
            const guess = Number.isNaN(chance) ? null : bestGuess(chance);
            withBus += guess === null ? sights[1][sight] / 2 : guess ? sights[1][sight] : 0;
            without += guess === null ? sights[0][sight] / 2 : guess ? 0 : sights[0][sight];
        });
        return {
            counts,
            watching,
            chanceOfBus,
            best: { right: prior * withBus + (1 - prior) * without, withBus, without },
        };
    }

    // --- The confusion matrix ---

    /** Counts of guesses. The names say first what was true, and then what the visitor guessed. */
    function emptyTally() {
        return { busBus: 0, busNone: 0, noneBus: 0, noneNone: 0 };
    }

    function addGuess(tally, bus, guess) {
        tally[(bus ? 'bus' : 'none') + (guess ? 'Bus' : 'None')] += 1;
    }

    /** Shares of right guesses, or null where there is nothing to divide by */
    function rates({ busBus, busNone, noneBus, noneNone }) {
        const share = (part, whole) => (whole === 0 ? null : part / whole);
        const total = busBus + busNone + noneBus + noneNone;
        return {
            total,
            right: share(busBus + noneNone, total),
            withBus: share(busBus, busBus + busNone),
            without: share(noneNone, noneBus + noneNone),
        };
    }

    return {
        LEVELS,
        LIMITS,
        fit,
        createRandom,
        playRound,
        countStanding,
        pairLaw,
        bestGuess,
        analyse,
        emptyTally,
        addGuess,
        rates,
    };
});
