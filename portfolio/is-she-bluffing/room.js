// The tea club at midnight: flat shapes, 1200 by 720. What a night changes is drawn again, the rest stays.
const Room = (() => {
    const N = '#0b0a0c';
    const WINE = '#1b0a0e';
    const WINE2 = '#2a0c10';
    const CREAM = '#fffaf2';
    const MOON = '#f3e2c1';
    const RED = '#d9001b';
    const BRASS = '#dcae55';
    const SOFT = '#cfc4b8';
    const SKIN = '#f3c9ac';
    const SHADE = '#dda587';
    const GREY = '#77707d';
    const WOOD = '#6b3522';
    const TEA = '#a3441a';

    const LADY = { x: 600, y: 262, size: 0.6 };
    const CUP_X = (i) => 326 + 76 * i;
    const CUP_Y = 548;

    // --- Walls, floor, window ---
    const fan = (x, y, r) => `<path d="${[-72, -48, -24, 0, 24, 48, 72].map((a) => `M${x} ${y}l${(r * Math.sin((a * Math.PI) / 180)).toFixed(1)} ${(-r * Math.cos((a * Math.PI) / 180)).toFixed(1)}`).join('')}M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}M${x - r * 0.62} ${y}A${r * 0.62} ${r * 0.62} 0 0 1 ${x + r * 0.62} ${y}"/>`;
    const walls = () => `<rect x="-600" y="-900" width="2400" height="2600" fill="${WINE}"/>
        <g fill="none" stroke="${BRASS}" stroke-width="1.5" opacity="0.28">${Array.from({ length: 10 }, (_, line) => Array.from({ length: 16 }, (__, i) => fan((i - 3) * 150 + (line % 2) * 75 - 30, 120 + (line - 6) * 130, 70)).join('')).join('')}</g>
        <path d="M-600 14h2400M-600 24h2400" stroke="${BRASS}" stroke-width="2.5"/>
        <rect x="-600" y="505" width="2400" height="80" fill="${WINE2}"/><path d="M-600 505h2400M-600 515h2400" stroke="${BRASS}" stroke-width="2.5"/>`;
    function floor() {
        const top = 585;
        const bands = [585, 602, 624, 652, 688, 732, 786, 852, 932, 1030, 1150, 1300, 1480, 1700];
        const at = (i, y) => 600 + (i * 74 * (y - 430)) / (top - 430);
        let tiles = '';
        for (let r = 0; r < bands.length - 1; r += 1) {
            for (let i = -24; i < 24; i += 1) {
                if ((i + r) % 2) continue;
                const [a, b] = [bands[r], bands[r + 1]];
                tiles += `M${at(i, a).toFixed(0)} ${a}L${at(i + 1, a).toFixed(0)} ${a}L${at(i + 1, b).toFixed(0)} ${b}L${at(i, b).toFixed(0)} ${b}z`;
            }
        }
        return `<rect x="-600" y="${top}" width="2400" height="1200" fill="${N}"/><path d="${tiles}" fill="#3a2a30"/><path d="M-600 ${top}h2400" stroke="${BRASS}" stroke-width="3"/>`;
    }
    const nightWindow = () => `<circle cx="600" cy="250" r="232" fill="${WINE2}"/>
        <path d="${Array.from({ length: 25 }, (_, i) => { const a = Math.PI + (i * Math.PI) / 24; return `M${(600 + 214 * Math.cos(a)).toFixed(0)} ${(250 + 214 * Math.sin(a)).toFixed(0)}L${(600 + 232 * Math.cos(a)).toFixed(0)} ${(250 + 232 * Math.sin(a)).toFixed(0)}`; }).join('')}" stroke="${BRASS}" stroke-width="2"/>
        <circle cx="600" cy="250" r="214" fill="${N}" stroke="${BRASS}" stroke-width="7"/><circle cx="600" cy="250" r="200" fill="none" stroke="${BRASS}" stroke-width="2"/>
        <g fill="${CREAM}">${[[428, 190], [452, 330], [470, 118], [528, 70], [682, 64], [742, 120], [778, 208], [762, 322], [418, 262], [724, 388], [488, 396]].map(([x, y], i) => `<path d="M${x} ${y - 6}l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" opacity="${i % 2 ? 0.7 : 1}"/>`).join('')}</g>
        <circle class="aura" cx="600" cy="236" r="162" fill="${BRASS}" opacity="0"/><circle class="moon-face" cx="600" cy="236" r="162" fill="${MOON}"/>${[[506, 190, 17], [486, 270, 10], [700, 180, 13], [716, 266, 19], [558, 100, 8], [680, 330, 9]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e6d1a9"/>`).join('')}
        <circle cx="600" cy="236" r="174" fill="none" stroke="${RED}" stroke-width="2.5"/>`;

    // --- The kitchen door ---
    const door = () => `<path d="M22 590V200Q81 130 140 200V590z" fill="${MOON}"/>
        <g fill="#c99a63"><rect x="34" y="300" width="94" height="8"/><path d="M42 300v-24q14-10 28 0v24zM82 300v-34h14v-10h8v10h14v34z"/><rect x="40" y="420" width="88" height="10"/><path d="M48 430h8v160h-8zM112 430h8v160h-8z"/><path d="M58 420c0-30 40-30 40 0zM98 404l16-8 3 6-14 10z"/><path d="M74 392h8v-6h-8z"/></g>
        <path d="M22 590V200Q81 130 140 200V590" fill="none" stroke="${BRASS}" stroke-width="9"/><path d="M10 590V196Q81 112 152 196V590" fill="none" stroke="${BRASS}" stroke-width="2"/>
        <path d="M22 204L-24 180V640L22 590z" fill="${WOOD}" stroke="${BRASS}" stroke-width="3"/><circle cx="10" cy="398" r="5" fill="${BRASS}"/>
        <path d="M22 590H140L184 690H2z" fill="${MOON}" opacity="0.16"/>`;

    // --- The mirror ---
    const FRAME = 'M250 140H330L350 164V316L330 340H250L230 316V164z';
    function mirror(kind) {
        const glass = {
            kitchen: `<rect x="230" y="140" width="120" height="200" fill="${MOON}"/><path d="M230 140h120v62h-120z" fill="#e6c995"/>
                <path d="M234 268h112v10h-112zM244 278h7v62h-7zM329 278h7v62h-7z" fill="${WOOD}"/>
                <path d="M252 268v-40l-6-8 12-6h24v10c10 0 12 8 12 18v26z" fill="${CREAM}" stroke="${N}" stroke-width="2.500"/><path d="M294 236c16-4 16 24-1 20" fill="none" stroke="${N}" stroke-width="3"/><path d="M252 244h42v10h-42z" fill="${RED}"/>
                <g fill="${CREAM}" stroke="${N}" stroke-width="2"><path d="M300 254h18l-3 14h-12zM322 254h18l-3 14h-12z"/></g>`,
            fireplace: `<rect x="230" y="140" width="120" height="200" fill="#2c1b33"/><path d="M234 214h112v14h-112z" fill="${SOFT}"/><path d="M242 228h96v96h-96z" fill="#8a6a60"/><path d="M256 324v-56q34-34 68 0v56z" fill="${N}"/>
                <path d="M270 320c-6-26 14-26 12-46c16 10 12 24 20 28c2-8 6-10 8-12c6 14 6 26-2 30z" fill="${RED}"/><path d="M280 320c-2-12 6-14 8-24c8 10 14 14 8 24z" fill="${BRASS}"/><path d="M276 214v-16h30v16z M286 198a6 6 0 1 0 10 0z" fill="${BRASS}"/>`,
            back: `<rect x="230" y="140" width="120" height="200" fill="${WOOD}"/><path d="M260 140v200M290 140v200M320 140v200" stroke="#4a2316" stroke-width="3"/><path d="M252 204L290 168L328 204" fill="none" stroke="${SOFT}" stroke-width="3"/><circle cx="290" cy="168" r="6" fill="${BRASS}"/><rect x="262" y="248" width="56" height="30" fill="${MOON}"/>`,
        }[kind];
        return `<clipPath id="room-glass"><path d="${FRAME}"/></clipPath><g clip-path="url(#room-glass)">${glass}${kind === 'back' ? '' : `<path d="M230 232L300 140h22L230 262z" fill="${CREAM}" opacity="0.16"/>`}</g>
            <path d="${FRAME}" fill="none" stroke="${BRASS}" stroke-width="9"/><path d="M244 130h92M258 120h64M244 350h92" stroke="${BRASS}" stroke-width="3"/>`;
    }

    // --- The man who serves ---
    function butler(kind) {
        const isWaiter = kind === 'waiter';
        const coat = isWaiter ? CREAM : N;
        const edge = isWaiter ? '#cdbfae' : GREY;
        const hair = isWaiter ? '#d9a441' : '#2d2430';
        return `<g transform="translate(188 0)">
            <path d="M-30 508h24l-2 148h-20zM6 508h24l-2 148h-20z" fill="${isWaiter ? '#2d2430' : N}" stroke="${GREY}" stroke-width="2"/><path d="M-36 654h32v12h-38q0-9 6-12zM6 654h30q8 3 8 12H6z" fill="${N}" stroke="${GREY}" stroke-width="2"/>
            <path d="M-44 376C-54 430-52 480-40 520H-30L-10 484H10L30 520H40C52 480 54 430 44 376C28 362-28 362-44 376z" fill="${coat}" stroke="${edge}" stroke-width="2.500"/>
            ${isWaiter ? `<path d="M-42 500h84" stroke="${edge}" stroke-width="2"/><g fill="${BRASS}"><circle cx="-12" cy="420" r="4"/><circle cx="-12" cy="446" r="4"/><circle cx="14" cy="420" r="4"/><circle cx="14" cy="446" r="4"/></g>` : `<path d="M-15 366L0 448L15 366z" fill="${CREAM}"/><path d="M-20 368L-4 440L-26 396zM20 368L4 440L26 396z" fill="#1d1a22" stroke="${GREY}" stroke-width="1.500"/>`}
            <path d="M0 376l-13-8v17zM0 376l13-8v17z" fill="${isWaiter ? N : RED}"/>
            <path d="M-9 352h18v16q-9 7-18 0z" fill="${SHADE}"/><ellipse cy="326" rx="27" ry="33" fill="${SKIN}"/><path d="M-27 326a5 8 0 0 0 0 10zM27 326a5 8 0 0 1 0 10z" fill="${SKIN}"/>
            <path d="M-28 322C-34 282 34 282 28 322C20 306 10 302-2 302C-14 304-22 308-28 322z" fill="${hair}"/>
            <g data-part="butler-brow"><path d="M5 314q9-6 18-1" fill="none" stroke="${hair}" stroke-width="4" stroke-linecap="round"/></g><path d="M-23 316q9-4 18 0" fill="none" stroke="${hair}" stroke-width="4" stroke-linecap="round"/>
            <circle cx="-12" cy="326" r="3" fill="${N}"/><circle cx="12" cy="326" r="3" fill="${N}"/><path d="M-1 326l-4 14h7" fill="none" stroke="${SHADE}" stroke-width="2.500"/>
            ${isWaiter ? `<path d="M-19 347q10-10 19-1q9-9 19 1q-10 6-19 2q-9 4-19-2z" fill="${hair}"/>` : `<path d="M-9 348h18" stroke="#8e4038" stroke-width="3" stroke-linecap="round"/>`}
            <path d="M38 382C66 400 70 432 56 446L20 448V430L44 426C46 412 38 402 30 396z" fill="${coat}" stroke="${edge}" stroke-width="2.500"/>
            <ellipse cx="34" cy="428" rx="52" ry="7" fill="${BRASS}"/><path d="M4 424l-3-20h22l-3 20zM40 424l-3-20h22l-3 20z" fill="${CREAM}" stroke="${GREY}" stroke-width="2"/><circle cx="20" cy="439" r="9" fill="${isWaiter ? CREAM : SKIN}" stroke="${edge}" stroke-width="1.500"/>
            ${kind === 'list' ? `<path d="M-42 384C-70 414-74 444-60 460L-46 454C-52 440-46 424-34 412z" fill="${coat}" stroke="${edge}" stroke-width="2.500"/><g transform="rotate(-8 -58 480)"><rect x="-84" y="448" width="52" height="68" fill="${CREAM}" stroke="${N}" stroke-width="2"/><g stroke="${N}" stroke-width="3.500">${[0, 1, 2, 3].map((i) => `<path d="M-76 ${461 + i * 14}h6M-64 ${461 + i * 14}h24"/>`).join('')}</g></g><circle cx="-52" cy="454" r="9" fill="${SKIN}"/>`
        : `<path d="M-42 384C-64 424-62 468-52 496L-38 492C-44 462-42 436-32 410z" fill="${coat}" stroke="${edge}" stroke-width="2.500"/><circle cx="-44" cy="501" r="9" fill="${isWaiter ? CREAM : SKIN}"/>`}
        </g>`;
    }

    // --- Piano, pianist and cat ---
    function piano() {
        return `<path d="M918 470C912 432 940 420 976 420C1026 420 1028 458 1072 460H1122V530H918z" fill="${N}" stroke="${BRASS}" stroke-width="3.500"/>
            <path d="M918 484H1122M918 514H1122" stroke="${BRASS}" stroke-width="2"/>
            <path d="M934 530L926 654H944L956 530zM1054 530L1068 654H1086L1076 530z" fill="${N}" stroke="${BRASS}" stroke-width="2.500"/>
            <path d="M999 530V628M1013 530V628" stroke="${BRASS}" stroke-width="3"/><path d="M984 628h44v11h-44z" fill="${BRASS}"/>
            <path d="M1062 438l8 22M1052 436h36l6 26h-34z" fill="${MOON}" stroke="${N}" stroke-width="2"/>
            <rect x="1076" y="482" width="70" height="28" fill="${CREAM}" stroke="${N}" stroke-width="2.500"/><path d="M1086 482v28M1096 482v28M1106 482v28M1116 482v28M1126 482v28M1136 482v28" stroke="${N}" stroke-width="1.500"/><path d="M1086 482v15M1096 482v15M1116 482v15M1126 482v15M1136 482v15" stroke="${N}" stroke-width="5.500"/>`;
    }
    function pianist(kind) {
        const stool = `<path d="M1136 572h58v14h-58zM1144 586l-6 72h8l8-72zM1176 586l8 72h8l-6-72z" fill="${WOOD}" stroke="${BRASS}" stroke-width="2"/>`;
        if (kind === 'gone') return stool;
        const isClosed = kind === 'closed';
        return `${stool}<path d="M1146 556h38v22h-64l-6 76h-18l8-92q4-8 14-8z" fill="${N}" stroke="${GREY}" stroke-width="2"/><path d="M1094 650h22v12h-30q0-9 8-12z" fill="${N}" stroke="${GREY}" stroke-width="2"/>
            <path d="M1142 432C1178 436 1192 500 1186 572H1138C1132 520 1124 470 1142 432z" fill="#2c2440" stroke="${GREY}" stroke-width="2.500"/>
            <g transform="translate(1152 400) ${isClosed ? 'rotate(10)' : ''}"><ellipse rx="27" ry="32" fill="${SKIN}"/><path d="M-27-4C-34-44 36-46 30 2C28 18 24 24 18 26C24 4 14-14-4-18C-14-14-20-12-27-4z" fill="#8a3514"/>
                ${isClosed ? `<path d="M-23-2q6 6 12 0M-3-2q6 6 12 0" fill="none" stroke="${N}" stroke-width="3" stroke-linecap="round"/>` : `<ellipse cx="-17" cy="-3" rx="6.500" ry="5" fill="${CREAM}" stroke="${N}" stroke-width="1.500"/><ellipse cx="1" cy="-3" rx="6.500" ry="5" fill="${CREAM}" stroke="${N}" stroke-width="1.500"/><circle cx="-20" cy="-3" r="3" fill="${N}"/><circle cx="-2" cy="-3" r="3" fill="${N}"/>`}
                <path d="M-23-12q7-4 12-1M-5-13q7-3 12 1" fill="none" stroke="#5a2410" stroke-width="3" stroke-linecap="round"/><path d="M-14 0l-8 11h8" fill="none" stroke="${SHADE}" stroke-width="2.500"/><path d="M-19 19q8 ${isClosed ? 7 : 1} 17 0" fill="none" stroke="#8e4038" stroke-width="3" stroke-linecap="round"/></g>
            <path d="M1150 446C1140 480 1118 488 1096 484" fill="none" stroke="${GREY}" stroke-width="21" stroke-linecap="round"/><path d="M1150 446C1140 480 1118 488 1096 484" fill="none" stroke="#2c2440" stroke-width="16" stroke-linecap="round"/><ellipse cx="1090" cy="483" rx="11" ry="8" fill="${SKIN}"/>`;
    }
    const cat = () => `<g transform="translate(972 410)"><path d="M46 8c24 4 34 20 26 40c-6 2-8-4-6-8c4-12-4-20-22-20z" fill="#e58a3c"/>
        <path d="M-50 12C-56-24 36-40 54-6C62 8 52 14 38 14H-40z" fill="#e58a3c"/><path d="M-4-24l4 14M14-25l3 14M32-19v12" stroke="#a9561f" stroke-width="5" stroke-linecap="round"/>
        <path d="M-58-4l-6-28 17 11h14l15-11-4 30c-2 18-34 18-36-2z" fill="#f0a35c"/><path d="M-50-2q6 5 10 0M-34-2q6 5 10 0M-40 8h6" fill="none" stroke="${N}" stroke-width="2.500" stroke-linecap="round"/><path d="M-46 14h70" stroke="#a9561f" stroke-width="3"/></g>`;

    // --- The table and what stands on it ---
    const table = () => `<path d="M290 488H904L920 578H274z" fill="${CREAM}"/><path d="M274 578H920L928 668Q887 680 846 668Q805 656 764 668Q723 680 682 668Q641 656 600 668Q559 680 518 668Q477 656 436 668Q395 680 354 668Q313 656 266 668z" fill="#e9dfd0"/>
        <path d="M354 582l-4 82M518 582v82M682 582v82M846 582l4 82" stroke="#d3c5b2" stroke-width="5"/><path d="M274 578H920" stroke="${BRASS}" stroke-width="2.500"/>`;
    const drop = (isMilk, x, y, size = 1) => `<g transform="translate(${x} ${y}) scale(${size})"><path d="M0-17C6-8 12-1 12 5a12 12 0 0 1-24 0C-12-1-6-8 0-17z" fill="${isMilk ? CREAM : TEA}" stroke="${N}" stroke-width="2.500"/>${isMilk ? '' : `<path d="M-6 9C-6 0 0-3 7-3C7 6 2 11-6 9zM-6 9L2 2" fill="${CREAM}" stroke="${N}" stroke-width="1.200"/>`}</g>`;
    function cup([x, y, { steam = true, red = false }], i) {
        return `<g transform="translate(${x} ${y})" data-cup="${i}">
            <ellipse cy="0" rx="29" ry="8" fill="${red ? RED : CREAM}" stroke="${red ? '#7d000f' : GREY}" stroke-width="2.500"/><ellipse cy="-1" rx="18" ry="4.500" fill="none" stroke="${red ? '#ff8a7a' : BRASS}" stroke-width="1.500"/>
            <path d="M16-28c13-4 14 17-3 15" fill="none" stroke="${GREY}" stroke-width="6"/><path d="M16-28c13-4 14 17-3 15" fill="none" stroke="${CREAM}" stroke-width="3"/>
            <path d="M-20-32H20C20-13 11-3 0-3S-20-13-20-32z" fill="${CREAM}" stroke="${GREY}" stroke-width="2"/><path d="M-18-21H18" stroke="${BRASS}" stroke-width="3.500"/><ellipse cy="-32" rx="20" ry="4.500" fill="${TEA}" stroke="${GREY}" stroke-width="2"/>
            ${steam ? `<g class="steam" style="animation-delay:${-0.37 * i}s" fill="none" stroke="#8a7f96" stroke-width="3.500" stroke-linecap="round"><path d="M-8-42c-8-9 8-14 0-24s2-13 0-18"/><path d="M8-42c-8-7 8-12 0-20s1-9 0-12"/></g>` : ''}</g>`;
    }
    function card({ kind, order }) {
        const stand = `<path d="M340 660l12-14h316l12 14z" fill="${BRASS}"/><rect x="346" y="592" width="328" height="56" fill="${N}" stroke="${BRASS}" stroke-width="3.500"/>`;
        if (kind === 'shuffled') return `${stand}<g transform="translate(510 626)">${[-64, -46, -28, -10, 8, 26, 44].map((x, i) => `<g transform="translate(${x + 8} ${Math.abs(i - 3) * 2.4 - 4}) rotate(${(i - 3) * 9})"><rect x="-17" y="-24" width="34" height="48" rx="3" fill="${RED}" stroke="${CREAM}" stroke-width="2.500"/><path d="M0-12L9 0L0 12L-9 0z" fill="none" stroke="${BRASS}" stroke-width="2"/></g>`).join('')}</g>`;
        return `${stand}${order.map((milk, i) => `<g data-drop="${i}">${drop(milk, 370 + 40 * i, 621, 1.05)}</g>`).join('')}`;
    }
    const note = (crossed) => `<g transform="translate(770 620) rotate(-5)"><rect x="-62" y="-30" width="124" height="60" fill="${MOON}" stroke="${N}" stroke-width="2"/>${drop(true, -42, 1, 0.8)}${drop(false, 20, 1, 0.8)}
        <g font-family="Inter,sans-serif" font-size="27" font-weight="700" fill="${N}"><text x="-28" y="11">4</text><text x="34" y="11">4</text></g><path d="M0-20v40" stroke="${N}" stroke-width="2"/>
        ${crossed ? `<path d="M-54-24L54 24M54-24L-54 24" stroke="${RED}" stroke-width="7" stroke-linecap="round"/>` : ''}</g>`;
    const peg = () => `<g transform="translate(${LADY.x + 4} ${LADY.y + 24}) rotate(166) scale(0.85)"><path d="M-4-6L-24-34h9L2-8zM4-6L24-34h-9L-2-8z" fill="#c99a63" stroke="${N}" stroke-width="2"/><path d="M-12-10h9l3 18h-8zM12-10h-9l-3 18h8z" fill="#c99a63" stroke="${N}" stroke-width="2"/><circle cy="-9" r="5" fill="${GREY}"/></g>`;

    /** Where each thing is, for the outline and the ring: x, y, width, height */
    const SPOTS = {
        butler: [118, 288, 140, 378], mirror: [224, 116, 132, 236], pianist: [1084, 362, 112, 300], cat: [906, 372, 148, 56],
        steam: [296, 448, 608, 62], saucers: [292, 536, 618, 28], order: [340, 588, 340, 74], numbers: [704, 586, 132, 68], nose: [574, 262, 62, 54],
    };

    /** Builds a room inside an element and returns what draws into it */
    function build(holder) {
        holder.innerHTML = `<svg class="room" viewBox="0 24 1200 680" aria-hidden="true" focusable="false">
            ${walls()}${floor()}${nightWindow()}${door()}
            <g data-layer="mirror"></g><g data-layer="butler"></g>
            <clipPath id="room-behind"><rect width="1200" height="640"/></clipPath><g clip-path="url(#room-behind)"><g class="lean"><g transform="translate(${LADY.x} ${LADY.y}) scale(${LADY.size})">${Lady.draw({ mouth: 'smile', cup: 0.25, id: 'room-lady' })}</g></g></g>
            <g data-layer="back"></g>
            <g data-layer="peg"></g>
            ${piano()}<g data-layer="cat"></g><g data-layer="pianist"></g>
            ${table()}<g data-layer="card"></g><g data-layer="note"></g><g data-layer="cups"></g><g data-layer="front"></g>
            <g data-layer="fx"></g><g data-layer="rings"></g><g data-layer="spots"></g>
        </svg>`;
        const svg = holder.querySelector('svg');
        const layer = (name) => svg.querySelector(`[data-layer="${name}"]`);
        const drawn = {};
        const put = (name, markup) => {
            if (drawn[name] === markup) return false;
            const isNew = drawn[name] !== undefined;
            drawn[name] = markup;
            layer(name).innerHTML = markup;
            if (isNew && markup) {
                const node = layer(name);
                node.classList.remove('arrive');
                node.getBoundingClientRect();
                node.classList.add('arrive');
            }
            return true;
        };
        layer('spots').innerHTML = Object.entries(SPOTS).map(([id, [x, y, w, h]]) =>
            `<g class="spot" data-room="${id}"><rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}"/><rect class="halo" x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/><ellipse class="ring" cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2 + 10}" ry="${h / 2 + 12}"/></g>`).join('');
        return {
            svg,
            /** cups: [[x, y, {steam, red}], …]; card and note may be left out */
            show({ mirror: glass = 'fireplace', man = 'plain', player = 'closed', hasCat = true, hasPeg = false, order = null, numbers = null, cups = [], back = '', front = '' }) {
                put('mirror', mirror(glass));
                put('butler', butler(man));
                put('pianist', pianist(player));
                put('cat', hasCat ? cat() : '');
                put('peg', hasPeg ? peg() : '');
                put('card', order ? card(order) : '');
                put('note', numbers ? note(numbers === 'crossed') : '');
                put('cups', cups.map(cup).join(''));
                put('back', back);
                put('front', front);
            },
            /** Which things can be chosen tonight */
            offer(ids) {
                for (const spot of svg.querySelectorAll('.spot')) spot.classList.toggle('on', ids.includes(spot.dataset.room));
            },
            mark(name, id) {
                for (const spot of svg.querySelectorAll('.spot')) spot.classList.toggle(name, spot.dataset.room === id);
            },
            fx: layer('fx'),
            /** Small rings, one for each cup: [[x, y, rx, ry], …] */
            ringCups(list) {
                layer('rings').innerHTML = list.map(([x, y, rx, ry]) => `<ellipse class="cup-ring" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`).join('');
            },
            card: layer('card'),
            drop,
        };
    }
    const row = (cups) => cups.map((one, i) => [CUP_X(i), CUP_Y, one]);
    /** n cups for the bar: one row up to ten, two rows above that */
    function rows(n) {
        const two = n > 10;
        const per = two ? n / 2 : n;
        const step = Math.min(76, 560 / Math.max(1, per - 1));
        return Array.from({ length: n }, (_, i) => [600 + ((i % per) - (per - 1) / 2) * step, two ? (i < per ? 527 : 572) : CUP_Y, { steam: !two || i < per }]);
    }
    return { build, row, rows, drop, cup, CUP_X, CUP_Y, SPOTS };
})();
