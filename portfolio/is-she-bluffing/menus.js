// The dialogs that make the game easy to use: the introduction, the help and the question before leaving.
const Menus = (() => {
    const T = TEXT.help;
    const X = TEXT.exit;
    const { get, fill, wait } = UI;
    const [intro, help, leaving] = ['intro', 'help', 'leave'].map(get);
    const site = () => document.querySelector('#back');
    let game = null; // What the game lets the dialogs do
    let hinted = false; // Whether the hint of this night has been asked for

    const DOOR = '<svg class="door" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3H4v18h9M10 12h11M17 8l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const ASK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 9.5a3 3 0 1 1 4.5 2.6c-1 .6-1.500 1.2-1.500 2.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17.500" r="1.300" fill="currentColor"/></svg>';
    // A cup, a balance, and the two marks of the calculator
    const PICTURES = [
        '<path d="M14 22h30c0 12-7 19-15 19s-15-7-15-19zM44 25c10-2 9 12-2 11" fill="#d9001b" stroke="#fffaf2" stroke-width="2.500"/><path d="M23 16q-5-5 0-11M34 16q-5-5 0-11M10 45h40" fill="none" stroke="#dcae55" stroke-width="2.500" stroke-linecap="round"/>',
        '<path d="M32 8v34M20 44h24M10 14h44M10 14l-7 15h14zM54 14l-7 15h14z" fill="none" stroke="#dcae55" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round"/><path d="M3 29a7 6 0 0 0 14 0zM47 29a7 6 0 0 0 14 0z" fill="#dcae55"/><circle cx="32" cy="9" r="4" fill="#d9001b"/>',
        '<circle cx="17" cy="24" r="13" fill="#fffaf2"/><path d="M10 24l5 6 9-12" fill="none" stroke="#0b0a0c" stroke-width="3.500"/><circle cx="47" cy="24" r="13" fill="#d9001b"/><path d="M41 18l12 12M53 18L41 30" stroke="#fffaf2" stroke-width="3.500"/>',
    ].map((inner) => `<svg viewBox="0 0 64 48" aria-hidden="true">${inner}</svg>`);

    // --- Opening and closing, and where the focus goes back to ---
    function show(dialog, focusOn) {
        dialog.from = document.activeElement;
        dialog.showModal();
        (focusOn ?? dialog.querySelector('h2')).focus({ preventScroll: true });
        const paper = dialog.querySelector('.paper');
        if (paper) paper.scrollTop = 0;
    }
    /** Closes without giving the focus back: something else is going to have it */
    function drop(dialog) {
        dialog.from = null;
        if (dialog.open) dialog.close();
    }
    function wire(dialog) {
        dialog.addEventListener('click', (event) => {
            if (event.target.closest('.close')) {
                dialog.close();
                return;
            }
            if (event.target !== dialog) return;
            const box = dialog.getBoundingClientRect();
            if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
        });
        dialog.addEventListener('close', () => {
            const { from } = dialog;
            dialog.from = null;
            if (!from) return;
            if (from !== document.body && from.isConnected && from.checkVisibility()) from.focus({ preventScroll: true });
            else game.refocus();
        });
    }

    // --- Deleting the progress takes two presses ---
    const resetHtml = () => (game.hasProgress() ? `<div class="forget"><button type="button" id="reset">${T.reset}</button><p role="status"></p></div>` : '');
    function wireReset(dialog) {
        const button = dialog.querySelector('#reset');
        let sure = false;
        button?.addEventListener('click', async () => {
            if (!sure) {
                sure = true;
                button.textContent = T.resetSure;
                return;
            }
            if (button.hasAttribute('aria-disabled')) return;
            button.setAttribute('aria-disabled', 'true');
            game.forget();
            button.nextElementSibling.textContent = T.resetDone;
            await wait(1.4);
            if (!button.isConnected) return;
            drop(dialog);
            game.home();
        });
    }

    /** full: the three cards with the two ways to start */
    function introduce(full) {
        intro.innerHTML = `<div class="paper"><h2 tabindex="-1">${T.head}</h2>
            <ul class="three">${T.intro.map(([head, text], i) => `<li>${PICTURES[i]}<h3>${head}</h3><p>${text}</p></li>`).join('')}</ul>
            ${full ? `<p class="more">${T.more}</p>` : ''}${resetHtml()}</div>
            <div class="foot">${full ? `<button type="button" id="intro-start" class="solid">${T.start}</button><button type="button" id="intro-jump">${T.jump}</button>` : ''}<button type="button" class="close">${T.close}</button></div>`;
        intro.querySelector('#intro-start')?.addEventListener('click', () => {
            drop(intro);
            game.start();
        });
        intro.querySelector('#intro-jump')?.addEventListener('click', () => {
            drop(intro);
            game.jump();
        });
        wireReset(intro);
        show(intro, intro.querySelector('#intro-start'));
    }

    const stories = () => [TEXT.butler.brief, TEXT.bar.brief, TEXT.pots.brief, TEXT.charm.brief, TEXT.commission.brief];
    const steps = (n) => `<ol class="steps-list">${T.steps[n - 1].map((step) => `<li>${step}</li>`).join('')}</ol>`;
    /** In a night or in the commission of the day */
    function assist(n, isDaily, canCall) {
        help.innerHTML = `<div class="paper"><h2 tabindex="-1">${T.head}</h2>
            <h3>${TEXT.task}</h3><p class="goal">${TEXT.tasks[n - 1]}</p>
            <p>${isDaily ? TEXT.end.dailyMore : stories()[n - 1]}</p>
            <h3>${T.what}</h3>${steps(n)}
            <button type="button" id="hint" aria-expanded="${hinted}">${T.hint}</button>
            <div class="hint" role="status">${hinted ? hintHtml(n) : ''}</div>
            ${canCall ? `<p>${T.stuck}</p><button type="button" class="ask-help">${TEXT.title.call}</button>` : ''}
            <h3>${T.words}</h3><dl>${T.glossary.map(([word, meaning]) => `<dt>${word}</dt><dd>${meaning}</dd>`).join('')}</dl>
            <button type="button" class="how">${TEXT.about.open}</button>
            ${resetHtml()}</div>
            <div class="foot"><button type="button" class="close">${T.close}</button></div>`;
        help.querySelector('#hint').addEventListener('click', (event) => {
            hinted = true;
            event.currentTarget.setAttribute('aria-expanded', 'true');
            help.querySelector('.hint').innerHTML = hintHtml(n);
            help.querySelector('.hint').scrollIntoView({ block: 'nearest' });
        });
        help.querySelector('.ask-help')?.addEventListener('click', () => {
            drop(help);
            game.call();
        });
        help.querySelector('.how').addEventListener('click', () => game.explain());
        wireReset(help);
        show(help);
    }
    const hintHtml = (n) => `<h3>${T.hintHead}</h3><p>${T.hints[n - 1]}</p>`;

    function ask() {
        const back = site();
        leaving.innerHTML = `<div class="paper"><h2 tabindex="-1">${X.head}</h2><p>${X.text}</p></div>
            <div class="foot"><button type="button" id="stay" class="solid close">${X.stay}</button><button type="button" id="to-title">${X.title}</button>${back ? `<a id="to-site" href="${back.getAttribute('href')}">${X.site}</a>` : ''}</div>`;
        leaving.querySelector('#to-title').addEventListener('click', () => {
            drop(leaving);
            game.home();
        });
        show(leaving, leaving.querySelector('#stay'));
    }

    /** The card before a night: it stays until the player is ready */
    function cardHtml(n) {
        return `<p class="kicker">${fill(TEXT.nightOf, { n })}</p><h2 id="card-name">${TEXT.nights[n - 1].name}</h2>
            <p>${stories()[n - 1]}</p><p class="goal"><b>${TEXT.task}:</b> ${TEXT.tasks[n - 1]}</p>${steps(n)}`;
    }

    return {
        DOOR, ASK, cardHtml, introduce, assist, ask,
        init(abilities) {
            game = abilities;
            [intro, help, leaving].forEach(wire);
        },
        wire,
        show,
        closeAll() {
            for (const dialog of document.querySelectorAll('dialog[open]')) drop(dialog);
        },
        forgetHint() { hinted = false; },
    };
})();
