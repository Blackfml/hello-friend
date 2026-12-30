import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { backupSchema, mergeWithoutDuplicates, nfBatchSchema, parseBackup, productIdentity, productSchema } from "../lib/product-data";

export default function BackupControls({ onImported }: { onImported: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const exportBackup = () => {
    try {
      const backup = backupSchema.parse({
        app: "LOGI BARCODE", version: 1, exportedAt: new Date().toISOString(),
        products: JSON.parse(localStorage.getItem("logi-barcode-products") || "[]"),
        nfBatches: JSON.parse(localStorage.getItem("logi-barcode-nf-batches") || "[]"),
        nfeImports: JSON.parse(localStorage.getItem("logi-nfe-imports") || "[]"),
        orders: JSON.parse(localStorage.getItem("logi-orders") || "[]"),
        receivingSessions: JSON.parse(localStorage.getItem("logi-receipt-sessions") || "[]"),
        receivingEvents: JSON.parse(localStorage.getItem("logi-receipt-events") || "[]"),
        receivingOutbox: JSON.parse(localStorage.getItem("logi-receipt-outbox") || "[]"),
      });
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `logi-barcode-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setMessage("Backup exportado com produtos e NFs deste aparelho. Guarde o arquivo em um lugar seguro.");
    } catch {
      setMessage("Não foi possível exportar: há um cadastro incompatível. Nenhum dado foi alterado.");
    }
  };
  const importBackup = async (file: File) => {
    setBusy(true);
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("large");
      const backup = parseBackup(await file.text());
      const oldProducts = localStorage.getItem("logi-barcode-products");
      const oldNfs = localStorage.getItem("logi-barcode-nf-batches");
      const products = mergeWithoutDuplicates(productSchema.array().parse(JSON.parse(oldProducts || "[]")), backup.products, productIdentity);
      const batches = mergeWithoutDuplicates(nfBatchSchema.array().parse(JSON.parse(oldNfs || "[]")), backup.nfBatches, b => JSON.stringify([b.nf, b.lines.map(l => [l.company, l.code, l.lot, l.expiry, l.quantity]).sort()]));
      if (!confirm(`Importar ${products.added} produto(s) e ${batches.added} NF(s)? ${products.skipped + batches.skipped} registro(s) repetido(s) serão ignorados. Nada será apagado ou substituído.`)) return;
      try {
        localStorage.setItem("logi-barcode-products", JSON.stringify(products.rows));
        localStorage.setItem("logi-barcode-nf-batches", JSON.stringify(batches.rows));
      } catch (error) {
        if (oldProducts === null) localStorage.removeItem("logi-barcode-products");
        else localStorage.setItem("logi-barcode-products", oldProducts);
        if (oldNfs === null) localStorage.removeItem("logi-barcode-nf-batches");
        else localStorage.setItem("logi-barcode-nf-batches", oldNfs);
        throw error;
      }
      const mergeById = (key: string, incoming: Record<string, unknown>[]) => {
        const existing = JSON.parse(localStorage.getItem(key) || "[]") as Record<string, unknown>[];
        const ids = new Set(existing.map(row => String(row["id"] || "")));
        const additions = incoming.filter(row => row["id"] && !ids.has(String(row["id"])));
        localStorage.setItem(key, JSON.stringify([...existing, ...additions]));
        return { added: additions.length, skipped: incoming.length - additions.length };
      };
      const extras = [mergeById("logi-nfe-imports", backup.nfeImports), mergeById("logi-orders", backup.orders), mergeById("logi-receipt-sessions", backup.receivingSessions), mergeById("logi-receipt-events", backup.receivingEvents), mergeById("logi-receipt-outbox", backup.receivingOutbox)];
      onImported();
      window.dispatchEvent(new Event("logi-cloud-data-updated"));
      const extraAdded = extras.reduce((n, x) => n + x.added, 0);
      setMessage("Importados " + products.added + " produto(s), " + batches.added + " NF(s) e " + extraAdded + " registro(s) operacionais. Repetidos ignorados: " + (products.skipped + batches.skipped + extras.reduce((n, x) => n + x.skipped, 0)) + ". Cadastros anteriores preservados.");
    } catch {
      setMessage("Backup inválido, incompatível ou sem espaço no aparelho. Use um backup JSON exportado pelo LOGI BARCODE (até 10 MB). Nenhum cadastro foi substituído.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return <div className="backup-controls">
    <div><strong>Backup completo do LOGI BARCODE</strong><p>Exporta produtos, NFs, pedidos, conferências e leituras. A importação preserva os dados existentes e ignora registros repetidos.</p></div>
    <div className="backup-buttons">
      <button className="secondary-btn" onClick={exportBackup} disabled={busy}><Download size={18} /> Exportar backup</button>
      <button className="primary-btn" onClick={() => input.current?.click()} disabled={busy}><Upload size={18} /> {busy ? "Importando…" : "Importar backup"}</button>
    </div>
    <input ref={input} type="file" accept=".json,application/json" aria-label="Arquivo de backup" hidden onChange={e => { const file = e.target.files?.[0]; if (file) void importBackup(file); }} />
    {message && <p role="status">{message}</p>}
  </div>;
}