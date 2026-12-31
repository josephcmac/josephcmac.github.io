/** The directories of the blog: their filters, and the way that the keyboard enters their long tables. */
(() => {
    'use strict';

    // --- Filters ---

    // The select with the id "filter-domain" chooses among the words in the attribute data-domain of each row, and so on.
    const selects = [...document.querySelectorAll('#directory-filters select')];
    const reset = document.getElementById('filter-reset');
    const summary = document.getElementById('filter-summary');
    const tables = [...document.querySelectorAll('table.directory-table')].map((table) => ({
        rows: [...table.querySelectorAll('tbody tr:not(.empty-filter-row)')],
        emptyRow: table.querySelector('.empty-filter-row'),
    }));

    function matches(row) {
        return selects.every(({ id, value }) =>
            value === 'all' || row.dataset[id.replace('filter-', '')].split(' ').includes(value));
    }

    function applyFilters() {
        // The number of rows that are shown, and of all rows, for one table after the other
        const counts = [];
        for (const { rows, emptyRow } of tables) {
            let shown = 0;
            for (const row of rows) {
                const visible = matches(row);
                if (visible) shown += 1;
                if (row.hidden === visible) row.hidden = !visible;
            }
            emptyRow.hidden = shown > 0;
            counts.push(shown, rows.length);
        }
        reset.disabled = selects.every(({ value }) => value === 'all');
        const text = summary.dataset.text.replace(/\{(\d)\}/g, (_, place) => counts[place]);
        // The same text again would be read again.
        if (summary.textContent !== text) {
            summary.textContent = text;
        }
    }

    for (const select of selects) {
        select.addEventListener('change', applyFilters);
    }
    reset.addEventListener('click', () => {
        for (const select of selects) {
            select.value = 'all';
        }
        applyFilters();
        selects[0].focus();
    });
    // Browsers bring back earlier choices without a change event, on a reload or on the way back to the page.
    window.addEventListener('pageshow', applyFilters);
    document.getElementById('directory-filters').classList.remove('is-pending');

    // --- The keyboard in long tables ---

    // The long tables can take the keyboard, so that the arrow keys scroll them. When the Tab key reaches such a table
    // while it is out of sight, browsers bring its middle into the window, which can be thousands of pixels below its first
    // row. This shows the top of the table instead. It does nothing if the page did not move, for the mouse, or when the
    // window gets the keyboard back.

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
