# Guia de Instalação e Configuração: Twilio + ngrok (Alertas via SMS)

Este guia descreve como configurar o envio de notificações via **SMS** utilizando a API da **Twilio** e o túnel público **ngrok** para receber confirmações de entrega (webhooks) quando o usuário registra medições críticas de saúde (glicose ou pressão arterial) no **Conecta_Projeto**.

---

## 1. Visão Geral da Arquitetura

O fluxo de envio de alertas funciona de forma assíncrona e offline-first:

1. **App Mobile (WatermelonDB):** Ao registrar uma medição crítica, `alertRepository.ts` cria localmente o alerta (`alerts`) e os disparos (`alert_dispatches`), copiando o `canalPreferencial` (`SMS` ou `WHATSAPP`) configurado em cada contato de emergência ativo.
2. **Sincronização (`syncMappers.ts` → `alertSync.repository.ts`):** Quando há conexão, o lote é enviado para a API Fastify, que grava os registros em `alerta_medicao` e enfileira os envios em `envio_alerta` com `status_de_envio = 'PENDENTE'`.
3. **Worker de Polling (`alertDispatch.worker.ts`):** A cada 5 segundos, a API captura lotes pendentes com `FOR UPDATE SKIP LOCKED` e roteia cada item para `twilioProvider.ts` (quando `SMS`) ou `evolutionProvider.ts` (quando `WHATSAPP`).
4. **Twilio Provider (`twilioProvider.ts`):**
   - Formata o telefone para o padrão internacional **E.164** (`+55...`).
   - Normaliza o texto removendo acentos e caracteres especiais (**GSM-7**) e limita o comprimento para evitar bloqueios de tamanho em contas Trial.
   - Realiza retentativas automáticas com *backoff* exponencial em caso de instabilidade temporária de DNS/rede (`ENOTFOUND`, `EAI_AGAIN`, `ETIMEDOUT`, etc.).
5. **Webhook de Confirmação (`alertWebhook.routes.ts`):** A Twilio envia requisições `POST` (`application/x-www-form-urlencoded`) para `/webhooks/twilio/status` informando o status final (`delivered`, `undelivered`, `failed`), atualizando o registro em `envio_alerta` pelo `MessageSid`.

---

## 2. Configuração da Conta Twilio

