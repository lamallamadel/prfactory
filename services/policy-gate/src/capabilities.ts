import jwt from "jsonwebtoken";
import crypto from "crypto";

export type CapabilityClaims = {
  iss: string;
  sub: string; // agent session id
  aud: "prf-tools";
  exp: number;
  iat: number;
  jti: string;
  scopes: {
    repo: string;
    branchPrefix: string;
    tools: string[];
  };
};

export function mintCapabilityToken(params: {
  secret: string;
  sessionId: string;
  ttlMinutes: number;
  repo: string;
  branchPrefix: string;
  tools: string[];
}) {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + params.ttlMinutes * 60;
  const jti = crypto.randomUUID();
  const claims: CapabilityClaims = {
    iss: "prf-policy-gate",
    sub: params.sessionId,
    aud: "prf-tools",
    iat,
    exp,
    jti,
    scopes: { repo: params.repo, branchPrefix: params.branchPrefix, tools: params.tools }
  };
  const token = jwt.sign(claims, params.secret, { algorithm: "HS256" });
  return { token, claims };
}

export function verifyCapabilityToken(secret: string, token: string): CapabilityClaims {
  const decoded = jwt.verify(token, secret, { audience: "prf-tools" }) as any;
  return decoded as CapabilityClaims;
}
