// Popup: shows the last summary from storage, with a Copy button.
const els = {
  meta: document.getElementById("meta"),
  empty: document.getElementById("empty"),
  trimmed: document.getElementById("trimmed"),
  summary: document.getElementById("summary"),
  copy: document.getElementById("copy"),
  status: document.getElementById("status"),
  pullPage: document.getElementById("pull-page"),
  newChat: document.getElementById("new-chat"),
};

let current = null;

function formatTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function render(record) {
  current = record || null;
  if (!current) {
    els.empty.hidden = false;
    els.summary.hidden = true;
    els.trimmed.hidden = true;
    els.copy.disabled = true;
    els.newChat.hidden = true;
    els.meta.textContent = "";
    return;
  }
  const block = current.block || CPFormat.buildClipboardBlock(current.summary);
  els.empty.hidden = true;
  els.summary.hidden = false;
  els.summary.textContent = block;
  els.trimmed.hidden = !current.trimmed;
  els.copy.disabled = false;
  els.newChat.hidden = !current.newChatUrl;
  els.meta.textContent =
    `From ${current.siteName || "unknown site"} · ${formatTime(current.createdAt)}` +
    ` · about ${CPFormat.estimateTokens(block)} tokens`;
}

els.copy.addEventListener("click", async () => {
  if (!current) return;
  try {
    await navigator.clipboard.writeText(els.summary.textContent);
    els.status.textContent = "Copied!";
  } catch (e) {
    els.status.textContent = "Could not copy. Select the text and copy it by hand.";
  }
  setTimeout(() => (els.status.textContent = ""), 2500);
});

chrome.storage.local.get("lastSummary").then(({ lastSummary }) => render(lastSummary));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.lastSummary) render(changes.lastSummary.newValue);
});

// Reads the chat out of any tab. Runs in the popup so the click counts as
// the user's permission (activeTab) to read just this one tab.
function say(text) {
  els.status.textContent = text;
}

// Runs inside the page. It must not use anything from the popup.
function readPage() {
  const site = globalThis.CPSelectors.siteOrGeneric(location.hostname);
  const convo = globalThis.CPExtract.extractConversation(document, site);
  const t = globalThis.CPExtract.trimConversation(convo.text);
  return {
    text: t.text,
    trimmed: t.trimmed,
    method: convo.method,
    siteName: site.name,
    newChatUrl: site.newChatUrl,
    url: location.href,
  };
}

async function pullFromTab(tabId) {
  els.pullPage.disabled = true;
  say("Pulling...");
  try {
    let page;
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["src/selectors.js", "src/extract.js"],
      });
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId },
        func: readPage,
      });
      page = result;
    } catch (e) {
      say("Can't read this page. Browser pages and the web store are blocked.");
      return;
    }
    if (!page || !page.text) {
      say("No conversation found on this page.");
      return;
    }
    const res = await chrome.runtime.sendMessage({
      type: "PULL_CONTEXT",
      text: page.text,
      trimmed: page.trimmed,
      siteName: page.siteName,
      newChatUrl: page.newChatUrl,
      url: page.url,
    });
    if (!res || !res.ok) {
      say(res && res.code === "timeout" ? "Timed out after 30s" : "Backend failed, try again");
      return;
    }
    render(res.record);
    const notes = [];
    if (page.trimmed) notes.push("long chat, middle trimmed");
    if (page.method === "body") notes.push("no chat structure found, used the page text");
    let copied = true;
    try {
      await navigator.clipboard.writeText(res.record.block);
    } catch (e) {
      copied = false;
    }
    say((copied ? "Copied!" : "Saved. Press Copy.") + (notes.length ? ` (${notes.join("; ")})` : ""));
  } finally {
    els.pullPage.disabled = false;
  }
}

els.pullPage.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id == null) return say("No tab to read.");
  pullFromTab(tab.id);
});

els.newChat.addEventListener("click", () => {
  if (current && current.newChatUrl) chrome.tabs.create({ url: current.newChatUrl });
});
