// Her tricks: eight small cards, each with a drawing. An unknown trick shows a question mark.
const Album = (() => {
    const IDS = ['butler', 'mirror', 'order', 'steam', 'saucers', 'pianist', 'fooled', 'deaf', 'whole', 'strong', 'again', 'cold', 'swap', 'maid', 'tell', 'almost', 'palate', 'ladies'];
    const C = '#fffaf2';
    const R = '#d9001b';
    const B = '#dcae55';
    const cupShape = (x, y, saucer = C) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="3.500" fill="${saucer}"/><path d="M${x - 10} ${y - 16}h20q0 14-10 14t-10-14z" fill="${C}"/><path d="M${x + 9} ${y - 13}q8 0 0 8" fill="none" stroke="${C}" stroke-width="2"/>`;
    const dropShape = (x, y, milk) => `<path d="M${x} ${y - 9}q7 9 7 13a7 7 0 0 1-14 0q0-4 7-13z" fill="${milk ? C : '#a3441a'}" stroke="${B}" stroke-width="1.500"/>`;
    const ART = {
        butler: `<path d="M10 22q14-18 34-4" fill="none" stroke="${C}" stroke-width="5" stroke-linecap="round"/><ellipse cx="29" cy="36" rx="14" ry="9" fill="${C}"/><circle cx="31" cy="36" r="6" fill="#0b0a0c"/>`,
        mirror: `<path d="M17 6h26l7 8v32l-7 8H17l-7-8V14z" fill="#f3e2c1" stroke="${B}" stroke-width="3.500"/><path d="M19 32h14v13q-7 4-14 0zM36 39h9v9h-9z" fill="${R}"/><path d="M16 26L30 9h6L16 34z" fill="${C}"/>`,
        order: [0, 1, 2, 3].map((i) => dropShape(10 + i * 14, 30, i % 2 === 0)).join(''),
        steam: `${cupShape(17, 48)}${cupShape(45, 48)}<path d="M41 26q-6-6 0-12t0-10M50 26q-6-5 0-10" fill="none" stroke="${C}" stroke-width="2.500" stroke-linecap="round"/>`,
        saucers: `${cupShape(30, 42, R)}<ellipse cx="30" cy="42" rx="24" ry="6" fill="none" stroke="${R}" stroke-width="4"/>`,
        pianist: `<path d="M22 44V14l24-6v30" fill="none" stroke="${C}" stroke-width="3.500"/><ellipse cx="17" cy="45" rx="8" ry="6" fill="${C}"/><ellipse cx="41" cy="39" rx="8" ry="6" fill="${C}"/><path d="M22 20l24-6" stroke="${R}" stroke-width="4"/>`,
        fooled: `<g fill="${R}" stroke="${C}" stroke-width="1.500">${[[22, 22], [38, 22], [22, 36], [38, 36]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10"/>`).join('')}</g><path d="M30 34q2 14 12 20" fill="none" stroke="${B}" stroke-width="3"/>`,
        deaf: `<path d="M8 18q26 4 36 14a9 9 0 1 1-10 10Q24 30 8 36z" fill="${B}"/><ellipse cx="8" cy="27" rx="4" ry="10" fill="${C}"/><path d="M12 50L52 8" stroke="${R}" stroke-width="4" stroke-linecap="round"/>`,
        whole: `${Props.pot(30, 54, true, 0.8)}${dropShape(30, 10, true)}`,
        strong: `${Props.pot(20, 50, true, 0.62)}${Props.pot(45, 52, false, 0.42)}<path d="M8 14q6-6 0-10M20 14q6-6 0-10" fill="none" stroke="${C}" stroke-width="2.500"/>`,
        again: `<path d="M14 36a17 17 0 1 0 6-19" fill="none" stroke="${C}" stroke-width="5"/><path d="M12 6v18h18z" fill="${C}"/><path d="M27 29h8v16" fill="none" stroke="${B}" stroke-width="4"/>`,
        cold: `${cupShape(30, 50)}<path d="M30 6v22M20 11l20 12M40 11L20 23" stroke="#cfe4f2" stroke-width="3.500" stroke-linecap="round"/>`,
        swap: `<path d="M8 20C26 20 30 42 48 42M8 42C26 42 30 20 48 20" fill="none" stroke="${C}" stroke-width="4.500"/><path d="M44 12l12 8-12 8zM44 34l12 8-12 8z" fill="${C}"/>`,
        maid: `<circle cx="30" cy="34" r="15" fill="#f3c9ac"/><path d="M12 24q18-24 36 0q-18-9-36 0z" fill="${C}" stroke="${B}" stroke-width="2"/><circle cx="24" cy="33" r="2.500" fill="#0b0a0c"/><circle cx="36" cy="33" r="2.500" fill="#0b0a0c"/><path d="M24 41q6 4 12 0" fill="none" stroke="#8e4038" stroke-width="2.500"/>`,
        tell: `<g stroke="${C}" stroke-width="4" stroke-linecap="round"><path d="M14 14v32M24 14v32M34 14v32M44 14v32M8 40L52 20"/></g>`,
        almost: `<path d="M8 16h44" stroke="#77707d" stroke-width="3" stroke-dasharray="5 4"/><path d="M8 40h44" stroke="${R}" stroke-width="6"/><path d="M30 20v14M23 28l7 8 7-8" fill="none" stroke="${C}" stroke-width="4"/>`,
        palate: `<path d="M16 8h28M16 52h28" stroke="${B}" stroke-width="5" stroke-linecap="round"/><path d="M19 11c0 14 11 14 11 19s-11 5-11 19h22c0-14-11-14-11-19s11-5 11-19z" fill="none" stroke="${C}" stroke-width="3"/><path d="M24 46q6-10 12 0z" fill="${B}"/>`,
        ladies: [[14, 30, R], [46, 30, R], [30, 34, '#dd3a1b']].map(([x, y, hair]) => `<circle cx="${x}" cy="${y}" r="10" fill="#fbe3d0"/><path d="M${x - 12} ${y + 4}q-2-18 12-18t12 18q-4-10-12-12q-8 2-12 12z" fill="${hair}"/>`).join(''),
    };
    const T = TEXT.album;
    return {
        IDS,
        html(tricks, small = false) {
            return `<section class="album${small ? ' small' : ''}"><h2>${T.head} <span>${UI.fill(T.count, { n: tricks.length })}</span></h2><ul>${IDS.map((id) => {
                const known = tricks.includes(id);
                const name = known ? T.names[id] : T.unseen;
                return `<li class="${known ? 'known' : 'unknown'}" data-trick="${id}"><svg viewBox="0 0 60 60" aria-hidden="true">${known ? ART[id] : `<text x="30" y="43" text-anchor="middle" font-size="36" font-weight="700" font-family="Headline,Arial,sans-serif" fill="#cfc4b8">?</text>`}</svg><span${small ? ' class="sr"' : ''}>${name}</span></li>`;
            }).join('')}</ul></section>`;
        },
    };
})();
