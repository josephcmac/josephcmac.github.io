# josephcmac.github.io

Personal academic website of José Manuel Rodríguez Caballero, served by GitHub Pages at <https://josephcmac.github.io/>.

It is a static site: plain HTML, CSS and JavaScript, with no build step and no package manager.

## Structure

| Path | Purpose |
| --- | --- |
| `index.html` | Homepage (profile, research, publications, blog list, contact) |
| `style.css` | Shared styles for every page |
| `sections.js` / `sections.ts` | Theme picker, section toggles, link handling |
| `brownian.js` / `brownian.ts` | Animated background and its speed control |
| `i18n.js` | Language switcher (British English, Português, Français) |
| `blog/` | Scientific blog entries and their detail pages |
| `games/sperners-curse/` | Browser game (English only) |
| `sitemap.xml`, `robots.txt` | Search engine files |

The `.ts` files are the sources of the `.js` files that the pages load. There is no compiler in the repository, so when you change a `.ts` file, make the same change in its `.js` file (or compile it with `tsc` and commit the output).

## Languages

Visitors can choose English (UK), Português (Portugal) or Français from the picker in the header. The choice is remembered in the browser and carries over to every page. A language can also be set with a link parameter, for example `?lang=fr`.

- The English text is written in the HTML, so the page works without JavaScript.
- Translatable elements carry `data-i18n="key"` (or `data-i18n-html` for text with markup, and `data-i18n-attr="aria-label:key"` for attributes).
- The translations live in `i18n.js`, in the `MESSAGES` object.
- Paper titles, journal names, project names and blog article titles stay in their original language. Long-form blog entries and the game are English only; their navigation and footer are translated and a notice explains this.

To add or change a translation, edit the matching key in `i18n.js`. To translate a new element, add `data-i18n` with a new key and add that key to every language block.

## Local preview

The site has no build step. From the repository folder, run:

```bash
python3 -m http.server 8000
```

then open <http://localhost:8000/>.

## Licence

See [LICENSE](LICENSE).
