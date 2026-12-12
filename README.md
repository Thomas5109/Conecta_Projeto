# Alerta Saúde

o Alerta Saúde é um aplicativo de acompanhamento de saúde com app mobile e web em React Native/Expo, API em Fastify e PostgreSQL. O app mantém os registros localmente para funcionar offline e sincroniza com a API quando há conexão.

Versões principais declaradas no projeto: Expo `~58.0.26`, React Native `0.88.1`, Fastify `^5.12.7`, Prisma `^7.10.1` e PostgreSQL 18.

Este repositório é um monorepo npm: instale dependências na raiz e execute os comandos `npm run ...` a partir dela, salvo quando o passo indicar outra pasta.

## Índice

- [Requisitos](#requisitos)
- [Instalação](#instalação)
- [Configuração do ambiente](#configuração-do-ambiente)
- [Banco de dados](#banco-de-dados-postgresql)
- [Prisma](#prisma)
- [Executar a API](#executar-a-api)
- [Executar o aplicativo](#executar-o-aplicativo)
- [Encerrar os serviços](#encerrar-os-serviços)
- [Comandos disponíveis](#comandos-disponíveis)
- [Build e publicação](#build-e-publicação-opcionais)
- [Solução de problemas](#solução-de-problemas)
- [Guias do projeto](#guias-do-projeto)
- [Estrutura](#estrutura-do-projeto)
- [Bando de dados - Modelo Logico](#Modelo-Logico-do-Banco-De-dados)
- [Bando de dados - DER](#Digrama-Entidade-Relacional)
- [Sobre a equipe](#Sobre-a-equipe)
- [Critérios de Aceite do MVP](#Critérios-de-Aceite-do-MVP)

## Requisitos

- Git.
- Node.js 24.x e npm 11.x. A versão do Node também está registrada em `.nvmrc`; `package.json` limita o Node à versão 24 e o npm à versão 11.
- Docker Desktop instalado e em execução para usar o PostgreSQL local.
- Android Studio, Android SDK e um JDK compatível para compilar e abrir o app no Android.
- Para usar um celular Android físico, habilite a depuração USB se for instalar o app pelo cabo. Para conectar pelo Expo, computador e celular devem estar na mesma rede.
- Para compilar e executar localmente no iOS, é necessário macOS com Xcode.
- *(Opcional — para disparos de alertas)* Conta na **Twilio** (envio de SMS), instância **Evolution API** (envio de WhatsApp) e **ngrok** instalado para expor webhooks locais via HTTPS.

Confira as versões:

```bash
node -v
npm -v
docker --version
```

## Instalação

Clone o repositório e entre na pasta criada:

```bash
git clone https://github.com/Thomas5109/Conecta_Projeto.git
cd Conecta_Projeto
```

Instale as dependências de todos os workspaces usando o lockfile:

```bash
npm ci
```

### Instalação pelo script `setup.sh`

O script também instala as dependências e inicia o PostgreSQL. Ele requer Bash, por exemplo Git Bash ou WSL. Na raiz do repositório:

```bash
bash scripts/setup.sh
```

No Windows PowerShell, siga os passos manuais deste README. O script não cria os arquivos `.env`; configure-os antes de iniciar a API ou o app.

## Configuração do ambiente

Crie os arquivos locais a partir dos exemplos. Execute na raiz do projeto.

**PowerShell:**

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/mobile/.env.example apps/mobile/.env
```

**Bash:**

```bash
cp apps/api/.env.example apps/api/.env
cp apps/mobile/.env.example apps/mobile/.env
```

### API: `apps/api/.env`

O exemplo base já corresponde ao PostgreSQL local definido em `docker-compose.yml`. Além da conexão com o banco e do segredo JWT, a API suporta variáveis opcionais para os provedores de notificação de emergência (WhatsApp via Evolution API e SMS via Twilio) e webhooks públicos:

```dotenv
DATABASE_URL=postgresql://saude_app:saude_dev@localhost:5432/projeto_saude
PORT=3000
HOST=0.0.0.0
JWT_SECRET="sua_chave_secreta_longa_e_aleatoria"

# Notificações WhatsApp (Evolution API)
EVOLUTION_API_URL="http://localhost:8080"
EVOLUTION_API_KEY="sua_chave_evolution"
EVOLUTION_INSTANCE="nome_da_instancia"

# Notificações SMS (Twilio)
TWILIO_ACCOUNT_SID="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
TWILIO_AUTH_TOKEN="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
TWILIO_PHONE_NUMBER="+15551234567"
TWILIO_MAX_SMS_LENGTH=120

# URL pública da API (ngrok ou domínio de produção) para callbacks de entrega
API_PUBLIC_URL="https://seu-subdominio.ngrok-free.dev"
```

Para desenvolvimento local, confirme que `DATABASE_URL` corresponde ao Compose. Substitua `JWT_SECRET` por uma chave longa e aleatória. Se você não configurar as credenciais da Twilio ou da Evolution API, a API sobe normalmente, mas o worker de alertas registrará falha ao tentar despachar mensagens pelo respectivo canal. Não publique nem compartilhe o arquivo `.env` ou segredos.

### App: `apps/mobile/.env`

Ajuste `EXPO_PUBLIC_API_URL` para o endereço da API que o dispositivo consegue alcançar:

| Onde o app está aberto | Valor de `EXPO_PUBLIC_API_URL` |
| --- | --- |
| Navegador no mesmo computador | `http://localhost:3000` |
| Emulador Android do Android Studio | `http://10.0.2.2:3000` |
| Celular físico na mesma rede Wi-Fi | `http://IP_LOCAL_DO_COMPUTADOR:3000` |

No celular físico, descubra o IP local do computador com `ipconfig` no PowerShell e use o endereço IPv4 da rede Wi-Fi. Não use `localhost` no celular: nesse caso ele aponta para o próprio aparelho. O computador e o celular precisam estar na mesma rede, e o firewall deve permitir a conexão na porta 3000.

O arquivo de exemplo contém um IP de rede específico. Troque-o pelo IP correto antes de iniciar o app. Não coloque uma barra `/` no final da URL. Para uso normal, mantenha:

```dotenv
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000
EXPO_PUBLIC_DEMO_MODE=false
```

Escolha o endereço apropriado à tabela acima. Variáveis com prefixo `EXPO_PUBLIC_` são incluídas no app; não coloque segredos nelas. O arquivo de exemplo descreve um modo de demonstração, e alguns guias de publicação recomendam ativá-lo, mas o código atual não consulta `EXPO_PUBLIC_DEMO_MODE`. Portanto, não dependa dessa variável para controlar sincronização ou apagar dados sem antes implementar e confirmar esse comportamento no app.

Depois de alterar `.env`, reinicie o Expo para ele carregar os novos valores.

## Banco de dados PostgreSQL

Com o Docker Desktop aberto, inicie o banco na raiz do projeto:

```bash
docker compose up -d
```

Confira o estado do container:

```bash
docker compose ps
```

Aguarde o PostgreSQL ficar saudável. A configuração usa a porta `5432` do computador e cria o banco `projeto_saude` com as credenciais locais do `.env.example` da API.

Para acompanhar os logs:

```bash
npm run db:logs
```

Os arquivos SQL em `database/init/` criam as tabelas e dados iniciais quando o volume do banco é criado pela primeira vez. Se o volume `postgres_data` já existir, o Docker não executa esses scripts de novo apenas por reiniciar o container.

> **Atenção:** `docker compose down -v` apaga o volume e todos os dados locais do banco. Use somente se quiser realmente recriar o banco do zero; depois execute `docker compose up -d` novamente.

## Prisma

A API usa Prisma 7 e PostgreSQL. O app mobile não usa Prisma: seu armazenamento local é feito por WatermelonDB/SQLite e AsyncStorage.

Depois de instalar dependências ou atualizar o schema, gere o Prisma Client. Na raiz:

```bash
cd apps/api
npx prisma generate --config prisma7.config.ts
cd ../..
```

O `--config prisma7.config.ts` é necessário porque a configuração Prisma deste projeto tem esse nome explícito. O terminal deve confirmar que o Prisma Client foi gerado.

Para conferir os dados do banco em uma interface local, inicie o Prisma Studio na pasta da API: `cd apps/api` e depois `npx prisma studio --config prisma7.config.ts`. Para alterações no schema, consulte `docs/guild/guia_de_referencia_prisma_orm.md` antes de alterar o banco. O banco local recebe a estrutura inicial pelos scripts SQL de `database/init/`.

## Executar a API

Inicie o PostgreSQL e gere o Prisma Client antes de abrir a API. Em um terminal na raiz:

```bash
npm run dev:api
```

O servidor de desenvolvimento fica em execução nesse terminal e usa a porta `3000` por padrão. A API escuta em `0.0.0.0`, necessário para conexões do emulador e de outros dispositivos na rede. Ao subir, o servidor também inicia automaticamente o **Worker de Alertas** (`[WorkerAlertas] Polling iniciado`), que consulta a fila `envio_alerta` a cada 5 segundos e dispara notificações por SMS (Twilio) ou WhatsApp (Evolution API) para os contatos de emergência cadastrados.

Confira a API no navegador:

- `http://localhost:3000/` deve responder que a API está rodando.
- `http://localhost:3000/health` verifica a conexão com o banco e deve retornar estado `ok` quando o PostgreSQL estiver disponível.

Também é possível verificar o segundo endereço no PowerShell:

```powershell
Invoke-RestMethod http://localhost:3000/health
```

Deixe esse terminal aberto enquanto usa o app.

## Executar o aplicativo

Mantenha a API em execução e abra outro terminal na raiz do projeto.

### Android: build de desenvolvimento (opcional)

Este passo exige emulador Android ou aparelho Android conectado por USB com Depuração USB. Ele não é necessário para abrir o app pelo Expo Go via Wi-Fi; nesse caso, pule para **Iniciar pelo Expo Go via Wi-Fi**.

Se precisar de uma development build com módulos nativos próprios, abra um emulador ou conecte o aparelho e execute na raiz:

```bash
npm --workspace apps/mobile run android
```

O comando executa `expo run:android`, gera os arquivos Android se ainda não existirem, compila e instala o app, e inicia o Metro. Esse fluxo exige Android Studio, SDK, JDK e um dispositivo disponível.

### Iniciar pelo Expo Go via Wi-Fi

1. Na raiz, confira `apps/mobile/.env` e configure `EXPO_PUBLIC_API_URL` com o IPv4 do computador na rede Wi-Fi, sem barra no final. Use `ipconfig` para localizar esse endereço. Exemplo: `http://192.168.1.20:3000`. Não use `localhost` no celular.
2. Inicie o PostgreSQL e a API conforme as seções anteriores. A API precisa estar acessível pela rede local e o firewall do Windows deve permitir as conexões.
3. Na raiz do projeto, execute:

   ```bash
   npm run dev:mobile
   ```

   O script limpa o cache e força o alvo Expo Go (`--go`), pois o projeto também inclui `expo-dev-client`.
4. Confirme que o celular e o computador estão na mesma rede Wi-Fi. Abra o Expo Go no celular e escaneie o QR code exibido pelo Metro. Deixe o terminal do Metro aberto enquanto usa o app.

Se o celular não conseguir abrir o QR code pela rede local, use o modo túnel do Expo. Isso cria uma conexão para o Metro; a URL da API ainda precisa ser acessível pelo celular:

```bash
cd apps/mobile
npx expo start --go --clear --tunnel
```

### Web

Para abrir o app no navegador:

```bash
npm --workspace apps/mobile run web
```

Use `EXPO_PUBLIC_API_URL=http://localhost:3000` no `.env` mobile quando o navegador e a API estiverem no mesmo computador. O Expo mostrará no terminal o endereço local do app.

### iOS (opcional)

Em um Mac com Xcode configurado, execute na raiz:

```bash
npm --workspace apps/mobile run ios
```

## Encerrar os serviços

- Nos terminais da API e do Expo, pressione `Ctrl+C`.
- Para parar o PostgreSQL preservando o volume e os dados locais:

```bash
npm run db:down
```

Para iniciar novamente, use `npm run db:up`.

## Comandos disponíveis

| Comando (na raiz, salvo indicação) | Descrição |
| --- | --- |
| `npm ci` | Instala as dependências travadas no lockfile para todos os workspaces. |
| `npm run setup` | Atalho para `npm ci`. |
| `npm run install:all` | Outro atalho para `npm ci`. |
| `bash scripts/setup.sh` | Verifica Node e Docker, instala dependências e inicia o PostgreSQL; requer Bash. |
| `npm run db:up` | Inicia o PostgreSQL em segundo plano. |
| `npm run db:down` | Para os containers sem remover o volume. |
| `npm run db:logs` | Acompanha os logs do PostgreSQL. |
| `npm run dev:api` | Inicia a API em modo de desenvolvimento. |
| `npm run build:api` | Compila a API TypeScript. |
| `npm run start:api` | Inicia a API compilada em `apps/api/dist`. Compile antes com `npm run build:api`. |
| `npm run dev:mobile` | Inicia o Expo com o cache limpo. |
| `npm --workspace apps/mobile run android` | Compila e instala o app no Android conectado ou emulador. |
| `npm --workspace apps/mobile run ios` | Compila e instala o app no iOS; requer macOS e Xcode. |
| `npm --workspace apps/mobile run web` | Inicia o app no navegador. |
| `npm run build:mobile` | Solicita ao EAS uma build Android do perfil `development`; requer configuração e acesso EAS. |

## Build e publicação (opcionais)

Essas etapas não são necessárias para executar o projeto localmente. Antes de publicar, confira os ambientes, URLs e credenciais de serviço.

### Exportar a versão web

Defina `EXPO_PUBLIC_API_URL` em `apps/mobile/.env` com a URL pública da API, sem barra no final. O guia de exportação também recomenda `EXPO_PUBLIC_DEMO_MODE=true`, mas essa variável não é lida pelo código atual, conforme observado acima. Na pasta `apps/mobile`, gere a pasta `dist`:

```bash
cd apps/mobile
npx expo export -c
```

### Publicar a pasta `dist` na Vercel

O guia do projeto usa a Vercel CLI. Instale-a, entre na conta e vincule a pasta `apps/mobile` ao projeto Vercel existente:

```bash
npm install -g vercel
vercel login
cd apps/mobile
vercel link
```

Durante `vercel link`, selecione a conta e o projeto existente. Depois de exportar a versão web, publique:

```bash
vercel dist --prod
```

### Build Android pelo EAS

O comando `npm run build:mobile` usa o perfil `development` de `apps/mobile/eas.json` e solicita uma build Android pelo EAS. É necessário configurar a conta EAS e estar conectado à internet. O `.easignore` na raiz já exclui dependências, caches, API e pastas de skills que não precisam ir para a build mobile.

No Windows, se uma build EAS falhar com `EPERM` ao criar symlink, o guia Prisma indica ativar o Modo de Desenvolvedor do Windows. O `.easignore` existente já contém exclusões para os diretórios de skills e para `apps/api`.

## Solução de problemas

### A API não conecta ao PostgreSQL

1. Confira se o Docker está aberto e se `docker compose ps` mostra o PostgreSQL saudável.
2. Consulte `npm run db:logs`.
3. Confira `DATABASE_URL` em `apps/api/.env`: host, porta, banco, usuário e senha devem corresponder ao Compose.
4. Confira se o arquivo `.env` está dentro de `apps/api`, não apenas na raiz.

### Android: nenhum dispositivo encontrado ou `emulator` ausente

Se `expo run:android` exibir `No Android connected device found` ou `spawn emulator ENOENT`, o app ainda não começou a compilar: não há emulador/dispositivo disponível e o Windows não encontrou `emulator.exe` no `Path`.

#### Criar e iniciar um emulador

1. Abra o Android Studio e acesse **More Actions > Virtual Device Manager** (em um projeto aberto, **Tools > Device Manager**).
2. Selecione **Create device** ou **+**, escolha um aparelho, como Pixel, e avance.
3. Escolha uma imagem do Android e baixe-a se solicitado; conclua a criação do dispositivo.
4. No Device Manager, clique em **Play** para iniciar o emulador e espere a tela inicial do Android aparecer.

Para compilar este app Expo/React Native, confira também em **Settings > Languages & Frameworks > Android SDK** se o Android SDK Platform 36, Android SDK Build-Tools e Android Emulator estão instalados.

#### Configurar o SDK no Windows

No Android Studio, veja **Android SDK Location** em **Settings > Languages & Frameworks > Android SDK**. O caminho padrão costuma ser `%LOCALAPPDATA%\Android\Sdk`.

Nas variáveis de ambiente do Windows, crie a variável de usuário `ANDROID_HOME` com o caminho real do SDK. Edite `Path` e inclua estas duas pastas:

```text
%ANDROID_HOME%\platform-tools
%ANDROID_HOME%\emulator
```

Feche e reabra o terminal para carregar as variáveis. Com o emulador já aberto, verifique:

```cmd
where adb
where emulator
adb devices
emulator -list-avds
```

`where adb` e `where emulator` devem localizar os executáveis. `adb devices` deve listar o emulador com o estado `device`; `emulator -list-avds` deve listar o AVD criado. Se `where emulator` não encontrar nada, confira se `%ANDROID_HOME%\emulator` foi adicionado ao `Path` e reabra o terminal.

Volte à raiz do projeto e execute novamente:

```cmd
npm --workspace apps/mobile run android
```

#### Usar um celular Android por USB

Ative as Opções do desenvolvedor e a Depuração USB no celular, conecte-o ao computador e aceite a solicitação de depuração que aparecer na tela. Confirme que `adb devices` lista o aparelho com o estado `device`; então rode `npm --workspace apps/mobile run android` na raiz do repositório.

### Erro `NativeModule.RNCNetInfo is null`

O pacote NetInfo já está declarado no projeto; a versão `12.0.1` corresponde à recomendada pelo Expo para o SDK 58. NetInfo também está incluído no Expo Go compatível com esse SDK. Como `expo-dev-client` está instalado, iniciar o Expo sem `--go` seleciona por padrão a development build; o script `npm run dev:mobile` deste projeto força o Expo Go.

1. Pare o Metro atual com `Ctrl+C`.
2. Atualize o Expo Go no celular e confirme que ele é compatível com o SDK 58 do projeto.
3. Na raiz, rode `npm run dev:mobile` e abra o QR code pelo Expo Go. O comando já usa `--go` e limpa o cache.

Se estiver usando uma development build em vez do Expo Go, ela precisa incluir o NetInfo nativo. Nesse caso, gere e instale uma nova build Android com `npm --workspace apps/mobile run android` (emulador ou aparelho USB necessário) ou pelo perfil `development` do EAS.

### O app não alcança a API

1. Confirme que a API está em execução e que `http://localhost:3000/health` responde no computador.
2. Ajuste `EXPO_PUBLIC_API_URL` ao dispositivo: `localhost` para navegador no computador, `10.0.2.2` para emulador Android ou IP local para celular físico.
3. No celular físico, confirme que ambos estão na mesma rede e que o firewall permite a porta 3000.
4. Após editar o `.env`, feche o Expo com `Ctrl+C` e execute `npm run dev:mobile` para limpar o cache e carregar a URL nova.
5. O terminal do Metro também mostra a URL que o app carregou. Se a API estiver hospedada em um plano que suspende serviços ociosos, a primeira resposta pode demorar; confira os logs do serviço hospedado.

### Erro de `PrismaClient` não exportado ou tipos desatualizados

Na raiz, reinstale as dependências e gere novamente o client com a configuração explícita:

```bash
npm ci
cd apps/api
npx prisma generate --config prisma7.config.ts
cd ../..
```

Se o VS Code continuar mostrando tipos antigos, abra a Paleta de Comandos (`Ctrl+Shift+P`) e execute `TypeScript: Restart TS Server`. Confira no terminal o caminho onde o Prisma Client foi gerado.

### Docker não inicia ou porta ocupada

Confira se o Docker Desktop está ativo e se a porta `5432` já está sendo usada por outro PostgreSQL. Se estiver, encerre o outro serviço ou ajuste a porta mapeada no Compose e a URL `DATABASE_URL` da API para usar a mesma porta.

### Resetar o banco local

Os scripts SQL em `database/init/` rodam apenas quando o volume é criado. Para apagar o banco local e iniciar do zero, execute na raiz:

```bash
docker compose down -v
docker compose up -d
```

Isso apaga permanentemente os dados que estavam no volume `postgres_data`.

## Guias do projeto

Os arquivos em `docs/guild/` são referências complementares. Para executar localmente, siga os passos deste README; os documentos abaixo cobrem casos específicos:

- `docs/guild/ResetDaEnv.md`: apontar o app para a API publicada, limpar o cache do Expo e investigar falhas de conexão.
- `docs/guild/ExportarBuildWeb.md`: configurar a URL da API e exportar o app web.
- `docs/guild/AtualizarDistDaVercel.md`: vincular o front à Vercel e publicar `dist`.
- `docs/guild/guia_de_referencia_prisma_orm.md`: regenerar Prisma Client, resolver erros de tipos e symlinks do EAS no Windows.
- `docs/guild/GuiaNotificacoesSmsTwilioNgrok.md`: instalar e configurar o ngrok e a Twilio para envio de alertas via SMS aos contatos de emergência e recebimento de callbacks de entrega.
- `data/local-storage/README.md`: conteúdo e formato dos dados locais do aplicativo.

## Estrutura do projeto

O repositório está organizado como um monorepo npm dividido em dois workspaces principais (`apps/api` e `apps/mobile`), acompanhados pelos scripts de inicialização do banco de dados, catálogos locais e guias técnicos:

```text
Conecta_Projeto/
├── apps/
│   ├── api/                                      # Backend REST e workers assíncronos (Fastify + Prisma 7 + PostgreSQL)
│   │   ├── prisma/
│   │   │   ├── migrations/                       # Histórico de migrações SQL do Prisma
│   │   │   └── schema.prisma                     # Modelagem relacional, enums e índices do PostgreSQL
│   │   ├── prisma7.config.ts                     # Configuração explícita do Prisma 7
│   │   └── src/
│   │       ├── @types/
│   │       │   └── fastify.d.ts                  # Extensões de tipagem do Fastify (ex.: usuário autenticado no request)
│   │       ├── infrastructure/                   # Camada de infraestrutura, banco e integrações externas
│   │       │   ├── database/
│   │       │   │   ├── Prisma.database.ts        # Instância singleton do PrismaClient
│   │       │   │   └── pool.ts                   # Pool de conexões com o PostgreSQL
│   │       │   ├── external/                     # Adaptadores reservados para integrações externas futuras
│   │       │   └── http/
│   │       │       ├── middlewares/
│   │       │       │   └── verifyJwt.ts          # Middleware de validação de token JWT
│   │       │       └── notifications/
│   │       │           ├── evolutionProvider.ts  # Provedor HTTP para envio de WhatsApp via Evolution API
│   │       │           └── twilioProvider.ts     # Provedor SDK Twilio para envio de SMS (E.164 / GSM-7)
│   │       ├── modules/                          # Módulos de domínio (routes -> controller -> service -> repository -> types)
│   │       │   ├── auth/                         # Autenticação, login e emissão de tokens JWT
│   │       │   ├── clients/                      # Cadastro e gerenciamento de perfil do paciente/cliente
│   │       │   ├── emergency-contacts/           # CRUD multi-tenant de contatos de emergência e canal preferencial
│   │       │   ├── measurements/                 # Sincronização de medições clínicas no padrão HL7 FHIR
│   │       │   ├── alerts/                       # Fila de alertas críticos, worker de disparo e webhooks de status
│   │       │   │   ├── alertDispatch.worker.ts   # Worker em background (polling a cada 5s) para WhatsApp e SMS
│   │       │   │   ├── alertSync.repository.ts   # Persistência transacional de contatos, alertas e disparos no sync
│   │       │   │   └── webhooks/                 # Callbacks públicos de entrega (WhatsApp e /webhooks/twilio/status)
│   │       │   └── notifications/                # Estrutura modular reservada para histórico de notificações
│   │       ├── app.ts                            # Configuração da aplicação Fastify, plugins e registro de rotas
│   │       └── server.ts                         # Ponto de entrada: sobe o servidor HTTP e inicia o worker de alertas
│   │
│   └── mobile/                                   # Aplicativo offline-first (React Native / Expo para Android, iOS e Web)
│       ├── assets/                               # Ícones, splash screen e favicon
│       └── src/
│           ├── components/                       # Componentes reutilizáveis (campos clínicos, layout, modal de risco, status de sync)
│           ├── database/                         # Persistência local offline-first com WatermelonDB (SQLite / Web)
│           │   ├── helpers/                      # Repositórios locais e construtor de payloads HL7 FHIR (`fhirBuilder.ts`)
│           │   ├── models/                       # Modelos reativos WatermelonDB (medições, contatos, alertas, disparos, lembretes)
│           │   ├── database.ts                   # Inicialização do banco nativo (SQLite)
│           │   ├── database.web.ts               # Adaptador do banco local para execução na Web
│           │   └── schema.ts                     # Schema das tabelas locais e colunas de controle de sincronização
│           ├── features/                         # Pastas reservadas para modularização futura por domínio (`measurements`, `profile`)
│           ├── hooks/                            # Hooks customizados (`useAutoSync`, `useCadastro`, `useLogin`)
│           ├── routes/
│           │   └── AppNavigator.tsx              # Configuração de navegação entre telas públicas e autenticadas
│           ├── screens/                          # Telas do app (Login, Cadastro, Home, Glicose, Pressão, Histórico, Alarme, Contatos, Perfil, Configurações)
│           ├── services/                         # Comunicação com a API, motor de sync, notificações e storage
│           │   ├── api/                          # Cliente HTTP, configuração de URL base, timeout e chamadas REST
│           │   ├── notifications/                # Agendamento de lembretes locais via Expo Notifications
│           │   ├── storage/                      # Armazenamento de token JWT e dados auxiliares (Mobile e Web)
│           │   ├── sync.ts                       # Orquestrador de sincronização bidirecional (push/pull)
│           │   └── syncMappers.ts                # Conversão de contratos entre WatermelonDB e PostgreSQL + hash de idempotência
│           ├── theme/                            # Tokens de cores, tipografia, espaçamento e folhas de estilo
│           ├── types/                            # Interfaces e tipos TypeScript compartilhados no app
│           └── utils/                            # Validação clínica, referências de glicose, datas e formatação de telefone
│
├── database/
│   ├── init/                                     # Scripts SQL iniciais (`01` a `05`) executados na criação do volume PostgreSQL
│   └── migrations/                               # Migrações SQL auxiliares do banco
├── data/local-storage/                           # Catálogo e manifesto de referência do armazenamento local
├── docs/guild/                                   # Guias complementares (Prisma, Expo, Vercel, Twilio/ngrok)
├── scripts/setup.sh                              # Script Bash para instalar dependências e subir o PostgreSQL
├── docker-compose.yml                            # Definição do container PostgreSQL local
├── package.json                                  # Configuração dos workspaces npm e scripts globais
└── package-lock.json                             # Versões travadas das dependências do monorepo
```

## Modelo Logico do Banco De Dados

```mermaid
---
config:
  layout: elk
---
classDiagram
direction TB
    class Usuario {
	    +varchar(255) id_usuario [PK]
	    +varchar(11) CPF
	    +varchar(255) email
	    +enum status_da_conta
	    +enum tipo_usuario
	    +varchar(255) senha
	    +date data_cadastro
	    +timestamptz created_at
	    +timestamptz updated_at
	    +timestamptz deleted_at
    }

    class UsuarioCliente {
	    +varchar(255) id_cliente [PK]
	    +varchar(255) id_usuario [FK]
	    +varchar(255) nome
	    +varchar(25) telefone
	    +date data_de_nascimento
	    +enum sexo
	    +timestamptz created_at
	    +timestamptz updated_at
	    +timestamptz deleted_at
    }

    class TipoMedicao {
	    +varchar(255) id_tipo_medicao [PK]
	    +varchar(30) nome_medicao
	    +enum unidade_de_medida
	    +enum codigo_loinc
	    +timestamptz created_at
	    +timestamptz updated_at
	    +timestamptz deleted_at
    }

    class LembreteMedicao {
	    +varchar(255) id_lembrete [PK]
	    +varchar(255) id_cliente [FK]
	    +varchar(255) id_tipo_medicao [FK]
	    +time horario_programado
	    +varchar(50) fuso_horario
	    +boolean notificacao_ativa
	    +enum frequencia_dias
	    +int versao
	    +timestamptz created_at
	    +timestamptz updated_at
	    +timestamptz deleted_at
    }

    class EventoMedicao {
	    +varchar(255) id_evento_medicao [PK]
	    +varchar(255) id_cliente [FK]
	    +varchar(255) id_tipo_medicao [FK]
	    +timestamptz data_hora_do_evento
	    +jsonb fhir_observation_payload
	    +timestamptz created_at
	    +timestamptz updated_at
	    +timestamptz deleted_at
    }

    class ContatoDeEmergencia {
	    +varchar(255) id_contato_emergencia [PK]
	    +varchar(255) id_cliente [FK]
	    +varchar(255) nome
	    +varchar(25) telefone
	    +enum parentesco
	    +enum status
	    +enum canal_preferencial
	    +timestamptz created_at
	    +timestamptz updated_at
	    +timestamptz deleted_at
    }

    %% Nova entidade: O Alerta consolidado
    class AlertaMedicao {
	    +varchar(255) id_alerta [PK]
	    +varchar(255) id_evento_medicao [FK]
	    +varchar(500) texto_da_notificacao
	    +timestamptz data_e_hora_geracao
	    +timestamptz created_at
	    +timestamptz updated_at
	    +timestamptz deleted_at
    }

    %% Nova entidade associativa: O Rastreio individualizado por contato
    class EnvioAlerta {
	    +varchar(255) id_envio [PK]
	    +varchar(255) id_alerta [FK]
	    +varchar(255) id_contato_emergencia [FK]
	    +varchar(255) id_mensagem_externa
	    +enum canal_de_comunicacao
	    +enum status_de_envio
	    +timestamptz data_e_hora_do_envio
	    +timestamptz data_e_hora_do_recebimento
	    +timestamptz created_at
	    +timestamptz updated_at
	    +timestamptz deleted_at
    }

	note for EventoMedicao "Payload FHIR (Glicose + Detalhes):
{
	{
  'resourceType': 'Observation',
  'status': 'final',
  'category': [
    {
      'coding': [
        {
          'system': 'http://hl7.org',
          'code': 'laboratory',
          'display': 'Laboratory'
        }
      ]
    }
  ],
  'code': {
    'coding': [
      {
        'system': 'http://loinc.org',
        'code': '41653-7',
        'display': 'Glucose [Mass/volume] in Capillary blood by Glucometer'
      }
    ],
    'text': 'Glicose Capilar'
  },
  'subject': {
    'reference': 'Patient/id-do-paciente'
  },
  'effectiveDateTime': '2026-11-04T16:50:00-03:00',
  'extension': [
    {
      'url': 'http://seu-app.com/fhir/contexto-medicao',
      'valueString': 'Em Jejum'
    },
    {
      'url': 'http://seu-app.com/fhir/medicamento-tomado-antes',
      'valueBoolean': false
    }
  ],
  'valueQuantity': {
    'value': 115,
    'unit': 'mg/dL',
    'system': 'http://unitsofmeasure.org',
    'code': 'mg/dL'
  }
}
}"
	note for EventoMedicao "Payload FHIR (Pressão Arterial + Detalhes):
{
 {
  'resourceType': 'Observation',
  'status': 'final',
  'category': [
    {
      'coding': [
        {
          'system': 'http://hl7.org',
          'code': 'vital-signs',
          'display': 'Vital Signs'
        }
      ]
    }
  ],
  'code': {
    'coding': [
      {
        'system': 'http://loinc.org',
        'code': '85354-9',
        'display': 'Blood pressure panel with all daily measurements'
      }
    ]
  },
  'subject': {
    'reference': 'Patient/id-do-paciente-aqui'
  },
  'effectiveDateTime': '2026-11-04T16:30:00-03:00',
  'method': {
    'coding': [
      {
        'system': 'http://snomed.info',
        'code': '466086009',
        'display': 'Automatic inflation electronic sphygmomanometer, wrist'
      }
    ],
    'text': 'Aparelho de Pulso'
  },
  'extension': [
    {
      'url': 'http://seu-app.com/fhir/estado-emocional',
      'valueString': 'Calmo'
    },
    {
      'url': 'http://seu-app.com/fhir/repouso-previo',
      'valueBoolean': true
    }
  ],
  'component': [
    {
      'code': {
        'coding': [
          {
            'system': 'http://loinc.org',
            'code': '8480-6',
            'display': 'Systolic blood pressure'
          }
        ]
      },
      'valueQuantity': {
        'value': 125,
        'unit': 'mmHg',
        'system': 'http://unitsofmeasure.org',
        'code': 'mm[Hg]'
      }
    },
    {
      'code': {
        'coding': [
          {
            'system': 'http://loinc.org',
            'code': '8462-4',
            'display': 'Diastolic blood pressure'
          }
        ]
      },
      'valueQuantity': {
        'value': 85,
        'unit': 'mmHg',
        'system': 'http://unitsofmeasure.org',
        'code': 'mm[Hg]'
      }
    }
  ]
}
}"

    Usuario <|-- UsuarioCliente : ISA
    UsuarioCliente "1" --> "1..*" ContatoDeEmergencia : Cadastra
    
    TipoMedicao "1" --> "0..*" LembreteMedicao : Define o tipo do lembrete
    TipoMedicao "1" --> "0..*" EventoMedicao : Classifica o Evento
    UsuarioCliente "1" --> "0..*" EventoMedicao : Dono do Evento (Write Model)
    UsuarioCliente "1" --> "0..*" LembreteMedicao : Configura

    %% Relacionamentos atualizados para o fluxo de notificação
    EventoMedicao "1" --> "0..1" AlertaMedicao : Dispara anomalia
    AlertaMedicao "1" --> "1..*" EnvioAlerta : Desdobra-se em disparos
    ContatoDeEmergencia "1" --> "0..*" EnvioAlerta : Recebe notificação
```

## Digrama Entidade Relacional

```mermaid
erDiagram
    USUARIO ||--o| USUARIO_CLIENTE : "especializa (ISA)"
    USUARIO_CLIENTE ||--|{ CONTATO_DE_EMERGENCIA : "cadastra"
    USUARIO_CLIENTE ||--o{ LEMBRETE_MEDICAO : "configura"
    TIPO_MEDICAO ||--o{ LEMBRETE_MEDICAO : "define tipo de"
    USUARIO_CLIENTE ||--o{ EVENTO_MEDICAO : "registra"
    TIPO_MEDICAO ||--o{ EVENTO_MEDICAO : "classifica"
    EVENTO_MEDICAO ||--o| ALERTA_MEDICAO : "dispara"
    ALERTA_MEDICAO ||--|{ ENVIO_ALERTA : "desdobra-se em"
    CONTATO_DE_EMERGENCIA ||--o{ ENVIO_ALERTA : "recebe"

    USUARIO {
        texto id_usuario PK
        texto CPF UK
        texto email UK
        texto senha
        texto status_da_conta
        texto tipo_usuario
        data data_cadastro
    }

    USUARIO_CLIENTE {
        texto id_cliente PK
        texto nome
        texto telefone
        data data_de_nascimento
        texto sexo
    }

    CONTATO_DE_EMERGENCIA {
        texto id_contato_emergencia PK
        texto nome
        texto telefone
        texto parentesco
        texto status
        texto canal_preferencial
    }

    TIPO_MEDICAO {
        texto id_tipo_medicao PK
        texto nome_medicao UK
        texto unidade_de_medida
        texto codigo_loinc
    }

    LEMBRETE_MEDICAO {
        texto id_lembrete PK
        hora horario_programado
        texto fuso_horario
        booleano notificacao_ativa
        texto frequencia_dias
    }

    EVENTO_MEDICAO {
        texto id_evento_medicao PK
        data_hora data_hora_do_evento
        json fhir_observation_payload
    }

    ALERTA_MEDICAO {
        texto id_alerta PK
        texto texto_da_notificacao
        data_hora data_e_hora_geracao
    }

    ENVIO_ALERTA {
        texto id_envio PK
        texto canal_de_comunicacao
        texto status_de_envio
        data_hora data_e_hora_do_envio
        data_hora data_e_hora_do_recebimento
    }
```

## Sobre a equipe
ela foi divida em tres partes

| Nome | Função | Responcabilidade |
| --- | --- | --- |
| Thomas Cassio | Líder da equipe, Back-end, Banco de dados e documentação.  |Elaboração da documentação principal do projeto, e a estruturação do projeto no Back-end e banco de dados. | 
| Enzo Felippo | Back-end, Tester, Cibersegurança  | Validação e criação de funcionalidades do Back-end com o tratamento dos dados e erros.  |
| Gabriela Silva | Desing e documentação | Prototipação das telas de sistema, e criação e melhoria nas documentações. |
| Bruna Abreu | Front-end, documentação e entrevistas  | Criação das telas de usuário e do sistema e melhoria da Persona UX com entrevistas com o nosso público-alvo. |
| Karol Ortiz  | Front-end, Desing System  | Elaboração do desing e criação das telas do usuário além de constantes melhorias do sistema |

## Critérios de Aceite do MVP

Para que a solução **Alerta Saúde (`Conecta_Projeto`)** seja considerada apta como Produto Mínimo Viável (MVP), todos os itens abaixo devem estar implementados, testados e validados sem falhas bloqueantes:

### 1. Escopo Funcional

- **Autenticação e Conta (`RF01`)**
  - [X] Cadastro de usuário funcional com validação de CPF válido, e-mail e senha.
  - [X] Login funcional com e-mail/CPF e senha, retornando token de autenticação JWT.
  - [ ] Fluxo de recuperação de senha ("Esqueci a senha") operacional.

- **Registro de Medições Clínicas (`RF02`)**
  - [X] Registro manual de medições de glicemia (com contexto de refeição) e pressão arterial (sistólica e diastólica).
  - [X] Classificação automática das medições de acordo com as faixas de referência clínica (SBD/SBC).
  - [X] Exibição de alerta/mensagem de confirmação na interface sempre que o valor inserido representar risco clínico.
  - [X] Visualização centralizada do histórico de medições registradas.

- **Contatos de Emergência e Alertas de Risco (`RF03`)**
  - [X] Cadastro, listagem e exclusão de contatos de emergência vinculados ao usuário, com escolha do canal preferencial (`SMS` via Twilio ou `WhatsApp` via Evolution API).
  - [X] Disparo automático de alerta aos contatos de emergência ativos quando uma medição crítica/de risco for registrada.

- **Lembretes Diários (`RF04`)**
  - [X] Configuração, agendamento e disparo de notificações locais diárias para lembrar horários de medição.

- **Operação Offline-First e Sincronização (`RF05`)**
  - [X] Persistência local no dispositivo via WatermelonDB (SQLite), permitindo registrar medições e enfileirar alertas mesmo sem conexão com a internet.
  - [X] Sincronização bidirecional automática com a API (Fastify) e o PostgreSQL assim que a conexão for restabelecida, sem duplicidade de registros.

### 2. Requisitos Não Funcionais, Arquitetura e Segurança

- **Desempenho (`RNF01`)**
  - [X] Tempo de resposta das operações locais e das requisições à API inferior a 3 segundos.

- **Usabilidade e Acessibilidade (`RNF03`)**
  - [X] Execução estável em dispositivos móveis (Android).
  - [X] Interface limpa, intuitiva, com alto contraste e tipografia legível voltada ao público adulto e idoso.

- **Segurança, Privacidade e Padrões (`RNF02`, `RNF04`)**
  - [X] Senhas armazenadas com criptografia (hash seguro) no banco de dados.
  - [X] Rotas privadas protegidas por JWT e isolamento por usuário (o paciente acessa e modifica apenas seus próprios dados).
  - [X] Queries executadas via ORM (Prisma) com proteção contra SQL Injection.
  - [X] Medições estruturadas no padrão internacional **HL7 FHIR** (`Observation`) e códigos **LOINC**.
