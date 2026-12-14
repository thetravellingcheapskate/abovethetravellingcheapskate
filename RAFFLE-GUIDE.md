# Free plant giveaways and $ZOMB raffles

There are two separate kinds of free giveaway, and a giveaway is always one or the other:

| | Plant giveaway | $ZOMB raffle |
|---|---|---|
| Prize | Each winner picks a houseplant from your list | Each winner gets $ZOMB |
| Shows on | `plant-giveaway.html` | `zomb.html` |
| Who can enter | US residents 18+ (plants ship within the US) | US residents 18+, or anyone 18+ where it's allowed |
| Entrants need | Name, email, the plant they'd like | Name, email, a Base wallet if they have one |
| You deliver | Pickup in Rolla, free shipping, or either | $ZOMB sent from your wallet |

Both are **free to enter**: no purchase or payment of any kind, one entry per person. Both use the same fair
draw: a public Base block that nobody can know in advance, so anyone can check that it was fair.

You run both from your phone with the raffle tools page:
`https://thetravellingcheapskate.github.io/abovethetravellingcheapskate/zomb/raffle-tools.html`
It isn't linked from the site and asks search engines not to list it, so bookmark it.

## Before your first giveaway (one time)

1. **Have the rules reviewed.** Open
   `https://thetravellingcheapskate.github.io/abovethetravellingcheapskate/raffle-rules.html`
   (sample rules covering both kinds, with [placeholders]), tap **Print or save as PDF**, and send it to your
   lawyer friends with the checklist at the end of this guide. Their edits go in `zomb/raffle-rules-template.html`.
   Until you tick "rules reviewed" for a giveaway, it shows as "coming soon" and takes no entries.
2. **Choose how people enter.**
   - *Form on your site* (default): uses Formspree, like your contact form. Paste your Formspree link in the
     raffle tools under **Settings**. The free plan allows 50 submissions a month, so this suits small
     giveaways among friends. Entries arrive by email.
   - *Your own Google Form*: free with no monthly limit. Ask for name, email and a required checkbox
     "I'm 18 or older, I'm eligible, and I agree to the Official Rules". For a plant giveaway, add a
     multiple-choice question "Which plant would you like?" with your plant list. For a $ZOMB raffle, add an
     optional "Base wallet address" question. Link the form to a Google Sheet, and paste the form's link when
     you create the giveaway.
3. **$ZOMB raffles only:** launch $ZOMB (`zomb/launch.html`) before you send prizes.

## Running a giveaway

Each change you make in the tools goes live when you **publish**: tap **Copy raffles.json**, then
**Open raffles.json on GitHub**, tap the pencil, select everything, paste, and commit.

1. **Create it.** Tap **+ New raffle** and choose **Plant giveaway** or **$ZOMB raffle**. Then set the name, the
   number of winners, when entries open and close, and the draw time (at least 1 hour after entries close).
   Times are Central Time.
   - Plant giveaway: list the plants winners can pick from (one per line), the value per plant, and how winners
     get it (pickup in Rolla, free shipping in the contiguous US, or either).
   - $ZOMB raffle: the $ZOMB per winner.
   Tick "rules reviewed" once your lawyer friends have signed off, then publish.
2. **Share it.** The tools make a feed post and a story image plus a caption with the required fine print.
   Copy the caption, share or download the image, and post it with the link in your bio.
3. **Lock the entries** after they close and before the draw:
   - From a Google Form: in the answers sheet, select the rows together with the header row, copy, and paste
     them into the tools.
   - From the form on your site: each Formspree email has an `entry_line` like
     `Maria Gonzalez, maria@example.com, plant: Pothos`. Paste one per line.
   Tap **Check entries**. The tools remove duplicates, entries without a valid email, entries without the 18+
   confirmation and late entries, and show you why. Tap **Lock**, then **publish before the draw time** so
   everyone can see the numbered list first. Plant picks and emails stay private on your phone.
   Optional extra proof: in MetaMask's browser, tap **Post the fingerprint on Base**.
4. **Draw** at the draw time: tap **Draw the winners**, then publish.
5. **Email each winner** with the **Email winner** button. The email asks for what the prize needs: the plant
   they want and pickup or a mailing address, or their Base wallet address. They have 14 days to reply.
6. **Deliver the prizes:**
   - Plant: hand it over or ship it, then tap **Plant delivered** (tap again to confirm).
   - $ZOMB: in MetaMask's browser, paste the winner's wallet, tap **Send**, tap again, and approve in your wallet.
   Publish so the giveaway page shows the prize as delivered.
7. **No reply in 14 days?** Tap **Didn't reply within 14 days**. The next alternate moves up: email them.

## How the draw stays fair

- The numbered entry list (first name and last initial, plus a shortened wallet for $ZOMB raffles) and its
  fingerprint are published before the draw. The GitHub history of `zomb/raffles.json` shows when.
- Winners come from the hash of the **first Base block made at or after the draw time**. Nobody can know or
  choose it in advance, including you.
- seed = keccak256(block hash, raffle ID, list fingerprint). Pick number k is keccak256(seed, k) modulo the number
  of entries left. The first picks win; the next ones are alternates, in order.
- Anyone can tap **Check this draw yourself** on the giveaway page to redo the math.

## Privacy

Entrants' emails and plant picks never go into `raffles.json`. They stay in the browser you used to lock the list.
**Download private list (CSV)** keeps a backup; keep it private. Mailing addresses only come from plant winners who
choose shipping, by email. The rules say entry details are deleted within 90 days after all prizes are delivered.

## Checklist for your lawyer friends

These are the points the Official Rules take a position on. Please confirm or change each one:

- **Eligibility**: plant giveaways are US-only (residents 18+, or the local age of majority). $ZOMB raffles are
  US-only by default, with an option for 18+ anywhere it's allowed. The sponsor's family and household are excluded.
- **No purchase necessary**: entry is free online, with a free alternative entry by email.
- **Plant prizes**: each giveaway states the plant list and an approximate retail value per plant (you set it,
  for example $20), plus the total. Winners can switch plants if one isn't available, or the sponsor substitutes a
  similar plant of equal or greater value.
- **Shipping plants**: shipping is free and within the contiguous US. Some plants can't be mailed to some states
  (for example, citrus can't be sent into California, and Hawaii has extra quarantines), so the rules let a winner
  pick another plant or pick it up. Is that enough?
- **$ZOMB prizes**: $ZOMB isn't sold, bought back or exchangeable for cash, so the rules state its value as $0.
  Does giving away a personal token raise any securities, money-transmission or tax points?
- **State rules**: do any state registration or bonding rules apply? They usually depend on total prize value.
- **Sponsor details**: name, mailing address (left blank for now) and governing law (Missouri).
- **Winner timeline**: email within 3 days of the draw, 14 days to claim, prizes sent (or ready for pickup)
  within 7 days of a valid claim, up to 3 alternates.
- **Privacy**: what's collected, who processes it (Formspree or Google Forms, and the shipping carrier for
  plants), mailing addresses only from plant winners who choose shipping, and the 90-day deletion.
- **Platforms and affiliations**: the rules include Instagram's required release and "not sponsored, endorsed or
  administered by Instagram" statement, and say the giveaways aren't connected to Missouri S&T, the Kummer
  Institute or the other companies named.

The rules page is a starting draft, not legal advice. Keep the `{{placeholders}}` and `data-if` markers when
editing the template, and don't change the rules while a giveaway is open.
