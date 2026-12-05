/** @format */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PublishError } from "./errors.ts";
import { createXPublisher, xWeightedLength } from "./platforms/x.ts";
import type { PlatformCredentials } from "./types.ts";

const creds: PlatformCredentials = {
  accessToken: "access-token-123456",
  refreshToken: "refresh-token-123456",
  expiresAt: null,
  accountId: "42",
  accountName: "@ayo",
};

type Call = { url: string; init: RequestInit };
function fakeFetch(res: Response | Error) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    if (res instanceof Error) throw res;
    return res.clone();
  }) as typeof fetch;
  return { fn, calls };
}
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

async function kindOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof PublishError, "expected PublishError");
    return e;
  }
  assert.fail("expected rejection");
}

describe("xWeightedLength / validate", () => {
  const pub = createXPublisher();

  it("counts plain ASCII as 1 each", () => {
    assert.equal(xWeightedLength("hello"), 5);
  });
  it("counts every URL as 23 regardless of length", () => {
    assert.equal(xWeightedLength("https://example.com/a/very/long/path?x=1"), 23);
    assert.equal(xWeightedLength("see https://example.com ok"), 4 + 23 + 3);
  });
  it("counts CJK as 2 and emoji (incl. ZWJ sequences) as 2", () => {
    assert.equal(xWeightedLength("日本"), 4);
    assert.equal(xWeightedLength("😀"), 2);
    assert.equal(xWeightedLength("👨‍👩‍👧"), 2);
  });
  it("accepts exactly 280 and rejects 281", () => {
    assert.equal(pub.validate("a".repeat(280)), null);
    assert.match(pub.validate("a".repeat(281))!, /281 characters on X/);
  });
  it("rejects weighted overflow that .length would miss", () => {
    assert.match(pub.validate("日".repeat(141))!, /limit 280/);
  });
  it("rejects empty / whitespace-only", () => {
    assert.match(pub.validate("   ")!, /empty/);
  });
});

