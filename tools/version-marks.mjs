/**
 * Puts a version mark on the address of every style sheet and script that a page of this site loads, for example
 * `style.css?v=0123456789`. The mark is computed from the content of the file. So after a change, the address is new,
 * and a browser cannot combine the new page with a style sheet or a script that it had saved before.
 *
 *   node tools/version-marks.mjs           after a change of any .css or .js file: updates the pages
 *   node tools/version-marks.mjs --check   changes nothing, and fails if a mark is missing or old
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');

/** The pages of the site, without hidden folders, installed packages and the sources of the programs that are built. */
function pages(folder) {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const path = join(folder, entry.name);
        if (entry.isDirectory()) {
            return entry.name.startsWith('.') || ['node_modules', 'source'].includes(entry.name) ? [] : pages(path);
        }
        return entry.name.endsWith('.html') ? [path] : [];
    });
}

const marks = new Map();
function mark(file) {
    if (!marks.has(file)) {
        // Git may store other line ends on Windows. They must not change the mark.
        const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
        marks.set(file, createHash('sha256').update(text).digest('hex').slice(0, 10));
    }
    return marks.get(file);
}

/** An address of this site in a <link> or <script> tag that ends in .css or .js, with or without a mark. */
const ADDRESS = /(<(?:link|script)\b[^>]*?\s(?:href|src)=")(?![a-z]+:|\/\/)([^"?#]+\.(?:css|js))(?:\?v=[0-9a-f]*)?(?=")/g;
/** Scripts may also name a file that they load later. */
const DEFERRED_ADDRESS = /(<script\b[^>]*?\sdata-states=")(?![a-z]+:|\/\/)([^"?#]+\.js)(?:\?v=[0-9a-f]*)?(?=")/g;

const all = pages(root);
const changed = [];
for (const page of all) {
    const before = readFileSync(page, 'utf8');
    const updateMark = (_, start, address) => {
        const file = address.startsWith('/') ? join(root, address) : resolve(dirname(page), address);
        return `${start}${address}?v=${mark(file)}`;
    };
    const after = before.replace(ADDRESS, updateMark).replace(DEFERRED_ADDRESS, updateMark);
    if (after !== before) {
        changed.push(relative(root, page));
        if (!check) {
            writeFileSync(page, after);
        }
    }
}

if (check && changed.length > 0) {
    console.error(`${changed.length} of ${all.length} pages have a missing or old mark, for example ${changed[0]}.`);
    console.error('Run: node tools/version-marks.mjs');
    process.exit(1);
}
console.log(`${all.length} pages, ${marks.size} files, ${changed.length} pages updated`);
