import { PrismaClient, Prisma } from '@prisma/client';

type CanalComunicacao = 'WHATSAPP' | 'SMS';
type StatusContato = 'ATIVO' | 'INATIVO';
type ParentescoContato = Prisma.contato_de_emergenciaUncheckedCreateInput['parentesco'];

export type EstrategiaAlertaOrfao = 'descartar' | 'rejeitar';

export interface SyncEventoMedicaoRef {
  readonly id_evento_medicao?: string;
  readonly id?: string;
}

export interface SyncContatoPayload {
  readonly id: string;
  readonly cliente_id: string;
  readonly nome: string;
  readonly telefone: string;
  readonly parentesco: string;
  readonly canal_preferencial?: string | null;
  readonly status?: string | null;
}

export interface SyncAlertaCriadoPayload {
  readonly id: string;
  readonly evento_medicao_id: string;
  readonly texto_notificacao: string;
  readonly data_hora_geracao: number;
}

export interface SyncDisparoCriadoPayload {
  readonly id: string;
  readonly alerta_id: string;
  readonly contato_emergencia_id: string;
  readonly canal_comunicacao?: string | null;
  readonly status_envio?: string | null;
}

export interface SyncContatosAlertasPayload {
  readonly evento_medicao?: {
    readonly created?: readonly SyncEventoMedicaoRef[];
    readonly deleted?: readonly string[];
  };
  readonly emergency_contacts?: {
    readonly created?: readonly SyncContatoPayload[];
    readonly updated?: readonly SyncContatoPayload[];
    readonly deleted?: readonly string[];
  };
  readonly alerts?: {
    readonly created?: readonly SyncAlertaCriadoPayload[];
  };
  readonly alert_dispatches?: {
    readonly created?: readonly SyncDisparoCriadoPayload[];
  };
}

export interface OpcoesSyncAlertas {
  readonly idsEventosCriadosNoLote?: Iterable<string>;
  readonly estrategiaOrfaos?: EstrategiaAlertaOrfao;
}

export interface DetalheErroValidacaoSync {
  readonly field: string;
  readonly message: string;
  readonly code: string;
}

export class ErroValidacaoSyncAlerta extends Error {
  readonly statusCode = 422;
  readonly code = 'validation_error';
  readonly details: readonly DetalheErroValidacaoSync[];

  constructor(mensagem: string, details: readonly DetalheErroValidacaoSync[]) {
    super(mensagem);
    this.name = 'ErroValidacaoSyncAlerta';
    this.details = details;
  }

