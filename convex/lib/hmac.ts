const SIGNATURE_PREFIX = "v1=";
const HEX_PATTERN = /^[0-9a-f]+$/i;

function bytesToHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !HEX_PATTERN.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function timingSafeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left[i]! ^ right[i]!;
  }
  return diff === 0;
}

export async function hmacSha256Hex(
  secret: string,
  body: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(body),
  );
  return bytesToHex(signature);
}

export function parseSignatureHeader(header: string | null): string | null {
  if (!header || !header.startsWith(SIGNATURE_PREFIX)) {
    return null;
  }
  const hex = header.slice(SIGNATURE_PREFIX.length).trim().toLowerCase();
  return hexToBytes(hex) ? hex : null;
}

export async function verifySignature(
  secrets: string[],
  body: string,
  header: string | null,
): Promise<boolean> {
  const provided = parseSignatureHeader(header);
  if (!provided) {
    return false;
  }
  const providedBytes = hexToBytes(provided);
  if (!providedBytes) {
    return false;
  }

  let matched = false;
  for (const secret of secrets) {
    if (!secret) {
      continue;
    }
    const expected = await hmacSha256Hex(secret, body);
    const expectedBytes = hexToBytes(expected);
    if (expectedBytes && timingSafeEqual(providedBytes, expectedBytes)) {
      matched = true;
    }
  }
  return matched;
}
