# Context Puller: Proposal

**I wish my browser would carry my conversation context to another AI when I'm on Claude or ChatGPT.**

## Who it's for

This one's for me. I'm running a few projects at once and I live in Claude and ChatGPT pretty much all day. A lot of the time I'll be deep in a conversation in one of them and then jump to the other, either to get a second opinion, because I hit a usage limit, or just because one of them is better at that kind of task.

## The problem

Every time I switch, I lose everything. My options right now are to copy and paste the whole chat, which is way too long and full of junk, or to retype the background from memory, which means I forget stuff. Either way the new AI starts from zero. I end up spending the first few messages re-explaining what I'm building, what we already decided, and where I left off. Sometimes it suggests things I already ruled out an hour ago because it has no idea.

## What I'm building

A Chrome extension that adds a "Pull context" button on claude.ai. When I click it, it grabs the conversation on the page and sends it to the Ask AI backend I already built for this class on Vercel. That turns it into a short summary with four parts: what I'm trying to do, what's been decided, what's still open, and where things stand right now. It copies that summary to my clipboard so I can paste it into the next AI and pick up right where I was. The popup also shows the last summary with a copy button in case I need it again.

## Why I want it

Switching between AIs is just how I work, so this saves me time every single day. More importantly, the new AI's answers get better when it actually knows the backstory. I want switching to take one click instead of ten minutes of catching it up.

## What I'm not doing tonight

- ChatGPT support. Claude comes first, and I'll add ChatGPT only if Claude is fully working and I have time.
- Auto-pasting into the other AI. I'll paste it myself.
- Saving a history of old summaries.
- Other AIs like Gemini or Perplexity.
- Logins or accounts. It just uses my existing backend, and no API keys go in the extension.

One limit I already know about: on really long chats it only grabs what's loaded on the page, and it trims the middle so the summary doesn't get too big.

## How I'll know it works

I'll take a long, messy Claude conversation, click the button, paste the result into a fresh ChatGPT chat, and ask a follow-up. If ChatGPT answers like it was there the whole time, it works.

---

## Added after the first commit: states and tests

*This section and the one below were added after the proposal was first committed. The AI agent drafted them from what the extension actually does, so they are not part of my original text.*

| State | What I do | What I should see |
| --- | --- | --- |
| Empty | Click "Pull context" on a claude.ai page with no messages | The button says "No conversation found" and "Open a chat with some messages first." |
| In use | Click "Pull context" on a chat with messages | "Pulling...", then "Copied!". The clipboard holds the "Context from my previous AI conversation" block |
| A page where it cannot run | Open any other site, such as a news page | No button appears. The popup says "No summary yet. Open a chat on claude.ai or chatgpt.com and click "Pull context"." |
| Invalid input | Click it on a chat that has only interface text such as "Copy" or "Retry" | "No conversation found" |
| Loading | Click and watch the button | It says "Pulling..." and cannot be clicked again until it finishes |
| Error | Make the backend fail | "Backend failed, try again" |
| Timeout | Make the backend hang | "Timed out after 30s" |
| Long answer | Use a chat over about 12,000 characters | "Copied! (long chat, middle trimmed)", and the popup says the middle was trimmed |
| No key | Look for a place to enter an API key | There isn't one. The key stays on my Vercel backend |

## Added after the first commit: what changed from this proposal

This proposal said ChatGPT support was out of scope for the first night, and that the button was for claude.ai. The extension now also runs on chatgpt.com and chat.openai.com. I added it after the Claude version worked, as the proposal said I might.

