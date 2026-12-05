/** @format */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PublishError } from "./errors.ts";
import {
  publishPost,
  type IntegrationRow,
  type PostRow,
  type PublishDeps,
  type PublishStore,
} from "./orchestrator.ts";
import type { PlatformPublisher } from "./types.ts";

const NOW = new Date("2026-06-01T12:00:00Z");

// ---- in-memory store with the same claim semantics as the SQL ----
function makeStore(posts: PostRow[], integrations: IntegrationRow[]) {
  const state = {
    posts: new Map(posts.map((p) => [p.id, { ...p }])),
    integrations: new Map(integrations.map((i) => [i.id, { ...i }])),
    savedTokens: [] as Array<{ integrationId: string; enc: string; encRefresh: string | null }>,
    failures: [] as Array<{ postId: string; error: string }>,
    reauth: [] as string[],
    failMarkPublished: false,
  };
  const store: PublishStore = {
    async claimPost(userId, postId) {
      // single synchronous check-and-set => atomic like UPDATE...WHERE...RETURNING
      const p = state.posts.get(postId);
      if (!p || p.userId !== userId || !["scheduled", "failed"].includes(p.status)) return null;
      p.status = "publishing";
      return { ...p };
    },
    async getPost(userId, postId) {
      const p = state.posts.get(postId);
      return p && p.userId === userId ? { ...p } : null;
    },
    async getIntegration(userId, platform) {
      for (const i of state.integrations.values()) {
        if (i.userId === userId && i.platform === platform) return { ...i };
      }
      return null;
    },
    async saveRefreshedTokens(integrationId, userId, t) {
      const i = state.integrations.get(integrationId)!;
      assert.equal(i.userId, userId);
      i.encryptedAccessToken = t.encryptedAccessToken;
      i.encryptedRefreshToken = t.encryptedRefreshToken;
      i.expiresAt = t.expiresAt;
      state.savedTokens.push({ integrationId, enc: t.encryptedAccessToken, encRefresh: t.encryptedRefreshToken });
    },
    async markIntegrationNeedsReauth(integrationId) {
      state.reauth.push(integrationId);
      state.integrations.get(integrationId)!.status = "needs_reauth";
    },
    async markPublished(userId, postId) {
      if (state.failMarkPublished) throw new Error("db down");
      const p = state.posts.get(postId);
      if (!p || p.userId !== userId || p.status !== "publishing") return false;
      p.status = "published";
      return true;
    },
    async markFailed(userId, postId, error) {
      const p = state.posts.get(postId);
      if (p && p.userId === userId && p.status === "publishing") p.status = "failed";
      state.failures.push({ postId, error });
    },
  };
  return { store, state };
}

const post = (over: Partial<PostRow> = {}): PostRow => ({
  id: "p1", userId: "u1", platform: "X", status: "scheduled",
  content: "hello", scheduledFor: null, ...over,
});
const integ = (over: Partial<IntegrationRow> = {}): IntegrationRow => ({
  id: "i1", userId: "u1", platform: "X", status: "connected",
  accountId: "42", accountName: "@ayo",
  encryptedAccessToken: "enc(access-token-AAAA)", encryptedRefreshToken: "enc(refresh-token-RRRR)",
  expiresAt: new Date("2026-06-01T18:00:00Z"), permissions: ["read", "write"], ...over,
});

const encrypt = (s: string) => `enc(${s})`;
const decrypt = (s: string) => {
  const m = /^enc\((.*)\)$/.exec(s);
  if (!m) throw new Error("bad ciphertext");
  return m[1];
};

type PublishFn = PlatformPublisher["publish"];
function fakePublisher(over: Partial<PlatformPublisher> & { publish?: PublishFn } = {}) {
  const calls: Array<{ token: string; content: string }> = [];
  const p: PlatformPublisher = {
    platform: "X",
    validate: () => null,
    publish: async ({ content, credentials }) => {
      calls.push({ token: credentials.accessToken, content });
      return { providerPostId: "tw-1", url: "https://x.com/ayo/status/tw-1" };
    },
    ...over,
  };
  return { p, calls };
}

function deps(store: PublishStore, publishers: Record<string, PlatformPublisher>) {
  const logs: Array<{ m: string; meta?: unknown }> = [];
  const d: PublishDeps = {
    store, publishers, encrypt, decrypt,
    fetchImpl: (async () => new Response("{}")) as typeof fetch,
    now: () => NOW,
    log: (m, meta) => logs.push({ m, meta }),
  };
  return { d, logs };
}

