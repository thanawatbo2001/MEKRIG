// Vite preview does not interpret Cloudflare Pages' _headers file.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [path, ...lines] = (await readFile("dist/_headers", "utf8"))
  .trim()
  .split("\n");
assert.equal(path, "/*");
export const headers = Object.fromEntries(
  lines.map((line) => {
    const colon = line.indexOf(":");
    assert(colon > 0 && line.startsWith("  "));
    return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
  }),
);
const policy = headers["Content-Security-Policy"].split("; ");
for (const rule of [
  "object-src 'none'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "form-action 'none'",
])
  assert(policy.includes(rule), rule);
assert.equal(headers["X-Frame-Options"], "DENY");
assert(!policy.some((rule) => rule.includes("'unsafe-eval'")));
