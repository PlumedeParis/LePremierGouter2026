# Le Premier Goûter — site (plain HTML)

**To change the website, read [ADMIN-GUIDE.md](ADMIN-GUIDE.md)** (a few simple steps).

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
| `site-config.json` | Everything saved from the admin panel (changed texts, products, photos, order e-mails, admin code check). |
| `js/mail.js` | Sends the order e-mails with Web3Forms. |
| `updates/`, `.github/` | Where the admin panel drops its saves, and the GitHub workflow that applies them and publishes the site. |
| `admin.html`, `js/admin.js`, `css/admin.css` | The admin panel. |
| `carte.html` | The menu to print (A4), always up to date with the products. `carte.html?lang=en` or `?lang=pl` for English or Polish. |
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
- e-mailed to every order address chosen in the admin panel (`js/mail.js`), through the free service
  [Web3Forms](https://web3forms.com) (the same as Printables.Paris). Each address needs its own Web3Forms key:
  on web3forms.com, type the address under "Create your Access Key" and paste the key you receive next to the address
  in **Admin panel → E-mails des commandes**. An address without a key receives nothing (the panel shows a warning).
- still posted to the original Google Form too (see `FORM_ID` at the top of `js/main.js`).

If no e-mail can be sent, the customer sees an error and can try again.
In the panel, **E-mails des commandes → Envoyer un e-mail de test** checks each address.

## Admin panel

Open `admin.html` (for example `https://plumedeparis.github.io/LePremierGouter2026/admin.html`) and enter the admin code.
From there you can add or remove products, change any text (FR / EN / PL), replace photos,
choose which addresses receive the orders, and change the admin code.

**No key is needed.** **Enregistrer** opens the GitHub website with a small update file already filled in
(`updates/<date>.txt`). You click **Commit changes** (you must be logged in to GitHub with write access).
With new photos, the panel downloads the update file instead, and you drag it onto the GitHub upload page that it opens.
The workflow `.github/workflows/publish.yml` then copies the update into `site-config.json` (photos into `images/uploads/`),
deletes the update file and publishes the site. The change is live 1 to 2 minutes later.

**Reset:** in the panel, go to *Réglages*, then *Réinitialiser le site*. Every text, product and photo goes back to the original.

Security: the code only opens the panel. Nothing changes on the website until someone with write access to the repository
clicks **Commit changes** on GitHub, so a stranger who guessed the code still could not change the site.
The order e-mail addresses in `site-config.json` are visible to anyone.

## GitHub Pages

The site is published from the repository: **Settings → Pages → Deploy from a branch** (the default branch, `/ (root)`),
or **Source: GitHub Actions**. Both work: the workflow `Publier le site` also publishes the site after each admin save.
The site is live at `https://<your-user>.github.io/<repo>/`.

The empty `.nojekyll` file tells GitHub to serve the files as they are.
