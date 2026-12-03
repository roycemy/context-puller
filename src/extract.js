// Pulls the conversation text out of the page. Pure functions that take a
// document, so the same code runs in the content script and in Node tests.
(function (root) {
  const Sel =
    root.CPSelectors || (typeof require !== "undefined" ? require("./selectors.js") : null);

  const BLOCK_TAGS = new Set([
    "P", "DIV", "SECTION", "ARTICLE", "LI", "UL", "OL", "PRE", "BLOCKQUOTE",
    "H1", "H2", "H3", "H4", "H5", "H6", "TABLE", "TR", "HR", "MAIN",
  ]);

  const MAX_CHARS = 12000;
  const HEAD_CHARS = 2000;
  const TAIL_CHARS = 10000;
  const TRIM_MARKER = "[middle trimmed]";

  // Copy the element, drop buttons / icons / hidden bits, return the clone.
  function stripNoise(el, extraSelectors = []) {
    const clone = el.cloneNode(true);
    for (const sel of [...Sel.NOISE_SELECTORS, ...extraSelectors]) {
      clone.querySelectorAll(sel).forEach((n) => n.remove());
    }
    clone.querySelectorAll("[style]").forEach((n) => {
      if (/display\s*:\s*none/i.test(n.getAttribute("style") || "")) n.remove();
    });
    return clone;
  }

  // Like innerText, but works the same in jsdom and Chrome.
  function nodeText(node) {
    if (node.nodeType === 3) return node.nodeValue.replace(/\s+/g, " ");
    if (node.nodeType !== 1) return "";
    const tag = node.tagName;
    if (tag === "BR") return "\n";
    if (tag === "PRE") {
      // Code blocks have a language label and copy button above <code>.
      const code = node.querySelector("code");
      return "\n" + (code || node).textContent + "\n";
    }
    let inner = "";
    for (const child of node.childNodes) inner += nodeText(child);
    if (tag === "LI") return "\n- " + inner.trim();
    if (BLOCK_TAGS.has(tag)) return "\n" + inner + "\n";
    return inner;
  }

  // Drop UI label lines and squash blank lines.
  function cleanText(text) {
    const out = [];
    for (const raw of String(text || "").split("\n")) {
      const t = raw.trim();
      if (t && Sel.NOISE_LINES.some((re) => re.test(t))) continue;
      if (!t && (out.length === 0 || out[out.length - 1] === "")) continue;
      out.push(t);
    }
    while (out.length && out[out.length - 1] === "") out.pop();
    return out.join("\n");
  }

  function elementText(el, extraSelectors) {
    return cleanText(nodeText(stripNoise(el, extraSelectors)));
  }

  // When we have to read a whole page, leave out the parts that are
  // clearly not the conversation.
  const PAGE_CHROME = ["nav", "aside", "header", "footer", "form", "dialog"];

  function findMessages(doc, site) {
    const roles = new Map();
    for (const { selector, role } of site.messages || []) {
      let found;
      try {
        found = doc.querySelectorAll(selector);
      } catch (e) {
        continue; // bad selector, skip it
      }
      found.forEach((el) => {
        if (!roles.has(el)) roles.set(el, role);
      });
    }
    // Keep only the outermost match when matches are nested.
    const els = [...roles.keys()].filter(
      (el) => ![...roles.keys()].some((other) => other !== el && other.contains(el))
    );
    els.sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));

    const turns = [];
    for (const el of els) {
      const text = elementText(el);
      if (!text) continue;
      const role = roles.get(el);
      const last = turns[turns.length - 1];
      if (last && last.role === role) last.text += "\n\n" + text;
      else turns.push({ role, text });
    }
    return turns;
  }

  function formatTurns(turns) {
    return turns.map((t) => `${t.role}: ${t.text}`).join("\n\n");
  }

  // Fallback chain: messages, then container, then <main>.
  function extractConversation(doc, site) {
    const turns = findMessages(doc, site);
    if (turns.length) {
      return { method: "messages", turns, text: formatTurns(turns) };
    }
    for (const sel of site.containers || []) {
      const el = doc.querySelector(sel);
      const text = el ? elementText(el) : "";
      if (text) return { method: "container", turns: [], text };
    }
    const main = doc.querySelector("main");
    const text = main ? elementText(main) : "";
    if (text) return { method: "main", turns: [], text };
    // Unknown sites (generic mode) can have no <main> at all.
    if (site.allowBody && doc.body) {
      const bodyText = elementText(doc.body, PAGE_CHROME);
      if (bodyText) return { method: "body", turns: [], text: bodyText };
    }
    return { method: "none", turns: [], text: "" };
  }

  // Long chats: keep the start (the original goal) and the recent end.
  function trimConversation(text, opts = {}) {
    const max = opts.max || MAX_CHARS;
    const head = opts.head || HEAD_CHARS;
    const tail = opts.tail || TAIL_CHARS;
    if (text.length <= max) return { text, trimmed: false, originalLength: text.length };

    let start = text.slice(0, head);
    const cut = start.lastIndexOf("\n");
    if (cut > head * 0.5) start = start.slice(0, cut);

    let end = text.slice(text.length - tail);
    const nl = end.indexOf("\n");
    if (nl !== -1 && nl < tail * 0.1) end = end.slice(nl + 1);

    return {
      text: `${start.trimEnd()}\n\n${TRIM_MARKER}\n\n${end.trimStart()}`,
      trimmed: true,
      originalLength: text.length,
    };
  }

  const api = {
    stripNoise,
    nodeText,
    cleanText,
    elementText,
    findMessages,
    formatTurns,
    extractConversation,
    trimConversation,
    TRIM_MARKER,
    MAX_CHARS,
  };
  root.CPExtract = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
