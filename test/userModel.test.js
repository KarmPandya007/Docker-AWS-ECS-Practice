import test from "node:test";
import assert from "node:assert/strict";
import User from "../models/User.js";

test("user schema normalizes email and defaults role to member", () => {
  const user = new User({ name: " Sample ", email: " TEST@EXAMPLE.COM ", password: "hash" });
  assert.equal(user.email, "test@example.com");
  assert.equal(user.role, "member");
  assert.equal(user.validateSync(), undefined);
});

test("user schema rejects unknown roles", () => {
  const user = new User({ name: "Sample", email: "sample@example.com", password: "hash", role: "owner" });
  assert.equal(user.validateSync().errors.role.name, "ValidatorError");
});
