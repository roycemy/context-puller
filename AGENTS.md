# AGENTS.md

Instructions for any AI coding agent working in this repo.

## What this is

Context Puller is a Chrome extension (Manifest V3). It adds a "Pull context" button on claude.ai and chatgpt.com, grabs the open chat, sends it to my Ask AI backend on Vercel, and copies a short summary to the clipboard. `PROPOSAL.md` says what I decided to build and why.

## Rules

- **Plain JavaScript only.** No frameworks and no build step. The only dev dependency is `jsdom`, for tests.
- **Manifest V3.** `manifest.json` stays in the repo root.
- **No secrets in this repo or in the extension.** The model key lives only in Vercel's settings. If a command needs a key, stop and ask me.
- **One backend:** `https://oim3690-vert.vercel.app/api/ask`, called from the service worker (`src/background.js`). Do not add other hosts to `host_permissions` without asking me.
- **Site selectors live in `src/selectors.js`.** Do not scatter them through other files.
- **Show text as plain text.** Use `textContent`, never `innerHTML`, for anything that came from a page or a model.
- **Do not rewrite `PROPOSAL.md`.** It is my text. Anything added later goes in a clearly labeled section at the end.
- **No em dashes** anywhere in the repo (a test checks this).
- Keep permissions minimal. Say why before adding one.

## Before every push

```bash
npm test            # unit tests
npm run test:e2e    # loads the unpacked extension in Chromium
npm run scan        # secret scan
```

A change to extraction or formatting needs a test that fails without it. Passing tests are not proof that the output is right: print what is actually sent to the backend and read it.

## Files

- `src/content.js`: the button and its states
- `src/extract.js`: reads the chat from the page, strips noise, trims long chats
- `src/format.js`: builds the prompt and the paste-ready block
- `src/background.js`: service worker, calls the backend with a 30 second timeout
- `popup/`: the popup with the last summary and a Copy button
- `tests/`: unit tests, end-to-end test, and fake claude.ai / chatgpt.com pages
