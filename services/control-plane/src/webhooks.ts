import crypto from "crypto";

export function verifyGitHubSignature(secret: string, rawBody: string, signatureHeader: string | undefined) {
  if (!signatureHeader) return false;
  const sig = signatureHeader.startsWith("sha256=") ? signatureHeader.slice("sha256=".length) : signatureHeader;
  const mac = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(mac));
  } catch {
    return false;
  }
}

export function verifyGitLabToken(expected: string, headerToken: string | undefined) {
  if (!headerToken) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(headerToken));
}
