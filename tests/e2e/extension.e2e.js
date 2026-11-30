// End-to-end test: loads the unpacked extension in Chromium, serves the
// claude.ai fixture at a real claude.ai URL (so the content script runs),
// mocks the backend, clicks the button, and checks clipboard + popup.
//
// Run: npm run test:e2e        (add SKIP_TIMEOUT=1 to skip the 30s case)
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..", "..");
const FIXTURE = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "claude-sample.html"), "utf8");
const GPT_FIXTURE = fs.readFileSync(path.join(ROOT, "tests", "fixtures", "chatgpt-sample.html"), "utf8");
const BACKEND = "https://oim3690-vert.vercel.app/api/ask";
const OTHER_SITE = "https://oim3690.github.io/"; // a real site that is not a chat

// A long fake chat (over 12,000 characters) in the same claude.ai structure.
function longChatPage() {
  const turns = [];
  for (let i = 0; i < 60; i++) {
    turns.push(`<div data-testid="user-message"><p>Question ${i}: should the Clinic tier include feature ${i}? ${"Some background detail. ".repeat(4)}</p></div>`);
    turns.push(`<div class="font-claude-response"><div class="standard-markdown"><p>Answer ${i}: ${"Here is a longer explanation of the tradeoff. ".repeat(5)}</p></div></div>`);
  }
  return `<html><body><main>${turns.join("\n")}</main></body></html>`;
}

const MOCK_SUMMARY = `Goal:
- Build a pricing page for Tidewater

Key decisions:
- Flat pricing per clinic
- 14 day trial, no free tier

Open questions:
- Annual pricing or not

Latest state:
- Hero section drafted`;

function backendOk() {
  return {
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      output: [{ type: "message", content: [{ type: "output_text", text: MOCK_SUMMARY }] }],
    }),
  };
}

const results = [];
async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    results.push(`ok   ${name} (${Date.now() - t}ms)`);
  } catch (err) {
    results.push(`FAIL ${name}\n     ${err.message.split("\n").join("\n     ")}`);
  }
}

