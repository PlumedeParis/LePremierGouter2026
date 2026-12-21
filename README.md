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
| `site-config.json` | Everything saved from the admin panel (changed texts, products, photos, order e-mails, admin code check and the locked GitHub key). |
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
- e-mailed to the order addresses chosen in the admin panel, through the free service [Web3Forms](https://web3forms.com)
  (the same service as Printables.Paris; free for 250 e-mails a month per key).
- still posted to the original Google Form too (see `FORM_ID` at the top of `js/main.js`).

**Each address needs its own Web3Forms key.** On web3forms.com, type the address under "Create your Access Key"
and open the e-mail that arrives: it contains the key (looks like `4de633fe-65e2-4a3f-bd13-d02d50620c67`).
Paste it next to the address in **Admin panel → E-mails des commandes**, then **Enregistrer**.
An address without a valid key receives nothing (the panel shows a warning). If no e-mail can be sent,
the customer sees an error and can try again.

## Admin panel

Open `admin.html` (for example `https://plumedeparis.github.io/LePremierGouter2026/admin.html`) and enter the admin code.
From there you can add or remove products, change any text (FR / EN / PL), replace photos,
choose which addresses receive the orders, and change the admin code.

**Enregistrer** (Save) writes the changes into `site-config.json` in this repository through the GitHub API.
GitHub Pages republishes the site on its own, and the change is live in about 1 minute.

**GitHub key (once, ever):** the first time, the panel asks for a GitHub "fine-grained personal access token".
The screen shows the steps: only this repository, **Contents: Read and write**.
The panel locks the key with the admin code (PBKDF2 + AES-GCM) and saves it in `site-config.json`.
From then on, the code alone opens the panel and saves, on any device.

**Reset:** in the panel, go to *Réglages*, then *Réinitialiser le site*. Every text, product and photo goes back to the original.

Security, honestly: the locked key is in a public file. Someone with a powerful computer can try every 6-digit code
in minutes, and could then change the website. A longer code (10 or more characters, letters and numbers) makes that far harder.
If it ever happens, delete the key on GitHub (Settings, Developer settings, Personal access tokens), make a new one, and reset the site.
The order e-mail addresses in `site-config.json` are also visible to anyone.

## GitHub Pages

1. On GitHub, open the repository, then **Settings**, then **Pages**.
2. Under *Build and deployment*, set *Source* to **Deploy from a branch**. Pick the branch that holds these files and the folder **/ (root)**, then **Save**.
3. After about a minute, the site is live at `https://<your-user>.github.io/<repo>/`.

The empty `.nojekyll` file tells GitHub to serve the files as they are.
