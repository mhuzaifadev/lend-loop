import { describe, expect, it } from "vitest";
import {
  hmacSha256Hex,
  parseSignatureHeader,
  timingSafeEqual,
  verifySignature,
} from "../convex/lib/hmac";

describe("hmac", () => {
  it("round-trips a signature", async () => {
    const body = '{"v":1,"aud":"convex:reminders"}';
    const hex = await hmacSha256Hex("secret-a", body);
    expect(hex).toHaveLength(64);
    await expect(
      verifySignature(["secret-a"], body, `v1=${hex}`),
    ).resolves.toBe(true);
  });

  it("rejects a tampered body", async () => {
    const hex = await hmacSha256Hex("secret-a", '{"ok":true}');
    await expect(
      verifySignature(["secret-a"], '{"ok":false}', `v1=${hex}`),
    ).resolves.toBe(false);
  });

  it("accepts the previous secret", async () => {
    const body = '{"requestId":"abc"}';
    const hex = await hmacSha256Hex("old-secret", body);
    await expect(
      verifySignature(["new-secret", "old-secret"], body, `v1=${hex}`),
    ).resolves.toBe(true);
  });

  it("rejects a missing or malformed header", async () => {
    expect(parseSignatureHeader(null)).toBeNull();
    expect(parseSignatureHeader("v1=zz")).toBeNull();
    await expect(
      verifySignature(["secret-a"], "{}", "sha256=abcd"),
    ).resolves.toBe(false);
  });

  it("compares equal length buffers in constant time", () => {
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(
      true,
    );
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(
      false,
    );
    expect(timingSafeEqual(new Uint8Array([1]), new Uint8Array([1, 2]))).toBe(
      false,
    );
  });
});
