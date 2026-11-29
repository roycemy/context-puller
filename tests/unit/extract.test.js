const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const Sel = require("../../src/selectors.js");
const X = require("../../src/extract.js");

const FIXTURES = path.join(__dirname, "..", "fixtures");
const claude = Sel.SITES.claude;

function loadFixture(name) {
  const html = fs.readFileSync(path.join(FIXTURES, name), "utf8");
  return new JSDOM(html).window.document;
}

test("claude fixture: finds 4 labeled turns in order", () => {
  const doc = loadFixture("claude-sample.html");
  const out = X.extractConversation(doc, claude);
  assert.equal(out.method, "messages");
  assert.deepEqual(
    out.turns.map((t) => t.role),
    ["User", "Assistant", "User", "Assistant"]
  );
  assert.match(out.turns[0].text, /^I'm launching Tidewater/);
  assert.match(out.turns[1].text, /- Clinic: \$149 per month, up to 8 providers/);
  assert.match(out.turns[3].text, /Start your 14 day free trial/);
});

test("claude fixture: text is labeled User / Assistant", () => {
  const doc = loadFixture("claude-sample.html");
  const { text } = X.extractConversation(doc, claude);
  assert.match(text, /^User: I'm launching Tidewater/);
  assert.match(text, /\n\nAssistant: Good question/);
  assert.match(text, /\n\nUser: Flat per clinic makes sense/);
});

test("claude fixture: strips UI noise and stays inside the chat", () => {
  const doc = loadFixture("claude-sample.html");
  const { text } = X.extractConversation(doc, claude);
  for (const junk of [
    /^Copy$/m,
    /^Retry$/m,
    /^Edit$/m,
    /Give positive feedback/,
    /Copy code/,
    /Claude can make mistakes/,
    /Hiring plan draft/, // sidebar
    /Reply to Claude/, // input box
    /\bRM\b/, // avatar initials
  ]) {
    assert.doesNotMatch(text, junk, `should not contain ${junk}`);
  }
});

test("claude fixture: list items stay on back-to-back lines", () => {
  const doc = loadFixture("claude-sample.html");
  const { text } = X.extractConversation(doc, claude);
  assert.match(text, /- Solo: \$49 per month, 1 provider\n- Clinic:/);
});

test("claude fixture: code block keeps code, drops the language label", () => {
  const doc = loadFixture("claude-sample.html");
  const { text } = X.extractConversation(doc, claude);
  assert.match(text, /hero:\n\nScheduling that fits/);
  assert.doesNotMatch(text, /textScheduling/);
});

test("fallback: container when message selectors miss", () => {
  const doc = loadFixture("claude-sample.html");
  const site = {
    ...claude,
    messages: [{ selector: ".does-not-exist", role: "User" }],
    containers: [".does-not-exist-either", "div.flex-1.flex.flex-col.gap-3"],
  };
  const out = X.extractConversation(doc, site);
  assert.equal(out.method, "container");
  assert.match(out.text, /I'm launching Tidewater/);
  assert.match(out.text, /14 day free trial/);
  assert.doesNotMatch(out.text, /^Retry$/m);
});

test("fallback: <main> when messages and containers both miss", () => {
  const doc = loadFixture("claude-sample.html");
  const site = { ...claude, messages: [], containers: [".nope"] };
  const out = X.extractConversation(doc, site);
  assert.equal(out.method, "main");
  assert.match(out.text, /I'm launching Tidewater/);
  assert.doesNotMatch(out.text, /Hiring plan draft/); // sidebar is outside main
  assert.doesNotMatch(out.text, /Claude can make mistakes/);
});

test("fallback: nothing found on an empty page", () => {
  const doc = new JSDOM("<html><body><div>login</div></body></html>").window.document;
  const out = X.extractConversation(doc, claude);
  assert.equal(out.method, "none");
  assert.equal(out.text, "");
});

test("a broken selector does not crash extraction", () => {
  const doc = loadFixture("claude-sample.html");
  const site = {
    ...claude,
    messages: [{ selector: "[[bad", role: "User" }, ...claude.messages],
  };
  assert.equal(X.extractConversation(doc, site).turns.length, 4);
});

test("cleanText drops noise lines and extra blank lines", () => {
  const raw = "Copy\nHello there\n\n\n\nRetry\nEdit\n  Second line  \nCopy code\nClaude can make mistakes. Please double-check responses.\n";
  assert.equal(X.cleanText(raw), "Hello there\n\nSecond line");
});

test("cleanText keeps real lines that just contain the word copy", () => {
  assert.equal(X.cleanText("Copy the hero text into Figma"), "Copy the hero text into Figma");
});

test("trim: short text is untouched", () => {
  const out = X.trimConversation("short chat");
  assert.equal(out.trimmed, false);
  assert.equal(out.text, "short chat");
});

test("trim: long text keeps the start and the end with a marker", () => {
  const lines = [];
  for (let i = 0; i < 800; i++) lines.push(`line ${i} ${"x".repeat(40)}`);
  const text = "User: ORIGINAL GOAL is to ship the pricing page\n" + lines.join("\n") + "\nAssistant: LATEST STATE hero done";
  const out = X.trimConversation(text);
  assert.equal(out.trimmed, true);
  assert.ok(out.text.length <= 12100, `length was ${out.text.length}`);
  assert.ok(out.text.startsWith("User: ORIGINAL GOAL"));
  assert.ok(out.text.endsWith("LATEST STATE hero done"));
  assert.ok(out.text.includes("\n\n[middle trimmed]\n\n"));
  assert.ok(!out.text.includes("line 300 "), "middle should be gone");
  assert.equal(out.originalLength, text.length);
});

test("trim: cuts on line breaks so lines are not chopped", () => {
  const lines = [];
  for (let i = 0; i < 800; i++) lines.push(`line ${i} ${"x".repeat(40)}`);
  const out = X.trimConversation(lines.join("\n"));
  const [head, tail] = out.text.split("\n\n[middle trimmed]\n\n");
  assert.match(head.split("\n").pop(), /^line \d+ x{40}$/);
  assert.match(tail.split("\n")[0], /^line \d+ x{40}$/);
});

// ChatGPT

const chatgpt = Sel.SITES.chatgpt;

test("chatgpt fixture: finds 4 labeled turns in order", () => {
  const doc = loadFixture("chatgpt-sample.html");
  const out = X.extractConversation(doc, chatgpt);
  assert.equal(out.method, "messages");
  assert.deepEqual(out.turns.map((t) => t.role), ["User", "Assistant", "User", "Assistant"]);
  assert.match(out.text, /^User: Help me write a short monthly investor update/);
  assert.match(out.text, /- MRR: \$6,200\n- Churn/);
});

test("chatgpt fixture: strips UI noise", () => {
  const doc = loadFixture("chatgpt-sample.html");
  const { text } = X.extractConversation(doc, chatgpt);
  for (const junk of [/You said/, /ChatGPT said/, /^Copy$/m, /Good response/, /Read aloud/, /Regenerate/, /Ask anything/, /ChatGPT can make mistakes/, /Logo ideas/]) {
    assert.doesNotMatch(text, junk, `should not contain ${junk}`);
  }
});

test("chatgpt fixture: container fallback when role attributes go away", () => {
  const doc = loadFixture("chatgpt-sample.html");
  const out = X.extractConversation(doc, { ...chatgpt, messages: [] });
  assert.equal(out.method, "container");
  assert.match(out.text, /investor update/);
  assert.match(out.text, /Word count is 112/);
  assert.doesNotMatch(out.text, /Logo ideas/);
});

test("siteForHost maps hostnames to the right site", () => {
  assert.equal(Sel.siteForHost("claude.ai").key, "claude");
  assert.equal(Sel.siteForHost("chatgpt.com").key, "chatgpt");
  assert.equal(Sel.siteForHost("chat.openai.com").key, "chatgpt");
  assert.equal(Sel.siteForHost("example.com"), null);
});