async function main() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cp-e2e-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium", // new headless mode, which can load extensions
    headless: true,
    args: [`--disable-extensions-except=${ROOT}`, `--load-extension=${ROOT}`],
  });

  // Mocked backend. "ok" answers after a short delay (so the busy state is
  // visible), "500" fails, "hang" never answers (so the 30s timeout fires).
  let backendMode = "ok";
  let lastPrompt = null;
  await context.route(BACKEND, async (route) => {
    lastPrompt = JSON.parse(route.request().postData() || "{}").prompt;
    if (backendMode === "hang") return;
    await new Promise((r) => setTimeout(r, 400));
    if (backendMode === "500") return route.fulfill({ status: 500, body: "boom" });
    return route.fulfill(backendOk());
  });
  await context.route("https://claude.ai/**", (route) => {
    const url = route.request().url();
    let body = FIXTURE;
    if (url.includes("/empty")) body = "<html><body><main></main></body></html>";
    if (url.includes("/long")) body = longChatPage();
    return route.fulfill({ status: 200, contentType: "text/html", body });
  });
  await context.route("https://chatgpt.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: GPT_FIXTURE })
  );
  for (const origin of ["https://claude.ai", "https://chatgpt.com"]) {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
  }

  let [worker] = context.serviceWorkers();
  if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 10000 });
  const extensionId = new URL(worker.url()).host;

  const page = await context.newPage();
  const btn = page.locator("#context-puller-btn");

  // Runs first, while no summary has been saved yet. Uses a real public
  // site (not a fixture), so set NO_NETWORK=1 to skip it when offline.
  if (!process.env.NO_NETWORK) {
    await step("page where it cannot run: no button on a real non-chat site, popup is empty", async () => {
      const other = await context.newPage();
      await other.goto(OTHER_SITE, { timeout: 20000 });
      await other.waitForTimeout(2500); // longer than the 2s re-check in content.js
      assert.equal(await other.locator("#context-puller-btn").count(), 0, "button showed up");
      const popup = await context.newPage();
      await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
      assert.equal(await popup.locator("#empty").isVisible(), true);
      assert.match(await popup.locator("#empty").textContent(), /^No summary yet\. Open a chat on claude\.ai or chatgpt\.com/);
      assert.equal(await popup.locator("#copy").isDisabled(), true);
      await popup.close();
      await other.close();
    });
  }

  await step("extension loads and service worker starts", async () => {
    assert.match(worker.url(), /^chrome-extension:\/\/[a-p]{32}\/src\/background\.js$/);
  });

  await step("button appears on the claude.ai fixture", async () => {
    await page.goto("https://claude.ai/chat/test-chat");
    await btn.waitFor({ timeout: 5000 });
    assert.equal(await btn.textContent(), "Pull context");
  });

  await step("click: Pulling..., then Copied!", async () => {
    backendMode = "ok";
    await btn.click();
    await page.waitForFunction(
      () => document.querySelector("#context-puller-btn").textContent === "Pulling...",
      null,
      { timeout: 2000 }
    );
    await page.waitForFunction(
      () => document.querySelector("#context-puller-btn").textContent.startsWith("Copied!"),
      null,
      { timeout: 10000 }
    );
  });

  await step("backend got the labeled conversation in a single prompt field", async () => {
    assert.ok(lastPrompt, "no request reached the mocked backend");
    assert.match(lastPrompt, /Goal:\nKey decisions:\nOpen questions:\nLatest state:/);
    assert.match(lastPrompt, /User: I'm launching Tidewater/);
    assert.match(lastPrompt, /Assistant: Good question/);
    assert.doesNotMatch(lastPrompt, /^Retry$/m);
  });

  await step("clipboard has the ready-to-paste block", async () => {
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(clip.startsWith("Context from my previous AI conversation:\n\nGoal:"), clip);
    assert.match(clip, /Key decisions:\n- Flat pricing per clinic/);
    assert.match(clip, /Latest state:\n- Hero section drafted$/);
  });

  await step("popup shows the summary, source site, and timestamp", async () => {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
    await popup.locator("#summary:not([hidden])").waitFor({ timeout: 5000 });
    const summary = await popup.locator("#summary").textContent();
    assert.match(summary, /^Context from my previous AI conversation:/);
    assert.match(summary, /Open questions:\n- Annual pricing or not/);
    const meta = await popup.locator("#meta").textContent();
    assert.match(meta, /^From Claude · .*\d/);
    assert.equal(await popup.locator("#copy").isDisabled(), false);
    fs.mkdirSync(path.join(ROOT, "tests", "screenshots"), { recursive: true });
    await popup.setViewportSize({ width: 380, height: 420 });
    await popup.screenshot({ path: path.join(ROOT, "tests", "screenshots", "popup.png") });
    await popup.close();
  });

  await step("backend error shows 'Backend failed, try again'", async () => {
    backendMode = "500";
    await page.reload();
    await btn.waitFor();
    await btn.click();
    await page.waitForFunction(
      () => document.querySelector("#context-puller-btn").textContent === "Backend failed, try again",
      null,
      { timeout: 10000 }
    );
  });

  await step("empty page shows 'No conversation found'", async () => {
    await page.goto("https://claude.ai/empty");
    await btn.waitFor();
    await btn.click();
    await page.waitForFunction(
      () => document.querySelector("#context-puller-btn").textContent === "No conversation found",
      null,
      { timeout: 5000 }
    );
  });

  await step("chatgpt: button works and popup says From ChatGPT", async () => {
    backendMode = "ok";
    const gpt = await context.newPage();
    await gpt.goto("https://chatgpt.com/c/test-chat");
    const gbtn = gpt.locator("#context-puller-btn");
    await gbtn.waitFor({ timeout: 5000 });
    await gbtn.click();
    await gpt.waitForFunction(
      () => document.querySelector("#context-puller-btn").textContent.startsWith("Copied!"),
      null,
      { timeout: 10000 }
    );
    assert.match(lastPrompt, /from ChatGPT/);
    assert.match(lastPrompt, /User: Help me write a short monthly investor update/);
    assert.doesNotMatch(lastPrompt, /You said/);
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
    await popup.locator("#summary:not([hidden])").waitFor({ timeout: 5000 });
    assert.match(await popup.locator("#meta").textContent(), /^From ChatGPT · /);
    await popup.close();
    await gpt.close();
  });

  await step("long chat: 'Copied! (long chat, middle trimmed)' and popup says trimmed", async () => {
    backendMode = "ok";
    await page.goto("https://claude.ai/chat/long");
    await btn.waitFor();
    await btn.click();
    await page.waitForFunction(
      () => document.querySelector("#context-puller-btn").textContent === "Copied! (long chat, middle trimmed)",
      null,
      { timeout: 10000 }
    );
    assert.match(lastPrompt, /\[middle trimmed\]/);
    assert.match(lastPrompt, /User: Question 0:/, "start of the chat should be kept");
    assert.match(lastPrompt, /Answer 59:/, "end of the chat should be kept");
    assert.doesNotMatch(lastPrompt, /Question 30:/, "middle should be cut");
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
    await popup.locator("#summary:not([hidden])").waitFor({ timeout: 5000 });
    assert.equal(await popup.locator("#trimmed").isVisible(), true);
    await popup.close();
  });

  if (!process.env.SKIP_TIMEOUT) {
    await step("hung backend shows 'Timed out after 30s'", async () => {
      backendMode = "hang";
      await page.goto("https://claude.ai/chat/test-chat");
      await btn.waitFor();
      await btn.click();
      await page.waitForFunction(
        () => document.querySelector("#context-puller-btn").textContent === "Timed out after 30s",
        null,
        { timeout: 40000 }
      );
    });
  }

  await context.close();
  fs.rmSync(userDataDir, { recursive: true, force: true });

  console.log(results.join("\n"));
  const failed = results.filter((r) => r.startsWith("FAIL")).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
