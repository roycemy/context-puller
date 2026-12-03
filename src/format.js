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
      'Under each heading write short bullet points starting with "- ". If a section has nothing, write "- None".',
      "Keep it very short: at most 150 words in total, at most 15 words per bullet, at most 5 bullets per section. Use fragments, not full sentences. No repeats.",
      "Keep what the next AI needs: exact names, places, numbers, tools, constraints, what was decided, and what was ruled out. Drop greetings, explanations, and anything already obvious.",
      "No intro line, no closing line, no bold, no markdown headers.",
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

  const MAX_BULLETS = 6;

  // Tidy one section's lines: drop bold markers and repeats, cap the count.
  function compactLines(text) {
    const seen = new Set();
    const out = [];
    for (const raw of String(text).split("\n")) {
      const line = raw.replace(/\*\*|__/g, "").trim();
      if (!line) continue;
      const key = line.replace(/^[-*]\s*/, "").toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(line);
    }
    return out.slice(0, MAX_BULLETS);
  }

  function isNone(lines) {
    return (
      lines.length === 0 ||
      (lines.length === 1 && /^[-*]?\s*none\.?$/i.test(lines[0]))
    );
  }

  // Every newline and every word costs credits when this gets pasted, so
  // the block has no blank lines and writes empty sections as "none".
  function buildClipboardBlock(summary) {
    const sections = parseSections(summary);
    if (!sections) return `${CLIPBOARD_HEADER}\n${String(summary || "").trim()}`;
    const body = SECTIONS.map((sec) => {
      const lines = compactLines(sections[sec.key]);
      return isNone(lines)
        ? `${sec.heading}: none`
        : `${sec.heading}:\n${lines.join("\n")}`;
    }).join("\n");
    return `${CLIPBOARD_HEADER}\n${body}`;
  }

  // Rough guess (about 4 characters per token for English). Not exact.
  function estimateTokens(text) {
    return Math.ceil(String(text || "").length / 4);
  }

  const api = {
    CLIPBOARD_HEADER,
    SECTIONS,
    buildPrompt,
    parseAnswer,
    parseSections,
    buildClipboardBlock,
    estimateTokens,
  };
  root.CPFormat = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
