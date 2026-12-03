# Context Puller

A Chrome extension that turns a chat from any AI into a short summary I can paste into a different AI.

**I wish my browser would carry my conversation context to another AI when I'm on Claude or ChatGPT.** It now works on other AI sites too, and the summary is kept short so pasting it costs fewer credits.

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

1. Open a chat on claude.ai, chatgpt.com, gemini.google.com, perplexity.ai, copilot.microsoft.com, grok.com, chat.deepseek.com or chat.mistral.ai. Click the **Pull context** button in the bottom right corner.
2. On any other AI site, click the extension icon and press **Pull from this page**.
3. Wait a few seconds until it says **Copied!**
4. Paste into the other AI and keep going. If the copy didn't work, click the extension icon and hit **Copy** in the popup.
5. Optional: click **Start new chat** to open a fresh chat on the same site first.

The pasted block looks like this (real output from my backend, 493 characters):

```
Context from my previous AI conversation:
Goal:
- Add Tidewater waitlist page before March 3 launch.
- Self-built form via Google Sheet.
Key decisions:
- Build it yourself, not Typeform
- Vercel serverless function posts to /api/waitlist
- Skip double opt-in (US-only clinics)
- Skip Mailchimp (price)
- Added honeypot field "website"
Open questions: none
Latest state:
- Form HTML and function written.
- Pending: Google Sheet credentials in Vercel settings.
- Pending: test with fake signup.
```

## When the AI starts going off the rails

If an AI starts making things up, or forgets what you told it, that is a good time to restart. Click **Pull context**, then click **Start new chat** (it shows up next to the button after a pull, and also in the popup), and paste the block into the new chat. Long chats are where this tends to happen, so the popup also says so when a chat was long enough to be trimmed.

The extension can't tell when an AI is hallucinating. There is no reliable sign on the page for that, so you have to notice it yourself. Also, the summary comes from the same chat, so if the AI already made something up, the summary can carry it over. Skim the block before you paste it, and delete anything that is wrong. "Start new chat" is only added for the listed sites, not for unknown ones, because I can't guess their new chat address.

## Keeping the paste cheap

Every word you paste into an AI costs credits, so the summary is kept short on purpose:

- The prompt to my backend asks for at most 150 words, 15 words per bullet, and fragments instead of sentences.
- The block has no blank lines, empty sections become "none" on one line, repeats are dropped, and each section keeps at most 6 bullets.
- The popup shows a rough token count (characters divided by 4, so it is a guess).

I tried it on one sample chat. The old format came out at 684 characters (about 171 tokens) and the new one at 493 (about 124 tokens), about 28 percent less. That is one run on one chat and the model's output changes every time, so treat it as a rough number. Shorter also means it can lose detail. In that run it dropped the rate limiting idea, and it wrote "US-only clinics" where the chat said New England. I added "keep exact places" to the prompt after that. Read the block before you paste it if the details matter.

## How it works

- A **content script** adds the button, grabs the chat text from the page, and labels each turn as User or Assistant.
- All the site-specific selectors live in `src/selectors.js`. If they stop matching, it falls back to the chat container, then to the whole `<main>` area.
- On a site that isn't listed, the popup button injects the same extraction code into the open tab. It looks for common role attributes, then falls back to the page text without the sidebar, header and footer. Turns can't be labeled User or Assistant in that case.
- The **service worker** (`src/background.js`) sends the text to my Ask AI backend on Vercel (`/api/ask`). The call happens there, not on the page, so CORS doesn't block it.
- The backend summarizes it into four sections. The extension saves the result in `chrome.storage.local` and copies it to the clipboard.
- **No API keys are in the extension.** The key stays on my Vercel backend.

## Where it runs, and why

The button is added automatically on these sites: `claude.ai`, `chatgpt.com`, `chat.openai.com`, `gemini.google.com`, `www.perplexity.ai`, `copilot.microsoft.com`, `grok.com`, `chat.deepseek.com` and `chat.mistral.ai`. It also calls my backend at `oim3690-vert.vercel.app` to summarize.

