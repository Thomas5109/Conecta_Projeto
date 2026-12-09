##Fluxo de Alertas e Notificações

Visão Geral (Transactional Outbox Pattern)O módulo de alertas do backend (apps/api/src/modules/alerts/) implementa o padrão Transactional Outbox sobre o PostgreSQL para garantir que nenhuma crise clínica deixe de ser notificada por instabilidade de rede no celular ou lentidão na API do WhatsApp:   

Ingestão Síncrona (alertaSync.repository.ts): Grava os contatos, o alerta e a intenção de envio (status_de_envio = 'PENDENTE') na mesma transação da medição e responde rápido ao aplicativo.

Processamento Assíncrono (alertDispatch.worker.ts): Um worker em segundo plano faz polling no banco, consome os registros 'PENDENTE' e dispara as mensagens via FlareSend.Confirmação Externa (alertWebhook.*): Um endpoint público recebe o callback da FlareSend quando o WhatsApp confirma a entrega no aparelho do contato de emergência.

sequenceDiagram
    autonumber
    actor Paciente as App Mobile (WatermelonDB)
    participant Sync as POST /sync + alertaSync.repository
    participant DB as PostgreSQL
    participant Worker as alertDispatch.worker (Polling 4s)
    participant Flare as API FlareSend (WhatsApp)
    participant Webhook as POST /webhooks/flaresend + alertWebhook

    Paciente->>Sync: PUSH (medição crítica + alerta + envio PENDENTE)
    Sync->>DB: Transação Atômica (evento_medicao, alerta_medicao, envio_alerta)
    DB-->>Sync: Commit OK
    Sync-->>Paciente: 200 OK (App liberado)

    loop A cada 10 segundos
        Worker->>DB: UPDATE ... FOR UPDATE SKIP LOCKED (PENDENTE -> PROCESSANDO)
        DB-->>Worker: Retorna lote (telefone + texto_da_notificacao)
        Worker->>Flare: POST /message/sendText/{instance}
        Flare-->>Worker: 200 OK (retorna id_mensagem_externa)
        Worker->>DB: UPDATE envio_alerta (status = ENVIADO, id_mensagem_externa)
    end

    Note over Flare,Webhook: WhatsApp entrega a mensagem no celular do contato
    Flare->>Webhook: POST /webhooks/flaresend (ACK / DELIVERED)
    Webhook->>DB: UPDATE envio_alerta WHERE id_mensagem_externa (status = ENTREGUE)