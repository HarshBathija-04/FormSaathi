// The conversation helper's input limits and output checks (no network: runs without an AI key).
import test from "node:test";
import assert from "node:assert/strict";

delete process.env.GROQ_API_KEY; delete process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_AUTH_TOKEN;
const { converse, sanitize, buildPrompt } = await import("../src/converse.js");

test("converse: without an AI key it says so, and the extension falls back", async () => {
  assert.deepEqual(await converse({ said: "hello" }), { error: "no-llm" });
  assert.equal((await converse({ said: "" })).action, "unclear");
});

test("converse: input is trimmed, capped and never carries field values", () => {
  const r = sanitize({ lang: "xx", mode: "evil", said: "a".repeat(900), history: Array(20).fill({ role: "system", text: "<b>x</b>" }),
    fields: [{ id: "email", label: "Email", kind: "email", value: "secret@x.com", done: true }] });
  assert.equal(r.lang, "en");
  assert.equal(r.mode, "ask");
  assert.equal(r.said.length, 500);
  assert.equal(r.history.length, 6);
  assert.equal(r.history[0].role, "person"); // only "assistant" or "person", never "system"
  assert.ok(!r.history[0].text.includes("<"));
  assert.ok(!JSON.stringify(r).includes("secret@x.com"));
  assert.match(buildPrompt(r), /<said>a+<\/said>/);
});
