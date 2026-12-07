# Como ativar Login, Senha e Assinatura Paga (Mercado Pago + Supabase + Vercel)

Todo o código de **cadastro/login**, **bloqueio freemium (10 casos grátis + restante PRO)**, **checkout por Pix e Cartão no Mercado Pago** e **liberação automática via webhook** já está pronto neste repositório!

Como o GitHub Pages é apenas hospedagem estática, para receber pagamentos com segurança real (sem ninguém conseguir burlar o bloqueio) basta conectar **3 serviços gratuitos para começar**:

---

## Passo 1 — Criar banco e login no Supabase (gratuito até 50 mil usuários)

1. Acesse [supabase.com](https://supabase.com), crie uma conta e clique em **New Project** (região `South America (São Paulo)`).
2. No menu esquerdo, abra **SQL Editor** → **New query**.
3. Copie todo o conteúdo do arquivo [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
4. Em **Authentication → URL Configuration**:
   - **Site URL:** coloque a URL do seu site na Vercel (ex.: `https://medico-blindado.vercel.app` ou seu `.com.br`).
5. Em **Project Settings → API**, copie estas 3 chaves:
   - `Project URL` → será `SUPABASE_URL`
   - `anon public` → será `SUPABASE_ANON_KEY`
   - `service_role` (secreta!) → será `SUPABASE_SERVICE_ROLE_KEY`

---

## Passo 2 — Configurar o Mercado Pago (Pix + Cartão + Assinatura mensal)

1. Acesse [mercadopago.com.br/developers](https://www.mercadopago.com.br/developers) com sua conta do Mercado Pago.
2. Clique em **Suas integrações → Criar aplicação** (tipo: *Pagamentos online* / *Checkout Pro e Assinaturas*).
3. Em **Credenciais de produção**, copie o **Access Token** (`APP_USR-...`) → será `MP_ACCESS_TOKEN`.
4. Em **Webhooks** (na mesma aplicação):
   - **URL de produção:** `https://SEU-SITE.vercel.app/api/webhook-mercadopago`
   - Marque os eventos: **Pagamentos (`payment`)** e **Assinaturas (`subscription_preapproval`)**.
   - Salve e copie a **Assinatura secreta** → será `MP_WEBHOOK_SECRET`.

---

## Passo 3 — Publicar na Vercel (gratuito)

1. Acesse [vercel.com](https://vercel.com) e entre com sua conta do GitHub (`luisg1503`).
2. Clique em **Add New → Project** e importe o repositório `sala-vermelha` (você pode renomear o projeto na Vercel para `medico-blindado`).
3. Em **Environment Variables**, adicione todas as variáveis listadas em [`.env.example`](.env.example):
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `MP_ACCESS_TOKEN`
   - `MP_WEBHOOK_SECRET`
   - `APP_URL` (ex.: `https://medico-blindado.vercel.app` ou seu domínio `.com.br`)
   - `PLAN_TITLE` = `Médico Blindado PRO`
   - `PLAN_PRICE_BRL` = `29.90` *(Mensal — recorrente no cartão ou 30 dias no Pix)*
   - `PLAN_SEMI_BRL` = `149.90` *(Semestral — 6 meses, Pix ou Cartão)*
   - `PLAN_ANNUAL_BRL` = `239.90` *(Anual — 12 meses, Pix ou Cartão)*
   - `ENABLE_PAYWALL` = `true`
4. Clique em **Deploy**.

Pronto! Assim que o deploy terminar:
- O site passa a exigir conta gratuita/assinatura PRO automaticamente.
- Usuários não-assinantes acessam **10 casos clínicos completos (2 por grupo)**, **10 fichas**, **calculadoras de BIC/Pediatria/Escores**, **Áreas Amarela/Verde/Azul**, **Prontuário** e **4 protocolos gratuitos da UBS**.
- Assinantes PRO liberam **todos os 1.000 casos clínicos (200 por grupo)**, **todas as 195 fichas e fluxos** e **todos os 37 protocolos da UBS**.
- Todos os arquivos JSON PRO (`temas.json`, `aps.json` e `casos-*.json`) ficam bloqueados no servidor (`vercel.json` + `/api/content`) e só são entregues após validação real da assinatura no Supabase.
- Quando o cliente paga por **Pix ou Cartão**, o Mercado Pago chama `/api/webhook-mercadopago` (com validação criptográfica HMAC-SHA256 e proteção contra duplicidade) e libera/estende o plano PRO em segundos automaticamente!

### Como liberar acesso PRO cortesia para você mesmo ou convidados
No **SQL Editor** do Supabase, rode apenas esta linha trocando o e-mail:
```sql
update public.profiles
set subscription_status = 'active', plan = 'vip_cortesia', current_period_end = now() + interval '10 years'
where email = 'seu@email.com';
```

---

## Dicas importantes antes de vender

- **Domínio próprio:** você pode registrar `medicoblindado.com.br` no Registro.br (~R$ 40/ano) e apontar direto para a Vercel (SSL HTTPS automático e gratuito).
- **CNPJ / MEI / Nota fiscal:** ao começar a faturar de forma recorrente, vale regularizar via CNPJ/MEI ou contabilidade médica para recebimento no Mercado Pago e emissão de nota fiscal.
- **Aviso educacional e conteúdo:** mantenha o aviso de que se trata de ferramenta educacional de estudo (não substitui protocolo institucional ou bula) e garanta que textos e casos sejam originais/parafraseados (sem cópia literal de livros protegidos por direitos autorais).
