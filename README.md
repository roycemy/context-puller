# Context Puller

A Chrome extension that turns my AI chat into a short summary I can paste into a different AI.

**I wish my browser would carry my conversation context to another AI when I'm on Claude or ChatGPT.**

## Who it's for

Me. I'm a founder running a few projects at once, and I bounce between Claude and ChatGPT all day. Every time I switch, the new AI starts from zero and I waste the first few messages catching it up. This fixes that.

## Install

1. Clone the repo:
   ```bash
   git clone https://github.com/roycemy/context-puller.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and pick the `context-puller` folder.

That's it. No build step, and no API key to paste in.

## How to use

1. Open a chat on claude.ai (or chatgpt.com).
2. Click the **Pull context** button in the bottom right corner.
3. Wait a few seconds until it says **Copied!**
4. Paste into the other AI and keep going. If the copy didn't work, click the extension icon and hit **Copy** in the popup.

The pasted block looks like this:

```
Context from my previous AI conversation:

Goal:
- ...

Key decisions:
- ...

Open questions:
- ...

Latest state:
- ...
```

## How it works

- A **content script** adds the button, grabs the chat text from the page, and labels each turn as User or Assistant.
- All the site-specific selectors live in `src/selectors.js`. If they stop matching, it falls back to the chat container, then to the whole `<main>` area.
- The **service worker** (`src/background.js`) sends the text to my Ask AI backend on Vercel (`/api/ask`). The call happens there, not on the page, so CORS doesn't block it.
- The backend summarizes it into four sections. The extension saves the result in `chrome.storage.local` and copies it to the clipboard.
- **No API keys are in the extension.** The key stays on my Vercel backend.

## Where it runs, and why

Only on `claude.ai`, `chatgpt.com` and `chat.openai.com`, because those are the chats it reads. It also calls my backend at `oim3690-vert.vercel.app` to summarize. Nothing else is in `host_permissions`.

Live page with the install steps: https://roycemy.github.io/context-puller/

## Tests

Every state from [PROPOSAL.md](PROPOSAL.md) has a test. I ran them on 2026-11-30 on a fresh clone of this repo, loading the unpacked extension in headless Chromium, with the backend mocked and the pages being the fake ones in `tests/fixtures/`. They have **not** been run on the real claude.ai or chatgpt.com yet.

```bash
npm install
npm test            # 27 unit tests (extraction, noise stripping, trimming, clipboard block)
npm run test:e2e    # loads the unpacked extension in Chromium against fake claude.ai / chatgpt.com pages
npm run scan        # quick secret scan before pushing
```

| State | Test | What happened |
| --- | --- | --- |
| Empty | e2e: empty page shows "No conversation found" | Passed |
| In use | e2e: click gives "Pulling...", then "Copied!"; backend gets the labeled chat; clipboard has the block; popup shows summary, source and time | Passed |
| A page where it cannot run | Open a non-chat site and check for a button and the popup's "No summary yet" text | Not run yet. Needs real Chrome |
| Invalid input | Unit tests for noise stripping, plus the empty-page e2e test | Passed (27 of 27 unit tests) |
| Loading | e2e: the button shows "Pulling..." while waiting | Passed |
| Error | e2e: backend error shows "Backend failed, try again" | Passed |
| Timeout | e2e: hung backend shows "Timed out after 30s" | Passed (30 seconds) |
| Long answer | Unit tests for trimming over about 12,000 characters | Passed. Not yet tried on a real long chat |
| No key | `npm run scan`: no keys anywhere in the repo | Clean |
| ChatGPT | e2e: button works and the popup says "From ChatGPT" | Passed |

Result: 27 of 27 unit tests and 10 of 10 end-to-end tests passed. The fake pages copy the real page structure with made-up conversations.

## One AI output I didn't accept as-is

> TODO: write this up myself. What the AI generated, why I didn't accept it, and what I changed.
>
> Commit: TODO (link to the commit)

Candidates from the build session (pick one):

- **Extraction bugs in the first version.** The first version of extraction ([`4842c28`](https://github.com/roycemy/context-puller/commit/4842c28)) put blank lines between list items. It also glued the code block's language label onto the code, so you got `textScheduling that fits...`. I found this by reading the actual output, not from a failing test. Fixed in [`a479946`](https://github.com/roycemy/context-puller/commit/a479946), with two new tests added.
- **Permissions in the manifest.** The plan listed `activeTab`, but the manifest in [`78beb59`](https://github.com/roycemy/context-puller/commit/78beb59) left it out because the content script is declared up front and doesn't need it. Worth checking whether I agree with that call.
- **Em dash in a test file.** The no-em-dash test itself had a literal em dash character in it ([`bae6630`](https://github.com/roycemy/context-puller/commit/bae6630)), which broke my "no em dashes anywhere" rule. Fixed in [`17490a9`](https://github.com/roycemy/context-puller/commit/17490a9).

## User test

> TODO
>
> - Tester: TODO (name)
> - What they tried: TODO
> - What broke or annoyed them: TODO
> - What I changed: TODO
> - Commit: TODO (link)

## Known limits

- claude.ai and chatgpt.com change their page structure a lot. If the button says "No conversation found" on a real chat, the selectors in `src/selectors.js` probably need updating.
- Long chats get trimmed. Over about 12,000 characters, it keeps the first ~2,000 (where the goal usually is) and the last ~10,000, and cuts the middle. The button and popup tell you when that happens.
- It only sees messages that are loaded on the page. In a very long chat, scroll up first if you want older messages included.
- My backend has to be up. If it's down you'll see "Backend failed, try again", and if it takes over 30 seconds you'll see "Timed out after 30s".
- The summary is only as good as the model behind my backend. Sometimes it puts a point under the wrong heading.
