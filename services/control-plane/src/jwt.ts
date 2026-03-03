import jwt from "jsonwebtoken";

export type SessionClaims = {
  sub: string;       // userId
  tenantId: string;
  role: "admin" | "member";
  email: string;
};

const SECRET = process.env.PRF_JWT_SECRET ?? "dev-jwt-secret-change-me";
const TTL_MIN = Number(process.env.PRF_SESSION_TTL_MINUTES ?? 720); // 12h

export function signSession(claims: SessionClaims) {
  return jwt.sign(claims, SECRET, { algorithm: "HS256", expiresIn: TTL_MIN * 60 });
}

export function verifySession(token: string): SessionClaims {
  return jwt.verify(token, SECRET) as any;
}
