# josephcmac.github.io

Personal academic website of José Manuel Rodríguez Caballero, served by GitHub Pages at <https://josephcmac.github.io/>.

It is a static site: plain HTML, CSS and JavaScript. GitHub Pages serves the files as they are, with no build step and no package manager. The two exceptions are Rainproof and The Cat on the Scales, whose built files are committed (see [Portfolio](#portfolio)).

## Structure

| Path | Purpose |
| --- | --- |
| `index.html` | Homepage (services, evidence, experience, software, blog list, publications, contact) |
| `assets/css/` | `style.css`, the look of the whole site; `blog.css`, for the directories of the blog; `project.css`, for the pages of projects, the services and the terms; and `board-game.css`, for what the two games on a board have in common (see [Design](#design)) |
| `assets/js/theme.js` | The light and the dark theme, on every page |
| `assets/js/i18n.js` | Language switcher, on every page |
| `assets/js/messages.js` | The translations of the homepage |
| `assets/js/sections.js` | Sections and explanations that open and close: it opens the one that a link leads to, and all of them for printing |
| `assets/js/blog.js` | On the three entries of the blog: the filters of the directories. It also shows the top of a long table when the Tab key reaches it |
| `assets/js/quantum-chaos.js` | The figure "Quantum chaos", on the homepage and on `quantum-chaos/`: a quantum particle in a stadium, where classical motion is chaotic, and exact Bayesian inference about the direction in which it started. The states of the stadium are in `quantum-chaos.states.js`, a file that is calculated and not edited. Test it with `node assets/js/quantum-chaos.verify.js`, which also checks the numbers of its page, and compares the ten versions of the page with each other and with the homepage |
| `assets/js/detection.js` | An earlier figure, "Detection", now only on `detection/`: a quantum particle in a disc whose edge is an idealised detector, and exact Bayesian inference from the clicks of the detector. Test it with `node assets/js/detection.verify.js`, which also calculates again the numbers that its page takes from the model, and compares the ten versions of the page with each other |
| `assets/js/sound.js` | The sound of the three games Sperner's Curse, Tucker's Curse and Bus Stop Game: calculated tones, no recordings. The `sound.js` of each game makes its music from the position of the game, so no melody is stored. Test all of it with `node assets/js/sound.verify.js` |
| `assets/fonts/`, `assets/images/` | Fonts with their licences, icon, portrait and the picture for social sharing |
| `blog/` | Scientific blog entries and their detail pages |
| `blog/lectures/` | Lecture script placeholders in Markdown and their generated English web pages for Statistics in the Age of AI |
| `tools/build-lecture-pages.py` | Generates the lecture pages and updates the English course index and sitemap from the lecture README |
| `portfolio/` | Software development portfolio: one folder for each project |
| `portfolio/rainproof/` | Rainproof, a planner for money and decisions, with its sources in `source/` (Apache-2.0) |
| `portfolio/sperners-curse/` | Sperner's Curse, a browser game; the texts that its program shows are in `strings.js`. It has the same option with fog as Tucker's Curse, with its own `fog.js`. Test it with `node portfolio/sperners-curse/verify.js` |
| `portfolio/tuckers-curse/` | Tucker's Curse, the companion of that game; the texts that its program shows are in `strings.js`. It has an option with fog, as in dark chess: `fog.js` makes the view of one player, and the page and the computer get nothing else. Two sliders say how likely a cloud is beside the own vertices and farther away, and a mark shows a player which of the own labels the other one does not see. Test it with `node portfolio/tuckers-curse/verify.js`. With `--balance` it counts instead how often the first player wins small boards with perfect play |
| `portfolio/bus-stop-game/` | Bus Stop Game, a guessing game about crowds; the model is in `engine.js`, the drawing in `scene.js` and the texts that its program shows in `strings.js`. Test it with `node portfolio/bus-stop-game/verify.js`, which also checks every number on its pages |
| `portfolio/the-cat-on-the-scales/` | The Cat on the Scales, a haggling game about hidden moods, with its sources in `source/`; the texts that its program shows are in `source/src/words/`. To make and test it, see [Portfolio](#portfolio) |
| `portfolio/is-she-bluffing/` | Is She Bluffing?, a game in five nights about the design of experiments, after Fisher's lady tasting tea. `rules.js`, `chances.js` and `engine.js` judge the plans, `commissions.js` holds the commissions of the last night, and each night has a file of its own. All words are in `text.*.js`, one file for each language, with the same keys. The game fills the whole window and has its own `style.css`. Test it with `node portfolio/is-she-bluffing/verify.js`, which also checks the numbers in the texts and compares the ten languages with each other |
| `quantum-chaos/` | The page that explains the figure of the homepage, in every language, in the notation of the nLab. The homepage has the figure and a link to this page. When you change a number or a formula here, change it in all versions: the test of the figure compares them |
| `detection/` | The page of an earlier figure of the homepage, in every language: the model, in what sense it is quantum mechanics, and how it is calculated. When you change a number or a formula here, change it in all versions: the test of the figure compares them |
| `services/` | The full text of the services, in every language. The homepage has the short version: when you change one, check the other, and the structured data in `index.html`. The page begins with a table that leads from the reader's situation to a service, so every service is a `<section>` with an `id` that is the same in all languages; when you add or rename one, change that table, the links on the homepage and the structured data. It promises only what the owner does, and names evidence only where there is some. The services for experiments and for observational studies also explain how to design such a study, and the service of formal verification how it works, each in eight parts that open and close. Every part is a `<details class="explanation">` whose `id` is the same in all languages, and three buttons on the homepage lead there. `SortDates.lean` is the proof that the explanations of formal verification show and offer for download. Check it with `lean services/SortDates.lean`; when you change it, change the program on the ten pages too |
| `terms/` | Terms and conditions of the site and its programs, in every language. When you change them, change all versions and the date at the top |
| `sitemap.xml`, `robots.txt` | Search engine files |
| `tools/version-marks.mjs` | Updates the version marks in the pages (see [Version marks](#version-marks)) |

Outside Rainproof and The Cat on the Scales, every script is plain JavaScript, and the pages load it as it is.

## Lecture pages

The course index follows the six parts and 46 lectures in `blog/lectures/README.md`. The English scripts contain TODO placeholders for human authors. The earlier AI-assisted drafts are preserved in `blog/lectures/_drafts/` and are excluded from the generated pages. To regenerate the static pages after editing the scripts or index, use Python 3 and Pandoc 3:

```bash
python3 tools/build-lecture-pages.py --pandoc pandoc
node tools/version-marks.mjs
```

The generated pages work without a build step on GitHub Pages. A lecture remains marked in construction while its Markdown contains a standalone `TODO` line.

## Version marks

The pages load style sheets and scripts with a version mark, for example `style.css?v=0123456789`. Browsers keep files for some minutes, and without the mark they could combine a new page with an old style sheet. The mark is computed from the content of the file. **After you change any `.css` or `.js` file, or build Rainproof or The Cat on the Scales, run this and commit the pages that it updates:**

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
- **Formulas** are MathML, which browsers show without a script. A formula of its own stands in a paragraph with the class `formula`, and ends its sentence. The rules are in `style.css`.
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

- **Homepage.** There is one `index.html`, with the English text in it, so that it works without JavaScript. Translatable elements carry `data-i18n="key"` (or `data-i18n-html` for text with markup, and `data-i18n-attr="aria-label:key"` for attributes). The translations are in `assets/js/messages.js`. To translate a new element, add `data-i18n` with a new key and add that key to every language.
- **All other pages** (blog, portfolio, services, terms, and the page of the figure) are one file for each language. Each file lists its versions with `<link rel="alternate" hreflang="…">`, which the switcher follows. When you change a page, change all of its versions. When you add a page, add its versions to `sitemap.xml` too.
- **Rainproof's program** has its words in `portfolio/rainproof/source/interface/text.*.json` and `statements.*.json`. Build it after changing them.
- **The Cat on the Scales** has the words of its program in `portfolio/the-cat-on-the-scales/source/src/words/`, one file for each language. `en.ts` says what each text is for. Build it after changing them. Its rules, on the page of each language, use the same words for the buttons and the moods.
- **Is She Bluffing?** has the words of its program in `portfolio/is-she-bluffing/text.*.js`. Its ten pages differ only in their words.
- **Styles** use `margin-inline-start`, `text-align: start` and the like instead of left and right, so that Hebrew and Arabic pages are mirrored.
- Titles of cited papers, names of journals and names of programs stay in their original language.

## Portfolio

To add a project:

1. Make a folder in `portfolio/`.
2. Give it a page that uses `assets/css/style.css` and `assets/css/project.css`.
3. Add an entry to the section `id="portfolio"` of `index.html`.
4. Add the translation keys to `assets/js/messages.js`, for every language.
5. Add the page to `sitemap.xml`.
6. Link to `terms/` from its footer, and check that the terms are still true for it (data that it keeps or sends, advice, licences).

Only Rainproof and The Cat on the Scales have a build step. The sources of Rainproof are in `portfolio/rainproof/source`, and `ARCHITECTURE.md` there explains them. The sources of the game are in `portfolio/the-cat-on-the-scales/source`, and its tests need Chrome. To make and test either of them, run in that folder:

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
