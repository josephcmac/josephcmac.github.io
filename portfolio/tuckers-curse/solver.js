// An exact solver for Tucker's Curse. It says who wins a position if nobody makes another mistake.
//
// Somebody who has a safe label left does not have to lose with this move. Somebody without one completes a
// complementary edge, because by Tucker's Lemma the board cannot be filled without one. So the first player who finds
// no safe label loses, and all that matters about a position is which labels are still safe for which vertex.
//
// Parts of the board that no longer influence each other are games of their own, played side by side. By the theorem
// of Sprague and Grundy, each part has a value: the least whole number that none of the positions one move later has.
// The player to move loses exactly if the nim-sum of all values (the exclusive or) is 0.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./engine.js'));
    } else {
        root.TuckerSolver = factory(root.TuckerEngine);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
    'use strict';

    // A set of labels is a number of four bits: 1 for the label +1, 2 for +2, 4 for -1 and 8 for -2.
    const ALL_LABELS = 15;

    function bitOf(label) {
        return (label > 0 ? 1 : 4) << (Math.abs(label) - 1);
    }

    function labelOf(bit) {
        return { 1: 1, 2: 2, 4: -1, 8: -2 }[bit];
    }

    const everySet = Array.from({ length: ALL_LABELS + 1 }, (_, set) => set);
    /** The opposites of all labels in a set */
    const OPPOSITE = Uint8Array.from(everySet, (set) => ((set & 3) << 2) | (set >> 2));
    const COUNT = Uint8Array.from(everySet, (set) => [1, 2, 4, 8].filter((bit) => set & bit).length);

    // Exchanging the two numbers, or the signs of one of them, keeps opposite labels opposite. So these eight changes
    // of all labels in a part leave its value as it is, and only one of up to eight positions has to be solved.
    const SYMMETRIES = [1, 2].flatMap((image) =>
        [1, -1].flatMap((firstSign) =>
            [1, -1].map((secondSign) => {
                const change = (label) =>
                    Math.abs(label) === 1 ? label * firstSign * image : Math.sign(label) * secondSign * (3 - image);
                return Uint8Array.from(everySet, (set) =>
                    [1, 2, 4, 8].reduce((sum, bit) => (set & bit ? sum | bitOf(change(labelOf(bit))) : sum), 0),
                );
            }),
        ),
    );

    class OutOfTime extends Error {}

    function now() {
        return typeof performance === 'object' ? performance.now() : Date.now();
    }

    /** The safe labels of every vertex. A vertex with a label has none, and neither has one that nobody can use. */
    function safeLabels(state) {
        const safe = new Uint8Array(state.labels.length);
        for (const { vertex, label } of Engine.getSafeMoves(state)) {
            safe[vertex] |= bitOf(label);
        }
        return safe;
    }

    class Solver {
        constructor(board) {
            this.neighbours = board.vertices.map((vertex) => vertex.neighbours);
            this.opposite = board.vertices.map((vertex) => vertex.opposite);
            this.everyVertex = board.vertices.map((vertex) => vertex.id);
            this.deadline = Infinity;
            // What is known about parts: `value`, or -1, and in `not` the bits of values that it does not have
            this.known = new Map();
            this.workspace = board.vertices.concat(null).map(() => new Uint8Array(board.vertices.length));
            this.visited = new Uint32Array(board.vertices.length);
            this.visit = 0;
        }

        /** Writes into `after` which labels are safe once a vertex has the label of a bit. */
        place(safe, after, vertex, bit) {
            after.set(safe);
            after[vertex] = 0;
            for (const other of this.neighbours[vertex]) {
                after[other] &= ~OPPOSITE[bit];
            }
            if (this.opposite[vertex] !== null) {
                after[this.opposite[vertex]] &= OPPOSITE[bit];
            }
            return after;
        }

        /** Can a label for one of these two vertices still make a label of the other one unsafe? */
        interact(safe, vertex, other) {
            if (this.opposite[vertex] === other) {
                return COUNT[safe[vertex]] > 1 || safe[other] !== OPPOSITE[safe[vertex]];
            }
            return (OPPOSITE[safe[vertex]] & safe[other]) !== 0;
        }

        /** The vertices that can still be labelled safely, in parts that do not influence each other */
        split(vertices, safe) {
            const parts = [];
            this.visit += 1;
            for (const start of vertices) {
                if (safe[start] === 0 || this.visited[start] === this.visit) {
                    continue;
                }
                const part = [start];
                this.visited[start] = this.visit;
                for (let index = 0; index < part.length; index += 1) {
                    const vertex = part[index];
                    const reach = (other) => {
                        if (safe[other] && this.visited[other] !== this.visit && this.interact(safe, vertex, other)) {
                            this.visited[other] = this.visit;
                            part.push(other);
                        }
                    };
                    this.neighbours[vertex].forEach(reach);
                    if (this.opposite[vertex] !== null) {
                        reach(this.opposite[vertex]);
                    }
                }
                parts.push(part.sort((first, second) => first - second));
            }
            // The largest part comes last. It is the hardest one, and often nothing has to be known about it but
            // whether it has one particular value.
            return parts.sort((first, second) => first.length - second.length);
        }

        /** The same text for all positions of a part that differ only by a symmetry of the labels */
        nameOf(part, safe) {
            let symmetries = SYMMETRIES;
            const codes = part.map((vertex) => {
                const images = symmetries.map((change) => change[safe[vertex]]);
                const least = Math.min(...images);
                if (symmetries.length > 1) {
                    symmetries = symmetries.filter((_, index) => images[index] === least);
                }
                return (vertex << 4) | least;
            });
            return String.fromCharCode(...codes);
        }

        /** Has the sum of these parts this value? Undefined if that is not known without a search. */
        recall(parts, safe, value) {
            let rest = value;
            for (let index = 0; index < parts.length; index += 1) {
                const part = parts[index];
                const found = part.length === 1 ? { value: 1 } : this.known.get(this.nameOf(part, safe));
                if (index === parts.length - 1) {
                    if (!found) {
                        return undefined;
                    }
                    if (found.value >= 0) {
                        return found.value === rest;
                    }
                    return (found.not >> rest) & 1 ? false : undefined;
                }
                if (!found || found.value < 0) {
                    return undefined;
                }
                rest ^= found.value;
            }
            return rest === 0;
        }

        /** Has the sum of these parts this value? */
        sumIs(parts, safe, value, depth) {
            let rest = value;
            for (let index = 0; index < parts.length - 1; index += 1) {
                rest ^= this.valueOf(parts[index], safe, depth);
            }
            return parts.length ? this.partIs(parts[parts.length - 1], safe, rest, depth) : rest === 0;
        }

        valueOf(part, safe, depth) {
            let value = 0;
            while (!this.partIs(part, safe, value, depth)) {
                value += 1;
            }
            return value;
        }

        /** Has this part this value? The search stops as soon as that is certain. */
        partIs(part, safe, value, depth) {
            if (part.length === 1) {
                // One move, whichever label it is, and then nothing.
                return value === 1;
            }
            const moves = part.reduce((sum, vertex) => sum + COUNT[safe[vertex]], 0);
            if (value > moves) {
                return false;
            }

            const name = this.nameOf(part, safe);
            let found = this.known.get(name);
            if (!found) {
                found = { value: -1, not: 0 };
                this.known.set(name, found);
            }
            if (found.value >= 0) {
                return found.value === value;
            }
            if ((found.not >> value) & 1) {
                return false;
            }
            if (now() >= this.deadline) {
                throw new OutOfTime();
            }

            // If one of the next positions has this value, then the part does not have it.
            const after = this.workspace[depth];
            const partsAfter = (move) => this.split(part, this.place(safe, after, move.vertex, move.bit));
            const undecided = [];
            const options = [];
            for (const vertex of part) {
                for (let bit = 1; bit <= 8; bit <<= 1) {
                    if (safe[vertex] & bit) {
                        const move = { vertex, bit, size: 0 };
                        const parts = partsAfter(move);
                        const answer = this.recall(parts, after, value);
                        if (answer === true) {
                            found.not |= 1 << value;
                            return false;
                        }
                        move.size = parts.length ? parts[parts.length - 1].length : 0;
                        options.push(move);
                        if (answer === undefined) {
                            undecided.push(move);
                        }
                    }
                }
            }
            // The moves that leave the smallest parts come first, because they are the quickest to decide.
            undecided.sort((first, second) => first.size - second.size);
            for (const move of undecided) {
                if (this.sumIs(partsAfter(move), after, value, depth + 1)) {
                    found.not |= 1 << value;
                    return false;
                }
            }

            // Otherwise it has this value if the next positions have all smaller ones.
            for (let smaller = 0; smaller < value; smaller += 1) {
                if (!options.some((move) => this.sumIs(partsAfter(move), after, smaller, depth + 1))) {
                    found.value = smaller;
                    return false;
                }
            }
            found.value = value;
            return true;
        }

        /** Does the player to move lose against best play? Undefined if that is not certain before the deadline. */
        playerToMoveLoses(safe, deadline) {
            this.deadline = deadline === undefined ? Infinity : deadline;
            try {
                return this.sumIs(this.split(this.everyVertex, safe), safe, 0, 0);
            } catch (error) {
                if (error instanceof OutOfTime) {
                    return undefined;
                }
                throw error;
            }
        }
    }

    return { Solver, ALL_LABELS, bitOf, labelOf, safeLabels, now };
});
