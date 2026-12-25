// Random boards for Tucker's Curse: discs cut into triangles, with a boundary that is symmetric about the centre.
//
// Every coordinate is a whole number below 1000. The tests here (on which side of a line a point is, inside a circle or
// not) are therefore calculations with whole numbers of at most 13 digits, which JavaScript does without any rounding.
// So a board is valid or not, and nothing depends on a tolerance.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.TuckerTriangulation = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const CENTRE = 500;
    const RADIUS = 440;

    // A board has 2 * pairs + interior vertices. The number of pairs is even, because on boards with an odd number of
    // them the result of perfect play hardly depends on the board. `clearance` is the least distance between a vertex
    // and the far side of each of its triangles: enough for the mark of a label.
    const SIZE_PRESETS = Object.freeze({
        small: Object.freeze({ key: 'small', pairs: 4, interior: 5, clearance: 125 }),
        medium: Object.freeze({ key: 'medium', pairs: 6, interior: 10, clearance: 104 }),
        large: Object.freeze({ key: 'large', pairs: 8, interior: 20, clearance: 76 }),
    });

    const MAXIMUM_ATTEMPTS = 200;

    /** A generator of random numbers that repeats its numbers for the same seed. */
    function mulberry32(seed) {
        let state = seed >>> 0;
        return function () {
            state = (state + 0x6d2b79f5) >>> 0;
            let t = state;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function distanceSquared(a, b) {
        return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
    }

    /** Twice the area of a triangle, with a sign: positive if its corners are in clockwise order on the screen. */
    function orientation(a, b, c) {
        return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    }

    /** Positive if p lies inside the circle through a, b and c, for a triangle with positive orientation. */
    function inCircle(a, b, c, p) {
        const ax = a.x - p.x;
        const ay = a.y - p.y;
        const bx = b.x - p.x;
        const by = b.y - p.y;
        const cx = c.x - p.x;
        const cy = c.y - p.y;
        return (
            (ax * ax + ay * ay) * (bx * cy - cx * by) -
            (bx * bx + by * by) * (ax * cy - cx * ay) +
            (cx * cx + cy * cy) * (ax * by - bx * ay)
        );
    }

    /**
     * The boundary vertices, clockwise, the last one at the top. A board with twelve of them is numbered like a clock.
     * The second half is the first half reflected in the centre, so opposite vertices are exactly opposite.
     */
    function boundaryPoints(pairs) {
        const half = [];
        for (let hour = 1; hour <= pairs; hour += 1) {
            const angle = (Math.PI * hour) / pairs;
            half.push([Math.round(RADIUS * Math.sin(angle)), Math.round(-RADIUS * Math.cos(angle))]);
        }
        return half
            .concat(half.map(([x, y]) => [-x, -y]))
            .map(([x, y]) => ({ x: CENTRE + x, y: CENTRE + y }));
    }

    function randomPoint(rng) {
        const angle = 2 * Math.PI * rng();
        const distance = 0.82 * RADIUS * Math.sqrt(rng());
        return {
            x: Math.round(CENTRE + distance * Math.cos(angle)),
            y: Math.round(CENTRE + distance * Math.sin(angle)),
        };
    }

    /**
     * The Delaunay triangulation: all triangles whose circle has no other vertex inside. If four vertices lie on one
     * empty circle, these triangles overlap. That is rare, and isTriangulatedDisc() then refuses the board.
     */
    function delaunayTriangles(points) {
        const triangles = [];
        for (let a = 0; a < points.length; a += 1) {
            for (let b = a + 1; b < points.length; b += 1) {
                for (let c = b + 1; c < points.length; c += 1) {
                    const turn = orientation(points[a], points[b], points[c]);
                    if (turn === 0) {
                        continue;
                    }
                    const triangle = turn > 0 ? [a, b, c] : [a, c, b];
                    const [p, q, r] = triangle.map((id) => points[id]);
                    if (points.every((point, id) => triangle.includes(id) || inCircle(p, q, r, point) <= 0)) {
                        triangles.push(triangle);
                    }
                }
            }
        }
        return triangles;
    }

    function neighbourLists(count, triangles) {
        const sets = Array.from({ length: count }, () => new Set());
        for (const [a, b, c] of triangles) {
            sets[a].add(b).add(c);
            sets[b].add(a).add(c);
            sets[c].add(a).add(b);
        }
        return sets.map((set) => [...set].sort((first, second) => first - second));
    }

    /**
     * Random interior points that keep their distance: each is the best of eight random points. Then all of them move
     * to the middle of their neighbours, twice, which gives well-shaped triangles.
     */
    function interiorPoints(boundary, count, rng) {
        let interior = [];
        while (interior.length < count) {
            const taken = boundary.concat(interior);
            let best = null;
            let bestDistance = -1;
            for (let candidate = 0; candidate < 8; candidate += 1) {
                const point = randomPoint(rng);
                const distance = Math.min(...taken.map((other) => distanceSquared(point, other)));
                if (distance > bestDistance) {
                    best = point;
                    bestDistance = distance;
                }
            }
            interior.push(best);
        }

        for (let round = 0; round < 2; round += 1) {
            const points = boundary.concat(interior);
            const neighbours = neighbourLists(points.length, delaunayTriangles(points));
            interior = interior.map((point, index) => {
                const around = neighbours[boundary.length + index];
                const middle = (axis) =>
                    Math.round(around.reduce((sum, id) => sum + points[id][axis], 0) / around.length);
                return around.length ? { x: middle('x'), y: middle('y') } : point;
            });
        }

        // Numbered from top to bottom, so that a reader or a listener finds them again.
        return interior.sort((first, second) => first.y - second.y || first.x - second.x);
    }

    /**
     * An exact certificate that the triangles cut the disc into pieces, without gaps or overlaps. Every triangle has
     * positive orientation. Every side of a triangle is, in the other direction, the side of exactly one other
     * triangle, or else one of the boundary edges, each of which occurs once. The triangles then go round every point
     * of the disc exactly as often as the boundary does, which is once.
     */
    function isTriangulatedDisc(points, boundaryCount, triangles) {
        const sides = new Set();
        for (const triangle of triangles) {
            const [a, b, c] = triangle;
            if (orientation(points[a], points[b], points[c]) <= 0) {
                return false;
            }
            for (const [from, to] of [[a, b], [b, c], [c, a]]) {
                const side = from + '>' + to;
                if (sides.has(side)) {
                    return false;
                }
                sides.add(side);
            }
        }

        let boundaryEdges = 0;
        for (const side of sides) {
            const [from, to] = side.split('>').map(Number);
            if (sides.has(to + '>' + from)) {
                continue;
            }
            if (from >= boundaryCount || to !== (from + 1) % boundaryCount) {
                return false;
            }
            boundaryEdges += 1;
        }

        const used = new Set(triangles.flat());
        return boundaryEdges === boundaryCount && used.size === points.length;
    }

    /** Opposite boundary vertices mirror each other in the centre, exactly, and no edge joins two of them. */
    function hasSymmetricBoundary(points, boundaryCount, triangles) {
        const neighbours = neighbourLists(points.length, triangles);
        for (let id = 0; id < boundaryCount; id += 1) {
            const opposite = (id + boundaryCount / 2) % boundaryCount;
            if (
                points[id].x + points[opposite].x !== 2 * CENTRE ||
                points[id].y + points[opposite].y !== 2 * CENTRE ||
                neighbours[id].includes(opposite)
            ) {
                return false;
            }
        }
        return true;
    }

    /** The least height of a triangle: how close a vertex comes to the far side of one of its triangles. */
    function leastClearance(points, triangles) {
        return Math.min(
            ...triangles.map(([a, b, c]) => {
                const longest = Math.max(
                    distanceSquared(points[a], points[b]),
                    distanceSquared(points[b], points[c]),
                    distanceSquared(points[c], points[a]),
                );
                return orientation(points[a], points[b], points[c]) / Math.sqrt(longest);
            }),
        );
    }

    /** The nearest neighbour in the quarter of the plane that an arrow key points to, or null if there is none. */
    function neighbourTowards(board, id, dx, dy) {
        const from = board.vertices[id];
        let nearest = null;
        let shortest = Infinity;
        for (const other of from.neighbours) {
            const x = board.vertices[other].x - from.x;
            const y = board.vertices[other].y - from.y;
            const forwards = x * dx + y * dy;
            const sideways = Math.abs(x * dy - y * dx);
            const distance = x * x + y * y;
            if (forwards >= sideways && distance < shortest) {
                nearest = other;
                shortest = distance;
            }
        }
        return nearest;
    }

    function makeBoard(size, points, boundaryCount, triangles) {
        const neighbours = neighbourLists(points.length, triangles);
        const vertices = points.map((point, id) => ({
            id,
            x: point.x,
            y: point.y,
            opposite: id < boundaryCount ? (id + boundaryCount / 2) % boundaryCount : null,
            neighbours: neighbours[id],
        }));
        const edges = [];
        for (const vertex of vertices) {
            for (const other of vertex.neighbours) {
                if (vertex.id < other) {
                    edges.push({ id: edges.length, a: vertex.id, b: other });
                }
            }
        }
        return { size, boundaryCount, vertices, edges, triangles };
    }

    function generateBoard(size, rng) {
        const preset = SIZE_PRESETS[size];
        const random = rng || Math.random;
        const boundary = boundaryPoints(preset.pairs);

        for (let attempt = 0; attempt < MAXIMUM_ATTEMPTS; attempt += 1) {
            const points = boundary.concat(interiorPoints(boundary, preset.interior, random));
            const triangles = delaunayTriangles(points);
            if (
                isTriangulatedDisc(points, boundary.length, triangles) &&
                hasSymmetricBoundary(points, boundary.length, triangles) &&
                leastClearance(points, triangles) >= preset.clearance
            ) {
                return makeBoard(preset.key, points, boundary.length, triangles);
            }
        }
        throw new Error('No valid board after ' + MAXIMUM_ATTEMPTS + ' attempts.');
    }

    return {
        CENTRE,
        RADIUS,
        SIZE_PRESETS,
        mulberry32,
        orientation,
        inCircle,
        boundaryPoints,
        delaunayTriangles,
        isTriangulatedDisc,
        hasSymmetricBoundary,
        leastClearance,
        neighbourTowards,
        makeBoard,
        generateBoard,
    };
});
