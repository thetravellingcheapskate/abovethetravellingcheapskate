# Free $ZOMB raffles

Raffles on the $ZOMB page are **free to enter**: no purchase or payment of any kind, one entry per person,
18+. Winners get $ZOMB, sent from your wallet. Every draw uses a public Base block that nobody can know
in advance, so anyone can check that it was fair.

You run everything from your phone with the raffle tools page:
`https://thetravellingcheapskate.github.io/abovethetravellingcheapskate/zomb/raffle-tools.html`
It isn't linked from the site and asks search engines not to list it, so bookmark it.

## Before your first raffle (one time)

1. **Have the rules reviewed.** Open
   `https://thetravellingcheapskate.github.io/abovethetravellingcheapskate/raffle-rules.html`
   (sample rules with [placeholders]), tap **Print or save as PDF**, and send it to your lawyer friends
   with the checklist at the end of this guide. Their edits go in `zomb/raffle-rules-template.html`.
   Until you tick "rules reviewed" for a raffle, it shows as "coming soon" and takes no entries.
2. **Choose how people enter.**
   - *Form on your $ZOMB page* (default): uses Formspree, like your contact form. Paste your Formspree
     link in the raffle tools under **Settings**. The free plan allows 50 submissions a month, so this
     suits small raffles among friends. Entries arrive by email.
   - *Your own Google Form*: free with no monthly limit. Ask for name, email, Base wallet address
     (optional) and a required checkbox "I'm 18 or older, I'm eligible, and I agree to the Official Rules",
     and link it to a Google Sheet. Paste the form's link when you create the raffle.
3. **Launch $ZOMB** (`zomb/launch.html`) before you send prizes. You can create and open a raffle
   before that.

## Running a raffle

Each change you make in the tools goes live when you **publish**: tap **Copy raffles.json**, then
**Open raffles.json on GitHub**, tap the pencil, select everything, paste, and commit.

1. **Create it.** Tap **+ New raffle**: name, number of winners, $ZOMB per winner, when entries open and
   close, and the draw time (at least 1 hour after entries close). Times are Central Time. Tick "rules
   reviewed" once your lawyer friends have signed off. Publish.
2. **Share it.** The tools make a feed post and a story image plus a caption with the required fine print.
   Copy the caption, share or download the image, and post it with the raffle link in your bio.
3. **Lock the entries** after they close and before the draw:
   - From a Google Form: in the answers sheet, select the rows together with the header row, copy,
     and paste them into the tools.
   - From the form on your site: each Formspree email has an `entry_line` like
     `Maria Gonzalez, maria@example.com, 0x…`. Paste one per line.
   Tap **Check entries**. The tools remove duplicates (same email or wallet), entries without a valid
   email, entries without the 18+ confirmation and late entries, and show you why. Tap **Lock**, then
   **publish before the draw time** so everyone can see the numbered list first.
   Optional extra proof: in MetaMask's browser, tap **Post the fingerprint on Base** (a 0 ETH transaction
   to yourself that costs a fraction of a cent).
4. **Draw** at the draw time: tap **Draw the winners**, then publish.
5. **Email each winner** with the **Email winner** button. They have 14 days to reply with their Base
   wallet address.
6. **Send prizes** in MetaMask's built-in browser: paste the winner's wallet, tap **Send**, tap again to
   confirm, and approve in your wallet. Publish so the raffle page shows "Prize sent ✓".
7. **No reply in 14 days?** Tap **Didn't reply within 14 days**. The next alternate moves up: email them.

## How the draw stays fair

- The numbered entry list (first name, last initial, shortened wallet) and its fingerprint are published
  before the draw. The GitHub history of `zomb/raffles.json` shows when.
- Winners come from the hash of the **first Base block made at or after the draw time**. Nobody can
  know or choose it in advance, including you.
- seed = keccak256(block hash, raffle ID, list fingerprint). Pick number k is keccak256(seed, k) modulo
  the number of entries left. The first picks win; the next ones are alternates, in order.
- Anyone can tap **Check this draw yourself** on the raffle page to redo the math.

## Privacy

Entrants' emails never go into `raffles.json`. They stay in the browser you used to lock the list.
**Download private list (CSV)** keeps a backup; keep it private. The rules say entry details are deleted
within 90 days after all prizes are delivered.

## Checklist for your lawyer friends

These are the points the Official Rules take a position on. Please confirm or change each one:

- **Eligibility**: US residents only (the default), or 18+ anywhere it's allowed? Age 18 or the local age
  of majority? The sponsor's family and household are excluded.
- **No purchase necessary**: entry is free online, with a free alternative entry by email.
- **Prize value**: $ZOMB isn't sold, bought back or exchangeable for cash, so the rules state an
  approximate retail value of $0. Is that the right way to describe it?
- **Token questions**: does giving away a personal token raise any securities, money-transmission or tax
  points? The rules say it isn't offered as an investment and has no promised value.
- **State rules**: do any state registration or bonding rules apply? They usually depend on total prize
  value.
- **Sponsor details**: name, mailing address (left blank for now) and governing law (Missouri).
- **Winner timeline**: email within 3 days of the draw, 14 days to claim, prizes sent within 7 days of a
  valid claim, up to 3 alternates.
- **Privacy**: what's collected, who processes it (Formspree or Google Forms) and the 90-day deletion.
- **Platforms and affiliations**: the rules include Instagram's required release and "not sponsored,
  endorsed or administered by Instagram" statement, and say the raffle isn't connected to Missouri S&T,
  the Kummer Institute or the other companies named.

The rules page is a starting draft, not legal advice. Keep the `{{placeholders}}` when editing the
template, and don't change the rules while a raffle is open.