describe("publishPost: happy path", () => {
  it("claims, publishes with the decrypted token, marks published", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    const pub = fakePublisher();
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });

    assert.equal(out.ok, true);
    if (out.ok) {
      assert.equal(out.provider.providerPostId, "tw-1");
      assert.equal(out.publishedAt.toISOString(), NOW.toISOString());
    }
    assert.deepEqual(pub.calls, [{ token: "access-token-AAAA", content: "hello" }]);
    assert.equal(state.posts.get("p1")!.status, "published");
    assert.equal(state.failures.length, 0);
  });
  it("a failed post can be retried and published", async () => {
    const { store, state } = makeStore([post({ status: "failed" })], [integ()]);
    const out = await publishPost(deps(store, { X: fakePublisher().p }).d, { userId: "u1", postId: "p1" });
    assert.equal(out.ok, true);
    assert.equal(state.posts.get("p1")!.status, "published");
  });
});

describe("publishPost: duplicate-publish safeguards", () => {
  it("two concurrent requests publish exactly once", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    const pub = fakePublisher({
      publish: async () => {
        await new Promise((r) => setTimeout(r, 10)); // widen the race window
        return { providerPostId: "tw-1", url: null };
      },
    });
    const d = deps(store, { X: pub.p }).d;
    const [a, b] = await Promise.all([
      publishPost(d, { userId: "u1", postId: "p1" }),
      publishPost(d, { userId: "u1", postId: "p1" }),
    ]);
    const results = [a, b];
    assert.equal(results.filter((r) => r.ok).length, 1);
    const loser = results.find((r) => !r.ok)!;
    assert.ok(!loser.ok && loser.kind === "invalid_state");
    assert.match(!loser.ok ? loser.message : "", /already being published/);
    assert.equal(state.posts.get("p1")!.status, "published");
  });
  it("an already published post is rejected without calling the provider", async () => {
    const { store } = makeStore([post({ status: "published" })], [integ()]);
    const pub = fakePublisher();
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "invalid_state");
    assert.match(!out.ok ? out.message : "", /already been published/);
    assert.equal(pub.calls.length, 0);
  });
  it("a post stuck in 'publishing' is not re-published", async () => {
    const { store } = makeStore([post({ status: "publishing" })], [integ()]);
    const pub = fakePublisher();
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "invalid_state");
    assert.equal(pub.calls.length, 0);
  });
  it("a draft must be approved first", async () => {
    const { store } = makeStore([post({ status: "draft" })], [integ()]);
    const out = await publishPost(deps(store, { X: fakePublisher().p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "invalid_state");
    assert.match(!out.ok ? out.message : "", /Approve/);
  });
  it("unknown post -> not_found", async () => {
    const { store } = makeStore([], []);
    const out = await publishPost(deps(store, { X: fakePublisher().p }).d, { userId: "u1", postId: "nope" });
    assert.ok(!out.ok && out.kind === "not_found");
  });
});

describe("publishPost: ownership isolation", () => {
  it("user B can't publish user A's post (and it stays untouched)", async () => {
    const { store, state } = makeStore([post({ userId: "A" })], [integ({ userId: "A" }), integ({ id: "iB", userId: "B" })]);
    const pub = fakePublisher();
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "B", postId: "p1" });
    assert.ok(!out.ok && out.kind === "not_found");
    assert.equal(pub.calls.length, 0);
    assert.equal(state.posts.get("p1")!.status, "scheduled");
  });
  it("uses only the post owner's integration, never another user's", async () => {
    // user A has NO X integration; user B does. A's post must not use B's.
    const { store } = makeStore([post({ userId: "A" })], [integ({ id: "iB", userId: "B" })]);
    const pub = fakePublisher();
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "A", postId: "p1" });
    assert.ok(!out.ok && out.kind === "not_connected");
    assert.equal(pub.calls.length, 0);
  });
});

