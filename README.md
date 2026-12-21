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
| `js/config.js` | Address of the Google Apps Script backend (orders by e-mail + admin panel). |
| `admin.html`, `js/admin.js`, `css/admin.css` | The admin panel. |
| `apps-script/Code.gs` | The backend to paste into Google Apps Script. |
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
- e-mailed to the order recipients (set in the admin panel), through the Google Apps Script backend;
- still posted to the original Google Form too (see `FORM_ID` at the top of `js/main.js`).

## Admin panel and e-mails

Open `admin.html` (for example `https://<your-user>.github.io/<repo>/admin.html`) and enter the admin code.
From there you can add or remove products, change any text (FR / EN / PL), replace photos,
choose which addresses receive the orders, and change the admin code.
**Enregistrer** (Save) updates the live site straight away. There's no rebuild: the site downloads the saved changes each time it opens.

The secrets (admin code, order e-mail addresses) are stored only in your Google account,
never in these files, so the repository can stay public.

### One-time setup (about 5 minutes)

1. Go to https://script.google.com and click **New project**. Name it "Le Premier Goûter".
2. Delete the sample code, then paste the whole content of `apps-script/Code.gs`. Save (💾).
3. Click **Project Settings** (⚙️, left bar), then **Script properties**, then **Add script property**, and add:
   - `ADMIN_CODE`: your admin code
   - `RECIPIENTS`: the addresses that receive orders, separated by commas
4. Go back to **Editor** (`< >`), choose the function **testSetup** in the toolbar and click **▶ Run**.
   Accept the permissions (Google shows "unverified app": click *Advanced*, then *Go to Le Premier Goûter*).
   A test e-mail arrives in the recipients' inboxes.
5. Click **Deploy**, then **New deployment**. Next to "Select type", click ⚙️ and choose **Web app**:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
   
   Click **Deploy** and copy the **Web app URL** (it ends with `/exec`).
6. Paste that URL in `js/config.js`, between the quotes of `window.LPG_BACKEND_URL = "";`, and commit.

If you change `Code.gs` later, use **Deploy**, then **Manage deployments**, then ✏️, then *Version: New version*, then **Deploy**.
That keeps the same URL.

Notes:
- Orders are sent from your Gmail account. A free Gmail account can send about 100 e-mails a day.
- After 8 wrong codes in a row, the admin login is locked for 15 minutes.
- Uploaded photos go into a "Le Premier Goûter — images du site" folder in your Google Drive. They're shared "anyone with the link" so the site can show them.

## GitHub Pages

1. On GitHub, open the repository, then **Settings**, then **Pages**.
2. Under *Build and deployment*, set *Source* to **Deploy from a branch**. Pick the branch that holds these files and the folder **/ (root)**, then **Save**.
3. After about a minute, the site is live at `https://<your-user>.github.io/<repo>/`.

The empty `.nojekyll` file tells GitHub to serve the files as they are.
