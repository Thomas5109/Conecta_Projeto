# Guia de Configuração: Cloudflare Tunnel Local (`cloudflared`)

Este guia explica como instalar, configurar e operar o **Cloudflare Tunnel (`cloudflared`)** no Windows para expor sua API Fastify local (`http://localhost:3000`) através de uma URL pública HTTPS, permitindo que serviços externos como a **Evolution API** enviem requisições `POST` para o seu webhook (`/webhooks/whatsapp`).

---

## 1. Por que usar um Túnel Local?

Quando a **Evolution API** roda na nuvem (Railway), ela não consegue alcançar endereços privados da sua rede local (`localhost`, `127.0.0.1` ou `192.168.x.x`). O `cloudflared` cria uma conexão criptografada de saída da sua máquina para a rede da Cloudflare e fornece um subdomínio `https://*.trycloudflare.com` que encaminha todo o tráfego externo diretamente para a porta local do Fastify, sem exigir abertura de portas no roteador ou firewall.

---

## 2. Instalação no Windows e Configuração do `PATH`

### Método A: Instalação via `winget` (Padrão)

1. Abra o **PowerShell** ou **CMD** e execute:
   ```powershell
   winget install --id Cloudflare.cloudflared
   ```
2. Feche **todas** as janelas do terminal e do Visual Studio Code para que o sistema recarregue a variável de ambiente `PATH`.
3. Reabra o terminal e teste:
   ```cmd
   cloudflared --version
   ```

### Método B: Instalação Manual (Caso o comando não seja reconhecido)

Se o Windows exibir `'cloudflared' não é reconhecido como um comando interno ou externo`, execute os três comandos abaixo no **CMD** para baixar o binário oficial em `C:\cloudflared` e registrá-lo no `PATH` do usuário:

```cmd
mkdir C:\cloudflared
curl -L -o C:\cloudflared\cloudflared.exe https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
setx PATH "%PATH%;C:\cloudflared"
```

Após executar o `setx`:
1. Feche completamente todas as janelas do **VS Code** e do **CMD**.
2. Abra um novo terminal e valide com `cloudflared --version`.

---

## 3. Executando o Backend e o Túnel em Paralelo

Para que o fluxo completo funcione durante o desenvolvimento, mantenha **dois terminais** ativos simultaneamente:

### Terminal 1 — Servidor Backend (Fastify)
1. Certifique-se de que o servidor está configurado para escutar em `0.0.0.0` (aceitando tanto conexões do aplicativo mobile na rede Wi-Fi quanto conexões do túnel via `localhost`):
   ```typescript
   await app.listen({ port: 3000, host: '0.0.0.0' });
   ```
2. Inicie a API na pasta `apps/api`:
   ```cmd
   npm run dev
   ```
3. Confirme nos logs que a API está rodando na porta `3000` e que o worker de polling (`[WorkerAlertas]`) foi iniciado.

### Terminal 2 — Túnel HTTPS (`cloudflared`)
Execute o comando apontando para a mesma porta do Fastify:

```cmd
cloudflared tunnel --url http://localhost:3000
```

Nos logs exibidos no terminal, localize a URL pública gerada no formato:

```text
https://palavras-aleatorias-aqui.trycloudflare.com
```

---

## 4. Conectando a URL Gerada ao Webhook da Evolution API

1. Copie a URL `https://....trycloudflare.com` gerada no Terminal 2 (sem barra `/` no final).
2. Acesse o painel da Evolution API (`https://seu-dominio.up.railway.app/manager`).
3. Entre na sua instância -> **Events -> Webhook**.
4. Cole o endereço completo concatenando a rota do Fastify:
   ```text
   https://palavras-aleatorias-aqui.trycloudflare.com/webhooks/whatsapp
   ```
5. Garanta que o webhook esteja **Enabled** com o evento **`MESSAGES_UPDATE`** marcado e clique em **Save**.

> **Importante:** No modo gratuito (*Quick Tunnel*), **uma nova URL é gerada toda vez que você encerra (`Ctrl + C`) e inicia o `cloudflared` novamente**. Sempre que reiniciar o túnel, atualize a URL no painel `/manager` da Evolution API.

---

## 5. Solução de Problemas Comuns

### Erro `status 429: [10000] Tunnelstore request failed`
* **Causa:** Limite de requisições por IP atingido nos servidores gratuitos do `trycloudflare.com` (comum em redes com IP compartilhado/CGNAT ou após várias reinicializações seguidas).
* **Soluções:**
  1. Aguarde cerca de 15 minutos ou alterne temporariamente para a rede roteada (4G/5G) do celular para obter um novo IP público.
  2. **Alternativa imediata sem instalação:** Utilize o túnel SSH nativo do Windows com `localhost.run`:
     ```cmd
     ssh -o StrictHostKeyChecking=no -R 80:localhost:3000 nokey@localhost.run
     ```
     Copie a URL `https://....lhr.life` exibida no terminal e utilize `https://seu-subdominio.lhr.life/webhooks/whatsapp` no painel da Evolution API.

### Erro `502 Bad Gateway` ao acessar a URL do túnel
* **Causa:** O túnel está ativo, mas o servidor Fastify não está rodando na porta `3000` (ou subiu em outra porta definida no `.env`).
* **Solução:** Verifique a variável `PORT` em `apps/api/.env` e ajuste a porta no comando `cloudflared tunnel --url http://localhost:<PORTA>`.