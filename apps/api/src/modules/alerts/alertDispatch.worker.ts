// apps/api/src/modules/alerts/alertDispatch.worker.ts
import { PrismaClient } from '@prisma/client';
import { enviarMensagemEvolution } from '../../infrastructure/http/notifications/evolutionProvider.js';

interface EnvioCapturadoRow {
  id_envio: string;
  telefone: string;
  nome_contato: string;
  texto_da_notificacao: string;
}

const INTERVALO_POLLING_MS = 5_000; // Verifica a fila a cada 4 segundos
const TAMANHO_LOTE = 10;

let timerPolling: NodeJS.Timeout | null = null;
let emExecucao = false;

async function capturarLotePendente(
  prisma: PrismaClient,
): Promise<EnvioCapturadoRow[]> {
  return prisma.$queryRaw<EnvioCapturadoRow[]>`
    WITH lote AS (
      SELECT e.id_envio
      FROM envio_alerta e
      WHERE e.status_de_envio = 'PENDENTE'::status_envio_enum
        AND e.canal_de_comunicacao = 'WHATSAPP'::canal_comunicacao_enum
        AND e.deleted_at IS NULL
      ORDER BY e.created_at ASC
      LIMIT ${TAMANHO_LOTE}
      FOR UPDATE SKIP LOCKED
    )
    UPDATE envio_alerta e
    SET
      status_de_envio = 'PROCESSANDO'::status_envio_enum,
      updated_at = NOW()
    FROM lote, alerta_medicao a, contato_de_emergencia c
    WHERE e.id_envio = lote.id_envio
      AND a.id_alerta = e.id_alerta
      AND c.id_contato_emergencia = e.id_contato_emergencia
      AND c.status = 'ATIVO'::status_contato_enum
      AND c.deleted_at IS NULL
    RETURNING
      e.id_envio,
      c.telefone,
      c.nome AS nome_contato,
      a.texto_da_notificacao;
  `;
}

async function processarCicloAlertas(prisma: PrismaClient): Promise<void> {
  if (emExecucao) return;
  emExecucao = true;

  try {
    const pendentes = await capturarLotePendente(prisma);
    if (pendentes.length === 0) return;

    for (const item of pendentes) {
      try {
        const idExterno = await enviarMensagemEvolution({
          telefone: item.telefone,
          mensagem: item.texto_da_notificacao,
        });

        await prisma.envio_alerta.update({
          where: { id_envio: item.id_envio },
          data: {
            status_de_envio: 'ENVIADO',
            data_e_hora_do_envio: new Date(),
            id_mensagem_externa: idExterno,
          },
        });

        console.log(
          `[WorkerAlertas] WhatsApp enviado para ${item.nome_contato} (envio: ${item.id_envio})`,
        );
      } catch (erroEnvio) {
        console.error(
          `[WorkerAlertas] Falha ao enviar para ${item.nome_contato} (envio: ${item.id_envio}):`,
          erroEnvio,
        );

        await prisma.envio_alerta.update({
          where: { id_envio: item.id_envio },
          data: {
            status_de_envio: 'FALHA',
          },
        });
      }
    }


  } catch (erroPolling) {
    console.error('[WorkerAlertas] Erro ao consultar fila de envios:', erroPolling);
  } finally {
    emExecucao = false;
  }
}

export function iniciarWorkerAlertas(prisma: PrismaClient): void {
  if (timerPolling) return;

  console.log(
    `[WorkerAlertas] Polling iniciado (intervalo: ${INTERVALO_POLLING_MS}ms)`,
  );

  // Executa uma primeira verificação imediata ao subir o servidor
  void processarCicloAlertas(prisma);

  timerPolling = setInterval(() => {
    void processarCicloAlertas(prisma);
  }, INTERVALO_POLLING_MS);
}

export function pararWorkerAlertas(): void {
  if (timerPolling) {
    clearInterval(timerPolling);
    timerPolling = null;
    console.log('[WorkerAlertas] Polling encerrado.');
  }
}