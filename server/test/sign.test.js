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

test("signature: only the canonical 86-character spelling of the 64-byte signature verifies", () => {
  const s = sign({ hash: h });
  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  // the last character's lowest bit is padding: flipping it spells the same 64 bytes differently
  const twin = s.sig.slice(0, -1) + B64[B64.indexOf(s.sig.at(-1)) ^ 1];
  assert.deepEqual(Buffer.from(twin, "base64url"), Buffer.from(s.sig, "base64url"));
  assert.equal(verify({ ...s, sig: twin }).valid, false);
  assert.equal(verify({ ...s, sig: s.sig.slice(0, -1) }).valid, false);
  assert.equal(verify({ ...s, sig: s.sig + "A" }).valid, false);
  assert.equal(verify({ ...s, sig: s.sig + "=" }).valid, false);
  assert.deepEqual(verify(s), { valid: true, keyId: s.keyId });
  assert.equal(verify({ ...s, sig: twin }).keyId, s.keyId); // the server's own key id, valid or not
});

test("explain: model output is cleaned and capped", () => {
  const out = checkExplain({ title: "<i>Bill</i>", summary: "x", points: Array(20).fill("p"), todo: "nope" });
  assert.equal(out.title, "i Bill /i");
  assert.equal(out.points.length, 8);
  assert.deepEqual(out.todo, []);
  assert.deepEqual(out.careful, []);
});
