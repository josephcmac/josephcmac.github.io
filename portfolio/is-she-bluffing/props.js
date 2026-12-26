// What the nights with teapots and wishes put into the room.
const Props = (() => {
    const N = '#0b0a0c';
    const CREAM = '#fffaf2';
    const BRASS = '#dcae55';
    const RED = '#d9001b';
    const SKIN = '#f3c9ac';
    const GREY = '#77707d';

    /** A teapot standing on (x, y). Strong tea is dark, weak tea pale. */
    const pot = (x, y, strong, size = 1) => `<g transform="translate(${x} ${y}) scale(${size})">
        <path d="M-24-28q-26-2-20 14q4 8 20 8" fill="none" stroke="${CREAM}" stroke-width="6"/><path d="M22-26q18-2 26-20l8 4q-6 28-32 36z" fill="${strong ? '#6b2a0c' : '#dfae6c'}" stroke="${CREAM}" stroke-width="2.500"/>
        <path d="M-28-22c0-22 56-22 56 0c2 16-10 22-12 22h-32c-2 0-14-6-12-22z" fill="${strong ? '#6b2a0c' : '#dfae6c'}" stroke="${CREAM}" stroke-width="3"/>
        <path d="M-18-38h36" stroke="${BRASS}" stroke-width="5"/><circle cy="-44" r="6" fill="${BRASS}"/></g>`;
    /** Slips of paper in a hat: lots are drawn here */
    const slips = (x, y, size = 1) => `<g transform="translate(${x} ${y}) scale(${size})">${[-26, 0, 26].map((turn) => `<g transform="rotate(${turn} 0 14)"><rect x="-7" y="-16" width="14" height="26" rx="2" fill="${CREAM}" stroke="${N}" stroke-width="2"/><path d="M-3-8h6M-3-3h6" stroke="${N}" stroke-width="1.500"/></g>`).join('')}<path d="M-18 4h36l-5 16h-26z" fill="${BRASS}" stroke="${N}" stroke-width="2"/></g>`;

    // --- One drawing for every wish that was allowed ---
    const card = (x, y, inner, w = 92, h = 76) => `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="${N}" stroke="${BRASS}" stroke-width="3.500"/>${inner}</g>`;
    const WISHES = {
        again: { back: card(890, 132, `<path d="M-18 6a20 20 0 1 0 6-22" fill="none" stroke="${CREAM}" stroke-width="7"/><path d="M-20-30v20h20z" fill="${CREAM}"/><text x="3" y="12" font-size="30" font-weight="700" font-family="Inter,sans-serif" fill="${BRASS}" text-anchor="middle">2</text>`) },
        cold: { front: `<g transform="translate(302 540)">${`<ellipse cy="0" rx="26" ry="7" fill="${CREAM}" stroke="${GREY}" stroke-width="2"/><path d="M-18-28H18C18-12 10-3 0-3S-18-12-18-28z" fill="#cfe4f2" stroke="${GREY}" stroke-width="2"/>`}<path d="M0-62v28M-12-55l24 14M12-55l-24 14" stroke="#cfe4f2" stroke-width="4" stroke-linecap="round"/></g>` },
        swap: { back: card(890, 220, `<g fill="none" stroke="${CREAM}" stroke-width="6"><path d="M-28-14C0-14 0 16 28 16M-28 16C0 16 0-14 28-14"/></g><path d="M24-24l16 10-16 10zM24 6l16 10-16 10z" fill="${CREAM}"/>`) },
        maid: { back: `<g transform="translate(410 0)"><path d="M-30 372C-48 420-52 470-48 530H48C52 470 46 420 28 372C14 362-16 362-30 372z" fill="#2c2440" stroke="${GREY}" stroke-width="2.500"/><path d="M-22 400L-30 530H30L22 400C8 410-8 410-22 400z" fill="${CREAM}"/><path d="M-9 352h18v18q-9 7-18 0z" fill="#dda587"/><ellipse cy="330" rx="25" ry="31" fill="${SKIN}"/><path d="M-28 328C-32 290 30 290 28 326C16 312-6 308-28 328z" fill="#3a2418"/><path d="M-22 298q22-22 44 0q-22-8-44 0z" fill="${CREAM}" stroke="${GREY}" stroke-width="2"/><circle cx="-9" cy="330" r="3.500" fill="${N}"/><circle cx="11" cy="330" r="3.500" fill="${N}"/><path d="M-7 347q8 5 16 0" fill="none" stroke="#8e4038" stroke-width="3" stroke-linecap="round"/></g>` },
        tell: { back: card(994, 132, `<g stroke="${CREAM}" stroke-width="5" stroke-linecap="round"><path d="M-30-18v36M-18-18v36M-6-18v36M6-18v36M-36 10L14-10"/></g><path d="M22 2l6 8 12-20" fill="none" stroke="${BRASS}" stroke-width="5"/>`) },
        almost: { back: card(994, 220, `<path d="M-34-18h68" stroke="${GREY}" stroke-width="4" stroke-dasharray="6 5"/><path d="M-34 14h68" stroke="${RED}" stroke-width="7"/><path d="M0-14v18M-8-4l8 10 8-10" fill="none" stroke="${CREAM}" stroke-width="5"/>`) },
        rinse: { front: `<g transform="translate(878 538)"><path d="M-17-54L-13 0H13L17-54z" fill="#cfe4f2" opacity="0.55"/><path d="M-17-54L-13 0H13L17-54z" fill="none" stroke="${CREAM}" stroke-width="3"/><path d="M-15-34H15" stroke="#7fb7de" stroke-width="3"/></g>` },
        compare: { front: `<g transform="translate(330 574)"><circle cx="0" cy="-10" r="20" fill="#cfe4f2" opacity="0.4"/><circle cx="0" cy="-10" r="20" fill="none" stroke="${BRASS}" stroke-width="6"/><path d="M14 4L36 26" stroke="${BRASS}" stroke-width="9" stroke-linecap="round"/></g>` },
        window: { back: `<g transform="translate(1076 100)"><rect x="-6" y="-6" width="86" height="132" fill="#16213e" stroke="${BRASS}" stroke-width="6"/><circle cx="54" cy="28" r="12" fill="${CREAM}"/><path d="M-4-4L-30 14V142L-4 122zM78-4L104 14V142L78 122z" fill="#2c3b66" stroke="${BRASS}" stroke-width="4"/><path d="M2 52q18-14 36 0t34 0M6 82q18-12 34 0t30-2" fill="none" stroke="#9fc4e8" stroke-width="4" stroke-linecap="round"/></g>` },
        slow: { front: `<g transform="translate(1042 428)"><path d="M-22-36h44M-22 36h44" stroke="${BRASS}" stroke-width="7" stroke-linecap="round"/><path d="M-17-32C-17-8 0-8 0 0S-17 8-17 32H17C17 8 0 8 0 0S17-8 17-32z" fill="#cfe4f2" opacity="0.4" stroke="${CREAM}" stroke-width="3"/><path d="M-9-20h18L0-6zM-13 30q13-18 26 0z" fill="${BRASS}"/></g>` },
    };
    /** The tray of hidden spare cups of both kinds */
    const spares = () => `<g transform="translate(878 560)"><rect x="-34" y="-4" width="68" height="12" rx="4" fill="${BRASS}"/>${[-18, 16].map((x) => `<path d="M${x - 11}-26h22q0 22-11 22t-11-22z" fill="${CREAM}" stroke="${GREY}" stroke-width="2"/>`).join('')}</g>`;
    return { pot, slips, WISHES, spares };
})();
