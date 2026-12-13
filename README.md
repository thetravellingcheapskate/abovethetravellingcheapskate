# Above The Travelling Cheapskate

Website for The Travelling Cheapskate, hosted on GitHub Pages:
budget travel guides, videos, an About page, and the free $ZOMB community token.

## What's where

| Page | File |
|---|---|
| Home | `index.html` |
| Destinations (Valencia, Tangier, Lisbon, Oslo) | `destinations.html` |
| About me | `about.html` |
| $ZOMB (token details, giveaways, payments, donations) | `zomb.html` |
| Contact + private message form | `contact.html` |
| Photo and font credits | `credits.html` |
| "Page not found" page | `404.html` |

- Styles and scripts for every page: `assets/css/site.css` and `assets/js/site.js`.
  Fonts (Fraunces and Inter, SIL Open Font License) are in `assets/fonts`.
- The $ZOMB page uses `zomb/` (page script, settings and giveaway lists). The smart contracts,
  tests and launch scripts are in `zombtoken/`. See `zombtoken/README.md`.
- The old addresses `courses.html`, `portfolio.html` and `pricing.html` forward to the new pages,
  so existing links keep working.

## Swap in your own photos

The cats and plants on the homepage are placeholders. Upload your photos to `assets/img/`, then in
`index.html` search for "Placeholder photos" and change each `src="..."` to your file
(for example `assets/img/lisbon-1.jpg`). Update the `alt` text and caption too.
Keep photos about 1600 px wide or smaller so the site loads fast. If you replace the borrowed
city or placeholder photos, remove them from `credits.html`.

## Private messages

See `SETUP-MESSAGES.md` to connect the Contact page's private message form to your own inbox.
