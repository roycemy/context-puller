// Builds the prompt for the backend, reads its answer, and builds the
// ready-to-paste clipboard block. Shared by content script, service
// worker, popup, and tests.
(function (root) {
  const CLIPBOARD_HEADER = "Context from my previous AI conversation:";

  const SECTIONS = [
    { key: "goal", heading: "Goal" },
    { key: "decisions", heading: "Key decisions" },
    { key: "questions", heading: "Open questions" },
    { key: "latest", heading: "Latest state" },
  ];

  function buildPrompt(conversation, { siteName = "an AI chat", trimmed = false } = {}) {
    const lines = [
      "Summarize the conversation below so I can paste it into a different AI and keep going without re-explaining.",
      "Reply with exactly these four sections, in this order, each heading on its own line:",
      "Goal:",
      "Key decisions:",
      "Open questions:",
      "Latest state:",
      'Under each heading write 1 to 5 short bullet points starting with "- ". If a section has nothing, write "- None".',
      "Be specific: keep names, numbers, tools, and things that were ruled out. No intro line, no closing line, no bold, no markdown headers.",
      `The conversation is from ${siteName}. Turns start with "User:" or "Assistant:" when the speaker was known.`,
    ];
    if (trimmed) {
      lines.push('The middle of a long chat was cut out and replaced with "[middle trimmed]".');
    }
    lines.push("", "<conversation>", conversation, "</conversation>");
    return lines.join("\n");
  }

  // Backend returns an OpenAI Responses-style object:
  // data.output.find(i => i.type === "message").content[0].text
  function parseAnswer(data) {
    if (!data || typeof data !== "object") throw new Error("Empty response from backend");
    const msg = Array.isArray(data.output) && data.output.find((i) => i && i.type === "message");
    if (msg && Array.isArray(msg.content)) {
      const part = msg.content.find((c) => c && typeof c.text === "string") || msg.content[0];
      if (part && typeof part.text === "string" && part.text.trim()) return part.text.trim();
    }
    for (const k of ["output_text", "text", "answer"]) {
      if (typeof data[k] === "string" && data[k].trim()) return data[k].trim();
    }
    throw new Error("Backend response had no message text");
  }

  function headingRegex(heading) {
    // Matches "Goal:", "**Goal:**", "## Goal", "Goal" on its own line.
    // The heading must be followed by a colon or end of line, so a bullet
    // like "Goal is to ship" is not mistaken for a heading.
    return new RegExp(
      `^\\s*(?:#{1,6}\\s*)?(?:\\*\\*)?\\s*${heading}\\s*(?:\\*\\*\\s*)?(?::|$)\\s*(?:\\*\\*)?\\s*(.*)$`,
      "i"
    );
  }

  // Split the model's summary into the four sections. Returns null if any
  // heading is missing, so callers can fall back to the raw text.
  function parseSections(summary) {
    const lines = String(summary || "").split(/\r?\n/);
    const found = {};
    let current = null;
    for (const line of lines) {
      const hit = SECTIONS.find((s) => headingRegex(s.heading).test(line));
      if (hit && !found[hit.key]) {
        current = hit.key;
        const rest = line.match(headingRegex(hit.heading))[1].trim();
        found[current] = rest ? [rest] : [];
        continue;
      }
      if (current && line.trim()) found[current].push(line.trim());
    }
    if (!SECTIONS.every((s) => found[s.key])) return null;
    const out = {};
    for (const s of SECTIONS) {
      out[s.key] = found[s.key].length ? found[s.key].join("\n") : "- None";
    }
    return out;
  }

  function buildClipboardBlock(summary) {
    const sections = parseSections(summary);
    if (!sections) return `${CLIPBOARD_HEADER}\n\n${String(summary || "").trim()}`;
    const body = SECTIONS.map((s) => `${s.heading}:\n${sections[s.key]}`).join("\n\n");
    return `${CLIPBOARD_HEADER}\n\n${body}`;
  }

  const api = {
    CLIPBOARD_HEADER,
    SECTIONS,
    buildPrompt,
    parseAnswer,
    parseSections,
    buildClipboardBlock,
  };
  root.CPFormat = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
