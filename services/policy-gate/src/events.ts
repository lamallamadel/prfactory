import crypto from "crypto";

export function signBody(secret: string, body: string) {
  return crypto.createHmac("sha256", secret).update(body).digest("hex");
}

export function verifySig(secret: string, body: string, sig: string) {
  const expected = signBody(secret, body);
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