describe("publishPost: integration problems", () => {
  const run = async (i: IntegrationRow | null, p = post()) => {
    const { store, state } = makeStore([p], i ? [i] : []);
    const pub = fakePublisher();
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    return { out, state, pub };
  };

  it("no integration -> not_connected, post marked failed", async () => {
    const { out, state, pub } = await run(null);
    assert.ok(!out.ok && out.kind === "not_connected");
    assert.equal(state.posts.get("p1")!.status, "failed");
    assert.equal(pub.calls.length, 0);
  });
  it("disconnected integration -> not_connected", async () => {
    const { out } = await run(integ({ status: "disconnected", encryptedAccessToken: null }));
    assert.ok(!out.ok && out.kind === "not_connected");
  });
  it("integration flagged needs_reauth -> needs_reauth, provider not called", async () => {
    const { out, pub } = await run(integ({ status: "needs_reauth" }));
    assert.ok(!out.ok && out.kind === "needs_reauth");
    assert.equal(pub.calls.length, 0);
  });
  it("missing write permission -> insufficient_permissions, flagged for reauth", async () => {
    const { out, state, pub } = await run(integ({ permissions: ["read"] }));
    assert.ok(!out.ok && out.kind === "insufficient_permissions");
    assert.deepEqual(state.reauth, ["i1"]);
    assert.equal(pub.calls.length, 0);
  });
  it("undecryptable credentials -> needs_reauth (no stack/ciphertext leaked)", async () => {
    const { out } = await run(integ({ encryptedAccessToken: "garbage" }));
    assert.ok(!out.ok && out.kind === "needs_reauth");
    assert.ok(!out.ok && !out.message.includes("garbage"));
  });
  it("unsupported platform -> validation failure", async () => {
    const { store, state } = makeStore([post({ platform: "Mastodon" })], [integ()]);
    const out = await publishPost(deps(store, { X: fakePublisher().p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "validation");
    assert.equal(state.posts.get("p1")!.status, "failed");
  });
});

describe("publishPost: content validation", () => {
  it("invalid content fails before any provider call and records why", async () => {
    const { store, state } = makeStore([post({ content: "too long" })], [integ()]);
    const pub = fakePublisher({ validate: () => "Too long for X." });
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "validation");
    assert.equal(pub.calls.length, 0);
    assert.equal(state.failures[0].error, "Too long for X.");
    assert.equal(state.posts.get("p1")!.status, "failed");
  });
});

describe("publishPost: token refresh", () => {
  const refreshing = (over: Partial<PlatformPublisher> = {}) =>
    fakePublisher({
      refresh: async () => ({
        accessToken: "access-token-NEW1",
        refreshToken: "refresh-token-NEW2",
        expiresAt: new Date("2026-06-01T14:00:00Z"),
      }),
      ...over,
    });

  it("refreshes an expired token first, persists the rotated tokens, then publishes with the new one", async () => {
    const { store, state } = makeStore([post()], [integ({ expiresAt: new Date("2026-06-01T11:00:00Z") })]);
    const pub = refreshing();
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.equal(out.ok, true);
    assert.equal(pub.calls[0].token, "access-token-NEW1");
    assert.equal(state.savedTokens[0].enc, "enc(access-token-NEW1)");
    assert.equal(state.savedTokens[0].encRefresh, "enc(refresh-token-NEW2)");
  });
  it("refreshes when expiry is within the safety margin", async () => {
    const { store, state } = makeStore([post()], [integ({ expiresAt: new Date(NOW.getTime() + 30_000) })]);
    await publishPost(deps(store, { X: refreshing().p }).d, { userId: "u1", postId: "p1" });
    assert.equal(state.savedTokens.length, 1);
  });
  it("does not refresh a healthy token", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    await publishPost(deps(store, { X: refreshing().p }).d, { userId: "u1", postId: "p1" });
    assert.equal(state.savedTokens.length, 0);
  });
  it("a 401 triggers exactly one refresh + one retry", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    let attempts = 0;
    const pub = refreshing({
      publish: async ({ credentials }) => {
        attempts++;
        if (credentials.accessToken !== "access-token-NEW1") {
          throw new PublishError("needs_reauth", "401");
        }
        return { providerPostId: "tw-9", url: null };
      },
    });
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.equal(out.ok, true);
    assert.equal(attempts, 2);
    assert.equal(state.savedTokens.length, 1);
  });
  it("a 401 after a fresh refresh does NOT loop: fails, flags integration", async () => {
    const { store, state } = makeStore([post()], [integ({ expiresAt: new Date("2026-06-01T11:00:00Z") })]);
    let attempts = 0;
    const pub = refreshing({
      publish: async () => {
        attempts++;
        throw new PublishError("needs_reauth", "still 401");
      },
    });
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "needs_reauth");
    assert.equal(attempts, 1);
    assert.deepEqual(state.reauth, ["i1"]);
    assert.equal(state.posts.get("p1")!.status, "failed");
  });
  it("refresh rejected by the provider -> needs_reauth, integration flagged", async () => {
    const { store, state } = makeStore([post()], [integ({ expiresAt: new Date("2026-06-01T11:00:00Z") })]);
    const pub = refreshing({
      refresh: async () => {
        throw new PublishError("needs_reauth", "refresh token revoked");
      },
    });
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "needs_reauth");
    assert.deepEqual(state.reauth, ["i1"]);
    assert.equal(pub.calls.length, 0);
  });
  it("expired token on a platform that can't refresh (LinkedIn) -> needs_reauth", async () => {
    const { store } = makeStore(
      [post({ platform: "LinkedIn" })],
      [integ({ platform: "LinkedIn", expiresAt: new Date("2026-05-01T00:00:00Z") })]
    );
    const pub = fakePublisher({ platform: "LinkedIn" });
    const out = await publishPost(deps(store, { LinkedIn: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "needs_reauth");
    assert.equal(pub.calls.length, 0);
  });
});

