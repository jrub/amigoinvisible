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

1. **Fork this repository** and create a project in Netlify from it (Add new project → Import a Git repository). Leave the build settings empty: `netlify.toml` already tells Netlify to serve `public/`, deploy the function in `netlify/functions/`, and write the site's address into the chat preview (a one-line `sed`, no build tools).
2. **Set the site key.** In Netlify: Project configuration → Environment variables → Add a variable → `CREATE_KEY`, with a different value for each deploy context (Production and Deploy Previews). Use a long random value (`openssl rand -base64 32`) and keep it in your password manager; you need it to create and organize groups. Then redeploy: variable changes only apply to new deploys. Without `CREATE_KEY`, nobody can create groups.
3. **Choose your subdomain.** The code never contains a domain: it builds links from the address it is opened at.
   - In Netlify: Domain management → Add domain → Add a domain you already own, for example `amigoinvisible.example.com`.
   - If your domain uses Netlify DNS, that is all. Otherwise, add a CNAME record at your DNS provider from `amigoinvisible` to your site's `*.netlify.app` address.
   - HTTPS is issued automatically.
   - Redeploy once the subdomain works, so chat previews point to it.
4. **Create a group** at `https://<your subdomain>/#crear` and share the link it gives you.

Checking, listing and deleting stored data: [docs/SECURITY.md](docs/SECURITY.md#checking-and-deleting-data).

## License

Copyright © 2026 Javi Rubio. Released under the [GNU Affero General Public License v3.0](LICENSE) or later.
