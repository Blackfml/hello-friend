import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "../integrations/supabase/client";
import { Cloud, LogIn, LogOut, RefreshCw, Users } from "lucide-react";

type SessionUser = { id: string; email?: string };
type CloudRecord = { id: string; company_id: string; record_type: "product" | "nf_batch"; record_id: string; identity_key: string; payload: Record<string, unknown>; updated_at: string };
type MemberInfo = { company_id: string; role: string; companies: { name: string; invite_code: string } | null };
const PRODUCT_KEY = "logi-barcode-products";
const NF_KEY = "logi-barcode-nf-batches";
const client = supabase as any;

function readArray(key: string): Record<string, any>[] {
  try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function identity(type: "product" | "nf_batch", row: Record<string, any>) {
  if (type === "product") return JSON.stringify([String(row["company"] || "").trim().toLowerCase(), String(row["code"] || "").trim().toLowerCase(), String(row["lot"] || "").trim().toLowerCase()]);
  const lines = Array.isArray(row["lines"]) ? row["lines"].map((line: Record<string, any>) => [line["company"], line["code"], line["lot"], line["expiry"], line["quantity"]]).sort((a: any[], b: any[]) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : [];
  return JSON.stringify([String(row["nf"] || "").trim().toLowerCase(), lines]);
}
function localRecords() {
  return [
    ...readArray(PRODUCT_KEY).map(payload => ({ record_type: "product" as const, record_id: String(payload["id"]), identity_key: identity("product", payload), payload })),
    ...readArray(NF_KEY).map(payload => ({ record_type: "nf_batch" as const, record_id: String(payload["id"]), identity_key: identity("nf_batch", payload), payload })),
  ].filter(row => row.record_id && row.record_id !== "undefined");
}
function mergeRecords(remote: CloudRecord[], local: ReturnType<typeof localRecords>) {
  const map = new Map<string, Record<string, any>>();
  for (const row of remote) map.set(row.record_type + ":" + row.identity_key, row.payload);
  for (const row of local) if (!map.has(row.record_type + ":" + row.identity_key)) map.set(row.record_type + ":" + row.identity_key, row.payload);
  return {
    products: [...map.entries()].filter(([key]) => key.startsWith("product:")).map(([, value]) => value),
    batches: [...map.entries()].filter(([key]) => key.startsWith("nf_batch:")).map(([, value]) => value),
  };
}

export default function CloudWorkspace({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [member, setMember] = useState<MemberInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [message, setMessage] = useState("");
  const [syncMessage, setSyncMessage] = useState("Preparando sincronização…");
  const [lastSync, setLastSync] = useState("");

  const loadMember = useCallback(async (userId: string) => {
    try {
      const { data, error } = await client.from("company_members").select("company_id,role,companies(name,invite_code)").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      setMember(data || null);
      if (data) localStorage.setItem("logi-cloud-member", JSON.stringify({ userId, member: data }));
      return data || null;
    } catch (error) {
      const cached = JSON.parse(localStorage.getItem("logi-cloud-member") || "null");
      if (cached?.userId === userId && cached.member) { setMember(cached.member); return cached.member; }
      throw error;
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!user || !member) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) { setSyncMessage("Offline · dados guardados neste aparelho."); return; }
    setBusy(true);
    setSyncMessage("Sincronizando cadastros…");
    try {
      // Keep every tenant's local records in a separate namespace. The first login
      // adopts the existing legacy data; switching companies snapshots the old tenant
      // before loading the new tenant's local data.
      const tenantMarker = "logi-barcode-active-company";
      const previousCompany = localStorage.getItem(tenantMarker);
      const scopedKeys = [PRODUCT_KEY, NF_KEY, "logi-nfe-imports", "logi-receipt-sessions", "logi-receipt-events", "logi-orders", "logi-receipt-outbox"];
      if (previousCompany && previousCompany !== member.company_id) {
        for (const key of scopedKeys) {
          const current = localStorage.getItem(key);
          if (current !== null) localStorage.setItem(key + ":company:" + previousCompany, current);
          const next = localStorage.getItem(key + ":company:" + member.company_id);
          if (next === null) localStorage.removeItem(key); else localStorage.setItem(key, next);
        }
      }
      localStorage.setItem(tenantMarker, member.company_id);
      const { data: remoteRows, error: readError } = await client.from("warehouse_records").select("id,company_id,record_type,record_id,identity_key,payload,updated_at").eq("company_id", member.company_id);
      if (readError) throw readError;
      const remote = (remoteRows || []) as CloudRecord[];
      const local = localRecords();
      const merged = mergeRecords(remote, local);
      localStorage.setItem(PRODUCT_KEY, JSON.stringify(merged.products));
      localStorage.setItem(NF_KEY, JSON.stringify(merged.batches));
      window.dispatchEvent(new Event("logi-cloud-data-updated"));

      const remoteKeys = new Set(remote.map(row => row.record_type + ":" + row.identity_key));
      const additions = local.filter(row => !remoteKeys.has(row.record_type + ":" + row.identity_key)).map(row => ({ company_id: member.company_id, ...row }));
      if (additions.length) {
        const { error: insertError } = await client.from("warehouse_records").upsert(additions, { onConflict: "company_id,record_type,identity_key", ignoreDuplicates: true });
        if (insertError) throw insertError;
      }

      // Existing local edits are propagated by stable record ID; identity conflicts are never duplicated.
      const remoteByIdentity = new Map(remote.map(row => [row.record_type + ":" + row.identity_key, row]));
      const updates = local.filter(row => {
        const existing = remoteByIdentity.get(row.record_type + ":" + row.identity_key);
        return existing && existing.record_id === row.record_id && JSON.stringify(existing.payload) !== JSON.stringify(row.payload);
      }).map(row => ({ company_id: member.company_id, ...row }));
      if (updates.length) {
        const { error: updateError } = await client.from("warehouse_records").upsert(updates, { onConflict: "company_id,record_type,identity_key" });
        if (updateError) throw updateError;
      }
      setLastSync(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setSyncMessage("Dados sincronizados com a nuvem.");
    } catch (error) {
      console.error("[LOGI BARCODE] Falha na sincronização:", error);
      setSyncMessage("Não foi possível sincronizar. Os dados locais continuam preservados.");
    } finally { setBusy(false); }
  }, [user, member]);

  useEffect(() => {
    let alive = true;
    client.auth.getSession().then(({ data }: any) => {
      if (alive) setUser(data.session?.user || null);
    }).catch((error: unknown) => {
      console.error(error);
      if (alive) setMessage("Não foi possível conectar ao serviço de login. Verifique a configuração do Lovable Cloud.");
    }).finally(() => { if (alive) setLoading(false); });
    const { data } = client.auth.onAuthStateChange((_event: string, session: any) => setUser(session?.user || null));
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!user) { setMember(null); return; }
    let alive = true;
    setLoading(true);
    loadMember(user.id).then((data: any) => { if (data) localStorage.setItem("logi-company-context", JSON.stringify({ companyId: data.company_id, userId: user.id, email: user.email || "Operador" })); }).catch((error: unknown) => {
      console.error(error);
      if (alive) setMessage("Sua conta ainda não está vinculada a uma empresa. Saia e entre novamente ou fale com o administrador.");
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [user, loadMember]);

  useEffect(() => {
    if (!user || !member) return;
    void syncNow();
    const timer = window.setInterval(() => { void syncNow(); }, 5000);
    return () => window.clearInterval(timer);
  }, [user, member, syncNow]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      if (mode === "signup") {
        if (!inviteCode.trim() && !companyName.trim()) throw new Error("Informe o nome da empresa ou um código de convite.");
        const { data, error } = await client.auth.signUp({ email: email.trim(), password, options: { data: { company_name: companyName.trim(), invite_code: inviteCode.trim().toUpperCase() } } });
        if (error) throw error;
        if (!data.session) setMessage("Conta criada. Confirme seu e-mail e depois entre no LOGI BARCODE. A empresa ou o vínculo será criado automaticamente.");
        else setMessage("Conta criada. Preparando o acesso à empresa…");
      } else {
        const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível concluir o acesso."); }
    finally { setBusy(false); }
  };
  const logout = async () => { setBusy(true); await client.auth.signOut(); setUser(null); setMember(null); setBusy(false); };
  const title = useMemo(() => member?.companies?.name || "Empresa", [member]);

  if (loading) return <div style={styles.center}><div style={styles.loginCard}><Cloud size={30}/><h2>LOGI BARCODE</h2><p>Preparando seu acesso seguro…</p></div></div>;
  if (!user || !member) return <div style={styles.center}><form onSubmit={submit} style={styles.loginCard}>
    <div style={styles.logo}><Cloud size={25}/></div><div style={styles.kicker}>GESTÃO LOGÍSTICA EM NUVEM</div><h1>{mode === "login" ? "Entrar no LOGI BARCODE" : "Criar acesso"}</h1><p style={styles.muted}>Seus cadastros ficam separados por empresa e sincronizados entre os usuários autorizados.</p>
    <label style={styles.label}>E-mail<input style={styles.input} type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="seu@email.com"/></label>
    <label style={styles.label}>Senha<input style={styles.input} type="password" minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Mínimo de 6 caracteres"/></label>
    {mode === "signup" && <><label style={styles.label}>Nome da empresa (para criar uma empresa nova)<input style={styles.input} value={companyName} onChange={e=>setCompanyName(e.target.value)} placeholder="Ex.: Minha empresa"/></label><div style={styles.or}>OU entre em uma empresa existente</div><label style={styles.label}>Código de convite<input style={styles.input} value={inviteCode} onChange={e=>setInviteCode(e.target.value.toUpperCase())} placeholder="Código fornecido pelo administrador"/></label></>}
    {message && <p role="alert" style={styles.message}>{message}</p>}
    <button style={styles.primary} disabled={busy}>{busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"}</button>
    <button type="button" style={styles.switch} onClick={()=>{setMode(mode === "login" ? "signup" : "login");setMessage("");}}>{mode === "login" ? "Primeiro acesso? Criar conta" : "Já tenho conta · Entrar"}</button>
  </form></div>;

  return <div>
    <div style={styles.cloudBar}><div style={styles.cloudInfo}><span style={styles.onlineDot}/><strong>{title}</strong><small><Users size={13}/> {member.role === "owner" ? "Administrador" : "Usuário"} · {syncMessage}</small>{lastSync && <small>Última sincronização: {lastSync}</small>}{member.companies?.invite_code && <small>Código para adicionar usuário: <b>{member.companies.invite_code}</b></small>}</div><div style={styles.cloudActions}><button style={styles.syncButton} onClick={()=>void syncNow()} disabled={busy}><RefreshCw size={16}/> Sincronizar</button><button style={styles.logoutButton} onClick={()=>void logout()} disabled={busy}><LogOut size={16}/> Sair</button></div></div>
    {children}
  </div>;
}
const styles = {
  center: { minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16, boxSizing: "border-box", background: "#f1f5fa", color: "#13233a", fontFamily: "system-ui, sans-serif" },
  loginCard: { width: "min(100%, 440px)", boxSizing: "border-box", background: "#fff", border: "1px solid #dce5ef", borderRadius: 18, padding: "clamp(20px, 5vw, 30px)", boxShadow: "0 14px 40px #10233b12", display: "grid", gap: 12 },
  logo: { width: 48, height: 48, display: "grid", placeItems: "center", background: "#eaf2ff", color: "#1769df", borderRadius: 14 },
  kicker: { color: "#1769df", fontSize: 10, fontWeight: 900, letterSpacing: 1.2 },
  muted: { margin: "0 0 8px", color: "#69788d", fontSize: 13, lineHeight: 1.5 },
  label: { display: "grid", gap: 6, fontSize: 12, fontWeight: 800, color: "#30435d" },
  input: { width: "100%", height: 48, border: "1px solid #cdd8e5", borderRadius: 10, padding: "0 12px", boxSizing: "border-box", fontSize: 15, background: "#fff", color: "#13233a" },
  or: { textAlign: "center", fontSize: 11, color: "#78879a", fontWeight: 800 },
  primary: { height: 52, border: 0, borderRadius: 11, background: "#1769df", color: "#fff", fontSize: 15, fontWeight: 900, cursor: "pointer", marginTop: 4 },
  switch: { minHeight: 44, border: 0, background: "transparent", color: "#1769df", fontWeight: 800, cursor: "pointer" },
  message: { padding: 12, borderRadius: 9, background: "#fff4e5", color: "#8a4b00", fontSize: 12, lineHeight: 1.5, margin: 0 },
  cloudBar: { minHeight: 62, padding: "9px 16px", background: "#fff", borderBottom: "1px solid #dce5ef", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", boxSizing: "border-box", fontFamily: "system-ui, sans-serif", color: "#13233a" },
  cloudInfo: { display: "grid", gap: 3, minWidth: 0, fontSize: 12 },
  onlineDot: { display: "inline-block", width: 8, height: 8, background: "#16a36a", borderRadius: "50%", marginRight: 7 },
  cloudActions: { display: "flex", gap: 8 },
  syncButton: { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 42, padding: "0 12px", border: "1px solid #cbd8e8", borderRadius: 9, background: "#fff", color: "#1769df", fontWeight: 800, cursor: "pointer" },
  logoutButton: { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 42, padding: "0 12px", border: "1px solid #e4d5d5", borderRadius: 9, background: "#fff", color: "#a33c48", fontWeight: 800, cursor: "pointer" },
} satisfies Record<string, React.CSSProperties>;
