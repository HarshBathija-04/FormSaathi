import test from "node:test";
import assert from "node:assert/strict";
import { checkFields } from "../src/digitize.js";

test("digitize: model output is cleaned and capped before it reaches the page", () => {
  const out = checkFields({ title: "<b>KYC</b>", fields: [
    { label: "Name", kind: "text", required: true },
    { label: "Gender", kind: "choice", options: ["Male", "Female"] },
    { label: "One option only", kind: "choice", options: ["X"] },
    { label: "Weird", kind: "script" },
    { label: "" },
    ...Array.from({ length: 50 }, (_, i) => ({ label: `Q${i}` })),
  ] });
  assert.equal(out.title, "b KYC /b");
  assert.equal(out.fields.length, 39); // 40 kept, the empty label dropped
  assert.deepEqual(out.fields[1].options, ["Male", "Female"]);
  assert.equal(out.fields[2].kind, "text"); // a choice with one option is just a text box
  assert.equal(out.fields[3].kind, "text");
  assert.equal(out.fields[0].required, true);
  assert.deepEqual(checkFields(null), { title: "Scanned form", fields: [], meta: { organisation: "", purpose: "", documents: [] } });
});
