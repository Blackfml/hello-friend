import { useEffect, useMemo, useState } from "react";
import JsBarcode from "jsbarcode";
import "./NfXmlPrint.css";
import { FileUp, Printer, Search, CheckSquare, Square, X, Link2, Plus } from "lucide-react";

type Product = { id:string; company:"Pharma"|"Aspen"|"Viatris"; name:string; code:string; ean?:string; boxGtin?:string; lot:string; expiry:string; quantity:number; createdAt:string; status:"pending"|"completed" };
type NewProduct = Omit<Product,"id"|"createdAt"|"status">;
type XmlLot = { lot:string; quantity:number; expiry:string };
type PrintRow = { id:string; cProd:string; cEAN:string; cEANTrib:string; description:string; uCom:string; qCom:number; uTrib:string; qTrib:number; lot:string; lotQuantity:number; expiry:string; productId:string; copies:number; error:string };
type Props = { products:Product[]; onCreateProduct:(draft:NewProduct)=>Product };

const LINKS_KEY="logi-nf-xml-product-links-v1";
const text=(node:Element|null,tag:string)=>node?Array.from(node.children).find(e=>e.localName===tag)?.textContent?.trim()||"": "";
const all=(node:Element,tag:string)=>Array.from(node.getElementsByTagName("*")).filter(e=>e.localName===tag);
const num=(value:string)=>{const n=Number(value.replace(",","."));return Number.isFinite(n)?n:0};
const date=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)?value:/^\d{8}$/.test(value)?`${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}`:"";
const fmt=(value:string)=>value?value.split("-").reverse().join("/"):"Não informada";
function parseXml(source:string){
 const doc=new DOMParser().parseFromString(source,"application/xml");
 if(doc.querySelector("parsererror")||!doc.documentElement||doc.documentElement.localName==="parsererror")throw new Error("O arquivo não é um XML válido ou está corrompido. Confira o arquivo da NF-e e tente novamente.");
 const info=all(doc.documentElement,"infNFe")[0];if(!info)throw new Error("XML inválido: não foi encontrado o grupo infNFe da NF-e.");
 const ide=all(info,"ide")[0]||null,emit=all(info,"emit")[0]||null;
 const nf=text(ide,"nNF")||text(doc.documentElement,"nNF"),supplier=text(emit,"xNome")||"Fornecedor não informado";
 const details=all(info,"det");if(!details.length)throw new Error("A NF-e não contém itens no grupo det.");
 const rows:Omit<PrintRow,"id"|"productId"|"copies"|"error">[]=[];
 for(const det of details){const prod=all(det,"prod")[0];if(!prod)continue;
  const base={cProd:text(prod,"cProd"),cEAN:text(prod,"cEAN"),cEANTrib:text(prod,"cEANTrib"),description:text(prod,"xProd"),uCom:text(prod,"uCom"),qCom:num(text(prod,"qCom")),uTrib:text(prod,"uTrib"),qTrib:num(text(prod,"qTrib"))};
  const lots:XmlLot[]=all(prod,"rastro").map(r=>({lot:text(r,"nLote"),quantity:num(text(r,"qLote")),expiry:date(text(r,"dVal"))}));
  if(lots.length){for(const lot of lots)rows.push({...base,lot:lot.lot,lotQuantity:lot.quantity,expiry:lot.expiry})}
  else rows.push({...base,lot:"",lotQuantity:base.qCom||base.qTrib,expiry:""});
 }
 if(!rows.length)throw new Error("Não foi possível localizar itens válidos no XML da NF-e.");
 return {nf,supplier,rows};
}
function BarcodePreview({value}:{value:string}){const [svg,setSvg]=useState("");useEffect(()=>{const node=document.createElementNS("http://www.w3.org/2000/svg","svg");try{JsBarcode(node,value,{format:"CODE128",width:1.5,height:57,displayValue:false,margin:0,lineColor:"#000",background:"#fff"});setSvg(node.outerHTML)}catch{setSvg("")}},[value]);return <div className="nfxml-barcode" dangerouslySetInnerHTML={{__html:svg}}/>}

