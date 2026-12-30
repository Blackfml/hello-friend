import { z } from "zod";

export const productSchema = z.object({
  id: z.string().min(1),
  company: z.enum(["Pharma", "Aspen", "Viatris"]),
  name: z.string().trim().min(1),
  code: z.string().trim().min(1),
  lot: z.string().trim().min(1),
  expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quantity: z.number().int().nonnegative(),
  createdAt: z.string().optional(),
  status: z.enum(["pending", "completed"]).default("pending"),
  ean: z.string().default(""),
  boxGtin: z.string().default(""),
  unitsPerBox: z.number().int().positive().nullable().default(null),
  manufacture: z.string().default(""),
}).passthrough();

export type ProductData = z.infer<typeof productSchema>;

export function validateIdentification(ean: string, boxGtin: string, unitsPerBox: string) {
  if (ean && !/^(\d{8}|\d{13})$/.test(ean)) return "O EAN deve ter 8 ou 13 dígitos.";
  if (boxGtin && !/^\d{14}$/.test(boxGtin)) return "O GTIN da caixa (DUN-14) deve ter 14 dígitos.";
  if (unitsPerBox && (!Number.isSafeInteger(Number(unitsPerBox)) || Number(unitsPerBox) < 1)) {
    return "Unidades por caixa deve ser um número inteiro maior que zero.";
  }
  return "";
}

export function productIdentity(p: { company: string; code: string; lot: string }) {
  return JSON.stringify([p.company, p.code.trim().toLowerCase(), p.lot.trim().toLowerCase()]);
}

// Existing rows always win: importing a backup must never overwrite warehouse work.
export function mergeWithoutDuplicates<T extends { id: string }>(existing: T[], incoming: T[], identity: (row: T) => string) {
  const ids = new Set(existing.map(row => row.id));
  const keys = new Set(existing.map(identity));
  const merged = [...existing];
  let added = 0;
  for (const row of incoming) {
    const key = identity(row);
    if (ids.has(row.id) || keys.has(key)) continue;
    merged.push(row);
    ids.add(row.id);
    keys.add(key);
    added++;
  }
  return { rows: merged, added, skipped: incoming.length - added };
}

const nfLineSchema = z.object({
  id: z.string().min(1), company: z.enum(["Pharma", "Aspen", "Viatris"]),
  name: z.string().min(1), code: z.string().min(1), lot: z.string().min(1),
  expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), quantity: z.number().int().positive(),
}).passthrough();
export const nfBatchSchema = z.object({
  id: z.string().min(1), nf: z.string().trim().min(1), createdAt: z.string(),
  lines: z.array(nfLineSchema).min(1),
}).passthrough();
export const backupSchema = z.object({
  app: z.literal("LOGI BARCODE"), version: z.literal(1), exportedAt: z.string(),
  products: z.array(productSchema), nfBatches: z.array(nfBatchSchema),
  nfeImports: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  orders: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  receivingSessions: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  receivingEvents: z.array(z.record(z.string(), z.unknown())).optional().default([]),
  receivingOutbox: z.array(z.record(z.string(), z.unknown())).optional().default([]),
});

export function parseBackup(text: string) {
  const backup = backupSchema.parse(JSON.parse(text));
  for (const p of backup.products) {
    const message = validateIdentification(p.ean, p.boxGtin, p.unitsPerBox === null ? "" : String(p.unitsPerBox));
    if (message) throw new Error(message);
    if (p.manufacture && (!/^\d{4}-\d{2}-\d{2}$/.test(p.manufacture) || p.manufacture > p.expiry)) {
      throw new Error("A fabricação deve ser uma data anterior ou igual à validade.");
    }
  }
  return backup;
}