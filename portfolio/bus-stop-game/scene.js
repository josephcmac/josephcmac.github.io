// The drawing of the bus stop: a shelter with seats, the pavement where people stand, and the road behind a fence.
//
// Each person has a seat and, straight below it, a place on the pavement. So the drawing also shows the numbers: one
// column for each person. All colours are in game.css. The drawing is hidden from screen readers, because the text of
// the page says the same.
(function () {
    'use strict';

    const SVG = 'http://www.w3.org/2000/svg';

    // Lengths are in units of the drawing. A standing person is 72 high.
    const ROOF = 4;
    const SEAT_ROW = 68;
    const STANDING_ROW = 80;
    const ROAD = 122;
    const KERB = 6;
    /** Between the roof and the heads of the people below it */
    const HEADROOM = 14;
    /** The space on the left, for the sign of the stop */
    const SIGN = 78;
    const MARGIN = 16;

    // Shapes of people. The origin is on the ground, and up is negative.
    const STANDING =
        'M-7-55H7a6.5 6.5 0 0 1 6.5 6.5V-29a2.75 2.75 0 0 1-5.5 0V-46h-1V-3.25a3.25 3.25 0 0 1-6.5 0V-27h-1' +
        'V-3.25a3.25 3.25 0 0 1-6.5 0V-46h-1V-29a2.75 2.75 0 0 1-5.5 0V-48.5A6.5 6.5 0 0 1-7-55z';
    const SITTING =
        'M-9-47h6a4 4 0 0 1 4 4V-24H9a5 5 0 0 1 5 5V-3.5H18a1.75 1.75 0 0 1 0 3.5H7.5V-16.5H-5a6 6 0 0 1-6-6' +
        'V-45a2 2 0 0 1 2-2z';
    const CHAIR = 'M-14-38V-14H6M-12-14V0M4-14V0';

    function draw(name, attributes, ...children) {
        const element = document.createElementNS(SVG, name);
        for (const [key, value] of Object.entries(attributes)) {
            element.setAttribute(key, value);
        }
        element.append(...children);
        return element;
    }

    function text(className, x, y, words) {
        const element = draw('text', { class: className, x, y });
        element.textContent = words;
        return element;
    }

    /** A person who stands, with a phone that only followers show */
    function standingPerson() {
        return [
            draw('circle', { cy: -64.5, r: 7.25 }),
            draw('path', { d: STANDING }),
            draw('rect', { class: 'phone', x: -2.75, y: -43, width: 5.5, height: 9.5 }),
        ];
    }

    function sittingPerson() {
        return [
            draw('circle', { cx: -5, cy: -56, r: 7.25 }),
            draw('path', { d: SITTING }),
            draw('path', { class: 'phone-arm', d: 'M-4-38L7-33' }),
            draw('rect', { class: 'phone', x: 6, y: -40, width: 4.5, height: 9 }),
        ];
    }

    /** The bus from across the street, so its doors are on the other side */
    function busShape(left, right, ground, number) {
        const bottom = ground - 12;
        const top = ground - 100;
        const windows = Math.round((right - left - 60) / 46);
        const step = (right - left - 48) / windows;
        const glass = Array.from({ length: windows }, (_, i) =>
            draw('rect', { x: left + 38 + i * step, y: top + 16, width: step - 6, height: 32 }),
        );
        const wheel = (x) => [
            draw('circle', { class: 'wheel', cx: x, cy: bottom, r: 14 }),
            draw('circle', { class: 'glass', cx: x, cy: bottom, r: 5 }),
        ];
        return draw(
            'g',
            { class: 'bus' },
            draw('path', { class: 'bus-body', d: `M${left} ${bottom}V${top + 7}a7 7 0 0 1 7-7H${right - 5}a5 5 0 0 1 5 5V${bottom}z` }),
            // The windscreen, and the lamp in front
            draw('path', { class: 'glass', d: `M${left} ${top + 16}h28v32H${left}zM${left} ${bottom - 20}h9v8h-9z` }),
            draw('g', { class: 'glass' }, ...glass),
            text('bus-number', left + 50, bottom - 12, number),
            ...wheel(left + 92),
            ...wheel(right - 56),
        );
    }

    /** The pole of the stop, with the number of its line and a timetable */
    function signShape(ground, number) {
        return draw(
            'g',
            {},
            draw('path', { class: 'solid', d: `M33 ${ROOF}h5V${ground}h-5zM10 ${ROOF}h51v51H10z` }),
            draw('path', {
                class: 'glass',
                'fill-rule': 'evenodd',
                d: `M21 ${ROOF + 12}h29v23h-4v4h-6v-4h-9v4h-6v-4h-4zM24 ${ROOF + 15}v9h23v-9z`,
            }),
            draw('rect', { class: 'plate', x: 11.5, y: ROOF + 52.5, width: 48, height: 31 }),
            text('sign-number', 35.5, ROOF + 76.5, number),
            draw('path', { class: 'plate', d: `M22 ${ROOF + 104}h27v36H22zM26 ${ROOF + 111}h19m-19 6h19m-19 6h19m-19 6h12` }),
        );
    }

    /** Where everything is, for a crowd of that size. Narrow drawings have more rows and fewer columns. */
    function layOut(people, isWide) {
        const rows = isWide ? (people <= 20 ? 1 : 2) : people <= 20 ? 2 : 3;
        const columns = Math.ceil(people / rows);
        const room = isWide ? 846 : columns > 10 ? 462 : 400;
        const cell = Math.min(56, room / columns);
        const pavement = ROOF + HEADROOM + rows * SEAT_ROW;
        const kerb = pavement + rows * STANDING_ROW + 22;
        const start = SIGN + (room - cell * columns) / 2 + 4;
        return {
            width: SIGN + room + MARGIN,
            height: kerb + KERB + ROAD,
            pavement,
            kerb,
            road: kerb + KERB,
            places: Array.from({ length: people }, (_, person) => {
                const row = Math.floor(person / columns);
                return {
                    x: start + ((person % columns) + 0.5) * cell,
                    seat: ROOF + HEADROOM + (row + 1) * SEAT_ROW,
                    ground: pavement + 12 + (row + 1) * STANDING_ROW,
                };
            }),
        };
    }

    /**
     * Draws a bus stop into an <svg> element, and returns what changes the drawing:
     *
     *   showPeople(stands, watches)  who stands, and who is a watcher, or null if that is not to be seen
     *   showRoad(bus)                puts the bus on the road or takes it away, and opens the fence
     *   hideRoad()                   closes the fence. What is behind it stays as it was until the next `showRoad`.
     */
    function drawScene(svg, { people, isWide, number, question }) {
        const { width, height, pavement, kerb, road, places } = layOut(people, isWide);
        const right = SIGN + (width - SIGN - MARGIN);

        const panes = Array.from({ length: isWide ? 4 : 2 }, (_, i) => {
            const x = SIGN + ((right - SIGN) * (i + 1)) / (isWide ? 5 : 3);
            return `M${x} ${ROOF + 10}V${pavement}`;
        });
        const boards = Array.from({ length: Math.ceil(width / 47) }, (_, i) => `M${(i + 0.5) * 47} ${road}V${height}`);
        const roadContent = draw('g', {});
        const fence = draw(
            'g',
            { class: 'fence' },
            draw('rect', { class: 'fence-face', x: -2, y: road, width: width + 4, height: ROAD + 2 }),
            draw('path', { class: 'fence-gaps', d: boards.join('') }),
            draw('path', { class: 'fence-rails', d: `M-2 ${road + 18}H${width + 2}M-2 ${height - 18}H${width + 2}` }),
            // A notice on the fence
            draw('rect', { class: 'plate', x: width / 2 - 37, y: road + 17, width: 74, height: 88 }),
            text('fence-question', width / 2, road + ROAD / 2 + 25, question),
        );
        const crowd = places.map(({ x, seat, ground }) =>
            draw(
                'g',
                { class: 'person', transform: `translate(${x} 0)` },
                draw('g', { class: 'sitter', transform: `translate(0 ${seat})` }, ...sittingPerson()),
                draw(
                    'g',
                    { transform: `translate(0 ${ground})` },
                    draw('g', { class: 'stander', style: `--to-seat: ${seat - ground}px` }, ...standingPerson()),
                ),
            ),
        );

        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        svg.replaceChildren(
            draw('rect', { class: 'shelter-back', x: SIGN, y: ROOF, width: right - SIGN, height: pavement - ROOF }),
            draw('path', { class: 'shelter-panes', d: panes.join('') }),
            draw('path', {
                class: 'solid',
                d:
                    `M${SIGN - 10} ${ROOF}H${right + 10}v10H${SIGN - 10}z` +
                    `M${SIGN - 5} ${ROOF}h5V${pavement}h-5zM${right} ${ROOF}h5V${pavement}h-5z`,
            }),
            draw('path', { class: 'ground-line', d: `M0 ${pavement}H${width}` }),
            draw('g', { class: 'chairs' }, ...places.map(({ x, seat }) => draw('path', { d: CHAIR, transform: `translate(${x} ${seat})` }))),
            signShape(pavement + 12 + STANDING_ROW, number),
            draw('g', {}, ...crowd),
            draw('path', { class: 'solid', d: `M0 ${kerb}H${width}v${KERB}H0z` }),
            draw('rect', { class: 'road', y: road, width, height: ROAD }),
            draw('path', { class: 'road-line', d: `M0 ${height - 8}H${width}` }),
            roadContent,
            fence,
        );

        return {
            showPeople(stands, watches) {
                crowd.forEach((person, i) => {
                    person.classList.toggle('is-standing', Boolean(stands[i]));
                    person.classList.toggle('is-watcher', watches !== null && Boolean(watches[i]));
                    person.classList.toggle('is-follower', watches !== null && !watches[i]);
                });
            },
            showRoad(bus) {
                const length = isWide ? 470 : 380;
                const left = isWide ? SIGN + 30 : 60;
                roadContent.replaceChildren(...(bus ? [busShape(left, left + length, height - 12, number)] : []));
                fence.classList.add('is-open');
            },
            hideRoad() {
                fence.classList.remove('is-open');
            },
        };
    }

    window.BusStopScene = { draw, drawScene, standingPerson, sittingPerson };
})();
