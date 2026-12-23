import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

function secret(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}`);
  return value;
}
function encryptionKey() {
  const key = Buffer.from(secret("ENCRYPTION_KEY"), "base64");
  if (key.length !== 32) throw new Error("Invalid encryption key");
  return key;
}
export function newKey() { return randomBytes(16).toString("base64url"); }
export function newSlug() { return randomBytes(8).toString("base64url").slice(0, 10); }
export function keyHash(key: string) { return createHash("sha256").update(key).digest("hex"); }
export function equalSecrets(left: string, right: string) {
  const a = Buffer.from(left); const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function encrypt(value: string, context: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), nonce);
  cipher.setAAD(Buffer.from(context));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [nonce, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}
export function decrypt(value: string, context: string) {
  const [nonce, tag, ciphertext] = value.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), nonce);
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
const sign = (payload: string) => createHmac("sha256", secret("SESSION_SECRET")).update(payload).digest("base64url");
export const ownerMaxAge = 400 * 24 * 60 * 60;
export function ownerCookieName(slug: string) { return `own_${slug}`; }
export function ownerSession(treeId: string) {
  const payload = Buffer.from(JSON.stringify({ tree_id: treeId, exp: Math.floor(Date.now()/1000) + ownerMaxAge })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
export function readOwnerSession(token: string | undefined) {
  if (!token || token.length > 512) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined || !equalSecrets(sign(payload), signature)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof claims.tree_id !== "string" || typeof claims.exp !== "number" || claims.exp <= Date.now()/1000) return null;
    return claims.tree_id as string;
  } catch { return null; }
}
function clientIp(request: Request) {
  if (!process.env.VERCEL) return "local";
  const raw =
    request.headers.get("x-vercel-forwarded-for") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for") ||
    "";
  return raw.split(",")[0]?.trim() || "unknown";
}
export function rateKey(request: Request, scope: string, windowMinutes?: number) {
  const ip = clientIp(request);
  const bucket = windowMinutes ? `:${Math.floor(Date.now() / (windowMinutes * 60_000))}` : "";
  return `${scope}${bucket}:${createHmac("sha256", secret("IP_HASH_SECRET")).update(ip).digest("hex")}`;
}