describe("X publish", () => {
  const pub = createXPublisher({ now: () => new Date("2026-01-01T00:00:00Z") });

  it("POSTs JSON text with a bearer token and returns id + url", async () => {
    const f = fakeFetch(json(201, { data: { id: "1900", text: "hi" } }));
    const out = await pub.publish({ content: "hi", credentials: creds, fetchImpl: f.fn });
    assert.deepEqual(out, {
      providerPostId: "1900",
      url: "https://x.com/ayo/status/1900",
    });
    assert.equal(f.calls[0].url, "https://api.x.com/2/tweets");
    assert.equal(f.calls[0].init.method, "POST");
    const h = f.calls[0].init.headers as Record<string, string>;
    assert.equal(h.Authorization, "Bearer access-token-123456");
    assert.equal(h["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(f.calls[0].init.body as string), { text: "hi" });
  });
  it("falls back to a handle-less URL when the account name is unknown", async () => {
    const f = fakeFetch(json(201, { data: { id: "7" } }));
    const out = await pub.publish({
      content: "hi",
      credentials: { ...creds, accountName: null },
      fetchImpl: f.fn,
    });
    assert.equal(out.url, "https://x.com/i/web/status/7");
  });
  it("401 -> needs_reauth", async () => {
    const e = await kindOf(
      pub.publish({ content: "hi", credentials: creds, fetchImpl: fakeFetch(json(401, { title: "Unauthorized" })).fn })
    );
    assert.equal(e.kind, "needs_reauth");
  });
  it("403 duplicate -> provider_error with a clear message", async () => {
    const e = await kindOf(
      pub.publish({
        content: "hi",
        credentials: creds,
        fetchImpl: fakeFetch(json(403, { detail: "You are not allowed to create a Tweet with duplicate content." })).fn,
      })
    );
    assert.equal(e.kind, "provider_error");
    assert.match(e.message, /duplicate/i);
  });
  it("403 scope problem -> insufficient_permissions", async () => {
    const e = await kindOf(
      pub.publish({
        content: "hi",
        credentials: creds,
        fetchImpl: fakeFetch(json(403, { detail: "Forbidden: oauth2 application with insufficient scope" })).fn,
      })
    );
    assert.equal(e.kind, "insufficient_permissions");
  });
  it("429 -> rate_limited with retry seconds from x-rate-limit-reset", async () => {
    const reset = String(Math.floor(new Date("2026-01-01T00:15:00Z").getTime() / 1000));
    const e = await kindOf(
      pub.publish({
        content: "hi",
        credentials: creds,
        fetchImpl: fakeFetch(json(429, { title: "Too Many Requests" }, { "x-rate-limit-reset": reset })).fn,
      })
    );
    assert.equal(e.kind, "rate_limited");
    assert.equal(e.retryAfterSeconds, 900);
  });
  it("5xx -> provider_error (not ambiguous)", async () => {
    const e = await kindOf(
      pub.publish({ content: "hi", credentials: creds, fetchImpl: fakeFetch(json(503, {})).fn })
    );
    assert.equal(e.kind, "provider_error");
    assert.equal(e.ambiguous, false);
  });
  it("network failure -> network, flagged ambiguous (may have posted)", async () => {
    const e = await kindOf(
      pub.publish({ content: "hi", credentials: creds, fetchImpl: fakeFetch(new Error("boom")).fn })
    );
    assert.equal(e.kind, "network");
    assert.equal(e.ambiguous, true);
    assert.match(e.message, /before retrying/);
  });
  it("2xx without an id -> ambiguous provider_error", async () => {
    const e = await kindOf(
      pub.publish({ content: "hi", credentials: creds, fetchImpl: fakeFetch(json(201, {})).fn })
    );
    assert.equal(e.ambiguous, true);
  });
  it("never puts the access token in an error message", async () => {
    const e = await kindOf(
      pub.publish({
        content: "hi",
        credentials: creds,
        fetchImpl: fakeFetch(json(400, { detail: "bad request" })).fn,
      })
    );
    assert.ok(!e.message.includes(creds.accessToken));
  });
});

describe("X refresh", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  const pub = createXPublisher({ clientId: "cid", clientSecret: "csecret", now: () => now });

  it("exchanges the refresh token (Basic auth) and returns rotated tokens", async () => {
    const f = fakeFetch(json(200, { access_token: "new-a", refresh_token: "new-r", expires_in: 7200 }));
    const out = await pub.refresh!({ credentials: creds, fetchImpl: f.fn });
    assert.equal(out.accessToken, "new-a");
    assert.equal(out.refreshToken, "new-r");
    assert.equal(out.expiresAt!.toISOString(), "2026-01-01T02:00:00.000Z");
    assert.equal(f.calls[0].url, "https://api.x.com/2/oauth2/token");
    const h = f.calls[0].init.headers as Record<string, string>;
    assert.equal(h.Authorization, `Basic ${Buffer.from("cid:csecret").toString("base64")}`);
    const body = new URLSearchParams(String(f.calls[0].init.body));
    assert.equal(body.get("grant_type"), "refresh_token");
    assert.equal(body.get("refresh_token"), creds.refreshToken);
  });
  it("keeps the old refresh token if X doesn't send a new one", async () => {
    const f = fakeFetch(json(200, { access_token: "new-a", expires_in: 60 }));
    const out = await pub.refresh!({ credentials: creds, fetchImpl: f.fn });
    assert.equal(out.refreshToken, creds.refreshToken);
  });
  it("invalid_grant (400) -> needs_reauth", async () => {
    const e = await kindOf(
      pub.refresh!({ credentials: creds, fetchImpl: fakeFetch(json(400, { error: "invalid_request" })).fn })
    );
    assert.equal(e.kind, "needs_reauth");
  });
  it("no stored refresh token -> needs_reauth without calling X", async () => {
    const f = fakeFetch(json(200, {}));
    const e = await kindOf(
      pub.refresh!({ credentials: { ...creds, refreshToken: null }, fetchImpl: f.fn })
    );
    assert.equal(e.kind, "needs_reauth");
    assert.equal(f.calls.length, 0);
  });
  it("missing app credentials -> provider_error without calling X", async () => {
    const f = fakeFetch(json(200, {}));
    const e = await kindOf(
      createXPublisher().refresh!({ credentials: creds, fetchImpl: f.fn })
    );
    assert.equal(e.kind, "provider_error");
    assert.equal(f.calls.length, 0);
  });
});
