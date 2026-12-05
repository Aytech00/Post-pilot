/** @format */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { permissionsFromScope } from "./scopes.ts";

describe("permissionsFromScope", () => {
  it("X: space-separated scope including tweet.write -> read+write", () => {
    assert.deepEqual(
      permissionsFromScope("tweet.read tweet.write users.read offline.access", "tweet.write", []),
      ["read", "write"]
    );
  });
  it("X: user declined posting -> read only", () => {
    assert.deepEqual(permissionsFromScope("tweet.read users.read", "tweet.write", ["read", "write"]), ["read"]);
  });
  it("LinkedIn: comma-separated scope including w_member_social -> read+write", () => {
    assert.deepEqual(
      permissionsFromScope("email,openid,profile,w_member_social", "w_member_social", []),
      ["read", "write"]
    );
  });
  it("LinkedIn: w_member_social not granted -> read only", () => {
    assert.deepEqual(permissionsFromScope("email,openid,profile", "w_member_social", ["write"]), ["read"]);
  });
  it("does not match a scope that merely contains the write scope as a substring", () => {
    assert.deepEqual(permissionsFromScope("tweet.write.extra", "tweet.write", []), ["read"]);
  });
  it("falls back when the provider returned no scope", () => {
    assert.deepEqual(permissionsFromScope(undefined, "tweet.write", ["read", "write"]), ["read", "write"]);
    assert.deepEqual(permissionsFromScope("  ", "tweet.write", ["write"]), ["write"]);
  });
});
