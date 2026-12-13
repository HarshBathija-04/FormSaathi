// Digital signature for a filled form. The browser computes a SHA-256 fingerprint of the answers and
// sends ONLY that fingerprint; the server signs "fingerprint.time" with its Ed25519 key. Anyone can later
// check a printed form: recompute the fingerprint from what is printed and verify the signature.
// Changing even one letter of an answer changes the fingerprint, so the signature no longer matches.
import crypto from "node:crypto";

// shortcut: without FORMSAATHI_SIGNING_KEY (an Ed25519 private key in PEM) a fresh key is made at startup,
// so signatures stop verifying after a restart; set the variable before real use
const privateKey = process.env.FORMSAATHI_SIGNING_KEY
  ? crypto.createPrivateKey(process.env.FORMSAATHI_SIGNING_KEY.replace(/\\n/g, "\n"))
  : crypto.generateKeyPairSync("ed25519").privateKey;
const publicKey = crypto.createPublicKey(privateKey);
export const publicKeyPem = publicKey.export({ type: "spki", format: "pem" });
export const keyId = crypto.createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex").slice(0, 16);

const HASH = /^[a-f0-9]{64}$/;

export function sign(body) {
  const hash = String(body?.hash || "");
  if (!HASH.test(hash)) return { error: "bad-hash" };
  const t = new Date().toISOString();
  const sig = crypto.sign(null, Buffer.from(`${hash}.${t}`), privateKey).toString("base64url");
  return { hash, t, sig, keyId };
}

export function verify(body) {
  const hash = String(body?.hash || ""), t = String(body?.t || ""), sig = String(body?.sig || "");
  if (!HASH.test(hash) || !t || !/^[A-Za-z0-9_-]{40,200}$/.test(sig)) return { valid: false };
  let valid = false;
  try { valid = crypto.verify(null, Buffer.from(`${hash}.${t}`), publicKey, Buffer.from(sig, "base64url")); } catch {}
  return { valid, keyId };
}