export default function NfXmlPrint({products,onCreateProduct}:Props){
 const [xml,setXml]=useState<{nf:string;supplier:string}|null>(null),[rows,setRows]=useState<PrintRow[]>([]),[search,setSearch]=useState(""),[spacing,setSpacing]=useState<"normal"|"wide">("normal"),[preview,setPreview]=useState(false),[printing,setPrinting]=useState<PrintRow[]|null>(null),[message,setMessage]=useState(""),[register,setRegister]=useState<string|null>(null),[newName,setNewName]=useState(""),[newCode,setNewCode]=useState(""),[newLot,setNewLot]=useState(""),[newExpiry,setNewExpiry]=useState("");
 const [links,setLinks]=useState<Record<string,string>>({}),[linksLoaded,setLinksLoaded]=useState(false);
 useEffect(()=>{try{setLinks(JSON.parse(localStorage.getItem(LINKS_KEY)||"{}"))}catch{setLinks({})}finally{setLinksLoaded(true)}},[]);
 useEffect(()=>{if(linksLoaded)try{localStorage.setItem(LINKS_KEY,JSON.stringify(links))}catch{}},[links,linksLoaded]);
 useEffect(()=>{if(!printing)return;const timer=window.setTimeout(()=>window.print(),250);const done=()=>setPrinting(null);window.addEventListener("afterprint",done);return()=>{clearTimeout(timer);window.removeEventListener("afterprint",done)}},[printing]);
 const key=(r:PrintRow)=>[r.cProd,r.cEAN,r.cEANTrib].join("|").toLowerCase();
 const resolve=(r:Omit<PrintRow,"id"|"productId"|"copies"|"error">)=>{const k=[r.cProd,r.cEAN,r.cEANTrib].join("|").toLowerCase();const remembered=links[k];const found=products.find(p=>p.id===remembered)||products.find(p=>[p.code,p.ean,p.boxGtin].some(v=>!!v&&[r.cProd,r.cEAN,r.cEANTrib].includes(v)));return found};
 const importFile=async(file?:File)=>{if(!file)return;try{const source=await file.text();const parsed=parseXml(source);const next=parsed.rows.map((r,i)=>{const p=resolve(r);const error=!r.cProd&&!r.cEAN&&!r.cEANTrib?"XML sem cProd/cEAN/cEANTrib: não há identificador de produto.":!p?"Vincule a um produto cadastrado ou cadastre o produto para liberar a etiqueta.":!p.code.trim()?"Produto vinculado sem código de barras cadastrado.":"";return {...r,id:`${i}-${r.cProd}-${r.lot}`,productId:p?.id||"",copies:1,error}});setXml({nf:parsed.nf,supplier:parsed.supplier});setRows(next);setPreview(false);setMessage(`NF ${parsed.nf||"sem número"} importada: ${next.length} linha(s).`)}catch(e){setMessage(e instanceof Error?e.message:"Não foi possível ler o XML. Verifique o arquivo e tente novamente.");setXml(null);setRows([])}};
 const filtered=useMemo(()=>rows.filter(r=>[r.cProd,r.cEAN,r.cEANTrib,r.description,r.lot].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,search]);
 const chosen=rows.filter(r=>r.productId&& !r.error&&r.copies>0);
 const labels=chosen.reduce((n,r)=>n+r.copies,0),capacity=spacing==="normal"?5:4,sheets=Math.ceil(labels/capacity);
 const update=(id:string,patch:Partial<PrintRow>)=>setRows(current=>current.map(r=>r.id===id?{...r,...patch}:r));
 const link=(id:string,productId:string)=>{const row=rows.find(r=>r.id===id);if(!row)return;const p=products.find(x=>x.id===productId);if(!p)return;update(id,{productId,error:p.code.trim()?"":"Produto vinculado sem código de barras cadastrado."});setLinks(current=>({...current,[key(row)]:productId}));};
 const registerProduct=(row:PrintRow)=>{const name=newName.trim()||row.description.trim();const code=newCode;if(!name||!code.trim()||!newLot.trim()||!newExpiry){setMessage("Para cadastrar, informe descrição, código, lote e validade. Não serão inventados dados ausentes no XML.");return}const product=onCreateProduct({company:"Pharma",name,code,ean:/^(\\d{8}|\\d{13})$/.test(row.cEAN)?row.cEAN:"",boxGtin:"",lot:newLot.trim(),expiry:newExpiry,quantity:Math.max(0,Math.round(row.lotQuantity))});setLinks(current=>({...current,[key(row)]:product.id}));update(row.id,{productId:product.id,error:""});setRegister(null);setNewName("");setNewCode("");setNewLot("");setNewExpiry("");setMessage("Produto cadastrado e vinculado. O código informado foi mantido exatamente como digitado.");};
 const markAll=()=>setRows(current=>current.map(r=>({...r,copies:r.productId&&!r.error?Math.max(1,r.copies):0})));
 const clear=()=>setRows(current=>current.map(r=>({...r,copies:0})));
 const printRows=()=>{if(!chosen.length){setMessage("Nenhum item válido selecionado. Vincule os produtos e marque ao menos uma etiqueta.");return}setPreview(false);setPrinting(chosen.flatMap(r=>Array.from({length:r.copies},(_,i)=>({...r,id:`${r.id}-c${i+1}`}))));};
 const pages=printing?Array.from({length:Math.ceil(printing.length/(spacing==="normal"?5:4))},(_,i)=>printing.slice(i*(spacing==="normal"?5:4),(i+1)*(spacing==="normal"?5:4))):[];
 const previewRows=chosen.flatMap(r=>Array.from({length:r.copies},(_,i)=>({...r,id:`${r.id}-preview-${i+1}`})));
 return <section className="nfxml-card">
  <div className="nfxml-card-head"><div><span className="nfxml-kicker">IMPRESSÃO DIRETA DA NOTA FISCAL</span><h2>Imprimir pela NF (XML)</h2><p>Importe a NF-e, confira os vínculos e gere etiquetas com os códigos dos produtos cadastrados.</p></div><label className="nfxml-import-btn"><FileUp size={20}/> Importar XML<input type="file" accept=".xml,text/xml,application/xml" onChange={e=>{void importFile(e.target.files?.[0]);e.currentTarget.value=""}}/></label></div>
  {message&&<div className="nfxml-message" role="status">{message}<button onClick={()=>setMessage("")} aria-label="Fechar aviso"><X size={16}/></button></div>}
  {xml&&<><div className="nfxml-meta"><b>NF {xml.nf||"não informada"}</b><span>{xml.supplier}</span><span>{rows.length} linha(s) · {chosen.length} item(ns) liberado(s)</span></div>
   <div className="nfxml-toolbar"><label className="nfxml-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar código, descrição ou lote"/></label><button onClick={markAll}><CheckSquare size={16}/> Marcar todos</button><button onClick={clear}><Square size={16}/> Limpar</button></div>
   <div className="nfxml-list">{filtered.map(r=>{const p=products.find(x=>x.id===r.productId);return <article className="nfxml-row" key={r.id}><div className="nfxml-row-top"><label><input type="checkbox" checked={r.copies>0&&!!p&&!r.error} disabled={!p||!!r.error} onChange={e=>update(r.id,{copies:e.target.checked?1:0})}/><strong>{r.description||"Item sem descrição"}</strong></label><span className={r.error?"nfxml-bad":"nfxml-good"}>{r.error||"Vinculado"}</span></div><div className="nfxml-data"><span>cProd: <b>{r.cProd||"—"}</b></span><span>cEAN: <b>{r.cEAN||"—"}</b></span><span>cEANTrib: <b>{r.cEANTrib||"—"}</b></span><span>qCom: <b>{r.qCom} {r.uCom}</b></span><span>qTrib: <b>{r.qTrib} {r.uTrib}</b></span><span>Lote: <b>{r.lot||"Não informado"}</b></span><span>Qtd. lote: <b>{r.lotQuantity}</b></span><span>Validade: <b>{fmt(r.expiry)}</b></span></div>
    <div className="nfxml-quantity-edit" aria-label="Editar quantidades do item">
     <label>Quantidade comercial (qCom)<input type="number" min="0" step="any" value={r.qCom} onChange={e=>update(r.id,{qCom:Math.max(0,Number(e.target.value)||0)})}/><small>{r.uCom||"Unidade não informada"}</small></label>
     <label>Quantidade tributável (qTrib)<input type="number" min="0" step="any" value={r.qTrib} onChange={e=>update(r.id,{qTrib:Math.max(0,Number(e.target.value)||0)})}/><small>{r.uTrib||"Unidade não informada"}</small></label>
     <label>Quantidade do lote<input type="number" min="0" step="any" value={r.lotQuantity} onChange={e=>update(r.id,{lotQuantity:Math.max(0,Number(e.target.value)||0)})}/><small>Usada no cadastro e na etiqueta</small></label>
    </div>
    {p?<div className="nfxml-linked"><Link2 size={15}/> Código que será impresso: <b>{p.code}</b><select aria-label="Trocar produto vinculado" value={p.id} onChange={e=>link(r.id,e.target.value)}>{products.map(x=><option key={x.id} value={x.id}>{x.name} · {x.code} · {x.lot}</option>)}</select></div>:null}
    {r.error&&<div className="nfxml-link-tools"><select aria-label="Vincular produto cadastrado" value="" onChange={e=>link(r.id,e.target.value)}><option value="">Vincular a produto cadastrado…</option>{products.map(x=><option key={x.id} value={x.id}>{x.name} · {x.code} · {x.lot}</option>)}</select><button onClick={()=>{setRegister(r.id);setNewName(r.description);setNewCode(r.cProd||r.cEAN||r.cEANTrib);setNewLot(r.lot);setNewExpiry(r.expiry);}}> <Plus size={15}/> Cadastrar aqui</button></div>}
    {p&&!r.error&&<label className="nfxml-copies">Cópias <input type="number" min="0" max="999" value={r.copies} onChange={e=>update(r.id,{copies:Math.max(0,Math.min(999,Number(e.target.value)||0))})}/></label>}
    {register===r.id&&<div className="nfxml-register"><label>Descrição<input value={newName} onChange={e=>setNewName(e.target.value)}/></label><label>Código exato para o coletor<input value={newCode} onChange={e=>setNewCode(e.target.value)} placeholder="Informe o código já usado no coletor"/></label><label>Lote<input value={newLot} onChange={e=>setNewLot(e.target.value)} placeholder="Lote conforme XML ou embalagem"/></label><label>Validade<input type="date" value={newExpiry} onChange={e=>setNewExpiry(e.target.value)}/></label><div><button onClick={()=>registerProduct(r)}>Salvar e vincular</button><button onClick={()=>setRegister(null)}>Cancelar</button></div><small>O código não será convertido, completado ou alterado. Lote e validade são obrigatórios no cadastro; preencha apenas com dados confirmados na NF/embalagem.</small></div>}
   </article>})}{!filtered.length&&<p className="nfxml-empty">Nenhum item corresponde à busca.</p>}</div>
   <div className="nfxml-summary"><span><b>{labels}</b> etiquetas</span><span><b>{sheets}</b> folhas A4 estimadas</span><label>Espaçamento<select value={spacing} onChange={e=>setSpacing(e.target.value as "normal"|"wide")}><option value="normal">Normal (15 mm)</option><option value="wide">Amplo (22 mm)</option></select></label><button disabled={!labels} onClick={()=>setPreview(true)}>Ver prévia</button></div>
  </>}
  {preview&&<div className="nfxml-modal"><div className="nfxml-modal-box"><header><div><b>Prévia de impressão</b><span>NF {xml?.nf} · {labels} etiqueta(s) · {sheets} folha(s) estimada(s)</span></div><button onClick={()=>setPreview(false)}><X/></button></header><div className="nfxml-preview-paper">{previewRows.slice(0,8).map(r=>{const p=products.find(x=>x.id===r.productId)!;return <div className="nfxml-preview-label" key={r.id}><BarcodePreview value={p.code}/><b>{p.code}</b><span>{p.name} · Qtd. {r.lotQuantity} · Lote {r.lot||"—"}</span></div>})}{labels>8&&<p>+ {labels-8} etiqueta(s) na impressão</p>}</div><footer><button onClick={()=>setPreview(false)}>Voltar</button><button onClick={printRows}><Printer size={16}/> Imprimir etiquetas</button></footer></div></div>}
  {printing&&<div className={`nfxml-print-root ${spacing}`} aria-hidden="true">{pages.map((page,i)=><div className="nfxml-print-page" key={i}>{page.map(r=>{const p=products.find(x=>x.id===r.productId)!;return <section className="nfxml-print-label" key={r.id}><BarcodePreview value={p.code}/><b>{p.code}</b><span>{p.name}</span><small>Quantidade: {r.lotQuantity} {r.uCom||r.uTrib} · Lote: {r.lot||"Não informado"}</small></section>})}</div>)}</div>}
 </section>;
}
