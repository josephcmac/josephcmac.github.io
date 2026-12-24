/**
 * The long tables of the blog can take the keyboard, so that the arrow keys scroll them. When the Tab key reaches such a
 * table while it is out of sight, browsers bring its middle into the window, which can be thousands of pixels below its
 * first row. This script shows the top of the table instead. It does nothing if the page did not move, for the mouse, or
 * when the window gets the keyboard back.
 */
(() => {
    'use strict';

    // Where the page stood when the Tab key went down. The focus event alone cannot tell whether the page has moved,
    // because some browsers move it before that event and others after it.
    let before = null;
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Tab') {
            before = window.scrollY;
        }
    }, true);
    document.addEventListener('keyup', () => {
        before = null;
    }, true);

    for (const table of document.querySelectorAll('.table-wrap')) {
        table.addEventListener('focus', () => {
            const start = before;
            if (start === null) {
                return;
            }
            requestAnimationFrame(() => {
                if (window.scrollY !== start) {
                    table.scrollIntoView({ block: 'start' });
                }
            });
        });
    }
})();
