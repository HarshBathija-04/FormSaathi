// Pause-aware listening, run against a fake speech recognizer (no browser, no microphone).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.resolve(here, "..", "..", "extension", "content", "voice.js"), "utf8");

// each new recognizer plays the next script: [["final"|"interim", text] | ["error", code], ...], then ends
function load(scripts) {
  let n = 0;
  class FakeSR {
    start() {
      const steps = scripts[n++] || [["error", "no-speech"]];
      setTimeout(() => {
        for (const [kind, v] of steps) {
          if (kind === "error") this.onerror?.({ error: v });
          else {
            const alt = { transcript: v, confidence: 0.9 };
            const res = Object.assign([alt], { isFinal: kind === "final" });
            this.onresult?.({ resultIndex: 0, results: [res] });
          }
        }
        this.onend?.();
      }, 20);
    }
    stop() {} abort() {}
  }
  const ctx = { console, setTimeout, clearTimeout, Promise, Date, Math, FS: {}, SpeechRecognition: FakeSR };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.FS.voice;
}

test("voice: a half-heard follow-up still ends the answer after the pause, not at maxMs", async () => {
  // "98765" is final; the next listen hears "432" only as interim (a cough), then times out
  const voice = load([[["final", "98765"]], [["interim", "432"], ["error", "no-speech"]]]);
  const t0 = Date.now();
  const r = await voice.listen("en-IN", { pauseMs: 200, maxMs: 3000 });
  assert.equal(r.text, "98765");
  assert.ok(Date.now() - t0 < 1500, `ended after ${Date.now() - t0} ms; the pause is 200 ms`);
});

test("voice: a recognizer that keeps aborting reports 'aborted', not silence", async () => {
  const voice = load(Array.from({ length: 50 }, () => [["error", "aborted"]]));
  const r = await voice.listen("en-IN", { timeoutMs: 1600 });
  assert.equal(r.error, "aborted");
});
