# Guia de Configuração: Railway e Evolution API (WhatsApp)

Este guia descreve como hospedar a **Evolution API** no **Railway**, configurar a persistência da sessão do WhatsApp, extrair as credenciais de integração para o backend Fastify (`apps/api`) e conectar o webhook de confirmação de entrega.

---

## 1. Arquitetura Provisionada no Railway

Ao realizar o deploy da Evolution API no Railway, a plataforma cria um projeto contendo três serviços isolados que se comunicam em rede privada:

* **Evolution API (`evoapicloud/evolution-api`):** Servidor Node.js que expõe a API REST na porta `8080`, gerencia a conexão via protocolo Baileys (WhatsApp Web) e disponibiliza o painel visual em `/manager`.
* **PostgreSQL:** Banco de dados dedicado para persistir instâncias, contatos e histórico de mensagens.
* **Redis:** Camada de cache em memória para controle de estado das sessões.
* **Volume Persistente (`/evolution/instances`):** Armazenamento em disco vinculado ao container da Evolution API para preservar as credenciais do QR Code entre reinicializações.

> **Boas práticas com o número de WhatsApp:** Como o Baileys utiliza o protocolo do WhatsApp Web, utilize um número dedicado que já possua histórico normal de conversas e ative a verificação em duas etapas no aparelho para evitar bloqueios.

---

## 2. Passo a Passo do Deploy no Railway

1. **Criar conta e iniciar projeto:**
   * Acesse [railway.com](https://railway.com) e faça login (recomenda-se vincular sua conta do GitHub).
   * Acesse a aba **Templates**, pesquise por **Evolution API** e escolha um template que inclua **Evolution API + Postgres + Redis** (preferencialmente fixado na versão `v2.3.7` ou `v2.3.8`, que não exige ativação externa de licença).
   * Clique em **Deploy Now** e aguarde cerca de 2 a 3 minutos até os três serviços ficarem com status **Online**.

2. **Adicionar o Volume Persistente (Obrigatório):**
   * Na tela do projeto (área pontilhada onde ficam os cards dos serviços), clique com o **botão direito** em um espaço vazio (ou pressione `Ctrl + K`) e selecione **Volume**.
   * Selecione o serviço **Evolution API** como destino.
   * No campo **Mount Path**, informe exatamente:
     ```text
     /evolution/instances
     ```
   * Confirme a criação. O volume ficará acoplado ao card da Evolution API, impedindo que o WhatsApp desconecte a cada redeploy.

3. **Configurar o Domínio Público (`Networking`):**
   * Clique no card **Evolution API** -> aba **Settings** -> seção **Networking**.
   * Caso ainda não exista uma URL pública, clique em **Generate Domain** (porta `8080`).
   * Se houver mais de um domínio gerado, remova os excedentes clicando no ícone de lixeira para manter apenas uma URL ativa (ex.: `https://evolution-api-production-xxxx.up.railway.app`).

4. **Conferir as Variáveis de Ambiente (`Variables`):**
   * Ainda no card **Evolution API**, abra a aba **Variables** e confirme:
     * `SERVER_URL`: deve conter a URL pública ativa com `https://` e **sem barra (`/`) no final**.
     * `AUTHENTICATION_API_KEY`: copie o valor dessa chave (ela será usada tanto para entrar no `/manager` quanto no `.env` do seu backend).

5. **Validar se o serviço responde:**
   * Acesse a URL pública no navegador. O retorno deve ser um JSON de boas-vindas contendo o status `200` e a versão da Evolution API.

---

## 3. Conectando o WhatsApp no Evolution Manager

1. Abra o painel administrativo no navegador acessando:
   ```text
   https://seu-dominio.up.railway.app/manager
   ```
2. Cole o valor de **`AUTHENTICATION_API_KEY`** no campo de autenticação e clique para entrar.
3. Clique para criar uma **Nova Instância**:
   * **Nome da instância:** escolha um identificador simples, sem espaços ou acentos (ex.: `alerta-saude`).
   * **Canal / Engine:** selecione **Baileys**.
4. Abra a instância criada, clique em **Connect / Gerar QR Code** e escaneie pelo celular em **WhatsApp -> Aparelhos conectados -> Conectar um aparelho**.
5. Aguarde o status mudar para **Connected** (verde).

---

## 4. Configurando o Backend (`apps/api/.env`)

No arquivo `.env` do seu servidor Fastify (`apps/api/.env`), preencha as três variáveis de integração sem espaços extras ou barra no final da URL:

```env
EVOLUTION_API_URL="https://seu-dominio.up.railway.app"
EVOLUTION_INSTANCE="alerta-saude"
EVOLUTION_API_KEY="sua-authentication-api-key-copiada-do-railway"
```

---

## 5. Ativando o Webhook de Confirmação de Entrega

Para que a Evolution API notifique a rota `POST /webhooks/whatsapp` do seu backend sempre que o contato de emergência receber a mensagem no aparelho (`DELIVERED` / `DELIVERY_ACK`):

1. No painel `/manager`, entre na sua instância (`alerta-saude`) e acesse **Events -> Webhook**.
2. Ative a opção **Enabled**.
3. No campo **URL**, informe o endereço HTTPS público do seu backend Fastify seguido da rota de webhook:
   ```text
   https://sua-url-publica-do-backend/webhooks/whatsapp
   ```
   *(Durante testes locais, utilize a URL HTTPS gerada pelo túnel — veja `GUIA_CLOUDFLARED_TUNNEL_LOCAL.md`).*
4. Na lista de eventos, marque **apenas** **`MESSAGES_UPDATE`** e clique em **Save**.

---

## 6. Checklist Rápido de Verificação

* [ ] Volume montado em `/evolution/instances` no serviço Evolution API.
* [ ] Apenas um domínio público ativo em **Settings -> Networking**.
* [ ] Instância criada no `/manager` com status **Connected**.
* [ ] Variáveis `EVOLUTION_API_URL`, `EVOLUTION_INSTANCE` e `EVOLUTION_API_KEY` configuradas em `apps/api/.env`.
* [ ] Webhook ativado com o evento `MESSAGES_UPDATE` apontando para `/webhooks/whatsapp`.