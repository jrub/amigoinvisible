# Amigo invisible

A small web app to organize an "amigo invisible" (a gift exchange where each person knows whom they give to, but not who gives to them) among family or friends.

- **Nobody collects answers by hand.** The organizer creates the group and shares one link; everyone answers on their own phone.
- **The surprise is protected.** Each person sees only whom they give to. Nobody sees in the app who gives to whom, the organizer included.
- **Made for everyone**, including people over 80: phone-first, big text, one action per screen, no passwords for participants.
- **Not a SaaS.** Each family or group of friends deploys its own copy, in the spirit of digital sovereignty. No accounts, cookies, analytics or third-party resources.

How it works and why: [docs/PLAN.md](docs/PLAN.md). What it protects and what it does not: [docs/SECURITY.md](docs/SECURITY.md).

## Stack

Plain HTML, CSS and JavaScript (no framework, no build step) served by Netlify, plus one Netlify Function with Netlify Blobs as storage. One runtime dependency, `@netlify/blobs`, used only by the function.

## Run the tests

```sh
npm install
npm test        # unit and API tests (node --test)
npm run e2e     # end-to-end tests with Playwright, see below
```

`npm run e2e` starts a local test server with an in-memory store. To run the same tests against a Netlify deploy preview:

```sh
BASE_URL=https://deploy-preview-1--your-site.netlify.app CREATE_KEY=the-preview-key npm run e2e
```

## Deploy your own

Setup and data management are in [docs/DEPLOY.md](docs/DEPLOY.md).