describe("publishPost: failure recording & secrets", () => {
  it("rate limit surfaces retryAfterSeconds and leaves the post retryable (failed)", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    const pub = fakePublisher({
      publish: async () => {
        throw new PublishError("rate_limited", "slow down", { retryAfterSeconds: 600 });
      },
    });
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok && out.kind === "rate_limited" && out.retryAfterSeconds === 600);
    assert.equal(state.posts.get("p1")!.status, "failed");
    assert.deepEqual(state.reauth, []); // rate limits don't flag the connection
  });
  it("redacts tokens that appear in an error message", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    const pub = fakePublisher({
      publish: async ({ credentials }) => {
        throw new PublishError("provider_error", `boom with ${credentials.accessToken} and ${credentials.refreshToken}`);
      },
    });
    const out = await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok);
    const stored = state.failures[0].error;
    for (const s of [stored, !out.ok ? out.message : ""]) {
      assert.ok(!s.includes("access-token-AAAA"));
      assert.ok(!s.includes("refresh-token-RRRR"));
      assert.match(s, /\[redacted\]/);
    }
  });
  it("unexpected errors get a generic message and don't leak internals", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    const pub = fakePublisher({
      publish: async () => {
        throw new Error("connect ECONNREFUSED 10.0.0.5:5432 password=hunter2");
      },
    });
    const { d, logs } = deps(store, { X: pub.p });
    const out = await publishPost(d, { userId: "u1", postId: "p1" });
    assert.ok(!out.ok);
    assert.ok(!(out.ok ? "" : out.message).includes("hunter2"));
    assert.ok(!state.failures[0].error.includes("hunter2"));
    assert.ok(!JSON.stringify(logs).includes("hunter2"));
    assert.equal(state.posts.get("p1")!.status, "failed");
  });
  it("long messages are truncated", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    const pub = fakePublisher({
      publish: async () => {
        throw new PublishError("provider_error", "x".repeat(5000));
      },
    });
    await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.ok(state.failures[0].error.length <= 500);
  });
  it("ambiguous failures keep the 'check before retrying' wording", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    const pub = fakePublisher({
      publish: async () => {
        throw new PublishError("network", "No response. Check your profile before retrying.", { ambiguous: true });
      },
    });
    await publishPost(deps(store, { X: pub.p }).d, { userId: "u1", postId: "p1" });
    assert.match(state.failures[0].error, /before retrying/);
  });
});

describe("publishPost: provider succeeded but recording failed", () => {
  it("reports success with a warning and never marks the post failed", async () => {
    const { store, state } = makeStore([post()], [integ()]);
    state.failMarkPublished = true;
    const { d, logs } = deps(store, { X: fakePublisher().p });
    const out = await publishPost(d, { userId: "u1", postId: "p1" });

    assert.equal(out.ok, true);
    assert.match(out.ok ? out.warning ?? "" : "", /Do not publish this post again/);
    assert.equal(state.failures.length, 0, "must not record a failure for a post that is live");
    // the provider id is logged so it can be reconciled
    assert.ok(logs.some((l) => JSON.stringify(l.meta).includes("tw-1")));
    // and the post stays 'publishing' so it can't be claimed again
    assert.equal(state.posts.get("p1")!.status, "publishing");
  });
});
