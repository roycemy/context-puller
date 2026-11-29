// Popup: shows the last summary from storage, with a Copy button.
const els = {
  meta: document.getElementById("meta"),
  empty: document.getElementById("empty"),
  trimmed: document.getElementById("trimmed"),
  summary: document.getElementById("summary"),
  copy: document.getElementById("copy"),
  status: document.getElementById("status"),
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
    els.meta.textContent = "";
    return;
  }
  const block = current.block || CPFormat.buildClipboardBlock(current.summary);
  els.empty.hidden = true;
  els.summary.hidden = false;
  els.summary.textContent = block;
  els.trimmed.hidden = !current.trimmed;
  els.copy.disabled = false;
  els.meta.textContent = `From ${current.siteName || "unknown site"} · ${formatTime(current.createdAt)}`;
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
