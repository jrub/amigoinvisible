# "Amigo invisible" — plan

## Context

**Goal.** A group of people exchange gifts. Each person knows whom they give to, but not who gives to them, so every gift is a surprise. In Spain this is called "amigo invisible". This web app organizes it.

**Product decisions.**
- **Nobody collects answers by hand.** The organizer sets the group up once and shares one link. From then on everyone answers on their own, and the app does the rest: the draw, the budget range, showing each person what they need.
- **The surprise is protected.** Each person sees only whom they give to. Nobody sees in the app who gives to whom, the organizer included.
- **Not a SaaS.** It is meant to be deployed by each family or group of friends on their own hosting, in the spirit of digital sovereignty. One deployment serves the groups of the people who run it.

**Who uses it, and how.** Families and friends of all ages, including people over 80 with little tech experience. They open it on their phones by tapping a link received in a messaging app such as WhatsApp. So the interface is phone-first, with big text and buttons, one action per screen and no hidden steps. Participants never need to type a password.

## Business rules

1. One link per group, the same for everyone. You can come back to it as often as you want.
2. First visit: you tap your name and confirm it ("¿Eres Carmen?"). From then on that phone recognizes you. One person per phone in each group; one phone can be in several groups.
3. The draw happens when the group is created: it only needs the names and the couples who must not give to each other. The organizer reviews names and couples before creating; once created, the group does not change.
4. Each participant answers with:
   - a minimum and a maximum budget, both required, whole euros only, within the organizer's price limits if there are any;
   - 1 to 5 wishes of up to 350 characters: the first is required, a second field is visible, and an "Añadir otro deseo" button adds up to 5.
5. After answering you see whom you give to and that person's wishes, or "Todavía no ha compartido sus deseos. Vuelve más tarde."
6. The budget range is never shown to someone who has not entered their own budget, so it cannot bias their answer.
   - It goes from the median of the minimums to the median of the maximums, shown in whole euros.
   - It is guidance, not an obligation.
   - It needs at least 3 answers: with one it is just your own budget, and with two you could work out the other person's. Until then only the count is shown, and the server withholds the amounts.
   - Until everyone has answered it is marked provisional (burgundy) with its basis: "Van 5 de 8 respuestas". Once everyone has, it is final (green).
7. You can change your wishes any time. Whoever gives to you sees the change the next time they open the link.
8. The organizer can see who has not answered and everyone's wishes, and can unlock a person whose phone no longer recognizes them. They cannot see in the app who gives to whom. The organizer can also take part as a participant.
   - The organizer gets their own link (the group link plus `/organizar`) on the "Grupo creado" screen. In the group, only the organizer's home shows "Organizar".
   - Optional **price limits** (a minimum, a maximum or both). Nobody sees them, so they cannot bias anyone, until someone goes beyond them: then a light-hearted message explains them.
9. Organizer powers, and creating groups, require the **site key**, a password set by whoever deploys the app.

## How identification works

Three separate problems, three mechanisms:

| Problem | Mechanism | Where it lives | If it is lost |
|---|---|---|---|
| Find the group, keep strangers out | **Group link** with a long random secret after `#` | The message in the chat; the server stores only values derived from it | It is still in the chat. If every copy is lost, the group can only be deleted |
| Recognize a participant without a password, so nobody can see your result by tapping your name | **Personal pass**: a random value the server creates when you claim your name | The phone keeps it (local storage, not a cookie); the server keeps only its fingerprint (hash) | Your name shows as taken; the organizer taps "Desbloquear" and you claim your name again |
| Organizer powers | **Site key** (`CREATE_KEY`, a Netlify environment variable) | Known by whoever deploys; typed when needed and kept only while the browser tab is open | You type it again |

## What is encrypted, and what is readable in the dashboard

- The group secret travels after `#`, and browsers never send that part to the server. From it the browser derives three values (HKDF, built into the browser):
  - **group id**: the server uses it to find the group;
  - **membership proof**: at creation the server stores only its fingerprint; every later request carries the proof, and the server checks it against the fingerprint;
  - **encryption key**: never leaves the phone. It encrypts the **wishes** (AES-GCM, built into the browser).
- Stored **readable** in the hosting dashboard: group name, people's names, couples, budgets, and the draw by name. These are not sensitive. Readable data lets the deployment owner check by hand that the draw follows the rules, which matters when testing with a made-up group.
- The draw goes in its own record (`group/<id>/draw`), so looking at the group to check something does not show the pairs by accident. The docs warn not to open it for a real group you take part in.
- Consequences:
  - The hosting provider can read names, budgets and pairs, but not wishes.
  - A typo in a wish is fixed by the person, who edits it.

