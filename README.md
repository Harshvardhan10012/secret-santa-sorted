# 🎁 Secret Santa, Sorted

Run a Secret Santa for your hostel, office or family in two minutes. You get a fair draw and private wishlists, and nobody (not even the organiser) sees who got whom. Built for **WeMakeDevs Winter Hacks 2026** on **AWS Lambda, Amazon API Gateway and Amazon DynamoDB**.

**Live app:** `<paste the AppUrl from sam deploy here>`
**Demo video:** `<paste YouTube link here>`

## The problem

Every December, someone in the hostel WhatsApp group says "let's do Secret Santa!" and then:
- names go into a bowl, and someone draws their own name, or their roommate whom they already buy for;
- the organiser can't take part fairly because they did the draw;
- "what do I even get them?": nobody knows what the other person wants;
- the people who joined late, or are at home for the holidays, can't pull a chit.

## What it does

1. **Create.** The organiser names the group and sets a budget (₹500), an exchange date and a note.
2. **Invite.** They share one link (there's a WhatsApp button). People add their name and a wishlist. No sign-up.
3. **Exclusions** (optional). "Rahul and Ananya are a couple, don't let them draw each other."
4. **Draw.** One tap. The draw guarantees nobody gets themselves or an excluded person.
5. **Unwrap.** Everyone opens their own private link and taps a present to reveal their match and their match's wishlist.
6. **Gift-ready tracker.** People tick "my gift is ready", and the organiser sees "7 of 10 gifts ready" without learning any pairs.

Privacy by design: matches are only returned to the giver, who is authenticated by a random private token (stored only as a SHA-256 hash). The organiser's view never contains pairings. Groups delete themselves after 120 days (DynamoDB TTL).

## Where AWS fits

```
Browser ──HTTPS──▶ Amazon API Gateway (HTTP API, throttled)
                         │
                         ▼
                   AWS Lambda (Node.js 22, arm64)
                   • GET /           → serves the web app
                   • /api/groups/... → JSON API, draw algorithm
                         │
                         ▼
                   Amazon DynamoDB (on-demand, single table, TTL)
                   pk=GROUP#id  sk=META | MEMBER#id
```

- **AWS Lambda** runs all the code: the web page, the API, and the constrained random draw.
- **Amazon API Gateway (HTTP API)** gives a public HTTPS URL with rate limiting.
- **Amazon DynamoDB** stores groups and members in one table; TTL cleans up old groups automatically.
- **AWS SAM** (`template.yaml`) defines and deploys everything with one command. It's serverless and pay-per-request, so it costs ~₹0 at hackathon scale.

## Deploy it (about 5 minutes)

Prerequisites: an AWS account, the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) and the [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html), and Node.js 20+.

```powershell
aws configure            # your access key, region ap-south-1 (Mumbai)
sam build
sam deploy               # settings are in samconfig.toml
```

The `AppUrl` output is your live link. To remove everything later, run `sam delete`.

## Run locally (no AWS needed)

```powershell
npm test       # draw algorithm + full API flow tests
npm run dev    # http://localhost:3000 (data kept in memory)
```

## Project layout

| File | What it is |
|---|---|
| `template.yaml` | AWS SAM template: DynamoDB table, HTTP API, Lambda function |
| `src/handler.mjs` | Lambda entry point |
| `src/core.mjs` | API routes, validation, auth tokens |
| `src/draw.mjs` | The draw: random assignment with exclusions (randomised backtracking) |
| `src/store-dynamo.mjs` | DynamoDB data access |
| `src/public/index.html` | The whole web app (no framework, no build step) |
| `dev-server.mjs`, `src/store-memory.mjs` | Local development only |
| `tests/` | Node built-in test runner |

## AI tools used

This project was built with help from **Claude Code** (Anthropic), an AI coding assistant, as allowed and required to disclose by the hackathon rules.

## License

MIT
