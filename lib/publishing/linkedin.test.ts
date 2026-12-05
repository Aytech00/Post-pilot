/** @format */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PublishError } from "./errors.ts";
import {
  DEFAULT_LINKEDIN_API_VERSION,
  createLinkedInPublisher,
  escapeLinkedInCommentary,
} from "./platforms/linkedin.ts";
import type { PlatformCredentials } from "./types.ts";

const creds: PlatformCredentials = {
  accessToken: "li-access-token-123456",
  refreshToken: null,
  expiresAt: null,
  accountId: "AbC123",
  accountName: "Ayo",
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
const resp = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

async function errOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof PublishError);
    return e;
  }
  assert.fail("expected rejection");
}

describe("LinkedIn commentary escaping", () => {
  it("escapes every reserved character", () => {
    assert.equal(
      escapeLinkedInCommentary("a|b{c}d@e[f]g(h)i<j>k#l\\m*n_o~p"),
      "a\\|b\\{c\\}d\\@e\\[f\\]g\\(h\\)i\\<j\\>k\\#l\\\\m\\*n\\_o\\~p"
    );
  });
  it("leaves ordinary text, punctuation and emoji alone", () => {
    assert.equal(escapeLinkedInCommentary("Hello, world! 🚀 It's 100% fine."), "Hello, world! 🚀 It's 100% fine.");
  });
});

describe("LinkedIn validate", () => {
  const pub = createLinkedInPublisher();
  it("allows 3000, rejects 3001 and empty", () => {
    assert.equal(pub.validate("a".repeat(3000)), null);
    assert.match(pub.validate("a".repeat(3001))!, /3000/);
    assert.match(pub.validate(" ")!, /empty/);
  });
});

describe("LinkedIn publish", () => {
  const pub = createLinkedInPublisher({ now: () => new Date("2026-01-01T00:00:00Z") });

  it("calls the Posts API with required headers and the right body", async () => {
    const f = fakeFetch(resp(201, {}, { "x-restli-id": "urn:li:share:777" }));
    const out = await pub.publish({ content: "Hi (team)", credentials: creds, fetchImpl: f.fn });

    assert.deepEqual(out, {
      providerPostId: "urn:li:share:777",
      url: "https://www.linkedin.com/feed/update/urn:li:share:777/",
    });
    assert.equal(f.calls[0].url, "https://api.linkedin.com/rest/posts");
    const h = f.calls[0].init.headers as Record<string, string>;
    assert.equal(h.Authorization, "Bearer li-access-token-123456");
    assert.equal(h["LinkedIn-Version"], DEFAULT_LINKEDIN_API_VERSION);
    assert.equal(h["X-Restli-Protocol-Version"], "2.0.0");
    assert.equal(h["Content-Type"], "application/json");

    const body = JSON.parse(f.calls[0].init.body as string);
    assert.equal(body.author, "urn:li:person:AbC123");
    assert.equal(body.commentary, "Hi \\(team\\)");
    assert.equal(body.visibility, "PUBLIC");
    assert.equal(body.lifecycleState, "PUBLISHED");
    assert.equal(body.distribution.feedDistribution, "MAIN_FEED");
  });
  it("uses a configured API version", async () => {
    const f = fakeFetch(resp(201, {}, { "x-restli-id": "urn:li:share:1" }));
    await createLinkedInPublisher({ apiVersion: "202601" }).publish({
      content: "x",
      credentials: creds,
      fetchImpl: f.fn,
    });
    assert.equal((f.calls[0].init.headers as Record<string, string>)["LinkedIn-Version"], "202601");
  });
  it("missing member id -> needs_reauth without calling LinkedIn", async () => {
    const f = fakeFetch(resp(201));
    const e = await errOf(pub.publish({ content: "x", credentials: { ...creds, accountId: null }, fetchImpl: f.fn }));
    assert.equal(e.kind, "needs_reauth");
    assert.equal(f.calls.length, 0);
  });
  it("401 -> needs_reauth", async () => {
    const e = await errOf(pub.publish({ content: "x", credentials: creds, fetchImpl: fakeFetch(resp(401, { message: "EXPIRED" })).fn }));
    assert.equal(e.kind, "needs_reauth");
  });
  it("403 -> insufficient_permissions mentioning w_member_social", async () => {
    const e = await errOf(pub.publish({ content: "x", credentials: creds, fetchImpl: fakeFetch(resp(403, {})).fn }));
    assert.equal(e.kind, "insufficient_permissions");
    assert.match(e.message, /w_member_social/);
  });
  it("426 -> tells the operator to update LINKEDIN_API_VERSION", async () => {
    const e = await errOf(pub.publish({ content: "x", credentials: creds, fetchImpl: fakeFetch(resp(426, {})).fn }));
    assert.equal(e.kind, "provider_error");
    assert.match(e.message, /LINKEDIN_API_VERSION/);
  });
  it("429 -> rate_limited using Retry-After", async () => {
    const e = await errOf(pub.publish({ content: "x", credentials: creds, fetchImpl: fakeFetch(resp(429, {}, { "retry-after": "120" })).fn }));
    assert.equal(e.kind, "rate_limited");
    assert.equal(e.retryAfterSeconds, 120);
  });
  it("422 duplicate -> clear provider_error", async () => {
    const e = await errOf(pub.publish({ content: "x", credentials: creds, fetchImpl: fakeFetch(resp(422, { serviceErrorCode: 65600, message: "Content is a duplicate" })).fn }));
    assert.match(e.message, /duplicate/i);
  });
  it("201 with no x-restli-id -> ambiguous provider_error", async () => {
    const e = await errOf(pub.publish({ content: "x", credentials: creds, fetchImpl: fakeFetch(resp(201)).fn }));
    assert.equal(e.ambiguous, true);
  });
  it("network failure -> ambiguous network error", async () => {
    const e = await errOf(pub.publish({ content: "x", credentials: creds, fetchImpl: fakeFetch(new Error("timeout")).fn }));
    assert.equal(e.kind, "network");
    assert.equal(e.ambiguous, true);
  });
  it("has no refresh (LinkedIn tokens can't be refreshed by standard apps)", () => {
    assert.equal(pub.refresh, undefined);
  });
  it("never leaks the access token into error text", async () => {
    const e = await errOf(pub.publish({ content: "x", credentials: creds, fetchImpl: fakeFetch(resp(400, { message: "bad" })).fn }));
    assert.ok(!e.message.includes(creds.accessToken));
  });
});
