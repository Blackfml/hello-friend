import type { ReactNode } from "react";

/**
 * Acesso público ao LOGI BARCODE.
 *
 * O painel é aberto diretamente, sem autenticação, senha, cadastro ou convite.
 * Os dados operacionais permanecem no armazenamento local do navegador.
 * A sincronização multiusuário em nuvem fica desativada neste modo público.
 */
export default function CloudWorkspace({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
