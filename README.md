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
| A page where it cannot run | e2e: open a real non-chat site (oim3690.github.io) and check there is no button, then check the popup's "No summary yet" text | Passed in headless Chromium. Not yet tried in my own Chrome |
| Invalid input | Unit tests for noise stripping, plus the empty-page e2e test | Passed (27 of 27 unit tests) |
| Loading | e2e: the button shows "Pulling..." while waiting | Passed |
| Error | e2e: backend error shows "Backend failed, try again" | Passed |
| Timeout | e2e: hung backend shows "Timed out after 30s" | Passed (30 seconds) |
| Long answer | Unit tests for trimming, plus an e2e run on a fake chat over 12,000 characters: "Copied! (long chat, middle trimmed)", popup says trimmed, start and end kept, middle cut | Passed on a fake long chat. Not yet tried on a real long chat |
| No key | `npm run scan`: no keys anywhere in the repo | Clean |
| ChatGPT | e2e: button works and the popup says "From ChatGPT" | Passed |

Result: 27 of 27 unit tests and 12 of 12 end-to-end tests passed. The fake pages copy the real page structure with made-up conversations.

## One AI output I didn't accept as-is

The first version of the extraction code ([`4842c28`](https://github.com/roycemy/context-puller/commit/4842c28)) pulled out text that was wrong in two ways.

1. **List items had blank lines between them.** A three-item list like the pricing tiers came out double-spaced. That wastes characters and makes the chat look like separate paragraphs.
2. **Code blocks had their label glued on.** On claude.ai, a code block has a small language label ("text", "python") and a Copy button above the code. The extractor merged the label into the first line of code. "Scheduling that fits how your clinic actually runs" came out as "textScheduling that fits how your clinic actually runs."

**How I knew:** the bugs only showed up when I printed the extracted text and read it line by line. That is when the doubled spacing and "textScheduling" stood out. At that point nothing was checking the shape of the output, because the unit tests came later.

**What changed** ([`a479946`](https://github.com/roycemy/context-puller/commit/a479946)):

- List items no longer add an extra line break at the end.
- For code blocks, the extractor reads only the `<code>` element, so the label and the Copy button are skipped.

I added the unit tests afterward, in [`bae6630`](https://github.com/roycemy/context-puller/commit/bae6630). Two of them ("list items stay on back-to-back lines" and "code block keeps code, drops the language label") fail if either bug comes back.

**What I took from it:** a test only helps if it checks the right thing. I had to look at what was actually going to the backend.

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
