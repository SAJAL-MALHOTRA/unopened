import { NextRequest } from "next/server";
import { ApiError, body, database, fail, giftIdentity, json, owns, requireOwner, requireSender, rpc, treeIdentity, validId, validSlug } from "@/lib/server";
import { confirmationSchema, editSchema, giftSchema, reportSchema, sessionSchema, treeSchema } from "@/lib/validation";
import { decrypt, encrypt, equalSecrets, keyHash, newKey, newSlug, ownerCookieName, ownerMaxAge, ownerSession, rateKey } from "@/lib/security";

export const runtime = "nodejs";
type Context = { params: Promise<{path:string[]}> };
type CipherMessage = { id:string; senderNameEnc:string; messageEnc:string; [key:string]:unknown };
function clearMessage(value: CipherMessage) {
  const { senderNameEnc, messageEnc, ...rest } = value;
  return { ...rest, senderName: decrypt(senderNameEnc,`${value.id}:name`), message: decrypt(messageEnc,`${value.id}:message`) };
}
async function handle(request: NextRequest, context: Context) {
  const [resource, segment, action, extra] = (await context.params).path;
  const method = request.method;
  if (extra) fail("not_found");
  if (method !== "GET" && method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (origin && origin !== request.nextUrl.origin) fail("forbidden");
    if (request.headers.get("sec-fetch-site") === "cross-site") fail("forbidden");
  }
  if (resource === "trees" && !segment && method === "POST") {
    const input = await body(request,treeSchema);
    if (input.reveal_in_seconds && (process.env.NODE_ENV === "production" || process.env.ALLOW_SHORT_REVEAL !== "1")) fail("invalid_date");
    const key = newKey();
    const created = await rpc("create_tree", {
      p_slug:newSlug(),p_owner_name:input.ownerName,p_occasion:input.occasion,p_date:input.date||null,
      p_timezone:input.timezone,p_owner_key_hash:keyHash(key),p_short:input.reveal_in_seconds||null,p_rate_key:rateKey(request,"tree",10),
    });
    return json({...created,key},201);
  }
  if (resource === "session" && !segment && method === "POST") {
    const input = await body(request,sessionSchema);
    if (!await rpc("take_rate",{p_key:rateKey(request,"session"),p_minutes:1,p_limit:20})) fail("rate_limited");
    const tree = await treeIdentity(input.slug);
    if (!equalSecrets(keyHash(input.key),tree.owner_key_hash)) fail("forbidden");
    if (!await rpc("public_tree",{p_slug:input.slug})) fail("not_found");
    const result = json({ok:true});
    result.cookies.set(ownerCookieName(input.slug),ownerSession(tree.id),{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:ownerMaxAge});
    return result;
  }
  if (resource === "cron" && segment === "purge" && !action && method === "GET") {
    const secret = process.env.CRON_SECRET;
    if (!secret || !equalSecrets(request.headers.get("authorization")||"",`Bearer ${secret}`)) fail("forbidden");
    return json(await rpc("purge_expired"));
  }
  if (resource === "trees" && segment) {
    const slug = validSlug(segment);
    if (!action && method === "GET") {
      const tree = await rpc("public_tree",{p_slug:slug});
      if (!tree) fail("not_found");
      if (!request.cookies.has(ownerCookieName(slug))) return json({...tree,isOwner:false});
      const identity = await treeIdentity(slug);
      return json({...tree,isOwner:owns(request,slug,identity.id)});
    }
    if (action === "gifts" && method === "POST") {
      const input = await body(request,giftSchema);
      const data = await rpc("create_gift",{
        p_slug:slug,p_id:input.id,p_edit_key_hash:keyHash(input.key),p_sender_name_enc:encrypt(input.senderName,`${input.id}:name`),
        p_message_enc:encrypt(input.message,`${input.id}:message`),p_wrap:input.wrap,p_rate_key:rateKey(request,`gift:${slug}`,15),
      });
      return json(data,data.retry?200:201);
    }
    if (action === "messages" && method === "GET") {
      const identity = await treeIdentity(slug);
      requireOwner(request,slug,identity.id);
      const data = await rpc("owner_messages",{p_slug:slug,p_tree_id:identity.id});
      return json({gifts:(data.gifts as CipherMessage[]).map(clearMessage)});
    }
    if (!action && method === "DELETE") {
      await body(request,confirmationSchema);
      const identity = await treeIdentity(slug);
      requireOwner(request,slug,identity.id);
      const {error} = await database().from("tree").delete().eq("id",identity.id);
      if (error) throw new Error("Deletion failed");
      const response = json({ok:true});
      response.cookies.delete(ownerCookieName(slug));
      return response;
    }
  }
  if (resource === "gifts" && segment) {
    const id = validId(segment);
    if (!action && ["GET","PATCH","DELETE"].includes(method)) {
      const hash = await requireSender(request,id);
      if (method === "GET") return json(clearMessage(await rpc("sender_gift",{p_id:id,p_hash:hash})));
      const input = method === "PATCH" ? await body(request,editSchema) : {};
      return json(await rpc("mutate_gift",{
        p_id:id,p_hash:hash,p_delete:method==="DELETE",
        p_name:input.senderName?encrypt(input.senderName,`${id}:name`):null,
        p_message:input.message?encrypt(input.message,`${id}:message`):null,p_wrap:input.wrap||null,
      }));
    }
    if (method === "POST" && (action === "hide" || action === "report")) {
      const identity = await giftIdentity(id);
      requireOwner(request,identity.slug,identity.treeId);
      const reason = action === "report" ? (await body(request,reportSchema)).reason : null;
      return json(await rpc("hide_gift",{p_id:id,p_tree_id:identity.treeId,p_reason:reason}));
    }
  }
  fail("not_found");
}
async function route(request: NextRequest, context: Context) {
  try { return await handle(request,context); }
  catch (error) {
    if (error instanceof ApiError) return json({error:error.code},error.status);
    return json({error:"server_error"},500);
  }
}
export {route as GET,route as POST,route as PATCH,route as DELETE};

