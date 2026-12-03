(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SpernerTriangulation = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const COLOUR_COUNT = 3;
    const OUTER_TRIANGLE = Object.freeze({
        vertices: Object.freeze([
            Object.freeze({ x: 500, y: 96 }),
            Object.freeze({ x: 92, y: 824 }),
            Object.freeze({ x: 908, y: 824 }),
        ]),
        edges: Object.freeze([
            Object.freeze([0, 1]),
            Object.freeze([1, 2]),
            Object.freeze([2, 0]),
        ]),
    });

    const SIZE_PRESETS = Object.freeze({
        small: Object.freeze({ key: 'small', label: 'Small', target: 12, boundary: 6, minAngle: 15 }),
        medium: Object.freeze({ key: 'medium', label: 'Medium', target: 22, boundary: 12, minAngle: 12 }),
        large: Object.freeze({ key: 'large', label: 'Large', target: 36, boundary: 18, minAngle: 9 }),
    });

    const EPSILON = 1e-7;

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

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

    function orient2d(ax, ay, bx, by, cx, cy) {
        return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    }

    function inCircle(ax, ay, bx, by, cx, cy, px, py) {
        const adx = ax - px;
        const ady = ay - py;
        const bdx = bx - px;
        const bdy = by - py;
        const cdx = cx - px;
        const cdy = cy - py;
        return (
            (adx * adx + ady * ady) * (bdx * cdy - cdx * bdy) -
            (bdx * bdx + bdy * bdy) * (adx * cdy - cdx * ady) +
            (cdx * cdx + cdy * cdy) * (adx * bdy - bdx * ady)
        );
    }

    function distanceSquared(a, b) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        return dx * dx + dy * dy;
    }

    function triangleArea2(a, b, c) {
        return orient2d(a.x, a.y, b.x, b.y, c.x, c.y);
    }

    function triangleArea(a, b, c) {
        return Math.abs(triangleArea2(a, b, c)) / 2;
    }

    function minTriangleAngleDegrees(a, b, c) {
        const ab = Math.hypot(b.x - a.x, b.y - a.y);
        const bc = Math.hypot(c.x - b.x, c.y - b.y);
        const ca = Math.hypot(a.x - c.x, a.y - c.y);
        if (ab < EPSILON || bc < EPSILON || ca < EPSILON) {
            return 0;
        }
        const angleA = Math.acos(clamp((ab * ab + ca * ca - bc * bc) / (2 * ab * ca), -1, 1));
        const angleB = Math.acos(clamp((ab * ab + bc * bc - ca * ca) / (2 * ab * bc), -1, 1));
        const angleC = Math.PI - angleA - angleB;
        return (Math.min(angleA, angleB, angleC) * 180) / Math.PI;
    }

    function barycentric(point, a, b, c) {
        const denominator = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
        if (Math.abs(denominator) < EPSILON) {
            return null;
        }
        const wa = ((b.y - c.y) * (point.x - c.x) + (c.x - b.x) * (point.y - c.y)) / denominator;
        const wb = ((c.y - a.y) * (point.x - c.x) + (a.x - c.x) * (point.y - c.y)) / denominator;
        return [wa, wb, 1 - wa - wb];
    }

    function projectionParameter(point, a, b) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lengthSquared = dx * dx + dy * dy;
        if (lengthSquared < EPSILON) {
            return 0;
        }
        return ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared;
    }

    function pointOnSegment(point, a, b) {
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length < EPSILON) {
            return false;
        }
        const cross = Math.abs((point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x));
        if (cross / length > 1e-6) {
            return false;
        }
        const t = projectionParameter(point, a, b);
        return t > 1e-9 && t < 1 - 1e-9;
    }

    function shuffle(values, rng) {
        const result = values.slice();
        for (let i = result.length - 1; i > 0; i -= 1) {
            const j = Math.floor(rng() * (i + 1));
            const temporary = result[i];
            result[i] = result[j];
            result[j] = temporary;
        }
        return result;
    }

    function distributeBoundary(total, rng) {
        const base = Math.floor(total / 3);
        const remainder = total % 3;
        const counts = [base, base, base];
        for (let i = 0; i < remainder; i += 1) {
            counts[i] += 1;
        }
        return shuffle(counts, rng);
    }

    function addBoundaryVertices(vertices, counts, cornerColors, rng) {
        const outer = OUTER_TRIANGLE.vertices;
        for (let edgeIndex = 0; edgeIndex < OUTER_TRIANGLE.edges.length; edgeIndex += 1) {
            const edge = OUTER_TRIANGLE.edges[edgeIndex];
            const a = outer[edge[0]];
            const b = outer[edge[1]];
            const count = counts[edgeIndex];
            for (let index = 0; index < count; index += 1) {
                const jitter = (rng() - 0.5) * (0.6 / count);
                const t = clamp((index + 0.5) / count + jitter, 0.04, 0.96);
                vertices.push({
                    id: vertices.length,
                    x: a.x + (b.x - a.x) * t,
                    y: a.y + (b.y - a.y) * t,
                    kind: 'boundary',
                    corner: null,
                    edgeIndex,
                    allowedColors: [cornerColors[edge[0]], cornerColors[edge[1]]].sort((x, y) => x - y),
                    fixedColor: null,
                });
            }
        }
    }

    function addInteriorVertices(vertices, count, preset, rng) {
        if (count <= 0) {
            return true;
        }

        const [a, b, c] = OUTER_TRIANGLE.vertices;
        const margin = preset.key === 'small' ? 0.1 : preset.key === 'large' ? 0.075 : 0.085;
        const outerArea = triangleArea(a, b, c);
        const availableArea = outerArea * (1 - 3 * margin) * (1 - 3 * margin);
        let minimumDistance = clamp(Math.sqrt(availableArea / count) * 0.62, 42, 165);
        const maximumAttempts = 12000;
        let placed = 0;
        let attempts = 0;

        while (placed < count && attempts < maximumAttempts) {
            attempts += 1;
            if (attempts % 1200 === 0) {
                minimumDistance *= 0.86;
            }

            const r1 = rng();
            const r2 = rng();
            const su = 1 - Math.sqrt(r1);
            const sv = Math.sqrt(r1) * (1 - r2);
            const sw = Math.sqrt(r1) * r2;
            const wa = margin + (1 - 3 * margin) * su;
            const wb = margin + (1 - 3 * margin) * sv;
            const wc = margin + (1 - 3 * margin) * sw;
            const point = {
                x: wa * a.x + wb * b.x + wc * c.x,
                y: wa * a.y + wb * b.y + wc * c.y,
            };

            let valid = true;
            for (const vertex of vertices) {
                if (distanceSquared(point, vertex) < minimumDistance * minimumDistance) {
                    valid = false;
                    break;
                }
            }
            if (!valid) {
                continue;
            }

            vertices.push({
                id: vertices.length,
                x: point.x,
                y: point.y,
                kind: 'interior',
                corner: null,
                edgeIndex: null,
                allowedColors: [0, 1, 2],
                fixedColor: null,
            });
            placed += 1;
        }

        return placed === count;
    }

    function makeCounterClockwise(a, b, c, points) {
        const orientation = orient2d(
            points[a].x,
            points[a].y,
            points[b].x,
            points[b].y,
            points[c].x,
            points[c].y,
        );
        if (Math.abs(orientation) < EPSILON) {
            return null;
        }
        return orientation > 0 ? [a, b, c] : [b, a, c];
    }

    function delaunayTriangulation(points) {
        const count = points.length;
        if (count < 3) {
            return [];
        }

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const point of points) {
            minX = Math.min(minX, point.x);
            minY = Math.min(minY, point.y);
            maxX = Math.max(maxX, point.x);
            maxY = Math.max(maxY, point.y);
        }

        const midX = (minX + maxX) / 2;
        const midY = (minY + maxY) / 2;
        const span = Math.max(maxX - minX, maxY - minY) || 1;
        const superPoints = [
            { x: midX - 20 * span, y: midY - span },
            { x: midX + 20 * span, y: midY - span },
            { x: midX, y: midY + 20 * span },
        ];

        const allPoints = points.concat(superPoints);
        let triangles = [makeCounterClockwise(count, count + 1, count + 2, allPoints)];

        for (let pointIndex = 0; pointIndex < count; pointIndex += 1) {
            const point = allPoints[pointIndex];
            const badTriangles = [];

            for (const triangle of triangles) {
                if (!triangle) {
                    continue;
                }
                const a = allPoints[triangle[0]];
                const b = allPoints[triangle[1]];
                const c = allPoints[triangle[2]];
                const determinant = inCircle(a.x, a.y, b.x, b.y, c.x, c.y, point.x, point.y);
                if (determinant > EPSILON) {
                    badTriangles.push(triangle);
                }
            }

            const badSet = new Set(badTriangles);
            const edgeCounts = new Map();
            const edgeValues = new Map();

            for (const triangle of badTriangles) {
                const edges = [
                    [triangle[0], triangle[1]],
                    [triangle[1], triangle[2]],
                    [triangle[2], triangle[0]],
                ];
                for (const edge of edges) {
                    const low = Math.min(edge[0], edge[1]);
                    const high = Math.max(edge[0], edge[1]);
                    const key = low + ':' + high;
                    edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
                    edgeValues.set(key, [low, high]);
                }
            }

            const boundaryEdges = [];
            for (const [key, edgeCount] of edgeCounts) {
                if (edgeCount === 1) {
                    boundaryEdges.push(edgeValues.get(key));
                }
            }

            triangles = triangles.filter((triangle) => !badSet.has(triangle));

            for (const edge of boundaryEdges) {
                const oriented = makeCounterClockwise(edge[0], edge[1], pointIndex, allPoints);
                if (oriented) {
                    triangles.push(oriented);
                }
            }
        }

        const unique = new Map();
        for (const triangle of triangles) {
            if (!triangle || triangle.some((index) => index >= count)) {
                continue;
            }
            const sorted = triangle.slice().sort((x, y) => x - y);
            unique.set(sorted.join(':'), triangle);
        }

        return Array.from(unique.values());
    }

    function buildAdjacency(board) {
        const vertexCount = board.vertices.length;
        const edgeMap = new Map();
        const vertexTriangles = Array.from({ length: vertexCount }, () => []);
        const neighbourSets = Array.from({ length: vertexCount }, () => new Set());

        for (const triangle of board.triangles) {
            const [a, b, c] = triangle.vertices;
            triangle.edges = [
                [Math.min(a, b), Math.max(a, b)],
                [Math.min(b, c), Math.max(b, c)],
                [Math.min(c, a), Math.max(c, a)],
            ];
            triangle.edgeIds = [];

            for (const vertex of triangle.vertices) {
                vertexTriangles[vertex].push(triangle.id);
            }

            for (const edge of triangle.edges) {
                const key = edge[0] + ':' + edge[1];
                let stored = edgeMap.get(key);
                if (!stored) {
                    stored = { id: edgeMap.size, a: edge[0], b: edge[1], triangles: [] };
                    edgeMap.set(key, stored);
                }
                stored.triangles.push(triangle.id);
                triangle.edgeIds.push(stored.id);
                neighbourSets[edge[0]].add(edge[1]);
                neighbourSets[edge[1]].add(edge[0]);
            }
        }

        board.edges = Array.from(edgeMap.values());
        board.vertexTriangles = vertexTriangles;
        board.vertexNeighbours = neighbourSets.map((neighbours) => Array.from(neighbours).sort((a, b) => a - b));
        board.boundaryEdges = board.edges.filter((edge) => edge.triangles.length === 1);
        board.interiorEdges = board.edges.filter((edge) => edge.triangles.length === 2);

        for (const triangle of board.triangles) {
            triangle.neighbours = triangle.edgeIds.map((edgeId) => {
                const edge = board.edges[edgeId];
                const other = edge.triangles.find((id) => id !== triangle.id);
                return other === undefined ? -1 : other;
            });
        }
    }

    function computeMetrics(board) {
        let area = 0;
        let minimumAngle = 180;
        let minimumVertexDistance = Infinity;

        for (const triangle of board.triangles) {
            const [a, b, c] = triangle.vertices.map((index) => board.vertices[index]);
            area += triangleArea(a, b, c);
            minimumAngle = Math.min(minimumAngle, minTriangleAngleDegrees(a, b, c));
        }

        for (let i = 0; i < board.vertices.length; i += 1) {
            for (let j = i + 1; j < board.vertices.length; j += 1) {
                minimumVertexDistance = Math.min(
                    minimumVertexDistance,
                    Math.sqrt(distanceSquared(board.vertices[i], board.vertices[j])),
                );
            }
        }

        const outer = board.outer.vertices;
        const outerArea = triangleArea(outer[0], outer[1], outer[2]);

        board.metrics = {
            vertexCount: board.vertices.length,
            edgeCount: board.edges.length,
            triangleCount: board.triangles.length,
            minAngle: minimumAngle,
            minVertexDistance: minimumVertexDistance,
            area,
            outerArea,
            eulerCharacteristic: board.vertices.length - board.edges.length + board.triangles.length,
        };
    }

    function finaliseBoard(vertices, triangles, preset, cornerColors, boundaryCounts) {
        const board = {
            size: preset.key,
            label: preset.label,
            target: preset.target,
            outer: OUTER_TRIANGLE,
            vertices,
            triangles: triangles.map((indices, id) => ({ id, vertices: indices.slice() })),
            corners: [0, 1, 2],
            cornerColors: cornerColors.slice(),
            boundaryCounts: boundaryCounts.slice(),
        };

        buildAdjacency(board);
        computeMetrics(board);
        return board;
    }

    function attemptBoard(preset, rng) {
        const cornerColors = shuffle([0, 1, 2], rng);
        const vertices = [];

        for (let corner = 0; corner < 3; corner += 1) {
            const point = OUTER_TRIANGLE.vertices[corner];
            vertices.push({
                id: corner,
                x: point.x,
                y: point.y,
                kind: 'corner',
                corner,
                edgeIndex: null,
                allowedColors: [cornerColors[corner]],
                fixedColor: cornerColors[corner],
            });
        }

        const boundaryCounts = distributeBoundary(preset.boundary, rng);
        addBoundaryVertices(vertices, boundaryCounts, cornerColors, rng);

        const interiorCount = preset.target - vertices.length;
        if (!addInteriorVertices(vertices, interiorCount, preset, rng)) {
            return null;
        }

        const triangles = delaunayTriangulation(vertices);
        if (!triangles.length) {
            return null;
        }

        const used = new Set();
        for (const triangle of triangles) {
            for (const index of triangle) {
                used.add(index);
            }
        }
        if (used.size !== vertices.length) {
            return null;
        }

        return finaliseBoard(vertices, triangles, preset, cornerColors, boundaryCounts);
    }

    function resolvePreset(options) {
        if (typeof options === 'string') {
            return SIZE_PRESETS[options] || SIZE_PRESETS.medium;
        }

        const key = options && options.size ? options.size : 'medium';
        const preset = SIZE_PRESETS[key] || SIZE_PRESETS.medium;
        return {
            key: preset.key,
            label: preset.label,
            target: options && Number.isFinite(options.target) ? options.target : preset.target,
            boundary:
                options && Number.isFinite(options.boundaryCount) ? options.boundaryCount : preset.boundary,
            minAngle: options && Number.isFinite(options.minAngle) ? options.minAngle : preset.minAngle,
        };
    }

    function generateTriangulation(options) {
        const settings = resolvePreset(options || {});
        const rng = (options && options.rng) || Math.random;
        const maximumAttempts = (options && options.maxAttempts) || 60;
        let best = null;

        for (let attempt = 0; attempt < maximumAttempts; attempt += 1) {
            const board = attemptBoard(settings, rng);
            if (!board) {
                continue;
            }

            const validation = validateTriangulation(board);
            if (!validation.ok) {
                continue;
            }

            if (
                board.metrics.minAngle >= settings.minAngle &&
                board.metrics.minVertexDistance >= 22 &&
                board.metrics.eulerCharacteristic === 1
            ) {
                board.attempts = attempt + 1;
                return board;
            }

            if (!best || board.metrics.minAngle > best.metrics.minAngle) {
                best = board;
            }
        }

        if (best) {
            const validation = validateTriangulation(best);
            if (validation.ok) {
                best.attempts = maximumAttempts;
                return best;
            }
        }

        throw new Error('Unable to generate a valid triangulation.');
    }

    function strictPointInTriangle(point, a, b, c) {
        const d1 = orient2d(a.x, a.y, b.x, b.y, point.x, point.y);
        const d2 = orient2d(b.x, b.y, c.x, c.y, point.x, point.y);
        const d3 = orient2d(c.x, c.y, a.x, a.y, point.x, point.y);
        return (d1 > EPSILON && d2 > EPSILON && d3 > EPSILON) || (d1 < -EPSILON && d2 < -EPSILON && d3 < -EPSILON);
    }

    function segmentsCrossProperly(a, b, c, d) {
        const d1 = orient2d(c.x, c.y, d.x, d.y, a.x, a.y);
        const d2 = orient2d(c.x, c.y, d.x, d.y, b.x, b.y);
        const d3 = orient2d(a.x, a.y, b.x, b.y, c.x, c.y);
        const d4 = orient2d(a.x, a.y, b.x, b.y, d.x, d.y);
        return (
            ((d1 > EPSILON && d2 < -EPSILON) || (d1 < -EPSILON && d2 > EPSILON)) &&
            ((d3 > EPSILON && d4 < -EPSILON) || (d3 < -EPSILON && d4 > EPSILON))
        );
    }

    function trianglesOverlap(first, second) {
        const firstVertices = first.vertices.map((index) => first.points[index]);
        const secondVertices = second.vertices.map((index) => second.points[index]);

        for (const point of firstVertices) {
            if (strictPointInTriangle(point, secondVertices[0], secondVertices[1], secondVertices[2])) {
                return true;
            }
        }
        for (const point of secondVertices) {
            if (strictPointInTriangle(point, firstVertices[0], firstVertices[1], firstVertices[2])) {
                return true;
            }
        }

        for (let i = 0; i < 3; i += 1) {
            for (let j = 0; j < 3; j += 1) {
                if (
                    segmentsCrossProperly(
                        firstVertices[i],
                        firstVertices[(i + 1) % 3],
                        secondVertices[j],
                        secondVertices[(j + 1) % 3],
                    )
                ) {
                    return true;
                }
            }
        }
        return false;
    }

    function validateTriangulation(board) {
        const errors = [];
        if (!board || !Array.isArray(board.vertices) || !Array.isArray(board.triangles)) {
            return { ok: false, errors: ['Board is missing vertices or triangles.'], stats: null };
        }

        const vertices = board.vertices;
        const triangles = board.triangles;
        const outer = OUTER_TRIANGLE.vertices;
        const outerArea = triangleArea(outer[0], outer[1], outer[2]);
        const edgeMap = new Map();
        const triangleKeys = new Set();
        const usedVertices = new Set();
        let areaSum = 0;
        let minimumAngle = 180;
        let minimumVertexDistance = Infinity;

        for (const vertex of vertices) {
            const weights = barycentric(vertex, outer[0], outer[1], outer[2]);
            if (!weights || weights.some((weight) => weight < -1e-6)) {
                errors.push('Vertex ' + vertex.id + ' lies outside the outer triangle.');
            }
        }

        for (let i = 0; i < vertices.length; i += 1) {
            for (let j = i + 1; j < vertices.length; j += 1) {
                minimumVertexDistance = Math.min(
                    minimumVertexDistance,
                    Math.sqrt(distanceSquared(vertices[i], vertices[j])),
                );
                if (distanceSquared(vertices[i], vertices[j]) < 1e-6) {
                    errors.push('Vertices ' + i + ' and ' + j + ' coincide.');
                }
            }
        }

        const points = vertices;
        for (const triangle of triangles) {
            if (
                !triangle.vertices ||
                triangle.vertices.length !== 3 ||
                new Set(triangle.vertices).size !== 3 ||
                triangle.vertices.some((index) => index < 0 || index >= vertices.length)
            ) {
                errors.push('Triangle ' + triangle.id + ' has invalid vertices.');
                continue;
            }

            const indices = triangle.vertices;
            const [a, b, c] = indices.map((index) => points[index]);
            const area2 = triangleArea2(a, b, c);
            if (Math.abs(area2) < EPSILON) {
                errors.push('Triangle ' + triangle.id + ' is degenerate.');
                continue;
            }
            if (area2 < 0) {
                errors.push('Triangle ' + triangle.id + ' is not counter-clockwise.');
            }

            areaSum += Math.abs(area2) / 2;
            minimumAngle = Math.min(minimumAngle, minTriangleAngleDegrees(a, b, c));

            const key = indices.slice().sort((x, y) => x - y).join(':');
            if (triangleKeys.has(key)) {
                errors.push('Triangle ' + triangle.id + ' is duplicated.');
            }
            triangleKeys.add(key);

            for (const index of indices) {
                usedVertices.add(index);
            }

            const edges = [
                [indices[0], indices[1]],
                [indices[1], indices[2]],
                [indices[2], indices[0]],
            ];
            for (const edge of edges) {
                const low = Math.min(edge[0], edge[1]);
                const high = Math.max(edge[0], edge[1]);
                const edgeKey = low + ':' + high;
                let stored = edgeMap.get(edgeKey);
                if (!stored) {
                    stored = { a: low, b: high, triangles: [] };
                    edgeMap.set(edgeKey, stored);
                }
                stored.triangles.push(triangle.id);
            }
        }

        if (usedVertices.size !== vertices.length) {
            errors.push('Not every vertex belongs to a triangle.');
        }

        for (const [key, edge] of edgeMap) {
            if (edge.triangles.length < 1 || edge.triangles.length > 2) {
                errors.push('Edge ' + key + ' is incident to ' + edge.triangles.length + ' triangles.');
            }
        }

        if (Math.abs(areaSum - outerArea) > outerArea * 1e-6) {
            errors.push('Triangle areas do not cover the outer triangle exactly.');
        }

        const euler = vertices.length - edgeMap.size + triangles.length;
        if (euler !== 1) {
            errors.push('Euler characteristic is ' + euler + ', expected 1.');
        }

        const expectedBoundaryEdges = new Set();
        for (let edgeIndex = 0; edgeIndex < OUTER_TRIANGLE.edges.length; edgeIndex += 1) {
            const edge = OUTER_TRIANGLE.edges[edgeIndex];
            const a = outer[edge[0]];
            const b = outer[edge[1]];
            const onEdge = [];

            for (let corner = 0; corner < 3; corner += 1) {
                if (edge.includes(corner)) {
                    onEdge.push({ vertex: vertices[corner], t: projectionParameter(vertices[corner], a, b) });
                }
            }
            for (const vertex of vertices) {
                if (vertex.kind === 'boundary' && vertex.edgeIndex === edgeIndex) {
                    onEdge.push({ vertex, t: projectionParameter(vertex, a, b) });
                }
            }

            onEdge.sort((first, second) => first.t - second.t);
            for (let i = 0; i < onEdge.length - 1; i += 1) {
                const low = Math.min(onEdge[i].vertex.id, onEdge[i + 1].vertex.id);
                const high = Math.max(onEdge[i].vertex.id, onEdge[i + 1].vertex.id);
                const key = low + ':' + high;
                expectedBoundaryEdges.add(key);
                const stored = edgeMap.get(key);
                if (!stored || stored.triangles.length !== 1) {
                    errors.push('Boundary edge ' + key + ' is missing or not on the hull.');
                }
            }
        }

        for (const [key, edge] of edgeMap) {
            if (edge.triangles.length === 1 && !expectedBoundaryEdges.has(key)) {
                errors.push('Unexpected hull edge ' + key + '.');
            }
        }

        for (const [key, edge] of edgeMap) {
            const a = vertices[edge.a];
            const b = vertices[edge.b];
            for (const vertex of vertices) {
                if (vertex.id !== edge.a && vertex.id !== edge.b && pointOnSegment(vertex, a, b)) {
                    errors.push('Vertex ' + vertex.id + ' creates a T-junction on edge ' + key + '.');
                }
            }
        }

        const trianglePoints = triangles.map((triangle) => ({
            vertices: triangle.vertices,
            points,
        }));
        for (let i = 0; i < trianglePoints.length; i += 1) {
            for (let j = i + 1; j < trianglePoints.length; j += 1) {
                if (trianglesOverlap(trianglePoints[i], trianglePoints[j])) {
                    errors.push('Triangles ' + i + ' and ' + j + ' overlap.');
                }
            }
        }

        for (const triangle of triangles) {
            if (!triangle.vertices || triangle.vertices.length !== 3) {
                continue;
            }
            const [a, b, c] = triangle.vertices.map((index) => points[index]);
            for (const vertex of vertices) {
                if (triangle.vertices.includes(vertex.id)) {
                    continue;
                }
                if (inCircle(a.x, a.y, b.x, b.y, c.x, c.y, vertex.x, vertex.y) > 1e-6) {
                    errors.push('Vertex ' + vertex.id + ' violates the Delaunay condition for triangle ' + triangle.id + '.');
                }
            }
        }

        return {
            ok: errors.length === 0,
            errors,
            stats: {
                vertexCount: vertices.length,
                edgeCount: edgeMap.size,
                triangleCount: triangles.length,
                minAngle: minimumAngle,
                minVertexDistance: minimumVertexDistance,
                area: areaSum,
                outerArea,
                eulerCharacteristic: euler,
                boundaryEdgeCount: expectedBoundaryEdges.size,
            },
        };
    }

    return {
        COLOUR_COUNT,
        OUTER_TRIANGLE,
        SIZE_PRESETS,
        mulberry32,
        generateTriangulation,
        validateTriangulation,
        delaunayTriangulation,
        triangleArea,
        triangleArea2,
        minTriangleAngleDegrees,
        barycentric,
        orient2d,
        inCircle,
    };
});