## Who sees what (enforced by the server)

| Who | Sees |
|---|---|
| Anyone with the link | Group name, people's names, who has already joined |
| A participant | Their own answer; whom they give to and that person's wishes; the range and its count, once they have entered their own budget |
| The organizer (site key) | The above, plus everyone's wishes and who has not answered. Never who gives to whom |
| Deployment owner and hosting provider (dashboard) | Names, couples, budgets, the draw (separate record), unreadable wishes, IP addresses and times |

## Draw

- Allowed: anyone except yourself and your couple.
- **Feasibility first**, with a bipartite matching. If no valid draw exists, the organizer is told which people are left without options, by name. For example: "Ana, Luis y Pepe solo pueden regalar a Marta y a Pepe. Quita alguna pareja." No endless retries.
- **Then an unbiased random draw**: shuffle with the browser-grade random generator (`crypto.getRandomValues`) until every pair is allowed. It only runs once a valid draw is known to exist, and is capped, with a valid fallback.
- **The result is checked in three ways**:
  1. Unit tests of the algorithm.
  2. A check at runtime: before saving, the server verifies that everyone gives exactly once and receives exactly once, nobody gives to themselves and no couple is paired. If any of this fails, it refuses to save.
  3. By hand: the draw is readable in the dashboard, for test groups.

## Screens (all copy is a draft, agreed before its commit)

Without a link: at the top, a big gift and "¿Te han invitado a un amigo invisible? Entra con el enlace de su grupo."; apart, at the bottom of the screen, "¿Quieres organizar uno?" with three lines on how it works, "Crear un grupo" as a secondary button (whoever lands here usually has a broken link) and "Necesitarás la clave de este sitio."

Words, the same everywhere: **amigo invisible** is the game; each one is a **grupo**, with its **enlace del grupo** and the organizer's **enlace para organizar**; WhatsApp's is the **chat**.

Participant:
1. **¿Quién eres?** One big button per name; names already taken are greyed out. Above them: "Cada uno con su propio móvil: si entras por otra persona, luego no podrá entrar desde el suyo."
2. **¿Eres Carmen?** "Este móvil quedará como el de Carmen." Sí / No.
3. **Presupuesto.** "¿Qué rango de dinero crees que deberíamos poner para el regalo?"
   - Two required fields: mínimo and máximo.
   - Digits only, no decimals: numeric keyboard, any other character rejected; the server rejects them too.
   - If the minimum is higher than the maximum, a message asks to fix it.
4. **Deseos.** Deseo 1 (required), Deseo 2, "Añadir otro deseo" up to 5. The boxes grow as you write. A link pasted inside a wish becomes tappable; tapping it first asks "¿Abrir este enlace?", naming the site and who wrote it.
5. **Inicio** (also what you see when you come back):
   - a green card with "Ver a quién le regalas" ("¿Recuerdas a quién le regalas? 🤫" once this phone has seen it), which nudges now and then until tapped; then the name, large on the green card, with a burst of confetti, and their wishes below (or "⏳ Todavía no lo ha dicho… Vuelve a abrir el enlace del grupo más tarde.");
   - the range: until 3 people have answered, two placeholders ("De ? a ? €"); then the amounts; below, a sentence with how many have answered;
   - "Tus deseos", with a small "Cambiar" button;
   - "Organizar", for the organizer only, as a small button in the top corner.

Organizer:
- **Crear.** A native `<dialog>` asks for the site key over the creation form, which stays visible behind a translucent backdrop. Escape does not close it, and the backdrop becomes opaque for people who ask for reduced transparency. Form: group name (1–40 characters), organizer's name, "Yo también participo", participants (a text box, one name per line, so compound names work; names of up to 25 characters, enough for "María de la Concepción" plus an initial; a name too long or repeated is pointed out while typing), couples (tap two names to pair them; pairs show as tags with ×), optional price limits. Validated in the page and on the server.
- **Revisar.** A summary: the names in one sentence with their count, the couples under "Parejas que no se regalan entre sí", and the price limits. "Crear el grupo" or "Corregir".
- **Creado.** The full link is visible, with a big "Copiar enlace" button and a "Enviar por WhatsApp" button ("Javi os invita al amigo invisible «Familia 2026» 🎁 ¡Entra y participa!" and the link on its own line). A burst of confetti. Below, the organizer's own link, in its own card. Then the organizer continues as a participant if they take part.
- **Organizar.** Opened from the organizer's link, or from "Organizar" on their home, with the site key: "Han respondido 3 de 9" with one dot per person and the missing names as tags; then a card per person with their state as a tag, their wishes, and "Desbloquear a …", confirmed in the app's own dialog.

