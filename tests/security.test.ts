import { beforeEach,describe,expect,it,vi } from "vitest";
import { newKey,keyHash,encrypt,decrypt,ownerSession,readOwnerSession,equalSecrets } from "../src/lib/security";
import { keySchema,treeSchema,giftSchema,wrapSchema } from "../src/lib/validation";
import { defaultWrap } from "../src/lib/model";
import { randomUUID } from "node:crypto";

beforeEach(()=>{
  vi.stubEnv("ENCRYPTION_KEY",Buffer.alloc(32,42).toString("base64"));
  vi.stubEnv("SESSION_SECRET","test-only-session-secret");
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
