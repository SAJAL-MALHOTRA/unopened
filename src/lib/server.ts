import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { equalSecrets, keyHash, ownerCookieName, readOwnerSession } from "./security";
import { keySchema, slugSchema, uuidSchema } from "./validation";

let client: SupabaseClient | undefined;
export function database() {
  if (!client) {
    const url = process.env.SUPABASE_URL; const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Database credentials are missing");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) } });
  }
  return client;
}
export class ApiError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}
const statuses: Record<string, number> = { invalid_date:400, invalid_request:400, invalid_key:403, forbidden:403, locked:403, not_found:404, conflict:409, full:409, rate_limited:429 };
export function fail(code: string): never { throw new ApiError(code, statuses[code] || 500); }
export function json(data: unknown, status=200) { return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } }); }
export async function body<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") fail("invalid_request");
  if (Number(request.headers.get("content-length")) > 8192) fail("invalid_request");
  let raw;
  try {
    const text = await request.text();
    if (text.length > 8192) fail("invalid_request");
    raw = JSON.parse(text);
  } catch { fail("invalid_request"); }
  const result = schema.safeParse(raw);
  if (!result.success) fail("invalid_request");
  return result.data;
}
export async function rpc(name: string, params: Record<string, unknown> = {}) {
  const { data, error } = await database().rpc(name, params);
  if (error) throw new Error("Database operation failed");
  if (data?.error) fail(data.error);
  return data;
}
export function validSlug(value: string) { if (!slugSchema.safeParse(value).success) fail("not_found"); return value; }
export function validId(value: string) { if (!uuidSchema.safeParse(value).success) fail("not_found"); return value; }
export async function treeIdentity(slug: string) {
  const { data, error } = await database().from("tree").select("id,slug,owner_key_hash").eq("slug",slug).maybeSingle();
  if (error) throw new Error("Database lookup failed");
  if (!data) fail("not_found");
  return data as {id:string;slug:string;owner_key_hash:string};
}
export async function giftIdentity(id: string) {
  const { data, error } = await database().from("gift").select("id,tree_id,edit_key_hash,tree!inner(slug)").eq("id",id).maybeSingle();
  if (error) throw new Error("Database lookup failed");
  if (!data) fail("not_found");
  const tree = data.tree as unknown as {slug:string};
  return { id: data.id as string, treeId: data.tree_id as string, hash: data.edit_key_hash as string, slug: tree.slug };
}
export function owns(request: NextRequest, slug: string, id: string) {
  return readOwnerSession(request.cookies.get(ownerCookieName(slug))?.value) === id;
}
export function requireOwner(request: NextRequest, slug: string, id: string) {
  if (!owns(request,slug,id)) fail("forbidden");
}
export async function requireSender(request: NextRequest, id: string) {
  const key = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1] || "";
  if (!keySchema.safeParse(key).success) fail("forbidden");
  const identity = await giftIdentity(id);
  const hash = keyHash(key);
  if (!equalSecrets(hash,identity.hash)) fail("forbidden");
  return hash;
}

