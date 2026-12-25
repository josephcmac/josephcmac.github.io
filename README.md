# josephcmac.github.io

Personal academic website of José Manuel Rodríguez Caballero, served by GitHub Pages at <https://josephcmac.github.io/>.

It is a static site: plain HTML, CSS and JavaScript. GitHub Pages serves the files as they are, with no build step and no package manager. The one exception is Rainproof, whose built files are committed (see [Portfolio](#portfolio)).

## Structure

| Path | Purpose |
| --- | --- |
| `index.html` | Homepage (services, evidence, experience, software, blog list, publications, contact) |
| `assets/css/` | `style.css`, the look of the whole site; `blog.css`, for the directories of the blog; and `project.css`, for the pages of projects, the services and the terms (see [Design](#design)) |
| `assets/js/i18n.js` | Language switcher and the translations of the homepage |
| `assets/js/sections.js` / `sections.ts` | Section toggles, link handling |
| `assets/js/tables.js` | On the three entries of the blog: shows the top of a long table when the Tab key reaches it |
| `assets/js/walks.js` / `walks.ts` | The figure "First exit" on the homepage: a simulation of Brownian motion, and exact Bayesian inference from it. Test its mathematics with `node assets/js/walks.verify.js` |
| `assets/js/brownian.js` / `brownian.ts` | The former animated background. No page uses it now |
| `assets/fonts/`, `assets/images/` | Fonts with their licences, icon, portrait and the picture for social sharing |
| `blog/` | Scientific blog entries and their detail pages |
| `portfolio/` | Software development portfolio: one folder for each project |
| `portfolio/rainproof/` | Rainproof, a planner for money and decisions, with its sources in `source/` (Apache-2.0) |
| `portfolio/sperners-curse/` | Sperner's Curse, a browser game; the texts that its program shows are in `strings.js`. Test it with `node portfolio/sperners-curse/verify.js` |
| `portfolio/tuckers-curse/` | Tucker's Curse, the companion of that game; the texts that its program shows are in `strings.js`. Test it with `node portfolio/tuckers-curse/verify.js`. With `--balance` it counts instead how often the first player wins small boards with perfect play |
| `portfolio/bus-stop-game/` | Bus Stop Game, a guessing game about crowds; the model is in `engine.js`, the drawing in `scene.js` and the texts that its program shows in `strings.js`. Test it with `node portfolio/bus-stop-game/verify.js`, which also checks every number on its pages |
| `games/sperners-curse/` | Only redirects from the game's former address, so that old links work |
| `services/` | The full text of the freelance services, in every language. The homepage has the short version: when you change one, check the other, and the structured data in `index.html` |
| `terms/` | Terms and conditions of the site and its programs, in every language. When you change them, change all versions and the date at the top |
| `sitemap.xml`, `robots.txt` | Search engine files |
| `tools/version-marks.mjs` | Updates the version marks in the pages (see [Version marks](#version-marks)) |

The `.ts` files are the sources of the `.js` files that the pages load. There is no compiler in the repository, so when you change a `.ts` file, make the same change in its `.js` file (or compile it with `tsc` and commit the output).

## Version marks

The pages load style sheets and scripts with a version mark, for example `style.css?v=0123456789`. Browsers keep files for some minutes, and without the mark they could combine a new page with an old style sheet. The mark is computed from the content of the file. **After you change any `.css` or `.js` file, or build Rainproof, run this and commit the pages that it updates:**

```bash
node tools/version-marks.mjs
```

With `--check` it changes nothing, and fails if a mark is missing or old. New pages can be written without marks: the script adds them. Fonts have no mark, so give a font file a new name when you change it.

## Design

The site follows the Swiss (International Typographic) Style: a grid, large type set flush to one side, thin black lines, much empty space, and one red.

- **Grid.** On a wide window the page has twelve columns. Titles start on the first, and texts on the fifth.
- **Colours** are variables at the top of `style.css`, in one list for the light theme and one for the dark theme. Use the variables, never a colour of your own. Red is for the one thing on a page that matters most, and for what is wrong or withdrawn.
- **Typefaces.** `--font-display` is for titles and `--font-text` for everything else.
- **No** shadows, gradients or round corners, unless a shape has a meaning.
- **Tables in the blog.** On a wide window a directory is a table. On a narrower one each row becomes an entry, with the name of the column in front of each value. Those names come from the `--label-…` variables in the `style` attribute of the table, so when you rename a column, change its label too. The `role` attributes keep it a table for screen readers in both forms. In DOIs and web addresses, put `<wbr>` after each slash, so that they break there.
- **Accessibility.** Keep it when you change something: visible focus, targets of at least 44 pixels, contrast of at least 4.5 to 1, no information by colour alone, and no motion for visitors who ask their system for less of it. Motion that starts by itself ends within five seconds or has a control to pause it, as the figure on the homepage has.

## Languages

Visitors can choose from ten languages in the header. The choice is remembered in the browser and carries over to every page. A language can also be set with a link parameter, for example `?lang=fr`.

| Language | Code | Files |
| --- | --- | --- |
| English (UK) | `en-GB` | `page.html` |
| Português (Portugal) | `pt-PT` | `page.pt.html` |
| Français | `fr-FR` | `page.fr.html` |
| Español | `es-ES` | `page.es.html` |
| Italiano | `it-IT` | `page.it.html` |
| Deutsch | `de-DE` | `page.de.html` |
| עברית | `he-IL` | `page.he.html` (right to left) |
| العربية | `ar` | `page.ar.html` (right to left) |
| 简体中文 | `zh-CN` | `page.zh.html` |
| 日本語 | `ja-JP` | `page.ja.html` |

- **Homepage.** There is one `index.html`, with the English text in it, so that it works without JavaScript. Translatable elements carry `data-i18n="key"` (or `data-i18n-html` for text with markup, and `data-i18n-attr="aria-label:key"` for attributes). The translations are in the `MESSAGES` object of `assets/js/i18n.js`. To translate a new element, add `data-i18n` with a new key and add that key to every language.
- **All other pages** (blog, portfolio, services, terms) are one file for each language. Each file lists its versions with `<link rel="alternate" hreflang="…">`, which the switcher follows. When you change a page, change all of its versions. When you add a page, add its versions to `sitemap.xml` too.
- **Rainproof's program** has its words in `portfolio/rainproof/source/interface/text.*.json` and `statements.*.json`. Build it after changing them.
- **Styles** use `margin-inline-start`, `text-align: start` and the like instead of left and right, so that Hebrew and Arabic pages are mirrored.
- Titles of cited papers, names of journals and names of programs stay in their original language.

## Portfolio

To add a project:

1. Make a folder in `portfolio/`.
2. Give it a page that uses `assets/css/style.css` and `assets/css/project.css`.
3. Add an entry to the section `id="portfolio"` of `index.html`.
4. Add the translation keys to `assets/js/i18n.js`, for every language.
5. Add the page to `sitemap.xml`.
6. Add the folder to the list `themedPages` in the theme script of `index.html`, so that links take the theme along.
7. Link to `terms/` from its footer, and check that the terms are still true for it (data that it keeps or sends, advice, licences).

Rainproof is the only part of the site with a build step. Its sources are in `portfolio/rainproof/source`, and `ARCHITECTURE.md` there explains them. To make and test it, run in that folder:

```bash
npm ci
npm run build
npm test
```

The built files are committed, so the site still needs no build on GitHub. Rainproof is under the [Apache License 2.0](portfolio/rainproof/LICENSE), not under the licence of the rest of the site.

## Local preview

The committed files need no build. From the repository folder, run:

```bash
python3 -m http.server 8000
```

then open <http://localhost:8000/>.

## Licence

See [LICENSE](LICENSE).
