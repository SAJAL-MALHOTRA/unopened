import { beforeEach,describe,expect,it,vi } from "vitest";
import { newKey,keyHash,encrypt,decrypt,ownerSession,readOwnerSession,equalSecrets,ownerCookieName,rateKey } from "../src/lib/security";
import { ApiError,requireOwner } from "../src/lib/server";
import type { NextRequest } from "next/server";
import { keySchema,treeSchema,giftSchema,wrapSchema } from "../src/lib/validation";
import { defaultWrap } from "../src/lib/model";
import { randomUUID } from "node:crypto";

beforeEach(()=>{
  vi.stubEnv("ENCRYPTION_KEY",Buffer.alloc(32,42).toString("base64"));
  vi.stubEnv("SESSION_SECRET","test-only-session-secret");
  vi.stubEnv("IP_HASH_SECRET","test-only-ip-secret");
});
describe("seals and authorization",()=>{
  it("generates canonical, independent 128-bit keys and stores a hash",()=>{
    const key=newKey();
    expect(Buffer.from(key,"base64url")).toHaveLength(16);
    expect(keySchema.safeParse(key).success).toBe(true);
    expect(newKey()).not.toBe(key);
    expect(keyHash(key)).toMatch(/^[a-f0-9]{64}$/);
    expect(equalSecrets(keyHash(key),keyHash(newKey()))).toBe(false);
  });
  it("uses independent AES-GCM nonces and rejects tampering or context swaps",()=>{
    const value="Keep this sealed";
    const encrypted=encrypt(value,"gift-a:message");
    expect(encrypted).not.toContain(value);
    expect(encrypt(value,"gift-a:message")).not.toBe(encrypted);
    expect(decrypt(encrypted,"gift-a:message")).toBe(value);
    expect(()=>decrypt(encrypted,"gift-b:message")).toThrow();
  });
  it("signs a tree-specific 400-day owner session",()=>{
    const token=ownerSession("tree-a");
    expect(readOwnerSession(token)).toBe("tree-a");
    expect(readOwnerSession(token)).not.toBe("tree-b");
    expect(readOwnerSession(token+"x")).toBeNull();
  });
  it("rejects anonymous or cross-tree requests on owner-only mutations",()=>{
    const slug="TreeSlug01";
    const cookie=ownerCookieName(slug);
    const fakeReq=(cookies:Record<string,string>)=>({
      cookies:{get:(name:string)=>cookies[name]?{value:cookies[name]}:undefined},
    }) as unknown as NextRequest;

    expect(()=>requireOwner(fakeReq({}),slug,"tree-a")).toThrow(ApiError);
    expect(()=>requireOwner(fakeReq({[cookie]:ownerSession("tree-b")}),slug,"tree-a")).toThrow(ApiError);
    expect(()=>requireOwner(fakeReq({[cookie]:"tampered.token"}),slug,"tree-a")).toThrow(ApiError);
    expect(()=>requireOwner(fakeReq({[cookie]:ownerSession("tree-a")}),slug,"tree-a")).not.toThrow();
  });
  it("hashes forwarded client IPs and buckets rate keys by window",()=>{
    vi.stubEnv("VERCEL","1");
    const reqA=new Request("https://example.com",{headers:{"x-forwarded-for":"203.0.113.10, 10.0.0.1"}});
    const reqB=new Request("https://example.com",{headers:{"x-real-ip":"203.0.113.10"}});
    const reqC=new Request("https://example.com",{headers:{"x-vercel-forwarded-for":"198.51.100.7"}});

    expect(rateKey(reqA,"tree",10)).toBe(rateKey(reqB,"tree",10));
    expect(rateKey(reqA,"tree",10)).not.toBe(rateKey(reqC,"tree",10));
    expect(rateKey(reqA,"tree",10)).toMatch(/^tree:\d+:[a-f0-9]{64}$/);
    expect(rateKey(reqA,"tree",10)).not.toContain("203.0.113.10");
  });
});
describe("strict request validation",()=>{
  it("only accepts defined public wrapping IDs",()=>{
    expect(wrapSchema.safeParse(defaultWrap).success).toBe(true);
    expect(wrapSchema.safeParse({...defaultWrap,message:"secret"}).success).toBe(false);
    expect(wrapSchema.safeParse({...defaultWrap,paper:"not-a-color"}).success).toBe(false);
  });
  it("rejects excess text and invalid control characters",()=>{
    const base={id:randomUUID(),key:newKey(),senderName:"Sender",message:"Kind wishes\nFor opening day",wrap:defaultWrap};
    expect(giftSchema.safeParse(base).success).toBe(true);
    expect(giftSchema.safeParse({...base,message:"a".repeat(401)}).success).toBe(false);
    expect(giftSchema.safeParse({...base,senderName:"Name\u0001"}).success).toBe(false);
  });
  it("requires a valid IANA timezone, date and a strict body",()=>{
    const base={ownerName:"Owner",occasion:"custom",date:"2027-01-01",timezone:"Asia/Kolkata"};
    expect(treeSchema.safeParse(base).success).toBe(true);
    expect(treeSchema.safeParse({...base,timezone:"Not/AZone"}).success).toBe(false);
    expect(treeSchema.safeParse({...base,secret:"key"}).success).toBe(false);
  });
});
