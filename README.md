# Le Premier Goûter — site (plain HTML)

**To change the website, read [ADMIN-GUIDE.md](ADMIN-GUIDE.md)** (6 simple steps).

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
| `site-config.json` | Everything saved from the admin panel (changed texts, products, photos, order e-mails, admin code hash). |
| `admin.html`, `js/admin.js`, `css/admin.css` | The admin panel. |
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

Each reservation is:
- e-mailed to the order addresses chosen in the admin panel, through the free service [FormSubmit](https://formsubmit.co)
  (no account needed). The first address receives the e-mail and the others get a copy.
- still posted to the original Google Form too (see `FORM_ID` at the top of `js/main.js`).

**One-time activation:** the very first reservation makes FormSubmit send an "Activate Form" e-mail to the
**first** address. Click the button inside it once. Orders arrive normally after that. If you later change the first address,
the new one needs activating the same way.

## Admin panel

Open `admin.html` (for example `https://plumedeparis.github.io/LePremierGouter2026/admin.html`) and enter the admin code.
From there you can add or remove products, change any text (FR / EN / PL), replace photos,
choose which addresses receive the orders, and change the admin code.

**Enregistrer** (Save) writes the changes into `site-config.json` in this repository through the GitHub API.
GitHub Pages republishes the site on its own, and the change is live in about 1 minute.

**GitHub key (once per device):** to be allowed to save, the panel asks for a GitHub "fine-grained personal access token",
and shows the steps on screen:
- create it at https://github.com/settings/personal-access-tokens/new
- *Repository access*: only this repository
- *Permissions*: **Contents: Read and write**

The key stays in that device's browser only.

Security, honestly:
- The real lock is the GitHub key. Without it, nobody can change the site, even if they know the code.
- The admin code only opens the panel. It's stored as a hash in `site-config.json`, which is public, and a 6-digit
  code can be guessed from that hash. So never share the GitHub key, and remove it from shared computers
  (tab *Code admin*, then *Retirer la clé de cet appareil*).
- The order e-mail addresses are in `site-config.json`, so anyone who looks at the site's files can see them.

## GitHub Pages

1. On GitHub, open the repository, then **Settings**, then **Pages**.
2. Under *Build and deployment*, set *Source* to **Deploy from a branch**. Pick the branch that holds these files and the folder **/ (root)**, then **Save**.
3. After about a minute, the site is live at `https://<your-user>.github.io/<repo>/`.

The empty `.nojekyll` file tells GitHub to serve the files as they are.
