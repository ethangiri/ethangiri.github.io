import assert from "node:assert/strict";
import test from "node:test";
import { turnstileAccepted } from "./turnstile.ts";

const production = new Set(["www.ethangiri.com", "ethangiri.com", "ethangiri.github.io"]);
const localTest = new Set(["example.com"]);

test("a real booking token must match the action and hostname", () => {
  assert.equal(
    turnstileAccepted({ success: true, action: "book", hostname: "www.ethangiri.com" }, production),
    true,
  );
  assert.equal(
    turnstileAccepted({ success: true, action: "login", hostname: "www.ethangiri.com" }, production),
    false,
  );
  assert.equal(
    turnstileAccepted({ success: true, action: "book", hostname: "evil.example" }, production),
    false,
  );
  assert.equal(turnstileAccepted({ success: false, action: "book", hostname: "www.ethangiri.com" }, production), false);
});

test("Cloudflare test keys pass only when example.com is an allowed hostname", () => {
  const testing = { success: true, hostname: "example.com", metadata: { result_with_testing_key: true } };
  assert.equal(turnstileAccepted(testing, localTest), true);
  assert.equal(turnstileAccepted(testing, production), false);
});
