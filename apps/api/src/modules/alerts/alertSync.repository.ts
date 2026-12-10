import { PrismaClient, Prisma } from '@prisma/client';

type CanalComunicacao = 'WHATSAPP' | 'SMS';
type StatusContato = 'ATIVO' | 'INATIVO';

export interface SyncContatoPayload {
  id: string;
  cliente_id: string;
  nome: string;
  telefone: string;
  parentesco: string;
  canal_preferencial?: string | null;
  status?: string | null;
}

export interface SyncContatosAlertasPayload {
  emergency_contacts?: {
    created?: SyncContatoPayload[];
    updated?: SyncContatoPayload[];
    deleted?: string[];
  };
  alerts?: {
    created?: Array<{
      id: string;
      evento_medicao_id: string;
      texto_notificacao: string;
      data_hora_geracao: number;
    }>;
  };
  alert_dispatches?: {
    created?: Array<{
      id: string;
      alerta_id: string;
      contato_emergencia_id: string;
      canal_comunicacao?: string | null;
      status_envio?: string | null;
    }>;
  };
}

function normalizarCanalComunicacao(canal?: string | null): CanalComunicacao {
  if (canal && canal.trim().toUpperCase() === 'SMS') {
    return 'SMS';
  }
  return 'WHATSAPP';
}

function normalizarStatusContato(status?: string | null): StatusContato {
  if (status && status.trim().toUpperCase() === 'INATIVO') {
    return 'INATIVO';
  }
  return 'ATIVO';
}

export function montarOperacoesSyncAlertas(
  prisma: PrismaClient,
  changes: SyncContatosAlertasPayload,
  idCliente?: string,
): Prisma.PrismaPromise<unknown>[] {
  const operacoes: Prisma.PrismaPromise<unknown>[] = [];
  const agora = new Date();
  const mapaCanalPorContato = new Map<string, CanalComunicacao>();

  // 1. Contatos de emergência criados no app
  const contatosCriados = changes.emergency_contacts?.created ?? [];
  for (const c of contatosCriados) {
    const clienteIdResolvido = idCliente ?? c.cliente_id;
    const canal = normalizarCanalComunicacao(c.canal_preferencial);
    const status = normalizarStatusContato(c.status);

    mapaCanalPorContato.set(c.id, canal);

    operacoes.push(
      prisma.contato_de_emergencia.upsert({
        where: { id_contato_emergencia: c.id },
        update: {
          nome: c.nome,
          telefone: c.telefone,
          parentesco: c.parentesco as any,
          canal_preferencial: canal,
          status,
          deleted_at: null,
          updated_at: agora,
        },
        create: {
          id_contato_emergencia: c.id,
          id_cliente: clienteIdResolvido,
          nome: c.nome,
          telefone: c.telefone,
          parentesco: c.parentesco as any,
          canal_preferencial: canal,
          status,
        },
      }),
    );
  }

  // Contatos de emergência atualizados no app
  const contatosAtualizados = changes.emergency_contacts?.updated ?? [];
  for (const c of contatosAtualizados) {
    const canal = normalizarCanalComunicacao(c.canal_preferencial);
    const status = normalizarStatusContato(c.status);

    mapaCanalPorContato.set(c.id, canal);

    operacoes.push(
      prisma.contato_de_emergencia.updateMany({
        where: {
          id_contato_emergencia: c.id,
          ...(idCliente ? { id_cliente: idCliente } : {}),
          deleted_at: null,
        },
        data: {
          nome: c.nome,
          telefone: c.telefone,
          parentesco: c.parentesco as any,
          canal_preferencial: canal,
          status,
          updated_at: agora,
        },
      }),
    );
  }

  // Contatos removidos no app (soft delete)
  const contatosRemovidos = changes.emergency_contacts?.deleted ?? [];
  const setContatosRemovidos = new Set(contatosRemovidos);

  if (contatosRemovidos.length > 0) {
    operacoes.push(
      prisma.contato_de_emergencia.updateMany({
        where: {
          id_contato_emergencia: { in: contatosRemovidos },
          ...(idCliente ? { id_cliente: idCliente } : {}),
          deleted_at: null,
        },
        data: { deleted_at: agora, updated_at: agora, status: 'INATIVO' },
      }),
    );
  }

  // 2. Alertas gerados em medições críticas (deve rodar após eventoMedicao.createMany)
  const alertasCriados = changes.alerts?.created ?? [];
  if (alertasCriados.length > 0) {
    operacoes.push(
      prisma.alerta_medicao.createMany({
        data: alertasCriados.map((a) => ({
          id_alerta: a.id,
          id_evento_medicao: a.evento_medicao_id,
          texto_da_notificacao: a.texto_notificacao,
          data_e_hora_geracao: new Date(a.data_hora_geracao),
        })),
        skipDuplicates: true,
      }),
    );
  }

  // 3. Disparos individuais enviados explicitamente pelo app (entram como 'PENDENTE' para o Worker)
  const enviosCriados = (changes.alert_dispatches?.created ?? []).filter(
    (e) => !setContatosRemovidos.has(e.contato_emergencia_id),
  );

  if (enviosCriados.length > 0) {
    operacoes.push(
      prisma.envio_alerta.createMany({
        data: enviosCriados.map((e) => {
          const canalResolvido = e.canal_comunicacao
            ? normalizarCanalComunicacao(e.canal_comunicacao)
            : (mapaCanalPorContato.get(e.contato_emergencia_id) ?? 'WHATSAPP');

          return {
            id_envio: e.id,
            id_alerta: e.alerta_id,
            id_contato_emergencia: e.contato_emergencia_id,
            canal_de_comunicacao: canalResolvido,
            status_de_envio: 'PENDENTE',
          };
        }),
        skipDuplicates: true,
      }),
    );
  }

  // 4. Garantia de fila: para todo alerta sincronizado, cria disparos pendentes para contatos ativos
  // do cliente que ainda não tenham sido enfileirados (respeitando canal_preferencial: SMS ou WHATSAPP)
  if (alertasCriados.length > 0 && idCliente) {
    const idsAlertas = alertasCriados.map((a) => a.id);

    operacoes.push(
      prisma.$executeRaw`
        INSERT INTO envio_alerta (
          id_envio,
          id_alerta,
          id_contato_emergencia,
          canal_de_comunicacao,
          status_de_envio,
          created_at,
          updated_at
        )
        SELECT
          gen_random_uuid()::text,
          a.id_alerta,
          c.id_contato_emergencia,
          c.canal_preferencial,
          'PENDENTE'::status_envio_enum,
          NOW(),
          NOW()
        FROM alerta_medicao a
        INNER JOIN contato_de_emergencia c
          ON c.id_cliente = ${idCliente}
         AND c.status = 'ATIVO'::status_contato_enum
         AND c.deleted_at IS NULL
        WHERE a.id_alerta IN (${Prisma.join(idsAlertas)})
          AND NOT EXISTS (
            SELECT 1
            FROM envio_alerta e
            WHERE e.id_alerta = a.id_alerta
              AND e.id_contato_emergencia = c.id_contato_emergencia
              AND e.deleted_at IS NULL
          );
      `,
    );
  }

  return operacoes;
}