1. Acesse [console.twilio.com](https://console.twilio.com) e crie ou entre na sua conta.
2. No painel inicial (**Account Info**), copie:
   - **Account SID** (inicia com `AC...`)
   - **Auth Token**
   - **Twilio Phone Number** (número ativo com suporte a SMS no formato E.164, ex.: `+18659140398`)
3. Libere o envio para o Brasil:
   - Acesse **Messaging > Settings > Geo Permissions** e marque **Brazil (+55)**.
4. **Atenção para contas Trial (gratuitas):**
   - Cadastre o(s) número(s) de destino que receberão os testes em **Phone Numbers > Manage > Verified Caller IDs**. Contas Trial bloqueiam envios para números não verificados.
   - Contas Trial adicionam o prefixo `"Sent from your Twilio trial account - "` (38 caracteres) e bloqueiam mensagens com mais de **1 segmento** (erro `30044`).

---

## 3. Instalação e Configuração do ngrok

O ngrok expõe a porta local `3000` da API Fastify para a internet via HTTPS, permitindo que a Twilio entregue os callbacks de status no seu ambiente local.

### 3.1. Resgatar Token e Domínio Gratuito

1. Acesse [dashboard.ngrok.com](https://dashboard.ngrok.com) e faça login.
2. No menu **Your Authtoken**, copie o seu token de autenticação.
3. No menu **Domains**, verifique o subdomínio gratuito vinculado à sua conta (no plano gratuito atual, os domínios gerados terminam em **`.ngrok-free.dev`**, por exemplo: `seu-subdominio.ngrok-free.dev`).

### 3.2. Instalar o ngrok no Windows

Abra o PowerShell e instale via `winget`:

```powershell
winget install ngrok.ngrok
```

*(Alternativa: baixe o executável em [ngrok.com/download](https://ngrok.com/download) e adicione a pasta ao `PATH` do Windows.)*

Feche e abra o terminal novamente e valide a instalação:

```powershell
ngrok version
```

### 3.3. Vincular o Authtoken

Execute o comando abaixo substituindo `SEU_TOKEN_AQUI` pelo token copiado no painel:

```powershell
ngrok config add-authtoken SEU_TOKEN_AQUI
```

### 3.4. Iniciar o Túnel

Inicie o túnel apontando para a porta `3000` (porta padrão da API):

```powershell
ngrok http --url=seu-subdominio.ngrok-free.dev 3000
```

> **Nota sobre plano gratuito (`ERR_NGROK_313` / `ERR_NGROK_3200`):** Use exatamente o domínio listado no painel da sua conta (`.ngrok-free.dev`). Caso sua conta não possua domínio estático alocado, rode apenas `ngrok http 3000` e copie a URL HTTPS exibida na linha **Forwarding**.

---

## 4. Variáveis de Ambiente da API (`apps/api/.env`)

Adicione as credenciais da Twilio e a URL pública do túnel no arquivo `apps/api/.env` (sem barra `/` no final da URL):

```dotenv
# Twilio (Envio de SMS para Contatos de Emergência)
TWILIO_ACCOUNT_SID="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
TWILIO_AUTH_TOKEN="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
TWILIO_PHONE_NUMBER="+15551234567"

# Limite de caracteres do SMS (120 para conta Trial devido ao prefixo de 38 chars; 160 para conta paga)
TWILIO_MAX_SMS_LENGTH=120

# URL pública da API para receber o statusCallback da Twilio (ngrok ou produção)
API_PUBLIC_URL="https://seu-subdominio.ngrok-free.dev"
```

Após salvar o `.env`, reinicie a API (`npm run dev:api` na raiz do projeto) para carregar as variáveis.

---

## 5. Como Testar o Sistema

### 5.1. Testar o Endpoint de Webhook Isoladamente

Com o ngrok e a API em execução, execute em um terminal:

```bash
curl -X POST https://seu-subdominio.ngrok-free.dev/webhooks/twilio/status \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "MessageSid=SM_TESTE_LOCAL_001&MessageStatus=delivered"
```

- **Resultado esperado:** Resposta HTTP `200` com `{"received":true}`, log `POST /webhooks/twilio/status 200 OK` no painel local do ngrok (`http://127.0.0.1:4040`) e aviso `[WebhookTwilio] Nenhum envio encontrado para MessageSid: SM_TESTE_LOCAL_001` no console da API.

### 5.2. Teste Ponta a Ponta (App Mobile → Banco → Worker → SMS)

1. No app mobile, acesse a tela de **Contatos de Emergência**, cadastre um contato com um número válido e selecione **SMS** como canal preferencial.
2. Acesse a tela de **Glicose** ou **Pressão Arterial** e registre uma medição em faixa de risco (ex.: glicose `320 mg/dL` ou pressão `190/120 mmHg`).
3. Aguarde a sincronização automática (ou acione manualmente).
4. Verifique no console da API:
   - `[WorkerAlertas] SMS enviado para <Nome> (envio: <id>)`
   - Requisição recebida em `/webhooks/twilio/status` atualizando a entrega.
5. Confirme o recebimento do SMS no celular de destino e o status `ENVIADO` na tabela `envio_alerta` (com `id_mensagem_externa` preenchido com o `SM...`).

---

## 6. Solução de Problemas Comuns

| Sintoma / Erro | Causa | Como Resolver |
| --- | --- | --- |
| `ERR_NGROK_313` ao iniciar túnel | Tentativa de usar subdomínio não vinculado à conta gratuita ou extensão `.app` em vez de `.dev`. | Confira o domínio exato em `dashboard.ngrok.com/domains` (`.ngrok-free.dev`) ou execute `ngrok http 3000`. |
| `ERR_NGROK_3200` no `curl` ou webhook | URL configurada em `API_PUBLIC_URL` difere da URL ativa no terminal do ngrok. | Copie exatamente o endereço da linha **Forwarding** do ngrok para `API_PUBLIC_URL` e reinicie a API. |
| Código Twilio `30044` (`Trial Message Length Exceeded`) | Conta Trial limita o SMS a 1 segmento. Acentos mudam a codificação para UCS-2 (70 chars) e o prefixo Trial consome 38 chars. | Mantenha `TWILIO_MAX_SMS_LENGTH=120` no `.env` e a sanitização GSM-7 ativa no `twilioProvider.ts`. |
| `getaddrinfo ENOTFOUND api.twilio.com` | Falha momentânea de DNS ou queda de internet na máquina onde a API roda. | Limpe o cache DNS (`ipconfig /flushdns`), verifique a conexão e altere `status_de_envio` de `FALHA` para `PENDENTE` na tabela `envio_alerta` para reprocessar. |
| SMS não chega em conta Trial | Número de destino não verificado na Twilio ou DDI `+55` bloqueado. | Cadastre o número em **Verified Caller IDs** e habilite **Brazil (+55)** em **Geo Permissions**. |