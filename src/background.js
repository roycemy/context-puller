// Service worker. Does the backend call (so claude.ai's CORS rules don't
// apply), saves the result, and sends it back to the content script.
// No API keys here: the key lives on the Vercel backend.
importScripts("format.js");

const BACKEND_URL = "https://oim3690-vert.vercel.app/api/ask";
const TIMEOUT_MS = 30000;

async function summarize({ text, siteName, trimmed }) {
  const prompt = self.CPFormat.buildPrompt(text, { siteName, trimmed });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(BACKEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err && err.name === "AbortError") throw codeError("timeout", "Timed out after 30s");
    throw codeError("backend", "Could not reach the backend");
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw codeError("backend", `Backend returned ${res.status}`);
  let data;
  try {
    data = await res.json();
  } catch (e) {
    throw codeError("backend", "Backend did not return JSON");
  }
  try {
    return self.CPFormat.parseAnswer(data);
  } catch (e) {
    throw codeError("backend", e.message);
  }
}

function codeError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== "PULL_CONTEXT") return false;
  (async () => {
    try {
      const summary = await summarize(msg);
      const record = {
        summary,
        block: self.CPFormat.buildClipboardBlock(summary),
        siteName: msg.siteName,
        url: msg.url,
        newChatUrl: msg.newChatUrl || null,
        trimmed: !!msg.trimmed,
        createdAt: new Date().toISOString(),
      };
      await chrome.storage.local.set({ lastSummary: record });
      sendResponse({ ok: true, record });
    } catch (err) {
      sendResponse({ ok: false, code: err.code || "backend", error: err.message });
    }
  })();
  return true; // keep the channel open for the async reply
});
