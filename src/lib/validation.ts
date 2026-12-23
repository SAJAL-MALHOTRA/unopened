import { z } from "zod";
import { occasions, shapes, papers, ribbons } from "./model";

export const slugSchema = z.string().regex(/^[A-Za-z0-9_-]{10}$/);
export const keySchema = z.string().regex(/^[A-Za-z0-9_-]{21}[AQgw]$/);
export const uuidSchema = z.uuid();
const name = z.string().trim().min(1).max(30).refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value), "Remove control characters");
const message = z.string().trim().min(1).max(400).refine(
  (value) => !/[\p{Cc}]/u.test(value.replace(/\n/g, "")), "Remove control characters",
);
const timezone = z.string().max(100).refine((value) => {
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return !/^[+-]/.test(value); }
  catch { return false; }
}, "Invalid timezone");
export const wrapSchema = z.strictObject({
  shape: z.enum(shapes), paper: z.enum(papers), ribbon: z.enum(ribbons),
});
export const treeSchema = z.strictObject({
  ownerName: name, occasion: z.enum(occasions), date: z.iso.date().optional(),
  timezone, reveal_in_seconds: z.number().int().min(1).max(600).optional(),
}).refine((value) => Boolean(value.date || value.reveal_in_seconds), "Choose a reveal date");
export const giftSchema = z.strictObject({
  id: uuidSchema, key: keySchema, senderName: name, message, wrap: wrapSchema,
});
export const editSchema = z.strictObject({ senderName: name.optional(), message: message.optional(), wrap: wrapSchema.optional() })
  .refine((value) => Object.keys(value).length > 0, "Choose a change");
export const sessionSchema = z.strictObject({ slug: slugSchema, key: keySchema });
export const reportSchema = z.strictObject({ reason: message });
export const confirmationSchema = z.strictObject({ confirm: z.literal(true) });
