export interface SyncTableChanges<T = Record<string, unknown>> {
  readonly created: T[];
  readonly updated: T[];
  readonly deleted: string[];
}

export interface PushBackendPayload {
  push_id: string;
  last_pulled_at: number | null;
  changes: {
    evento_medicao: SyncTableChanges<ReturnType<typeof mapearMedicaoLocalParaServidor>>;
    emergency_contacts: SyncTableChanges<ReturnType<typeof mapearContatoLocalParaServidor>>;
    alerts: SyncTableChanges<ReturnType<typeof mapearAlertaLocalParaServidor>>;
    alert_dispatches: SyncTableChanges<ReturnType<typeof mapearDisparoLocalParaServidor>>;
  };
}

export function criarTabelaVazia<T = Record<string, unknown>>(): SyncTableChanges<T> {
  return { created: [], updated: [], deleted: [] };
}

function normalizarFhirPressao(fhir: Record<string, unknown>): Record<string, unknown> {
  if (!fhir || typeof fhir !== 'object') return fhir;

  const fhirAtualizado: Record<string, unknown> = { ...fhir };

  if (fhirAtualizado.valueQuantity && typeof fhirAtualizado.valueQuantity === 'object') {
    fhirAtualizado.valueQuantity = {
      ...(fhirAtualizado.valueQuantity as Record<string, unknown>),
      unit: 'mm[Hg]',
      code: 'mm[Hg]',
    };
  }

  if (Array.isArray(fhirAtualizado.component)) {
    fhirAtualizado.component = fhirAtualizado.component.map((comp) => {
      if (!comp || typeof comp !== 'object') return comp;
      const componente = comp as Record<string, unknown>;
      if (!componente.valueQuantity || typeof componente.valueQuantity !== 'object') {
        return componente;
      }

      return {
        ...componente,
        valueQuantity: {
          ...(componente.valueQuantity as Record<string, unknown>),
          unit: 'mm[Hg]',
          code: 'mm[Hg]',
        },
      };
    });
  }

  return fhirAtualizado;
}

/**
 * Gera um hash determinístico (FNV-1a) baseado nos IDs e operações do lote.
 * Se houver timeout e o WatermelonDB retentar o mesmo lote, a chave será idêntica,
 * permitindo que o backend evite duplicações.
 */
