# Above The Travelling Cheapskate

Website for The Travelling Cheapskate, hosted on GitHub Pages:
budget travel guides, videos, an About page, and the free $ZOMB community token.

## What's where

| Page | File |
|---|---|
| Home | `index.html` |
| Destinations (Valencia, Tangier, Lisbon, Oslo) | `destinations.html` |
| About me | `about.html` |
| Free plant giveaway (winners pick a houseplant) | `plant-giveaway.html` |
| $ZOMB (token details, free $ZOMB raffles, giveaways, payments, donations) | `zomb.html` |
| Official Rules for plant giveaways and $ZOMB raffles | `raffle-rules.html` |
| Contact + private message form | `contact.html` |
| Photo and font credits | `credits.html` |
| "Page not found" page | `404.html` |

- Styles and scripts for every page: `assets/css/site.css` and `assets/js/site.js`.
  Fonts (Fraunces and Inter, SIL Open Font License) are in `assets/fonts`.
- The $ZOMB page uses `zomb/` (page script, settings, giveaway lists and raffles). The smart contracts,
  tests and launch scripts are in `zombtoken/`. See `zombtoken/README.md`.
- Two owner tools live in `zomb/` and aren't linked from the site (bookmark them on your phone):
  `zomb/launch.html` launches $ZOMB from MetaMask's built-in browser, and `zomb/raffle-tools.html`
  runs free plant giveaways and $ZOMB raffles. See `RAFFLE-GUIDE.md`.
- `sitemap.xml` and the search and share tags on every page help Google find the site. See `SEO-GUIDE.md`.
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

## Free plant giveaways and $ZOMB raffles

See `RAFFLE-GUIDE.md`: how to run either kind from your phone, how the draw stays fair, and a checklist for
the people reviewing the Official Rules.
