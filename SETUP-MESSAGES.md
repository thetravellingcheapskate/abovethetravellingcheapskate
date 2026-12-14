# Turn on private messages (about 2 minutes)

The Contact page has a **private message form**. Messages go to your own private inbox at Formspree
and are also emailed to you. Visitors never see them, and they're never posted on the site.

1. Go to **formspree.io** and sign up. The free plan is enough for a personal site
   (it allows 50 messages a month and keeps 30 days of history).
2. Create a new form, name it something like "Website messages", and choose the email address
   that should get a copy of each message.
3. Copy the form's endpoint. It looks like `https://formspree.io/f/abcdwxyz`.
4. In `contact.html`, find `https://formspree.io/f/YOUR_FORM_ID` and replace `YOUR_FORM_ID`
   with your code (`abcdwxyz` in the example).
   On GitHub: open `contact.html`, click the pencil icon (Edit), press Ctrl+F (Cmd+F on a Mac),
   search for `YOUR_FORM_ID`, change it, then commit.
5. Send yourself a test message from the live site. Formspree may ask you to confirm your email first.

**Reading your messages:** log in at formspree.io and open your form's submissions.
Each message also arrives in your email.

**Until you do this,** the form still works: pressing "Send privately" opens the visitor's email app
with the message addressed to thetravellingcheapskate@gmail.com.

## Raffle entries (optional)

The entry forms for plant giveaways and $ZOMB raffles can use Formspree too. Open `zomb/raffle-tools.html`, open
**Settings**, paste the same `https://formspree.io/f/...` link (or the link of a second form just for
raffles), tap **Save settings**, and publish (step 3). Keep in mind that messages and raffle entries
share the 50 submissions a month if they use the same form. For bigger raffles, use a Google Form
instead (see `RAFFLE-GUIDE.md`).
