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
      onImported();
      setMessage(`Importados ${products.added} produto(s) e ${batches.added} NF(s). Repetidos ignorados: ${products.skipped + batches.skipped}. Cadastros anteriores preservados.`);
    } catch {
      setMessage("Backup inválido, incompatível ou sem espaço no aparelho. Use um backup JSON exportado pelo LOGI BARCODE (até 10 MB). Nenhum cadastro foi substituído.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return <div className="backup-controls">
    <div><strong>Backup de produtos e notas fiscais</strong><p>Exporta os dados deste aparelho. Ao importar, mantém os cadastros existentes e ignora repetidos.</p></div>
    <div className="backup-buttons">
      <button className="secondary-btn" onClick={exportBackup} disabled={busy}><Download size={18} /> Exportar backup</button>
      <button className="primary-btn" onClick={() => input.current?.click()} disabled={busy}><Upload size={18} /> {busy ? "Importando…" : "Importar backup"}</button>
    </div>
    <input ref={input} type="file" accept=".json,application/json" aria-label="Arquivo de backup" hidden onChange={e => { const file = e.target.files?.[0]; if (file) void importBackup(file); }} />
    {message && <p role="status">{message}</p>}
  </div>;
}