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
