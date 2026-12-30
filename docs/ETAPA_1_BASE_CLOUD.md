# Etapa 1 — Base na nuvem

## O que esta etapa adiciona
- Login e criação de conta por e-mail e senha.
- Criação automática de uma empresa no primeiro cadastro.
- Entrada de usuários adicionais por código de convite da empresa.
- Isolamento de dados por empresa com Row Level Security (RLS).
- Migração idempotente dos cadastros locais de produtos e NFs para a nuvem.
- Sincronização periódica entre o armazenamento local existente e a nuvem.
- Backup JSON existente preservado.

## Configuração necessária no Lovable Cloud
1. Conecte/ative o Lovable Cloud para este projeto.
2. Confirme que as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` estão configuradas.
3. Aplique a migração SQL em `supabase/migrations/20261230100000_logi_cloud_base.sql` (o Lovable Cloud pode aplicar automaticamente ao sincronizar a pasta de migrations).
4. Em Authentication, configure o provedor de e-mail/senha e o método de confirmação de e-mail.
5. Publique e faça os testes abaixo.

## Migração sem duplicar
Ao entrar pela primeira vez, o app lê `logi-barcode-products` e `logi-barcode-nf-batches`, compara identidades e envia somente registros que ainda não existem para a empresa autenticada. O servidor é a fonte prioritária em colisões de identidade; os registros locais sem correspondência são preservados e enviados. A rotina é idempotente.

## Testes obrigatórios
1. Antes de entrar, exporte um backup JSON e anote a quantidade de produtos e NFs.
2. Crie a primeira conta com o nome da empresa. Confirme o e-mail se solicitado e entre.
3. Confira se todos os produtos e NFs anteriores aparecem no app e no banco.
4. Saia e entre novamente: não pode aparecer nenhum registro duplicado.
5. Crie um segundo usuário com o código de convite exibido ao administrador; os dois devem ver os mesmos dados.
6. Crie uma segunda empresa com outra conta; ela não pode enxergar os dados da primeira empresa.
7. Edite um produto e confirme que a alteração chega ao outro usuário após a sincronização.
8. Exporte e importe um backup em Configurações; os registros repetidos devem ser ignorados.