The chat preview is the same for every link (chats never see the part after `#`): title, "Entra, elige tu nombre y descubre a quién le regalas." and a gift image.

Every text uses the names entered when the group was created; nothing is hardcoded.

Accessibility: system fonts, text ≥ 20 px, full-width buttons ≥ 56 px (compact ones ≥ 48 px), AAA contrast, visible labels, `lang="es"`, little motion (a fade-in, a gentle nudge on what invites a tap, the loader and the confetti; only the fade remains when the phone asks for reduced motion), zoom allowed, the phone's back button goes to the previous step.

Interface conventions, so every screen looks like the same app (the pieces live in `ui.js` and `style.css`):
- **Buttons.** Primary (green): the main action, one per screen. Secondary (outlined): every other action. Small (a pill): a compact action inside a card or in the top corner. Only "Atrás" looks like a link.
- **Cards.** Every section with a subtitle is a card; the green card holds what matters most on the screen.
- **Tags** for short labels: names, couples, states.
- **Emoji with text** for notes, and a muted version for "nothing here yet".
- **Dots** for progress, one per person.

## Situations to handle

**Links and messaging**
1. The messaging app opens the link in its own built-in browser one day and in the phone's browser another. These have separate storage, so the phone may not recognize you. → The screen says your name is taken and to ask the organizer, by name, to unlock it. Verified on real phones (manual checklist).
2. Link copied incompletely (the `#` part lost) → "Este enlace está incompleto. Pide que te lo reenvíen." A participant never lands on the creation screen.
3. Link to a group that no longer exists → "Este grupo ya no existe."
4. Link preview in the chat shows only a neutral title, never group data.
5. Link opened on a computer (WhatsApp Web) → works; that computer becomes the person's device.

**Identity**