Permissions: `storage` (save the last summary), `clipboardWrite` (copy it), `activeTab` and `scripting` (so the popup button can read the one tab I'm on, only after I click it, on any site). `activeTab` does not give it access to other tabs or to sites I haven't clicked on.

What gets sent: the visible chat text and the site name, to my backend, which passes it to an AI model to write the summary. Don't use it on chats with private information.

Live page with the install steps: https://roycemy.github.io/context-puller/

## Tests

Every state from [PROPOSAL.md](PROPOSAL.md) has a test. I ran them on 2026-11-30 on a fresh clone of this repo, loading the unpacked extension in headless Chromium, with the backend mocked and the pages being the fake ones in `tests/fixtures/`. They have **not** been run on the real claude.ai, chatgpt.com or any other real chat site yet.

```bash
npm install
npm test            # 41 unit tests (extraction, noise stripping, trimming, clipboard block, any-site fallback)
npm run test:e2e    # loads the unpacked extension in Chromium against fake claude.ai / chatgpt.com / gemini / unknown-site pages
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
| Start new chat | e2e: after a pull on the Claude and Gemini fake pages, a "Start new chat" link points to that site's new chat page. The popup shows the button for those, and not for an unknown site | Passed. Not tried on the real sites, so the new chat addresses are unchecked |
| Gemini | e2e: button appears on a Gemini-shaped fake page and sends a labeled chat | Passed on a fake page written from memory. Not checked on the real site |
| A site it doesn't know | e2e: popup "Pull from this page" on a fake unknown AI site | Passed, using a test copy of the extension that has host access to the fake site, because a test can't click the toolbar icon. The `activeTab` grant itself is not tested |

Result: 41 of 41 unit tests and 14 of 14 end-to-end tests passed. The fake pages copy the real page structure with made-up conversations.

## One AI output I didn't accept as-is

The first version of the extraction code ([`4842c28`](https://github.com/roycemy/context-puller/commit/4842c28)) pulled the right messages, but the text came out wrong in two ways:

1. **List items had blank lines between them.** A three-item list like the pricing tiers came out double-spaced, which wastes characters and makes one message look like separate paragraphs.
2. **Code blocks had their label glued on.** On claude.ai a code block has a small language label ("text", "python") and a Copy button above the code. The extractor merged the label into the first line of code. So "Scheduling that fits how your clinic actually runs" came out as "textScheduling that fits how your clinic actually runs."

**How I knew:** I printed the text pulled from the fake claude.ai page and read it line by line. That's where the doubled spacing and "textScheduling" showed up.

**What changed** ([`a479946`](https://github.com/roycemy/context-puller/commit/a479946)): list items no longer add an extra line break, and code blocks are read from the `<code>` element only, so the label and Copy button get skipped. The unit tests came after the fix, in [`bae6630`](https://github.com/roycemy/context-puller/commit/bae6630). Two of them ("list items stay on back-to-back lines" and "code block keeps code, drops the language label") check for exactly these bugs, so they'll fail if either one comes back.

**What I took from it:** the code finding the right messages didn't mean the text was right. I had to read what was actually going to the backend.

## User test

> TODO
>
> - Tester: TODO (name)
> - What they tried: TODO
> - What broke or annoyed them: TODO
> - What I changed: TODO
> - Commit: TODO (link)

## Known limits

- The selectors for Gemini, Perplexity, Copilot, Grok, DeepSeek and Le Chat are from memory and have not been checked on the real sites. For Perplexity, Grok, DeepSeek and Le Chat there are no message selectors at all, so they read the page area without User / Assistant labels.
- On a site that isn't listed, the popup button reads the page text without labels and can pick up extra text. It also can't run on browser pages like `chrome://extensions`.
- claude.ai and chatgpt.com change their page structure a lot. If the button says "No conversation found" on a real chat, the selectors in `src/selectors.js` probably need updating.
- Long chats get trimmed. Over about 12,000 characters, it keeps the first ~2,000 (where the goal usually is) and the last ~10,000, and cuts the middle. The button and popup tell you when that happens.
- It only sees messages that are loaded on the page. In a very long chat, scroll up first if you want older messages included.
- My backend has to be up. If it's down you'll see "Backend failed, try again", and if it takes over 30 seconds you'll see "Timed out after 30s".
- The summary is only as good as the model behind my backend. Sometimes it puts a point under the wrong heading.
