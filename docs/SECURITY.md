# Security and data

What the app protects, what it does not, and how the deployment owner can check and delete data.

## Three mechanisms

| Problem | Mechanism | Where it lives | If it is lost |
|---|---|---|---|
| Find the group, keep strangers out | **Group link** with a random 128-bit secret after `#` | The chat message; the server stores only values derived from it | Still in the chat. If every copy is lost, the group can only be deleted |
| Recognize a participant without a password | **Personal pass**, created by the server when someone claims their name | The phone's local storage (not a cookie); the server keeps only its SHA-256 fingerprint | The name shows as taken; the organizer unlocks it and the person claims it again |
| Organizer powers and creating groups | **Site key** (`CREATE_KEY` environment variable) | Whoever deploys; typed when needed, kept only while the browser tab is open | Type it again |

From the group secret the browser derives, with HKDF-SHA256:

- the **group id**, used by the server to find the group;
- the **membership proof**, which every request carries. The server stores only its fingerprint and compares in constant time;
- the **encryption key** (AES-GCM 256). It never leaves the phone and encrypts the wishes.

Browsers never send the part of a URL after `#`, so the secret is not in server logs or `Referer` headers.

## Protected

- **Wishes are unreadable on the server.** Netlify and the deployment owner see only ciphertext.
- **Nobody sees who gives to whom through the app**, including the organizer. A participant only ever receives their own result, and only after entering their own budget.
- **The range cannot bias anyone's budget:** the server only returns it to people who have answered.
- **The range does not reveal anyone's budget:** the server returns the amounts only once at least 3 people have answered.
- **Guessing a group id is useless** without the membership proof.
- **The draw is checked independently** before it is saved: everyone gives once and receives once, nobody gives to themselves, no couple is paired. Otherwise nothing is saved.
- **Content from other people never runs as code.** Text is inserted only as text nodes; a test fails if the page code uses `innerHTML` or similar. Only `http`/`https` links become tappable, opened with `rel="noopener noreferrer nofollow"`, and only after a warning that names the site and who wrote the link.
- **Strict Content Security Policy**: only the site's own files and its own API. No third-party resources, cookies or analytics.
- **Requests never log their bodies.**

## Not protected

- **Anyone with the group link can take a name nobody has taken yet**, for example a non-participant in the chat group. The real person sees their name as taken; the organizer unlocks it.
- **The organizer could unlock someone and claim their name to peek.** The real person notices, because their phone stops recognizing them.
- **Members hold the encryption key.** Someone technical could decrypt any wishes they obtain; the server only hands each person their giftee's wishes.
- **The deployment owner and Netlify can read** group names, people's names, couples, budgets and the draw. The draw is kept in a separate record so it is not seen by accident.
- **Netlify sees IP addresses and request times**, like for any website.
- **Price limits are hidden only in the interface.** Each participant's phone receives them so it can explain them; someone technical could read them before answering.
- **Phones can forget the personal pass.** Safari deletes local storage of sites not visited for about 7 days, and data can be cleared. Recovery: unlock.
- **A compromised GitHub or Netlify account could serve malicious code.** The hosting is the root of trust.

## Checking and deleting data

Each deploy context has its own store: `groups-production`, `groups-deploy-preview`, `groups-branch-deploy`.

Keys of a group `<id>`:

| Key | Content |
|---|---|
| `groups/<id>/settings` | group name, organizer, people, couples, price limits, proof fingerprint, creation date |
| `groups/<id>/draw` | who gives to whom, by name. **Do not open it for a real group you take part in** |
| `groups/<id>/claim/<n>` | fingerprint of person n's pass |
| `groups/<id>/answer/<n>` | person n's name, budget and encrypted wishes |

**In the Netlify dashboard**: Data & Storage → Blobs lets you browse and download entries. Open `settings` records to find a group by its name; the `<id>` is in the key.

**With the Netlify CLI** (`npm install -g netlify-cli`, then `netlify login` and `netlify link` in this folder):

```sh
netlify blobs:list groups-production --prefix groups/
netlify blobs:get groups-production groups/<id>/settings
netlify blobs:delete groups-production groups/<id>/settings --force
```

To delete a whole group, delete every key under `groups/<id>/` (list them with `--prefix groups/<id>/`). There is no automatic expiry.

**Checking a test draw by hand**: create a made-up group, then run `blobs:get` on `groups/<id>/draw` and `groups/<id>/settings`. Check that nobody gives to themselves and no couple is paired.
