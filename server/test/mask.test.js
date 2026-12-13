// maskSecrets (extension/content/agent.js): numbers with 11+ digits are hidden before speech goes to the server.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.resolve(here, "..", "..", "extension", "content", "agent.js"), "utf8");
const line = src.match(/const maskSecrets = .*;/)?.[0];
assert.ok(line, "maskSecrets not found in agent.js");
const maskSecrets = vm.runInNewContext(`${line} maskSecrets`);

test("maskSecrets hides 11+ digit numbers, with or without separators", () => {
  for (const s of ["12345678901", "1234 5678 9012", "4111 1111 1111 1111"]) assert.equal(maskSecrets(s), "••••••••", s);
});

test("maskSecrets keeps 10-digit phone numbers and short numbers", () => {
  for (const s of ["98765 43210", "9876543210", "my pin is 110001"]) assert.equal(maskSecrets(s), s);
});