function gerarChaveIdempotenciaPush(
  assinaturas: string[],
  lastPulledAt: number | null,
): string {
  const base = `${lastPulledAt ?? 'initial'}|${assinaturas.sort().join('|')}`;
  let hash = 0x811c9dc5;

  for (let i = 0; i < base.length; i += 1) {
    hash ^= base.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return `push_${(hash >>> 0).toString(16).padStart(8, '0')}_${assinaturas.length}`;
}

// ============================================================================
// MAPPERS: SERVIDOR (PostgreSQL) -> LOCAL (WatermelonDB)
// ============================================================================

export function mapearMedicaoServidorParaLocal(record: Record<string, unknown>) {
  return {
    id: String(record.id_evento_medicao ?? record.id),
    cliente_id: String(record.id_cliente ?? ''),
    tipo_medicao_id: String(record.id_tipo_medicao ?? ''),
    data_hora: new Date(String(record.data_hora_do_evento)).getTime(),
    fhir_payload:
      typeof record.fhir_observation_payload === 'string'
        ? record.fhir_observation_payload
        : JSON.stringify(record.fhir_observation_payload),
    is_critico: Boolean(record.is_critico ?? false),
    sync_status: 'sincronizado',
    created_at: new Date(String(record.created_at)).getTime(),
    updated_at: new Date(String(record.updated_at)).getTime(),
  };
}

export function mapearContatoServidorParaLocal(record: Record<string, unknown>) {
  return {
    id: String(record.id_contato_emergencia ?? record.id),
    cliente_id: String(record.id_cliente ?? ''),
    nome: String(record.nome ?? ''),
    telefone: String(record.telefone ?? ''),
    parentesco: String(record.parentesco ?? 'OUTRO'),
    canal_preferencial: String(record.canal_preferencial ?? 'SMS'),
    status: String(record.status ?? 'ATIVO'),
    sync_status: 'sincronizado',
    created_at: new Date(String(record.created_at)).getTime(),
    updated_at: new Date(String(record.updated_at)).getTime(),
  };
}

export function mapearDisparoServidorParaLocal(record: Record<string, unknown>) {
  return {
    id: String(record.id_envio ?? record.id),
    alerta_id: String(record.id_alerta ?? ''),
    contato_emergencia_id: String(record.id_contato_emergencia ?? ''),
    canal_comunicacao: String(record.canal_de_comunicacao ?? 'SMS'),
    status_envio: String(record.status_de_envio ?? 'PENDENTE'),
    data_hora_envio: record.data_e_hora_do_envio
      ? new Date(String(record.data_e_hora_do_envio)).getTime()
      : null,
    data_hora_recebimento: record.data_e_hora_do_recebimento
      ? new Date(String(record.data_e_hora_do_recebimento)).getTime()
      : null,
    sync_status: 'sincronizado',
    created_at: new Date(String(record.created_at)).getTime(),
    updated_at: new Date(String(record.updated_at)).getTime(),
  };
}

export function filtrarLotePull<T extends Record<string, unknown>>(
  loteBruto: SyncTableChanges<T> | undefined,
  extrairId: (record: T) => string,
  mapearRegistro: (record: T) => Record<string, unknown>,
): SyncTableChanges {
  const lote = loteBruto ?? criarTabelaVazia<T>();
  const estaAtivo = (record: T) => record.deleted_at == null;

  const rawCreated = lote.created ?? [];
  const rawUpdated = lote.updated ?? [];

  const idsExcluidosNoLote = [...rawCreated, ...rawUpdated]
    .filter((record) => !estaAtivo(record))
    .map(extrairId);

  const deletedUnicos = Array.from(
    new Set([...(lote.deleted ?? []).map(String), ...idsExcluidosNoLote]),
  );

  // Como `sendCreatedAsUpdated: true` está ativo no synchronize(), o WatermelonDB
  // exige que `created` venha vazio e que registros novos + atualizados cheguem em `updated`.
  const registrosAtivosPorId = new Map<string, Record<string, unknown>>();
  for (const record of [...rawCreated, ...rawUpdated]) {
    if (!estaAtivo(record)) continue;
    const id = extrairId(record);
    registrosAtivosPorId.set(id, mapearRegistro(record));
  }

  return {
    created: [],
    updated: Array.from(registrosAtivosPorId.values()),
    deleted: deletedUnicos,
  };
}

// ============================================================================
// MAPPERS: LOCAL (WatermelonDB) -> SERVIDOR (PostgreSQL)
// ============================================================================

export function mapearMedicaoLocalParaServidor(raw: Record<string, unknown>) {
  const id = String(raw.id ?? '');
  if (!id) {
    throw new Error('Registro de medição inválido: ID ausente antes do push.');
  }

  let payload: Record<string, unknown>;
  try {
    payload =
      typeof raw.fhir_payload === 'string'
        ? (JSON.parse(raw.fhir_payload) as Record<string, unknown>)
        : (JSON.parse(JSON.stringify(raw.fhir_payload)) as Record<string, unknown>);
  } catch {
    throw new Error(`Payload FHIR corrompido na medição ${id}. Push abortado.`);
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error(`Payload FHIR vazio na medição ${id}. Push abortado.`);
  }

  const fhirNormalizado =
    raw.tipo_medicao_id === 'pressao' ? normalizarFhirPressao(payload) : payload;

  return {
    id_evento_medicao: id,
    id_tipo_medicao: String(raw.tipo_medicao_id),
    data_hora_do_evento: new Date(Number(raw.data_hora)).toISOString(),
    fhir_observation_payload: fhirNormalizado,
  };
}

function normalizarCanal(
  valor: unknown,
  fallback: 'SMS' | 'WHATSAPP' = 'SMS',
): 'SMS' | 'WHATSAPP' {
  const canal = String(valor ?? '').trim().toUpperCase();
  if (canal === 'SMS' || canal === 'WHATSAPP') {
    return canal;
  }
  return fallback;
}

export function mapearContatoLocalParaServidor(raw: Record<string, unknown>) {
  return {
    id: String(raw.id),
    cliente_id: String(raw.cliente_id),
    nome: String(raw.nome),
    telefone: String(raw.telefone),
    parentesco: String(raw.parentesco ?? 'OUTRO'),
    canal_preferencial: normalizarCanal(raw.canal_preferencial, 'SMS'),
    status: String(raw.status ?? 'ATIVO'),
  };
}

export function mapearAlertaLocalParaServidor(raw: Record<string, unknown>) {
  return {
    id: String(raw.id),
    evento_medicao_id: String(raw.evento_medicao_id),
    texto_notificacao: String(raw.texto_notificacao),
    data_hora_geracao: Number(raw.data_hora_geracao),
  };
}

export function mapearDisparoLocalParaServidor(raw: Record<string, unknown>) {
  return {
    id: String(raw.id),
    alerta_id: String(raw.alerta_id),
    contato_emergencia_id: String(raw.contato_emergencia_id),
    canal_comunicacao: normalizarCanal(raw.canal_comunicacao, 'SMS'),
    status_envio: String(raw.status_envio ?? 'PENDENTE'),
  };
}

export function montarPayloadPushBackend(
  rawChanges: Record<string, SyncTableChanges | undefined>,
  lastPulledAt: number | null = null,
): PushBackendPayload {
  const measurements = rawChanges.measurements ?? criarTabelaVazia();
  const emergencyContacts = rawChanges.emergency_contacts ?? criarTabelaVazia();
  const alerts = rawChanges.alerts ?? criarTabelaVazia();
  const alertDispatches = rawChanges.alert_dispatches ?? criarTabelaVazia();

  // Mapeia tudo de forma síncrona antes de qualquer chamada de rede:
  // se qualquer registro falhar na validação, nada é enviado ao servidor.
  const eventoMedicaoMapeado = {
    created: measurements.created.map(mapearMedicaoLocalParaServidor),
    updated: measurements.updated.map(mapearMedicaoLocalParaServidor),
    deleted: measurements.deleted.map(String),
  };

  const emergencyContactsMapeado = {
    created: emergencyContacts.created.map(mapearContatoLocalParaServidor),
    updated: emergencyContacts.updated.map(mapearContatoLocalParaServidor),
    deleted: emergencyContacts.deleted.map(String),
  };

  const alertsMapeado = {
    created: alerts.created.map(mapearAlertaLocalParaServidor),
    updated: [],
    deleted: alerts.deleted.map(String),
  };

  const alertDispatchesMapeado = {
    created: alertDispatches.created.map(mapearDisparoLocalParaServidor),
    updated: [],
    deleted: alertDispatches.deleted.map(String),
  };

  const assinaturas: string[] = [
    ...eventoMedicaoMapeado.created.map((r) => `m:c:${r.id_evento_medicao}`),
    ...eventoMedicaoMapeado.updated.map((r) => `m:u:${r.id_evento_medicao}`),
    ...eventoMedicaoMapeado.deleted.map((id) => `m:d:${id}`),
    ...emergencyContactsMapeado.created.map((r) => `ec:c:${r.id}`),
    ...emergencyContactsMapeado.updated.map((r) => `ec:u:${r.id}`),
    ...emergencyContactsMapeado.deleted.map((id) => `ec:d:${id}`),
    ...alertsMapeado.created.map((r) => `a:c:${r.id}`),
    ...alertsMapeado.deleted.map((id) => `a:d:${id}`),
    ...alertDispatchesMapeado.created.map((r) => `ad:c:${r.id}`),
    ...alertDispatchesMapeado.deleted.map((id) => `ad:d:${id}`),
  ];

  return {
    push_id: gerarChaveIdempotenciaPush(assinaturas, lastPulledAt),
    last_pulled_at: lastPulledAt,
    changes: {
      evento_medicao: eventoMedicaoMapeado,
      emergency_contacts: emergencyContactsMapeado,
      alerts: alertsMapeado,
      alert_dispatches: alertDispatchesMapeado,
    },
  };
}

export function possuiAlteracoesParaPush(payload: PushBackendPayload): boolean {
  const { evento_medicao, emergency_contacts, alerts, alert_dispatches } = payload.changes;

  return (
    evento_medicao.created.length > 0 ||
    evento_medicao.updated.length > 0 ||
    evento_medicao.deleted.length > 0 ||
    emergency_contacts.created.length > 0 ||
    emergency_contacts.updated.length > 0 ||
    emergency_contacts.deleted.length > 0 ||
    alerts.created.length > 0 ||
    alerts.deleted.length > 0 ||
    alert_dispatches.created.length > 0 ||
    alert_dispatches.deleted.length > 0
  );
}