import test from "node:test";
import assert from "node:assert/strict";
process.env.FORMSAATHI_DB = ":memory:";
const { saveScanned, getTemplate, listTemplates, updateMeta } = await import("../src/templates.js");

test("templates: the same blank form scanned twice is one entry; metadata can be edited; no answers are kept", () => {
  const form = { title: "Ration card", fields: [{ label: "Name", kind: "text", options: [], required: true }], meta: { organisation: "Food Dept", documents: ["Aadhaar"] } };
  const id = saveScanned(form);
  assert.equal(saveScanned(form), id);
  const t = getTemplate(id);
  assert.equal(t.scans, 2);
  assert.deepEqual(t.documents, ["Aadhaar"]);
  assert.ok(!("answers" in t) && !("value" in t.fields[0]));
  assert.equal(updateMeta(id, { purpose: "<b>Get</b> a ration card", verified: true }).purpose, "b Get /b a ration card");
  assert.equal(listTemplates()[0].verified, true);
  // website-read (AI-written) text must not keep the company's "verified" badge
  assert.equal(updateMeta(id, { purpose: "x", verified: false }, "website").verified, false);
  assert.equal(updateMeta("0000000000000000", {}), null);
});

test("templates: a scan joins the shared library only when the model says the form is blank", async () => {
  const { digitize } = await import("../src/digitize.js");
  const realFetch = globalThis.fetch;
  process.env.GROQ_API_KEY ||= "test";
  const scan = async (filled, title) => {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ filled, title, fields: [{ label: "Name", kind: "text" }] }) } }] }) });
    try { return await digitize({ image: "data:image/png;base64,AAAA" }); } finally { globalThis.fetch = realFetch; }
  };
  const blank = await scan(false, "Blank form");
  assert.ok(blank.id && getTemplate(blank.id));
  for (const [filled, title] of [[true, "Filled form"], [undefined, "Unsure form"]]) {
    const out = await scan(filled, title);
    assert.equal(out.id, undefined);
    assert.ok(!listTemplates().some((t) => t.title === title));
  }
});
