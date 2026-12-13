import test from "node:test";
import assert from "node:assert/strict";
import { sign, verify } from "../src/sign.js";
import { checkExplain } from "../src/digitize.js";

const h = "a".repeat(64);
test("signature: a signed fingerprint verifies; a changed fingerprint, time or signature does not", () => {
  const s = sign({ hash: h });
  assert.equal(verify(s).valid, true);
  assert.equal(verify({ ...s, hash: "b".repeat(64) }).valid, false);
  assert.equal(verify({ ...s, t: "2020-01-01T00:00:00.000Z" }).valid, false);
  assert.equal(verify({ ...s, sig: s.sig.replace(/^./, (c) => (c === "A" ? "B" : "A")) }).valid, false);
  assert.equal(sign({ hash: "not a hash" }).error, "bad-hash");
});

test("explain: model output is cleaned and capped", () => {
  const out = checkExplain({ title: "<i>Bill</i>", summary: "x", points: Array(20).fill("p"), todo: "nope" });
  assert.equal(out.title, "i Bill /i");
  assert.equal(out.points.length, 8);
  assert.deepEqual(out.todo, []);
  assert.deepEqual(out.careful, []);
});
