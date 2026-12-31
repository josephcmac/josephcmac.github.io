/** Run with: node tools/figure-loading.test.cjs */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../assets/js/quantum-chaos.js'), 'utf8');

function page() {
    const observers = [], scripts = [], workers = [];
    class Canvas {
        getContext() { return {}; }
    }
    class IntersectionObserver {
        constructor(callback) { this.callback = callback; observers.push(this); }
        observe(target) { this.target = target; }
        disconnect() { this.disconnected = true; }
    }
    class ResizeObserver { observe() {} }
    class MutationObserver { observe() {} }
    class Worker {
        constructor(src) { this.src = src; this.messages = []; workers.push(this); }
        addEventListener() {}
        postMessage(message) { this.messages.push(message); }
    }
    const canvas = new Canvas();
    const figure = { hidden: false };
    const control = { toggleAttribute() {}, addEventListener() {} };
    const document = {
        currentScript: { src: 'https://example.test/assets/js/quantum-chaos.js?v=1', dataset: { states: '/states.js?v=2' } },
        getElementById(id) {
            if (id === 'quantum-chaos') return figure;
            if (id === 'quantum-chaos-canvas') return canvas;
            return control;
        },
        createElement(tag) { return tag === 'canvas' ? new Canvas() : {}; },
        head: { append(script) { scripts.push(script); } },
        addEventListener() {}
    };
    const window = {
        matchMedia() { return { matches: false, addEventListener() {} }; },
    };
    const context = {
        document, window, location: { protocol: 'https:' }, HTMLCanvasElement: Canvas,
        IntersectionObserver, ResizeObserver, MutationObserver, Worker
    };
    vm.runInNewContext(source, context);
    return { context, observers, scripts, workers, figure };
}

test('states and worker start only when the figure is nearby', () => {
    const site = page();
    assert.equal(site.scripts.length, 0);
    assert.equal(site.workers.length, 0);
    const nearby = site.observers[0];
    nearby.callback([{ isIntersecting: false }]);
    assert.equal(site.scripts.length, 0);
    nearby.callback([{ isIntersecting: true }]);
    assert.equal(nearby.disconnected, true);
    assert.equal(site.scripts[0].src, '/states.js?v=2');
    assert.equal(site.workers.length, 0);
    site.context.stadiumStates = { counts: [] };
    site.scripts[0].onload();
    assert.equal(site.workers.length, 1);
    assert.equal(site.workers[0].src, site.context.document.currentScript.src);
    assert.equal(site.workers[0].messages[0].file, site.context.stadiumStates);
    assert.equal(site.figure.hidden, false);
});

test('a failed states download hides the figure', () => {
    const site = page();
    site.observers[0].callback([{ isIntersecting: true }]);
    site.scripts[0].onerror();
    assert.equal(site.figure.hidden, true);
    assert.equal(site.workers.length, 0);
});
