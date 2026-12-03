// Content script: adds the floating "Pull context" button, pulls the chat
// text, asks the service worker to summarize it, and copies the result.
(function () {
  const BUTTON_ID = "context-puller-btn";
  const LABEL = "Pull context";
  const RESET_MS = 4000;

  const site = window.CPSelectors.siteForHost(location.hostname);
  if (!site) return;

  let busy = false;
  let resetTimer = null;

  function setState(btn, text, state, title) {
    btn.textContent = text;
    btn.dataset.state = state;
    btn.title = title || "";
    clearTimeout(resetTimer);
    if (state !== "busy" && state !== "idle") {
      resetTimer = setTimeout(() => setState(btn, LABEL, "idle"), RESET_MS);
    }
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      // Older fallback. Works in content scripts with clipboardWrite.
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (err) {
        ok = false;
      }
      ta.remove();
      return ok;
    }
  }

  function sendToWorker(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(payload, (res) => {
          if (chrome.runtime.lastError || !res) {
            resolve({ ok: false, code: "backend", error: "Extension worker did not answer" });
          } else {
            resolve(res);
          }
        });
      } catch (e) {
        // Happens after the extension is reloaded while the tab stays open.
        resolve({ ok: false, code: "reload", error: "Extension was reloaded" });
      }
    });
  }

  async function onClick(e) {
    const btn = e.currentTarget;
    if (busy) return;
    busy = true;
    setState(btn, "Pulling...", "busy");
    try {
      const convo = window.CPExtract.extractConversation(document, site);
      if (!convo.text) {
        setState(btn, "No conversation found", "error", "Open a chat with some messages first.");
        return;
      }
      const { text, trimmed } = window.CPExtract.trimConversation(convo.text);
      const res = await sendToWorker({
        type: "PULL_CONTEXT",
        text,
        trimmed,
        siteName: site.name,
        newChatUrl: site.newChatUrl,
        url: location.href,
      });
      if (!res.ok) {
        if (res.code === "timeout") setState(btn, "Timed out after 30s", "error", res.error);
        else if (res.code === "reload") setState(btn, "Refresh the page", "error", res.error);
        else setState(btn, "Backend failed, try again", "error", res.error);
        return;
      }
      showNewChatLink();
      const copied = await copyText(res.record.block);
      const note = trimmed ? " (long chat, middle trimmed)" : "";
      if (copied) setState(btn, "Copied!" + note, "done");
      else setState(btn, "Saved. Copy it from the popup" + note, "done");
    } catch (err) {
      setState(btn, "Something broke, try again", "error", String(err && err.message));
    } finally {
      busy = false;
    }
  }

  // After a successful pull, offer a link to a fresh chat on this site so
  // the next step (paste there) is one click. Hidden again after a while.
  const NEW_ID = "context-puller-new";
  let newChatTimer = null;
  function showNewChatLink() {
    if (!site.newChatUrl) return;
    let a = document.getElementById(NEW_ID);
    if (!a) {
      a = document.createElement("a");
      a.id = NEW_ID;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = "Start new chat";
      document.body.appendChild(a);
    }
    a.href = site.newChatUrl;
    a.hidden = false;
    clearTimeout(newChatTimer);
    newChatTimer = setTimeout(() => (a.hidden = true), 20000);
  }

  function ensureButton() {
    if (document.getElementById(BUTTON_ID) || !document.body) return;
    const btn = document.createElement("button");
    btn.id = BUTTON_ID;
    btn.type = "button";
    btn.textContent = LABEL;
    btn.dataset.state = "idle";
    btn.addEventListener("click", onClick);
    document.body.appendChild(btn);
  }

  ensureButton();
  // claude.ai is a single-page app and can re-render the body, so check
  // now and then that the button is still there.
  setInterval(ensureButton, 2000);
})();
