import { describe, expect, it } from "vitest";
import { mergeWithoutDuplicates, parseBackup, productIdentity, productSchema, validateIdentification } from "../lib/product-data";

const product = { id: "original", company: "Pharma" as const, name: "Produto", code: "100", lot: "A", expiry: "2027-12-31", quantity: 12, status: "pending" as const };
describe("Preservação de cadastros", () => {
  it("não duplica o mesmo produto/lote ao importar novamente", () => {
    const result = mergeWithoutDuplicates([product], [{ ...product, id: "other", quantity: 99 }], productIdentity);
    expect(result.rows).toEqual([product]);
    expect(result.added).toBe(0);
  });
  it("preserva lotes diferentes do mesmo produto", () => {
    const result = mergeWithoutDuplicates([product], [{ ...product, id: "b", lot: "B" }], productIdentity);
    expect(result.rows.map(p => p.lot)).toEqual(["A", "B"]);
  });
  it("ignora duplicados dentro do próprio backup", () => {
    const result = mergeWithoutDuplicates([], [product, { ...product, id: "another" }], productIdentity);
    expect(result.rows).toHaveLength(1);
  });
  it("mantém campos antigos e novos ao ler o backup", () => {
    const p = { ...product, ean: "7891234567890", boxGtin: "17891234567897", unitsPerBox: 12, manufacture: "2026-01-01", nf: "123" };
    const backup = parseBackup(JSON.stringify({ app: "LOGI BARCODE", version: 1, exportedAt: "2026-12-30", products: [p], nfBatches: [] }));
    expect(backup.products[0]).toMatchObject(p);
  });
  it("recusa backup inválido antes de importar", () => {
    expect(() => parseBackup('{"products":[]}')).toThrow();
  });
  it("campos novos são opcionais para os cadastros anteriores", () => {
    expect(productSchema.parse(product)).toMatchObject({ ean: "", boxGtin: "", unitsPerBox: null, manufacture: "" });
  });
  it("exige quantidade positiva e inteira de unidades por caixa quando preenchida", () => {
    expect(validateIdentification("", "", "12")).toBe("");
    expect(validateIdentification("", "", "0")).not.toBe("");
    expect(validateIdentification("", "", "1.5")).not.toBe("");
  });
});