  toResponseBody() {
    return {
      error: {
        code: this.code,
        message: this.message,
        details: this.details,
      },
    };
  }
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

function extrairIdsEventosCriadosNoLote(
  changes: SyncContatosAlertasPayload,
  idsExtras?: Iterable<string>,
): Set<string> {
  const idsExcluidosNoLote = new Set(
    (changes.evento_medicao?.deleted ?? []).map(String),
  );
  const idsCriados = new Set<string>();

  for (const evento of changes.evento_medicao?.created ?? []) {
    const id = String(evento.id_evento_medicao ?? evento.id ?? '').trim();
    if (id && !idsExcluidosNoLote.has(id)) {
      idsCriados.add(id);
    }
  }

  if (idsExtras) {
    for (const idExtra of idsExtras) {
      const id = String(idExtra).trim();
      if (id && !idsExcluidosNoLote.has(id)) {
        idsCriados.add(id);
      }
    }
  }

  return idsCriados;
}

async function resolverIdsEventosMedicaoValidos(
  prisma: PrismaClient,
  alertasCriados: readonly SyncAlertaCriadoPayload[],
  idsCriadosNoLote: ReadonlySet<string>,
  idCliente?: string,
): Promise<Set<string>> {
  const idsValidos = new Set<string>(idsCriadosNoLote);
  const idsParaConsultarNoBanco = Array.from(
    new Set(
      alertasCriados
        .map((alerta) => String(alerta.evento_medicao_id).trim())
        .filter((id) => id.length > 0 && !idsValidos.has(id)),
    ),
  );

  if (idsParaConsultarNoBanco.length === 0) {
    return idsValidos;
  }

  const eventosExistentes = await prisma.eventoMedicao.findMany({
    where: {
      id_evento_medicao: { in: idsParaConsultarNoBanco },
      deleted_at: null,
      ...(idCliente ? { id_cliente: idCliente } : {}),
    },
    select: { id_evento_medicao: true },
  });

  for (const evento of eventosExistentes) {
    idsValidos.add(evento.id_evento_medicao);
  }

  return idsValidos;
}

function filtrarAlertasComEventoValido(
  alertasCriados: readonly SyncAlertaCriadoPayload[],
  idsEventosValidos: ReadonlySet<string>,
  estrategiaOrfaos: EstrategiaAlertaOrfao,
): SyncAlertaCriadoPayload[] {
  const alertasValidos: SyncAlertaCriadoPayload[] = [];
  const alertasOrfaos: SyncAlertaCriadoPayload[] = [];

  for (const alerta of alertasCriados) {
    if (idsEventosValidos.has(String(alerta.evento_medicao_id).trim())) {
      alertasValidos.push(alerta);
    } else {
      alertasOrfaos.push(alerta);
    }
  }

  if (alertasOrfaos.length === 0) {
    return alertasValidos;
  }

  if (estrategiaOrfaos === 'rejeitar') {
    const details: DetalheErroValidacaoSync[] = alertasOrfaos.map((alerta) => ({
      field: 'changes.alerts.created.evento_medicao_id',
      message: `O evento de medição pai (${alerta.evento_medicao_id}) não existe ou foi removido.`,
      code: 'parent_measurement_not_found',
    }));

    throw new ErroValidacaoSyncAlerta(
      'Não foi possível sincronizar alertas vinculados a medições inexistentes.',
      details,
    );
  }

  console.warn(
    '[SYNC-ALERTS] Descartando alertas órfãos cujo evento_medicao_id não existe:',
    alertasOrfaos.map((alerta) => ({
      id_alerta: alerta.id,
      evento_medicao_id: alerta.evento_medicao_id,
    })),
  );

  return alertasValidos;
}

async function resolverIdsAlertasValidos(
  prisma: PrismaClient,
  enviosCriados: readonly SyncDisparoCriadoPayload[],
  alertasValidosNoLote: readonly SyncAlertaCriadoPayload[],
): Promise<Set<string>> {
  const idsAlertasValidos = new Set(
    alertasValidosNoLote.map((alerta) => String(alerta.id).trim()),
  );

  const idsParaConsultarNoBanco = Array.from(
    new Set(
      enviosCriados
        .map((envio) => String(envio.alerta_id).trim())
        .filter((id) => id.length > 0 && !idsAlertasValidos.has(id)),
    ),
  );

  if (idsParaConsultarNoBanco.length === 0) {
    return idsAlertasValidos;
  }

  const alertasExistentes = await prisma.alerta_medicao.findMany({
    where: {
      id_alerta: { in: idsParaConsultarNoBanco },
    },
    select: { id_alerta: true },
  });

  for (const alerta of alertasExistentes) {
    idsAlertasValidos.add(alerta.id_alerta);
  }

  return idsAlertasValidos;
}

function montarOperacoesContatosEmergencia(
  prisma: PrismaClient,
  changes: SyncContatosAlertasPayload,
  agora: Date,
  idCliente?: string,
): {
  operacoes: Prisma.PrismaPromise<unknown>[];
  mapaCanalPorContato: Map<string, CanalComunicacao>;
  setContatosRemovidos: Set<string>;
} {
  const operacoes: Prisma.PrismaPromise<unknown>[] = [];
  const mapaCanalPorContato = new Map<string, CanalComunicacao>();

  for (const contato of changes.emergency_contacts?.created ?? []) {
    const clienteIdResolvido = idCliente ?? contato.cliente_id;
    const canal = normalizarCanalComunicacao(contato.canal_preferencial);
    const status = normalizarStatusContato(contato.status);
    const parentesco = contato.parentesco as ParentescoContato;

    mapaCanalPorContato.set(contato.id, canal);

    operacoes.push(
      prisma.contato_de_emergencia.upsert({
        where: { id_contato_emergencia: contato.id },
        update: {
          nome: contato.nome,
          telefone: contato.telefone,
          parentesco,
          canal_preferencial: canal,
          status,
          deleted_at: null,
          updated_at: agora,
        },
        create: {
          id_contato_emergencia: contato.id,
          id_cliente: clienteIdResolvido,
          nome: contato.nome,
          telefone: contato.telefone,
          parentesco,
          canal_preferencial: canal,
          status,
        },
      }),
    );
  }

  for (const contato of changes.emergency_contacts?.updated ?? []) {
    const canal = normalizarCanalComunicacao(contato.canal_preferencial);
    const status = normalizarStatusContato(contato.status);
    const parentesco = contato.parentesco as ParentescoContato;

    mapaCanalPorContato.set(contato.id, canal);

    operacoes.push(
      prisma.contato_de_emergencia.updateMany({
        where: {
          id_contato_emergencia: contato.id,
          ...(idCliente ? { id_cliente: idCliente } : {}),
          deleted_at: null,
        },
        data: {
          nome: contato.nome,
          telefone: contato.telefone,
          parentesco,
          canal_preferencial: canal,
          status,
          updated_at: agora,
        },
      }),
    );
  }

  const contatosRemovidos = [...(changes.emergency_contacts?.deleted ?? [])];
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

  return { operacoes, mapaCanalPorContato, setContatosRemovidos };
}

export async function montarOperacoesSyncAlertas(
  prisma: PrismaClient,
  changes: SyncContatosAlertasPayload,
  idCliente?: string,
  opcoes: OpcoesSyncAlertas = {},
): Promise<Prisma.PrismaPromise<unknown>[]> {
  const agora = new Date();
  const estrategiaOrfaos = opcoes.estrategiaOrfaos ?? 'descartar';

  const { operacoes, mapaCanalPorContato, setContatosRemovidos } =
    montarOperacoesContatosEmergencia(prisma, changes, agora, idCliente);

  const alertasBrutos = changes.alerts?.created ?? [];
  let alertasValidos: SyncAlertaCriadoPayload[] = [];

  if (alertasBrutos.length > 0) {
    const idsEventosCriadosNoLote = extrairIdsEventosCriadosNoLote(
      changes,
      opcoes.idsEventosCriadosNoLote,
    );
    const idsEventosValidos = await resolverIdsEventosMedicaoValidos(
      prisma,
      alertasBrutos,
      idsEventosCriadosNoLote,
      idCliente,
    );

    alertasValidos = filtrarAlertasComEventoValido(
      alertasBrutos,
      idsEventosValidos,
      estrategiaOrfaos,
    );
  }

  if (alertasValidos.length > 0) {
    operacoes.push(
      prisma.alerta_medicao.createMany({
        data: alertasValidos.map((alerta) => ({
          id_alerta: alerta.id,
          id_evento_medicao: alerta.evento_medicao_id,
          texto_da_notificacao: alerta.texto_notificacao,
          data_e_hora_geracao: new Date(alerta.data_hora_geracao),
        })),
        skipDuplicates: true,
      }),
    );
  }

  const enviosBrutos = (changes.alert_dispatches?.created ?? []).filter(
    (envio) => !setContatosRemovidos.has(envio.contato_emergencia_id),
  );

  if (enviosBrutos.length > 0) {
    const idsAlertasValidos = await resolverIdsAlertasValidos(
      prisma,
      enviosBrutos,
      alertasValidos,
    );
    const enviosValidos = enviosBrutos.filter((envio) =>
      idsAlertasValidos.has(String(envio.alerta_id).trim()),
    );

    if (enviosValidos.length > 0) {
      operacoes.push(
        prisma.envio_alerta.createMany({
          data: enviosValidos.map((envio) => {
            const canalResolvido = envio.canal_comunicacao
              ? normalizarCanalComunicacao(envio.canal_comunicacao)
              : (mapaCanalPorContato.get(envio.contato_emergencia_id) ?? 'WHATSAPP');

            return {
              id_envio: envio.id,
              id_alerta: envio.alerta_id,
              id_contato_emergencia: envio.contato_emergencia_id,
              canal_de_comunicacao: canalResolvido,
              status_de_envio: 'PENDENTE',
            };
          }),
          skipDuplicates: true,
        }),
      );
    }
  }

  if (alertasValidos.length > 0 && idCliente) {
    const idsAlertas = alertasValidos.map((alerta) => alerta.id);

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