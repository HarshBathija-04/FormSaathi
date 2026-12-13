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
  assert.equal(updateMeta("0000000000000000", {}), null);
});
