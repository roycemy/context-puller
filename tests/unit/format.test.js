const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../../src/format.js");

const MOCK_SUMMARY = `Goal:
- Build a pricing page for Tidewater, a scheduling tool for small PT clinics

Key decisions:
- Flat pricing per clinic, not per seat
- Two tiers: Solo $49/mo and Clinic $149/mo
- 14 day trial instead of a free tier

Open questions:
- Show annual pricing or not
- Clinic tier cap: 8 or 10 providers

Latest state:
- First draft of the hero section is written`;

// Shape the backend actually returns (OpenAI Responses style).
function backendResponse(text) {
  return {
    id: "resp_123",
    output: [
      { type: "reasoning", summary: [] },
      { type: "message", role: "assistant", content: [{ type: "output_text", text }] },
    ],
  };
}

test("buildClipboardBlock starts with the header and has all four sections", () => {
  const block = F.buildClipboardBlock(MOCK_SUMMARY);
  assert.ok(block.startsWith("Context from my previous AI conversation:\nGoal:"));
  const order = ["Goal:", "Key decisions:", "Open questions:", "Latest state:"].map((h) =>
    block.indexOf(h)
  );
  assert.ok(order.every((i) => i > 0), "all headings present");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "headings in order");
  assert.match(block, /Key decisions:\n- Flat pricing per clinic/);
});

test("buildClipboardBlock normalizes markdown headings from the model", () => {
  const messy = `## Goal
- Ship it
**Key decisions:**
- Flat pricing
**Open questions:** none yet
### Latest state
- Hero drafted`;
  const block = F.buildClipboardBlock(messy);
  assert.equal(
    block,
    "Context from my previous AI conversation:\nGoal:\n- Ship it\nKey decisions:\n- Flat pricing\nOpen questions:\nnone yet\nLatest state:\n- Hero drafted"
  );
});

test("buildClipboardBlock falls back to raw text if sections are missing", () => {
  const block = F.buildClipboardBlock("Just a paragraph with no headings.");
  assert.equal(block, "Context from my previous AI conversation:\nJust a paragraph with no headings.");
});

test("parseSections ignores bullets that start with a heading word", () => {
  const s = F.parseSections(MOCK_SUMMARY + "\n- Goal is to launch next week");
  assert.ok(s);
  assert.match(s.latest, /Goal is to launch next week/);
  assert.doesNotMatch(s.goal, /launch next week/);
});

test("parseSections fills empty sections with - None", () => {
  const s = F.parseSections("Goal:\n- x\nKey decisions:\nOpen questions:\n- y\nLatest state:\n- z");
  assert.equal(s.decisions, "- None");
});

test("parseAnswer reads data.output message text", () => {
  assert.equal(F.parseAnswer(backendResponse("  hello  ")), "hello");
});

test("parseAnswer throws on a response with no message", () => {
  assert.throws(() => F.parseAnswer({ output: [{ type: "reasoning" }] }), /no message text/);
  assert.throws(() => F.parseAnswer(null), /Empty response/);
});

test("buildPrompt puts instructions and the conversation in one string", () => {
  const p = F.buildPrompt("User: hi\n\nAssistant: hello", { siteName: "Claude", trimmed: true });
  for (const h of ["Goal:", "Key decisions:", "Open questions:", "Latest state:"]) {
    assert.ok(p.includes(h), h);
  }
  assert.match(p, /from Claude/);
  assert.match(p, /\[middle trimmed\]/);
  assert.match(p, /<conversation>\nUser: hi\n\nAssistant: hello\n<\/conversation>$/);
});

test("no em dashes in prompt or clipboard text", () => {
  const p = F.buildPrompt("x", { trimmed: true });
  assert.ok(!p.includes("\u2014"));
  assert.ok(!F.buildClipboardBlock(MOCK_SUMMARY).includes("\u2014"));
});

// Token savers

test("block has no blank lines (every newline costs a token)", () => {
  assert.doesNotMatch(F.buildClipboardBlock(MOCK_SUMMARY), /\n\n/);
});

test("an empty section is written inline as 'none', not as a bullet list", () => {
  const block = F.buildClipboardBlock("Goal:\n- x\nKey decisions:\n- None\nOpen questions:\n- none.\nLatest state:\n- z");
  assert.match(block, /Key decisions: none\n/);
  assert.match(block, /Open questions: none\n/);
  assert.doesNotMatch(block, /- None/i);
});

test("duplicate bullets are dropped and each section keeps at most 6", () => {
  const many = Array.from({ length: 10 }, (_, i) => `- point ${i}`).join("\n");
  const block = F.buildClipboardBlock(`Goal:\n- same\n- same\n- Same\nKey decisions:\n${many}\nOpen questions:\n- q\nLatest state:\n- l`);
  assert.equal((block.match(/- same/gi) || []).length, 1);
  assert.equal((block.match(/- point \d/g) || []).length, 6);
  assert.match(block, /- point 5/);
  assert.doesNotMatch(block, /- point 6/);
});

test("markdown bold markers are stripped", () => {
  const block = F.buildClipboardBlock("Goal:\n- **Ship** the __page__\nKey decisions:\n- a\nOpen questions:\n- b\nLatest state:\n- c");
  assert.match(block, /- Ship the page/);
  assert.doesNotMatch(block, /\*\*|__/);
});

test("prompt asks for a short summary with word limits", () => {
  const p = F.buildPrompt("x");
  assert.match(p, /at most 150 words/i);
  assert.match(p, /at most 15 words/i);
  assert.match(p, /fragments/i);
});

test("estimateTokens is a rough chars / 4", () => {
  assert.equal(F.estimateTokens(""), 0);
  assert.equal(F.estimateTokens("abcd"), 1);
  assert.equal(F.estimateTokens("a".repeat(401)), 101);
});

module.exports = { MOCK_SUMMARY, backendResponse };
