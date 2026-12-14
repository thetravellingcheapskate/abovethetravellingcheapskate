# Getting found on Google (SEO)

The site is now set up for search engines:

- Every page has its own title and description, written around what people search for
  ("budget travel tips", the four cities, "free plant giveaway").
- Each page tells Google its main address (a canonical link), so copies like `index.html` and the
  home page count as one page.
- Share cards: links posted on Instagram, Facebook, LinkedIn, X or iMessage show a picture, a title
  and a description (`assets/img/og-default.jpg`, `og-plants.jpg` for the plant giveaway and `og-zomb.jpg` for $ZOMB).
- Structured data tells Google who runs the site (you, with your YouTube and LinkedIn), what the
  destination guides cover, and the plant giveaway FAQ.
- `sitemap.xml` lists the pages that should show up in search. The 404 page, the rules page,
  the old redirect pages and the two owner tools are kept out of search results.

## Tell Google about the site (about 10 minutes, free)

1. Go to **search.google.com/search-console** and sign in with your Google account.
2. Choose **URL prefix** (not Domain) and enter exactly:
   `https://thetravellingcheapskate.github.io/abovethetravellingcheapskate/`
3. For verification, pick **HTML file**. Download the file Google gives you (it's named like
   `google1234abcd.html`), upload it to the main folder of your GitHub repository, wait a minute or two,
   then click **Verify** in Search Console. Leave that file on GitHub for good.
4. In Search Console, open **Sitemaps**, enter `sitemap.xml` and click **Submit**.
5. Open **URL inspection**, paste the address of your home page, and click **Request indexing**.
   Do the same for `plant-giveaway.html` and `destinations.html`.

New sites usually take a few days to a few weeks to appear. Search Console's **Performance** report then
shows which searches bring people to the site.

**Bing (also free):** at **bing.com/webmasters**, choose **Import from Google Search Console**. Bing also
powers DuckDuckGo and Yahoo results.

## What helps most from here

- **Link to the site from everything you run.** Put the site address in your YouTube channel's links and in
  every video description, your Instagram and TikTok bios, and your LinkedIn profile. Links from places
  people already trust are the strongest signal you can get for free.
- **Ask for a link where it fits:** your student organizations' pages, the international student club,
  or a scholarship or study-abroad blog post about your trip.
- **Add real content.** Each new trip guide, with your own photos, captions and specific tips (prices,
  routes, free things to do), gives Google something new to rank. Replace the placeholder cat and plant
  photos on the home page with real trip photos and describe each one in its alt text.
- **Use the same name everywhere:** "The Travelling Cheapskate" on the site, YouTube and social media.
- **Keep giveaways running.** Every new giveaway, shared with its link, brings visitors back.

## Good to know

- A `robots.txt` file only works at the very root of a domain, so this project doesn't need one.
  Search engines can crawl every page, and the pages that should stay out of results say so themselves.
- If you ever want your own domain (like `travellingcheapskate.com`), it costs about $10–15 a year. GitHub
  Pages supports it for free, and Search Console can move your rankings across. It's optional.
- If you add a page, ask Claude to rebuild `sitemap.xml`, or add the page's address to it yourself.
