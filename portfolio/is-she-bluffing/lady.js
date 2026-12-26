// Lady Renard, drawn from flat shapes. Everything that moves is a group with a data-part.
const Lady = (() => {
    const LOOKS = {
        fox: { hair: '#dd3a1b', light: '#f2603a', dark: '#a8230f', deep: '#5f0f08', brow: '#6a1b0e', disc: '#2a0c10', ring: '#a87a35', band: '#0b0a0c' },
        moon: { hair: '#dd3a1b', light: '#f2603a', dark: '#a8230f', deep: '#5f0f08', brow: '#6a1b0e', disc: '#f1dfbd', ring: '#d9001b', band: '#0b0a0c' },
        noir: { hair: '#1b171e', light: '#3a333f', dark: '#0b0a0c', deep: '#050506', brow: '#16110f', disc: '#d9001b', ring: '#ff5a4d', band: '#0b0a0c' },
    };
    const SKIN = { light: '#fbe3d0', shade: '#e9bea2', deep: '#cb9074', blush: '#ee8672' };
    const LIP = { up: '#ad0a1f', low: '#d5122a', shine: '#ff8f88', line: '#53050e' };
    const FUR = { light: '#f8efe2', mid: '#dcc7a8', dark: '#b39a7b' };
    const GLOVE = { black: '#0b0a0c', edge: '#77707d' };
    const BRASS = '#dcae55';
    const f1 = (x) => x.toFixed(1);
    const noise = (i) => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
    const curve = (a, b, c, d) => (t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); };

    /** The edge of a fur: soft spikes that lean along the way */
    function tufts(way, n, length, lean, seed = 0) {
        let d = '';
        for (let i = 0; i < n; i += 1) {
            const [ax, ay] = way(i / n);
            const [bx, by] = way((i + 1) / n);
            const [dx, dy] = [bx - ax, by - ay];
            const size = Math.hypot(dx, dy);
            const [nx, ny] = [dy / size, -dx / size];
            const long = length * (0.55 + 0.75 * noise(i + seed));
            const [tx, ty] = [ax + dx * (0.5 + lean) + nx * long, ay + dy * (0.5 + lean) + ny * long];
            d += `${i ? 'L' : 'M'}${f1(ax)} ${f1(ay)}Q${f1(ax + nx * long * 0.5)} ${f1(ay + ny * long * 0.5)} ${f1(tx)} ${f1(ty)}Q${f1(bx + nx * long * 0.25)} ${f1(by + ny * long * 0.25)} ${f1(bx)} ${f1(by)}`;
        }
        return d;
    }
    /** Single hairs inside the fur */
    function hairs(outer, inner, n, seed) {
        let d = '';
        for (let i = 0; i < n; i += 1) {
            const t = 0.2 + 0.74 * noise(3 * i + seed);
            const s = 0.22 + 0.62 * noise(5 * i + seed + 1);
            const [ox, oy] = outer(t);
            const [ix, iy] = inner(t);
            const [x, y] = [ox + (ix - ox) * s, oy + (iy - oy) * s];
            const [ux, uy] = outer(Math.min(1, t + 0.05));
            const [dx, dy] = [ox - ix, oy - iy];
            const size = Math.hypot(dx, dy) || 1;
            const long = 16 + 14 * noise(i + seed + 2);
            const [ex, ey] = [x + (dx / size) * long * 0.8 + (ux - ox) * 0.35, y + (dy / size) * long * 0.8 + (uy - oy) * 0.35];
            d += `M${f1(x)} ${f1(y)}Q${f1((x + ex) / 2 + (uy - oy) * 0.12)} ${f1((y + ey) / 2 - (ux - ox) * 0.12)} ${f1(ex)} ${f1(ey)}`;
        }
        return d;
    }

    const eye = (id) => `
        <path d="M-35-9C-24-31 8-31 28 4C8-15-14-18-35-9z" fill="#874352" opacity="0.8"/>
        <clipPath id="${id}"><path d="M-27-3C-17-14 6-15 25 7C12 14-13 14-27-3z"/></clipPath>
        <path d="M-27-3C-17-14 6-15 25 7C12 14-13 14-27-3z" fill="#fffaf2"/>
        <g clip-path="url(#${id})"><g data-part="gaze"><circle cx="-1" cy="-2" r="12.500" fill="#3f8a63"/><circle cx="-1" cy="-2" r="12.500" fill="none" stroke="#14382a" stroke-width="3"/><circle cx="-1" cy="-2" r="5.600" fill="#0b0a0c"/><circle cx="-5" cy="-5.500" r="2.900" fill="#fff"/><circle cx="3.500" cy="3" r="1.400" fill="#c9ecd9"/></g><path d="M-30-10C-16-14 6-14 27 7L26-24H-30z" fill="#2a0f1a55"/></g>
        <path d="M27 8C8-14-14-17-27-5C-33-7-41-12-47-19C-45-9-39-2-29 0C-16-11 6-9 27 8z" fill="#130b0f"/>
        <path d="M-33-6C-41-9-46-15-49-23C-42-17-35-13-27-10zM-25-9C-31-13-36-18-38-26C-32-20-26-16-18-13zM-15-13C-19-17-22-22-23-28C-18-22-13-18-6-16z" fill="#130b0f"/>
        <path d="M-27-2C-14 14 8 15 20 10" fill="none" stroke="#7c3b34" stroke-width="1.700" stroke-linecap="round"/>`;

    const MOUTHS = {
        smile: `<path d="M-33 98C-23 88-12 80-5 84C-2 85.500 2 85.500 5 84C13 80 26 86 37 91C22 99 9 100 0 100C-10 100-23 100-33 98z" fill="${LIP.up}"/><path d="M-31 99C-15 102 15 102 35 92C28 111 13 120 0 120C-13 120-25 112-31 99z" fill="${LIP.low}"/><path d="M-11 108C-5 105 7 105 14 106C8 111-6 112-11 108z" fill="${LIP.shine}"/><path d="M-37 97C-19 103 15 103 41 88" fill="none" stroke="${LIP.line}" stroke-width="2.500" stroke-linecap="round"/><path d="M45 81c4 4 4 9 0 13" fill="none" stroke="${SKIN.deep}" stroke-width="2.200" stroke-linecap="round"/>`,
        grin: `<path d="M-41 90C-28 86-13 79-5 82.500C-2 84 2 84 5 82.500C13 79 28 86 43 85C33 114 15 124 0 124C-15 124-31 116-41 90z" fill="${LIP.low}"/><path d="M-33 93C-17 91 17 91 36 89C27 107 13 113 0 113C-13 113-26 108-33 93z" fill="#fffaf2"/><path d="M-41 90C-28 86-13 79-5 82.500C-2 84 2 84 5 82.500C13 79 28 86 43 85C25 93-20 95-41 90z" fill="${LIP.up}"/><path d="M-47 85c-4 3-4 9-1 12M49 80c4 4 4 9 1 13" fill="none" stroke="${SKIN.deep}" stroke-width="2.200" stroke-linecap="round"/>`,
        oh: `<path d="M-17 101C-17 88-8 83-3 85.500C-1 86.500 1 86.500 3 85.500C8 83 17 88 17 101C17 114 9 122 0 122S-17 114-17 101z" fill="${LIP.low}"/><path d="M-9 102C-9 95-5 92 0 92S9 95 9 102C9 110 5 113 0 113S-9 110-9 102z" fill="#4a0710"/>`,
    };
    const BROWS = { smile: [0, -9], grin: [-3, -5], oh: [-13, -13] };

    const outerL = curve([-62, 236], [-150, 190], [-330, 250], [-345, 480]);
    const innerL = curve([-22, 300], [-80, 320], [-128, 390], [-140, 480]);
    const outerR = curve([62, 236], [150, 190], [330, 250], [345, 480]);
    const innerR = curve([22, 300], [80, 320], [128, 390], [140, 480]);

    /** A finger: a thick line with a lighter edge, so that it can be seen on black and on white */
    const finger = (d, w) => `<path d="${d}" fill="none" stroke="${GLOVE.edge}" stroke-width="${w + 5}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const inside = (d, w) => `<path d="${d}" fill="none" stroke="${GLOVE.black}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

    /** The whole lady around the middle of her face. Options: look, mouth, cup (0 low … 1 at her lips) */
    function draw({ look = 'fox', mouth = 'smile', cup = 0, id = 'lady' } = {}) {
        const c = LOOKS[look];
        const pearl = (x, y, r) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="#fffaf2"/><circle cx="${f1(x + r * 0.2)}" cy="${f1(y + r * 0.25)}" r="${f1(r * 0.72)}" fill="#ead9c6"/><circle cx="${f1(x - r * 0.25)}" cy="${f1(y - r * 0.3)}" r="${f1(r * 0.42)}" fill="#fff"/>`;
        const strand = (w, deep, n, r) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return pearl(-w + 2 * w * t, 222 + 4 * deep * t * (1 - t) - 6 * Math.abs(2 * t - 1), r); }).join('');
        const fingers = [['M176 250C170 190 196 158 226 146', 15], ['M170 262C140 280 116 274 108 256', 19], ['M172 246C142 262 108 256 100 238', 20], ['M170 228C146 240 108 238 96 222', 21]];
        return `
        <g data-part="feather"><path d="M60-150C70-262 142-372 246-404C262-316 208-206 92-138z" fill="#e3122b"/><path d="M92-138C208-206 262-316 246-404C222-300 162-206 74-142z" fill="#a30a1c"/>
            <path d="M74-142C160-206 222-300 246-404" fill="none" stroke="#ff8a7a" stroke-width="3"/><path d="M188-232L230-262M166-206L206-226M206-262L246-300M98-214L104-196M112-262L124-222M140-308L150-256M178-346L180-292" stroke="#5f0410" stroke-width="2.500" stroke-linecap="round" opacity="0.8"/></g>
        <path d="M-128-90C-140 0-124 96-92 132C-66 154 66 154 92 132C124 96 140 0 128-90z" fill="${c.deep}"/>
        <path d="M-40 118C-39 190-46 224-84 254L0 350L84 254C46 224 39 190 40 118z" fill="${SKIN.shade}"/>
        <path d="M-40 118C-40 158-42 186-50 206C-14 196 28 176 41 142L40 118z" fill="${SKIN.deep}"/>
        <path d="M-30 300C-70 330-118 390-130 480H130C118 390 70 330 30 300L0 344z" fill="#0b0a0c"/>
        <g data-part="jewels">${strand(46, 13, 15, 5.2)}${strand(66, 32, 21, 5.8)}</g>
        <path d="${tufts(outerL, 21, 34, 0.35)}L-140 480C-128 390-80 320-22 300z" fill="${FUR.light}"/>
        <path d="${tufts(outerR, 21, 34, 0.35, 40)}L140 480C128 390 80 320 22 300z" fill="${FUR.mid}"/>
        <path d="${tufts((t) => innerL(1 - t), 13, -24, 0.3, 7)}L-60 300L-190 480z" fill="${FUR.light}"/>
        <path d="${tufts((t) => innerR(1 - t), 13, 24, 0.3, 9)}L60 300L190 480z" fill="${FUR.mid}"/>
        <path d="${hairs(outerL, innerL, 80, 11)}" fill="none" stroke="${FUR.mid}" stroke-width="3" stroke-linecap="round"/><path d="${hairs(outerL, innerL, 34, 71)}" fill="none" stroke="${FUR.dark}" stroke-width="2.400" stroke-linecap="round"/>
        <path d="${hairs(outerR, innerR, 60, 31)}" fill="none" stroke="${FUR.light}" stroke-width="3" stroke-linecap="round"/><path d="${hairs(outerR, innerR, 44, 91)}" fill="none" stroke="${FUR.dark}" stroke-width="2.400" stroke-linecap="round"/>
        <g data-part="face">
            <path d="M-97-70C-103-6-100 42-82 84C-66 122-27 162 0 162S66 122 82 84C100 42 103-6 97-70C92-172-92-172-97-70z" fill="${SKIN.light}"/>
            <path d="M97-70C103-6 100 42 82 84C66 122 27 162 0 162C24 150 44 124 55 98C62 80 72 62 74 38C78 6 80-36 72-80z" fill="${SKIN.shade}" opacity="0.8"/>
            <path d="M-97-62C-60-44 60-44 97-62L98-42C60-26-60-26-98-42z" fill="${SKIN.deep}" opacity="0.5"/>
            <path d="M-92 34C-78 58-60 74-36 82C-58 88-82 74-90 50z" fill="${SKIN.blush}" opacity="0.4"/><path d="M92 34C78 58 60 74 38 82C58 88 82 74 90 50z" fill="${SKIN.blush}" opacity="0.34"/>
            <path d="M7-12C10 14 13 36 17 51C18 62 9 66 1 64C7 58 9 50 7 36z" fill="${SKIN.shade}"/>
            <path d="M-13 60c1 6 7 6 11 3M4 63c4 3 10 2 11-4" fill="none" stroke="${SKIN.deep}" stroke-width="2.600" stroke-linecap="round"/>
            <g data-part="eyes"><g transform="translate(-47 4)">${eye(`${id}-l`)}</g><g transform="translate(47 4) scale(-1 1)">${eye(`${id}-r`)}</g></g>
            <path data-part="brow-left" d="M-20-26C-38-43-64-47-93-24C-66-38-42-35-22-19z" fill="${c.brow}" transform="translate(0 ${BROWS[mouth][0]})"/>
            <path data-part="brow-right" d="M20-26C38-45 64-51 93-26C66-41 42-36 22-19z" fill="${c.brow}" transform="translate(0 ${BROWS[mouth][1]})"/>
            <g data-part="mouth">${MOUTHS[mouth]}</g>
            <circle cx="-51" cy="80" r="2.700" fill="#5a2a22"/>
        </g>
        <g data-part="hair">
            <path d="M34-194C-70-212-168-150-162-52C-160-26-148-12-150 12C-152 40-140 48-136 72C-132 100-112 122-62 112C-52 109-50 100-57 97C-80 100-94 82-97 58C-100 30-104 10-102-14C-100-40-84-60-62-76C-30-96 20-104 44-128C62-102 96-84 102-40C106-6 102 30 98 58C95 82 82 98 60 98C52 100 54 110 64 112C112 120 130 98 135 70C139 48 152 40 150 12C148-12 160-26 162-52C166-132 110-190 34-194z" fill="${c.hair}"/>
            <path d="M34-194C-70-212-168-150-162-52C-160-30-150-14-149 4C-128-40-96-64-58-84C-20-102 24-112 44-128C40-150 38-172 34-194z" fill="${c.light}" opacity="0.55"/>
            <path d="M30-176C-40-184-112-150-134-88C-100-132-30-150 36-150zM36-146C-30-140-100-116-140-52C-104-96-34-116 40-130zM-146-2C-138 24-126 40-122 66C-118 88-104 100-84 104C-104 82-108 60-110 34C-112 12-122-4-146-2z" fill="${c.dark}"/>
            <path d="M52-176C104-168 140-128 142-74C124-122 92-142 48-150zM146-2C138 24 126 40 122 66C118 88 104 100 86 104C104 82 108 60 110 34C112 12 122-4 146-2zM48-138C90-122 124-92 132-44C112-88 84-108 50-122z" fill="${c.dark}"/>
            <path d="M34-194C36-172 40-150 44-128" fill="none" stroke="${c.deep}" stroke-width="3.500"/>
        </g>
        <g data-part="band"><path d="M-160-78C-104-106 104-106 160-78L158-46C104-74-104-74-158-46z" fill="${c.band}"/><path d="M-160-76C-104-104 104-104 160-76M-158-48C-104-76 104-76 158-48" fill="none" stroke="${BRASS}" stroke-width="3"/>${Array.from({ length: 17 }, (_, i) => { const t = (i + 1) / 18; const x = -158 + 316 * t; return x > 62 && x < 124 ? '' : `<path d="M${f1(x)} ${f1(-62 - 84 * t * (1 - t) - 6)}l4 6-4 6-4-6z" fill="${BRASS}"/>`; }).join('')}
            <g transform="translate(92 -84) rotate(10) scale(1.12)"><path d="M0-32L28-6L17 24L0 36L-17 24L-28-6z" fill="${BRASS}"/><path d="M-23-21L-10-14H10L23-21L21 2L0 25L-21 2z" fill="#d9001b"/><path d="M-21 2C-10-2-4 6 0 14C4 6 10-2 21 2L0 25z" fill="#fffaf2"/><path d="M-12-2l8 3M12-2l-8 3" stroke="#0b0a0c" stroke-width="3" stroke-linecap="round"/><circle cx="0" cy="22" r="3.200" fill="#0b0a0c"/></g></g>
        <g data-part="jewels"><path d="M-92 112l-9 14 9 40 9-40zM92 112l9 14-9 40-9-40z" fill="${BRASS}"/><path d="M-92 124l-4 6 4 20 4-20zM92 124l4 6-4 20-4-20z" fill="#d9001b"/></g>
        <g data-part="cup" style="transform:${cupAt(cup)}">
            <path d="M188 262C206 330 236 420 262 520L330 760H424L352 520C322 420 286 320 244 236z" fill="${GLOVE.black}" stroke="${GLOVE.edge}" stroke-width="3"/>
            <path d="M56 206C98 192 112 246 46 258" fill="none" stroke="#fffaf2" stroke-width="12" stroke-linecap="round"/>
            ${fingers.map(([d, w]) => finger(d, w)).join('')}
            <path d="M166 214C186 198 226 204 244 236C250 262 226 288 200 286C178 284 160 270 160 250z" fill="${GLOVE.black}" stroke="${GLOVE.edge}" stroke-width="3"/>
            ${fingers.map(([d, w], i) => (i ? finger(d, w) : '') + inside(d, w)).join('')}
            <path d="M158 222C172 206 204 204 222 220L232 262C214 284 176 280 162 256z" fill="${GLOVE.black}"/>
            ${finger('M184 214C160 196 124 192 100 200', 20)}${inside('M190 220C160 196 124 192 100 200', 20)}
            <path d="M194 288C210 274 232 262 254 258L264 284C242 288 222 298 206 312z" fill="${BRASS}"/><path d="M202 300C218 286 238 276 259 271" fill="none" stroke="#0b0a0c" stroke-width="3"/>
            <path d="M-74 188C-72 252-42 284 0 284S72 252 74 188z" fill="#fffaf2"/><path d="M30 281C58 268 73 238 74 188H54C54 238 47 266 30 281z" fill="#e2d3c2"/><path d="M-71 218C-24 230 24 230 71 218L69 231C24 243-24 243-69 231z" fill="#d9001b"/><path d="M-70 235C-24 247 24 247 70 235" fill="none" stroke="${BRASS}" stroke-width="2.500"/>
            <ellipse cx="0" cy="188" rx="74" ry="12.500" fill="#fffaf2"/><ellipse cx="0" cy="189" rx="66" ry="9" fill="#93390f"/><path d="M-60 187C-40 181 0 180 20 181C-10 184-40 187-58 191z" fill="#b95a24"/>
        </g>`;
    }
    /** Changes the face of a lady who is already on the page */
    function face(svg, mouth) {
        svg.querySelector('[data-part="mouth"]').innerHTML = MOUTHS[mouth];
        svg.querySelector('[data-part="brow-left"]').setAttribute('transform', `translate(0 ${BROWS[mouth][0]})`);
        svg.querySelector('[data-part="brow-right"]').setAttribute('transform', `translate(0 ${BROWS[mouth][1]})`);
    }
    /** Lifts the cup: 0 is low, 1 is at her lips */
    const cupAt = (cup) => `translate(${f1(34 * (1 - cup))}px, ${f1(78 - 180 * cup)}px)`;
    return { draw, face, cupAt };
})();
if (typeof module !== 'undefined') module.exports = Lady;
