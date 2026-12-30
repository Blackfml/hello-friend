# LOGI BARCODE — Etapas 1 a 6

Esta branch mantém o app original e acrescenta o fluxo de WMS. Não substitui nem apaga os cadastros existentes.

## Etapa 1 — Base e nuvem
- Login e criação de conta via Supabase/Lovable Cloud.
- Uma empresa por usuário; usuários adicionais entram com código de convite.
- Isolamento por empresa com Row Level Security (RLS).
- Migração idempotente de produtos e NFs locais.
- Namespace local separado por empresa para evitar exposição acidental de dados ao trocar de conta no mesmo aparelho.
- Backup JSON completo.

## Etapa 2 — Offline/PWA
- Manifest instalável e service worker com shell de navegação offline.
- Cache limitado a arquivos do próprio app; não armazena respostas de autenticação, REST, Storage ou domínios externos.
- Produtos, NFs, pedidos, sessões, leituras e fila de envio ficam em armazenamento local.
- Leituras recebem UUID no aparelho e são enviadas por upsert idempotente quando a conexão volta.
- Indicador online/offline e quantidade de leituras pendentes.

## Etapa 3 — XML NF-e
- Importa chave de acesso, número, fornecedor e os campos de produto cProd, cEAN, cEANTrib, xProd, uCom, qCom, uTrib e qTrib.
- Lê rastro/nLote, qLote, dFab e dVal.
- Itens sem rastro ficam editáveis para digitar lote, fabricação e validade.
- Permite unidades por caixa e conversão CX para UN no pedido.
- Bloqueia a reimportação pela chave ou número da NF.

## Etapa 4 — Conferência
- Leitor USB/Bluetooth em modo teclado, câmera via BarcodeDetector quando suportado pelo navegador.
- Quantidade por leitura, caixas pelo GTIN de caixa, lote/validade informados e avaria.
- Status: OK, faltando, sobrando, lote divergente e validade divergente.
- Conferência cega oculta a quantidade esperada.
- Som e vibração distintos para acerto/erro.
- Sessões e eventos multiusuário por empresa; polling de recuperação e Supabase Realtime para novas leituras.
- Cada evento tem UUID, usuário e timestamp; o servidor evita duplicação pela chave primária.
- Exportação Excel XML (.xls) e relatório pronto para impressão/PDF pelo navegador.

## Etapa 5 — Separação e fração
- Calculadora rápida na tela inicial WMS.
- Pedidos manuais ou carregados de NF-e importada.
- Conversão de caixas para unidades, caixas fechadas e frações.
- Fração separada por item por padrão; opção de agrupar frações com conteúdo discriminado.
- Alerta quando o total de volumes diverge do esperado.
- Sugestão FEFO pelo lote com validade mais próxima.
- Leitura de separação bloqueia códigos de produtos que não pertencem ao pedido.

## Etapa 6 — Etiquetas
- Etiqueta de volume com cliente, pedido e numeração original.
- Etiqueta de fração lista produtos, lotes e quantidades.
- Etiqueta GS1-128 com FNC1 + (01) GTIN-14 + (17) validade AAMMDD + (10) lote quando GTIN válido; sem GTIN válido, Code 128 do código interno.
- Impressão A4 e dimensões térmicas 100x50 mm / 100x150 mm.
- Reimpressão por número único ou intervalo (ex.: 137 ou 10-15), preservando o número original.

## Configuração obrigatória no Lovable Cloud
O repositório já usa o cliente Supabase gerado pelo Lovable. Para que login e sincronização funcionem:
1. Ative/conecte Lovable Cloud/Supabase no projeto Lovable.
2. Habilite autenticação por e-mail e senha.
3. Aplique as migrações SQL da pasta `supabase/migrations` em ordem.
4. Confirme as variáveis de ambiente do cliente que o Lovable gera.
5. Publique a aplicação em HTTPS para que câmera e PWA sejam disponibilizados.

A branch não pode ativar o produto Lovable Cloud nem aplicar migrações no painel por meio da API GitHub. Essa configuração é externa ao repositório.

## Roteiro de validação
1. Antes da migração, exporte backup e conte produtos/NFs. Depois da migração, confirme os mesmos totais e entre/sai sem duplicar.
2. Crie empresa A e usuário convidado A2; ambos devem enxergar os mesmos dados. Crie empresa B e confirme que não enxerga A.
3. Instale o PWA, abra uma vez online, desligue a internet, crie pedido/leitura e reconecte. A fila deve esvaziar e cada leitura deve aparecer uma vez.
4. Importe um XML com e sem rastro. Confira campos fiscais e edite lotes ausentes. Reimporte o mesmo XML e confirme o aviso de duplicidade.
5. Inicie uma NF e use dois aparelhos/usuários na mesma sessão. Bipe em ambos; confirme que as leituras somam e mostram operador/data/hora. Teste lote/validade divergente, avaria, desfazer e conferência cega.
6. Crie pedido com 2.990 unidades e 12 por caixa: deve calcular 249 caixas fechadas + 1 fração com 2 unidades = 250 volumes.
7. Teste frações separadas e agrupadas, divergência de volumes esperados, produto errado no coletor, GS1-128 e fallback Code 128.
8. Imprima todos os volumes e depois somente 137 e 10-15. A numeração original deve permanecer.
9. Exporte/importa backup completo em outro aparelho e confirme que registros existentes não são sobrescritos.

## Limites a validar em hardware real
- A leitura por câmera depende de suporte a BarcodeDetector no navegador/dispositivo; leitor USB/Bluetooth em modo teclado é o caminho de compatibilidade principal.
- A impressão térmica depende do driver e do diálogo de impressão do Android/Windows; confirme a escala 100% e o tamanho do papel no driver.
- Realtime e sincronização multiusuário precisam de migrações aplicadas e projeto Supabase/Lovable Cloud configurado.
- A impressão PDF usa o diálogo do navegador (Salvar como PDF); não há geração de PDF em background.
