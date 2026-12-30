# LOGI BARCODE

**Sistema de gestão logística, controle de estoque e leitura de códigos de barras (WMS).**

O **LOGI BARCODE** é uma aplicação web progressiva (PWA) desenvolvida para apoiar e organizar operações logísticas, como recebimento, conferência, identificação, movimentação e separação de mercadorias.

O objetivo é agilizar o trabalho no estoque, reduzir erros de conferência e facilitar a rastreabilidade dos produtos, utilizando leitores de códigos de barras, recursos de impressão e ferramentas para operação com ou sem conexão à internet.

## Principais funcionalidades

- **Gestão de produtos:** cadastro, identificação e organização de produtos.
- **Importação de NF-e XML:** leitura dos dados da nota fiscal, fornecedores, itens e informações de rastreabilidade disponíveis no XML.
- **Recebimento e conferência:** apoio à validação de produtos, quantidades e informações de entrada.
- **Leitura de códigos de barras:** suporte a leitores USB e Bluetooth que funcionem como entrada de teclado, além de recursos de leitura disponíveis no dispositivo.
- **Controle de lotes e validades:** registro e consulta de informações de lote e vencimento, conforme os dados cadastrados ou recebidos.
- **Movimentação de mercadorias:** apoio à organização e ao acompanhamento dos produtos no estoque.
- **Separação de pedidos:** organização da separação de produtos, volumes, caixas e frações.
- **Impressão de etiquetas:** geração de etiquetas para identificação de produtos e volumes.
- **Impressão pela NF-e (XML):** seleção dos itens importados, associação com produtos cadastrados, configuração de cópias, visualização e impressão de etiquetas.
- **Operação offline:** recursos locais que permitem trabalhar sem conexão, conforme a funcionalidade utilizada, com sincronização quando disponível.
- **Gestão compartilhada:** estrutura de integração com serviços em nuvem para apoiar operações compartilhadas, conforme configuração do ambiente.
- **Backup e restauração:** recursos para preservar e recuperar informações, conforme implementação disponível.

## Objetivos do projeto

- Tornar os processos de recebimento e conferência mais rápidos e organizados.
- Facilitar a identificação de produtos por códigos de barras.
- Melhorar o controle de estoque, lotes e datas de validade.
- Simplificar a impressão de etiquetas.
- Reduzir erros operacionais e retrabalho.
- Disponibilizar uma ferramenta acessível em computadores e dispositivos móveis.

## Tecnologias

- React
- TypeScript
- Vite
- JavaScript
- CSS
- PWA
- Supabase (para recursos que dependem de integração e configuração em nuvem)

## Desenvolvimento com Lovable

Este projeto foi criado com o [Lovable](https://lovable.dev) e está associado ao editor:

[ Abrir projeto no Lovable ](https://lovable.dev/projects/1f59bc0e-5513-4e2d-bee6-b5f0f0b5d9d2)

As alterações feitas no Lovable podem ser sincronizadas com este repositório. Da mesma forma, commits enviados para a branch `main` podem ser sincronizados de volta ao projeto no Lovable, conforme a integração e as permissões configuradas na plataforma.

## Executar localmente

É necessário ter Node.js e npm instalados.

```bash
git clone https://github.com/Blackfml/hello-friend.git
cd hello-friend
npm install
npm run dev
```

## Situação do projeto

O LOGI BARCODE está em desenvolvimento contínuo. A disponibilidade de determinados recursos pode depender da configuração do ambiente, da integração com serviços externos e dos equipamentos utilizados.

Leitores, impressoras, sincronização em nuvem e fluxos de operação devem ser validados no ambiente real antes de serem considerados homologados.

---

**LOGI BARCODE — mais organização, agilidade e controle para a operação logística.**