6. Wrong name tapped → stopped by "¿Eres Carmen?"; if confirmed anyway, unlock.
7. The phone forgets (cleared data, new phone, Safari's ~7-day limit for sites not visited) → unlock. The rare case of two people claiming the same name at the same moment is solved the same way.
8. Someone with the link who is not in the group takes a free name → the real person sees it as taken; the organizer unlocks.
9. One phone in several groups, as organizer in one and participant in another → each group has its own pass.

**Answering**

10. Interrupted half-way (a call, the screen locks) → what was typed is kept on the phone until it is sent.
11. No connection when sending → "No se ha podido enviar. Inténtalo otra vez." Nothing typed is lost.
12. Big system font or forced dark mode → layout and contrast hold.
13. Text or links meant to attack (code, `javascript:` links) → shown as plain text, never run.

**Organizer**

14. A draw is impossible with the chosen couples → the people left without options are named, before the group is created.
15. Wrong site key → clear message; the key is long and random, so guessing is not practical.
16. A mistake noticed after sharing the link → delete the group in the dashboard and create it again (documented).

## Testing

You cannot rehearse with the family, so the tests simulate it.

1. **Unit and API tests** (`node --test`, no dependencies). Run before every commit:
   - **Draw:** no self-gifts, couples respected, impossible cases name the right people.
   - **Range:** medians for odd and even counts, whole-euro display, the count.
   - **Encryption:** derivation is deterministic; round trip with accents and emoji; a wrong key fails.
   - **API access rules:**
     - requests without the proof or the right site key are rejected;
     - a participant only ever gets their own draw result;
     - nobody gets the range before entering their own budget;
     - the organizer gets every wish and never the pairs;
     - unlock frees a name;
     - decimals and other invalid budgets are rejected;
     - oversized requests are rejected.
   - **Security:** attack payloads stay plain text; a guard test fails if the page code uses `innerHTML` or similar.
2. **End-to-end tests** (Playwright, development-only dependency). `npm run e2e` runs them against a local test server that mirrors Netlify with an in-memory store; with `BASE_URL` and `CREATE_KEY` they run against a deploy preview. Each simulated person is a separate browser with its own storage, like a separate phone, with Android (Chromium) and iPhone (WebKit) profiles:
   - **Full flow:** create a group of 5 with one couple; everyone joins and answers; collecting what each one sees proves the draw is complete, nobody gives to themselves and the couple is respected.
   - **Range:** hidden until you enter your own budget; the count updates.
   - **Recognition:**
     - reopening in the same browser recognizes you;
     - a new browser finds the name taken;
     - after the organizer unlocks it, the name can be claimed again.
   - **Bad links:** truncated, and to a group that does not exist.
   - **Organizer view:** shows every wish and the missing people, and the pairs appear nowhere on the page.
   - **Network:** no request carries readable wishes.
   - **Content:** an attack in a wish shows as text.
   - **Budget:** decimals cannot be entered.
   - **Other:** two groups in one browser; "No" on "¿Eres Carmen?" goes back.
3. **Manual checks**:
   - **On real phones** (~15 minutes, your phone with two or three browsers plus one iPhone). This is what only WhatsApp can show:
     - which browser opens the link on Android and on iPhone;
     - whether you are still recognized when reopening from WhatsApp the next day;
     - large system font;
     - a link forwarded to another chat still works.
   - **In the dashboard**: a made-up group's draw follows the rules.

## Deployment and configuration

- Hosting: Netlify. Static pages plus serverless functions, with Netlify Blobs as storage. Deploys go through GitHub, with the same flow as jrub-web: branch, pull request, deploy preview, merge to deploy.
- **Subdomain**: a Netlify setting, not code. The code never contains a domain; it builds links from the address it is opened at.
  - First deployment: `amigoinvisible.<your domain>`.
  - In Netlify, add it as the site's custom domain. At the DNS provider, add a CNAME from `amigoinvisible` to the site's `*.netlify.app` address (automatic with Netlify DNS). HTTPS is issued automatically.
  - Anyone who forks the repo picks their own subdomain the same way; the README explains it step by step.
- **Environment variables**: `CREATE_KEY` (the site key), set separately for production and deploy previews. Previews and production use separate storage.
- **Deleting data**: no button in the app. `docs/SECURITY.md` explains how to browse data in the Netlify dashboard and list, read and delete keys with the Netlify CLI (one key at a time).
- **Security headers** (`netlify.toml`):
  - strict Content Security Policy: only the site's own files and its own API;
  - no referrer;
  - `nosniff`;
  - restrictive permissions;
  - `noindex`.
- No third-party resources, cookies or analytics.
- **Look**: "sober Christmas": cream background, fir green buttons, burgundy details, white cards, a small gift icon. AAA contrast in light and dark mode; system fonts only.

## Files

```
README.md            what it is, tests, deploy steps (Netlify, CREATE_KEY, subdomain)
docs/PLAN.md         this plan
docs/SECURITY.md     threat model; checking, listing and deleting data in Netlify
package.json         scripts test and e2e; dependency @netlify/blobs (server only); dev dependency @playwright/test
netlify.toml         publish dir, functions dir, security headers
playwright.config.js Android (Chromium) and iPhone (WebKit) profiles; local server or BASE_URL

public/
  index.html         page shell, CSP meta, neutral chat preview, loader
  style.css          the whole look
  favicon.svg        gift icon
  og-image.png       chat preview image (1200×630)
  js/app.js          entry point: routes by the part of the link after "#"
  js/copy.js         every interface text, in one place
  js/ui.js           navigation (one history step per screen) and shared building blocks
  js/participant.js  who are you, confirm, budget, wishes, home
  js/organizer.js    site key dialog, create, review, share, organize
  js/crypto.js       group secret → group id, membership proof, wishes key; AES-GCM
  js/api.js          calls to our API
  js/phone.js        what the phone remembers: passes, drafts, site key for the tab
  js/text.js         splits wishes into text and http/https links
  js/dom.js          builds the page with text nodes only, never HTML strings
  js/share.js        copy link, send through WhatsApp
  js/confetti.js     the confetti when you find out whom you give to

netlify/functions/
  api.mjs            Netlify entry point: Blobs store per deploy context, CREATE_KEY
  lib/handler.js     the API: routes and access rules
  lib/draw.js        the draw, feasibility diagnosis and independent check
  lib/budget.js      medians, budget validation and price limits
  lib/auth.js        fingerprints, constant-time comparison, personal passes
  lib/store.js       Netlify Blobs adapter and in-memory store for tests

tests/               unit and API tests (node --test)
tests/e2e/           end-to-end tests, helpers and the local test server (server.mjs)
```

## Implementation

Done on branch `feature/app`, in small commits that follow this plan (`git log` has the detail). Changes agreed during implementation and after first use: the "sober Christmas" look, couples by tapping two names, budget checked on "Siguiente" without altering what was typed, the organizer told to unlock themselves when their own name is taken, the range from 3 answers, the organizer's own link, the highlighted giftee with confetti, the link warning, growing wish boxes, the chat preview and hidden price limits.

## Out of scope

SaaS features, accounts, emails or phone numbers, editing a group after it is created, organizer notes (date and place are said in the chat), several people sharing one phone, automatic expiry, a delete button, encrypting names or the draw, anonymous chat, reminders, directional exclusions, avoiding last year's pairs, other languages, offline mode, product previews.
