# Vistas: Beauty of the Desert

The website for Melvin Morales's landscape photography exhibit, live at [vistasexhibit.com](https://vistasexhibit.com). The exhibit closed December 16, 2026; the site keeps the gallery, the story behind each photo and the print shop.

## How it's built

Plain HTML, CSS and a little JavaScript, served by GitHub Pages from `main` (the `CNAME` file sets the domain). There is no build step.

| File | What it does |
|---|---|
| `index.html`, `gallery.html`, `photo.html`, `shop.html`, `exhibit.html`, `about.html`, `book.html`, `media-kit.html` | The pages. `photo.html?id=N` shows one photo |
| `privacy.html`, `terms.html` | Privacy policy and terms |
| `404.html` | Shown for any address that doesn't exist |
| `sold.js` | Which prints are sold. Written by the sync workflow, don't edit by hand for long |
| `protect.js` | Blocks right click and drag on photos (a deterrent only) |
| `exhibit-cards.html`, `vistas-exhibit-cards.pdf`, `vistas-qr-codes.zip` | Printed wall cards and QR codes from the exhibit |

## Workflows

- **Sync sold prints** (`.github/workflows/sync-sold.yml`, hourly): reads the Stripe payment links with the `STRIPE_API_KEY` repo secret (a restricted, read only key) and rewrites `sold.js`. A print counts as sold when its payment link is turned off or has hit its sales limit. Photo ids map to payment links in `scripts/sync-sold.mjs`, which must match `photo.html`.
- **Keep scheduled workflows alive** (daily): GitHub pauses scheduled workflows after 60 quiet days, so this pushes an empty commit after 50.
- **Site check** (every PR and push to main): `node scripts/check-site.mjs` looks for broken links, missing titles, descriptions, `lang` and alt text, and bad JSON-LD.
- **Dependabot**: monthly updates for the GitHub Actions used above.

## Making a change

Edit the HTML, run `node scripts/check-site.mjs` (Node 22 or later), open a PR, and merge. GitHub Pages publishes `main` within a minute or two.

To sell a new print: create a Stripe payment link, add it to `photo.html` and to `URL_TO_ID` in `scripts/sync-sold.mjs` with the same id.
