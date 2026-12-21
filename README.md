# Le Premier Goûter — site (plain HTML)

The site from https://le-premier-gouter-ysyvqj.freebuff.site/, converted from its React build into
plain HTML, CSS and JavaScript. You don't need a build step or a framework: open `index.html` in a browser,
or upload the folder to any static host (GitHub Pages, Netlify, OVH, etc.).

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The whole page, in French. Edit texts and markup here. |
| `css/styles.css` | All the styles (the original site's CSS). |
| `js/main.js` | Interactions: language switch, search (⌘K or `/`), settings, reservation form, menu, photo lightbox, mobile menu, FAQ, scroll animations. |
| `js/translations.js` | English and Polish texts for the page (`page`), and every pop-up text in FR/EN/PL (`ui`). |
| `js/icons.js` | The icons (Lucide) the pop-ups use. |
| `images/`, `fonts/`, `favicon.svg` | Photos, fonts (Cormorant Garamond and Manrope, Latin subsets) and icon. |

## Editing texts

- **French page text**: edit it directly in `index.html`.
- **English / Polish page text**: each translated element in `index.html` has a key, for example
  `data-i18n="t20"`. The matching entry in `js/translations.js` under `page` holds its `en` and `pl` text.
  Attribute translations (alt text, aria-label) use `data-i18n-attr="alt:a61"` the same way.
  If an entry is a list, its items replace the element's pieces of text in order, around the icons and inner tags.
- **Pop-up texts** (search, settings, reservation, menu, gallery captions): edit `ui.fr`, `ui.en` and `ui.pl` in
  `js/translations.js`. The menu items (Petit Écolier, Coca-Cola…) live under `ui.<lang>.menu.categories`.

## Reservations

The reservation form posts to the same Google Form as the original site (see `FORM_ID` at the top of `js/main.js`).
