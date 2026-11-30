// Each Scrapingdog request costs credits: the same page must not be read twice at once,
// and a site that could not be read must not be paid for again on every visit.
import test from "node:test";
import assert from "node:assert/strict";

process.env.SCRAPINGDOG_API_KEY = "test-key";
let calls = 0;
globalThis.fetch = async () => { calls++; return new Response("blocked", { status: 403 }); };
const { scrapeSite } = await import("../src/scraper.js");

test("unreadable site: concurrent and repeat visits share one read", async () => {
  const url = "https://example.org/apply";
  const results = await Promise.all([scrapeSite(url), scrapeSite(url), scrapeSite(url)]);
  assert.deepEqual(results, [null, null, null]);
  const oneRead = calls; // context file + homepage + sitemap + form page
  assert.equal(oneRead, 4);
  assert.equal(await scrapeSite(url), null);
  assert.equal(calls, oneRead);
});
