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
      newChatUrl: "https://claude.ai/new",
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
      newChatUrl: "https://chatgpt.com/",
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
    // The sites below are written from memory of their markup and have NOT
    // been checked on the real pages. Where a site has no known message
    // selector, messages is empty and extraction falls back to the
    // container, then <main>.
    gemini: {
      name: "Gemini",
      hosts: ["gemini.google.com"],
      newChatUrl: "https://gemini.google.com/app",
      messages: [
        { selector: "user-query .query-text", role: "User" },
        { selector: "user-query", role: "User" },
        { selector: "model-response message-content", role: "Assistant" },
        { selector: "model-response", role: "Assistant" },
      ],
      containers: [".chat-history", "chat-window"],
    },
    perplexity: {
      name: "Perplexity",
      hosts: ["www.perplexity.ai", "perplexity.ai"],
      newChatUrl: "https://www.perplexity.ai/",
      messages: [],
      containers: ['[data-testid="thread"]', "main"],
    },
    copilot: {
      name: "Copilot",
      hosts: ["copilot.microsoft.com"],
      newChatUrl: "https://copilot.microsoft.com/",
      messages: [
        { selector: '[data-content="user-message"]', role: "User" },
        { selector: '[data-content="ai-message"]', role: "Assistant" },
      ],
      containers: ['[data-content="conversation"]', "main"],
    },
    grok: {
      name: "Grok",
      hosts: ["grok.com"],
      newChatUrl: "https://grok.com/",
      messages: [],
      containers: ["main"],
    },
    deepseek: {
      name: "DeepSeek",
      hosts: ["chat.deepseek.com"],
      newChatUrl: "https://chat.deepseek.com/",
      messages: [],
      containers: ["main"],
    },
    mistral: {
      name: "Le Chat",
      hosts: ["chat.mistral.ai"],
      newChatUrl: "https://chat.mistral.ai/chat",
      messages: [],
      containers: ["main"],
    },
  };

  // Used on any site that is not listed above (via the popup button). It
  // only trusts common role attributes, then falls back to the page text.
  const GENERIC = {
    key: "generic",
    name: "this page",
    hosts: [],
    allowBody: true,
    messages: [
      { selector: '[data-message-author-role="user"]', role: "User" },
      { selector: '[data-message-author-role="assistant"]', role: "Assistant" },
      { selector: '[data-role="user"]', role: "User" },
      { selector: '[data-role="assistant"]', role: "Assistant" },
      { selector: '[data-author="user"]', role: "User" },
      { selector: '[data-author="assistant"]', role: "Assistant" },
    ],
    containers: ['[role="log"]'],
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

  // Known site if we have one, otherwise the generic fallback named after
  // the host so the popup can say where the text came from.
  function siteOrGeneric(hostname) {
    return siteForHost(hostname) || { ...GENERIC, name: hostname || GENERIC.name };
  }

  const api = { SITES, GENERIC, NOISE_SELECTORS, NOISE_LINES, siteForHost, siteOrGeneric };
  root.CPSelectors = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
