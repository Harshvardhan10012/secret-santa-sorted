# Winter Hacks submission kit

Deadline: **Sunday 20 December 2026, midnight IST.** You submit three things: a public repo, a demo video (≤ 3 min, YouTube public or unlisted), and a short writeup.

## Checklist (things only you can do)

- [ ] Checked in at https://www.wemakedevs.org/aws/winter (signed in with your WeMakeDevs account)
- [ ] AWS Builder Center profile: student status **verified** (https://bit.ly/abc-verify), profile picture and bio added
- [ ] Deployed: `sam build` then `sam deploy`, and pasted the `AppUrl` into README.md
- [ ] Pushed this folder to a **public** GitHub repo
- [ ] Recorded the demo video, uploaded it to YouTube (public or unlisted), and checked the link in a signed-out/incognito window
- [ ] Filled in the submission form with the repo link, video link and writeup below

## Writeup (paste into the form; edit to taste)

**Secret Santa, Sorted** is a no-sign-up Secret Santa organiser for hostels, offices and families. It's for the person in every WhatsApp group who says "let's do Secret Santa!" in December and then has to deal with chits in a bowl.

**Problem:** Paper draws break down. People draw themselves or their partner, the organiser can't take part fairly, friends away for the holidays can't pull a chit, and nobody knows what their person actually wants.

**What we built:** The organiser creates a group (budget, date, note) and shares one invite link on WhatsApp. People join with their name and a wishlist. The organiser can mark pairs who shouldn't draw each other (couples, roommates). One tap draws names fairly: nobody gets themselves or an excluded person, and if the exclusions make a draw impossible it says so. Everyone opens a private link and taps a present to unwrap their match and that person's wishlist. A "gift ready" tracker shows the organiser progress (7/10 ready) without revealing any pairs, so the organiser can take part too.

**Where AWS fits:** The app is fully serverless and deployed with AWS SAM. Amazon API Gateway (HTTP API, rate limited) gives it a public HTTPS URL. AWS Lambda (Node.js 22 on arm64) serves the web app and the JSON API and runs the draw (randomised backtracking that respects exclusions). Amazon DynamoDB (on-demand, single-table design) stores groups and members, with TTL deleting groups automatically after 120 days. Private links use random tokens stored only as SHA-256 hashes, so a match is only ever returned to the person giving the gift.

**AI tools used:** Claude Code (Anthropic) helped write the code and docs.

## Demo video script (about 2:30)

| Time | Show | Say |
|---|---|---|
| 0:00–0:20 | Title / your face / hostel WhatsApp | "Every December our hostel group does Secret Santa with chits in a bowl. Someone always draws themselves, couples draw each other, and nobody knows what to buy. So we built Secret Santa, Sorted." |
| 0:20–0:50 | Home page → create group (name, ₹500, 25 Dec, wishlist) | "The organiser creates a group in about 20 seconds. No sign-up." |
| 0:50–1:15 | Organiser page → WhatsApp share → open invite link in a second browser/phone, join as "Rahul" with a wishlist | "Share one link. Friends join with their name and a wishlist that only their Secret Santa will see." |
| 1:15–1:35 | Add an exclusion (Rahul ↔ Ananya) → Draw names | "Couples or roommates? Keep them apart. Then one tap draws names fairly." |
| 1:35–2:00 | On the phone: tap the present → reveal → wishlist → "Mark my gift as ready". Back on organiser: "1 of 4 gifts ready" | "Everyone unwraps their own match. The organiser sees progress but never who got whom, so they get surprised too." |
| 2:00–2:30 | AWS console: Lambda function, API Gateway HTTP API, DynamoDB table items (show the MEMBER# rows), and `template.yaml` | "It's fully serverless on AWS: API Gateway in front, Lambda running the app and the draw, DynamoDB storing groups with TTL cleanup, all deployed with one `sam deploy`." |
| 2:30–2:40 | Live URL on screen | "Try it for your own group this winter." |

Tip: rules say the video **must show AWS**, so don't skip the console segment.
