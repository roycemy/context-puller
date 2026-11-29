// All site-specific selectors live here. claude.ai and chatgpt.com change
// their markup often, so each site has a fallback chain:
//   1. known per-message selectors (best: we can label User / Assistant)
//   2. the main conversation container (no labels, but still the chat)
//   3. document.querySelector("main") as a last resort
(function (root) {
  const SITES = {
    claude: {
      name: "Claude",
      hosts: ["claude.ai"],
      // Each entry tags matched elements with a role. Order does not matter,
      // matches are sorted into page order after the query.
      messages: [
        { selector: '[data-testid="user-message"]', role: "User" },
        { selector: ".font-user-message", role: "User" },
        { selector: ".font-claude-response", role: "Assistant" },
        { selector: ".font-claude-message", role: "Assistant" },
        { selector: "[data-is-streaming] .standard-markdown", role: "Assistant" },
      ],
      containers: [
        '[data-testid="conversation-turns"]',
        '[data-testid="chat-messages"]',
        '[role="log"]',
      ],
    },
    chatgpt: {
      name: "ChatGPT",
      hosts: ["chatgpt.com", "chat.openai.com"],
      messages: [
        { selector: '[data-message-author-role="user"]', role: "User" },
        { selector: '[data-message-author-role="assistant"]', role: "Assistant" },
      ],
      containers: [
        'div:has(> article[data-testid^="conversation-turn-"])',
        'div:has(> [data-testid^="conversation-turn-"])',
        '[role="presentation"]',
      ],
    },
  };

  // Elements inside a message that are UI chrome, not conversation text.
  const NOISE_SELECTORS = [
    "button",
    '[role="button"]',
    "svg",
    "style",
    "script",
    "noscript",
    "textarea",
    "input",
    '[aria-hidden="true"]',
    "[hidden]",
    '[data-testid="action-bar-copy"]',
    '[data-testid="action-bar-retry"]',
    ".sr-only",
  ];

  // Whole lines that are UI labels, not things anyone said.
  const NOISE_LINES = [
    /^copy$/i,
    /^copy code$/i,
    /^copied!?$/i,
    /^retry$/i,
    /^edit$/i,
    /^share$/i,
    /^regenerate$/i,
    /^read aloud$/i,
    /^good response$/i,
    /^bad response$/i,
    /^show more$/i,
    /^show less$/i,
    /^give positive feedback$/i,
    /^give negative feedback$/i,
    /^claude can make mistakes.*$/i,
    /^chatgpt can make mistakes.*$/i,
    /^you said:?$/i,
    /^chatgpt said:?$/i,
    /^pull context$/i,
  ];

  function siteForHost(hostname) {
    for (const [key, site] of Object.entries(SITES)) {
      if (site.hosts.some((h) => hostname === h || hostname.endsWith("." + h))) {
        return { key, ...site };
      }
    }
    return null;
  }

  const api = { SITES, NOISE_SELECTORS, NOISE_LINES, siteForHost };
  root.CPSelectors = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
