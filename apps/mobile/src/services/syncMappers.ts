export interface SyncTableChanges<T = Record<string, unknown>> {
  readonly created: T[];
  readonly updated: T[];
  readonly deleted: string[];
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
    canal_preferencial: String(record.canal_preferencial ?? 'WHATSAPP'),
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
    canal_comunicacao: String(record.canal_de_comunicacao ?? 'WHATSAPP'),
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

  return {
    created: rawCreated.filter(estaAtivo).map(mapearRegistro),
    updated: rawUpdated.filter(estaAtivo).map(mapearRegistro),
    deleted: deletedUnicos,
  };
}

// ============================================================================
// MAPPERS: LOCAL (WatermelonDB) -> SERVIDOR (PostgreSQL)
// ============================================================================

export function mapearMedicaoLocalParaServidor(raw: Record<string, unknown>) {
  const payload =
    typeof raw.fhir_payload === 'string'
      ? (JSON.parse(raw.fhir_payload) as Record<string, unknown>)
      : (JSON.parse(JSON.stringify(raw.fhir_payload)) as Record<string, unknown>);

  const fhirNormalizado =
    raw.tipo_medicao_id === 'pressao' ? normalizarFhirPressao(payload) : payload;

  return {
    id_evento_medicao: String(raw.id),
    id_tipo_medicao: String(raw.tipo_medicao_id),
    data_hora_do_evento: new Date(Number(raw.data_hora)).toISOString(),
    fhir_observation_payload: fhirNormalizado,
  };
}

export function mapearContatoLocalParaServidor(raw: Record<string, unknown>) {
  return {
    id: String(raw.id),
    cliente_id: String(raw.cliente_id),
    nome: String(raw.nome),
    telefone: String(raw.telefone),
    parentesco: String(raw.parentesco ?? 'OUTRO'),
    canal_preferencial: String(raw.canal_preferencial ?? 'WHATSAPP'),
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
    canal_comunicacao: String(raw.canal_comunicacao ?? 'WHATSAPP'),
    status_envio: String(raw.status_envio ?? 'PENDENTE'),
  };
}

export function montarPayloadPushBackend(
  rawChanges: Record<string, SyncTableChanges | undefined>,
) {
  const measurements = rawChanges.measurements ?? criarTabelaVazia();
  const emergencyContacts = rawChanges.emergency_contacts ?? criarTabelaVazia();
  const alerts = rawChanges.alerts ?? criarTabelaVazia();
  const alertDispatches = rawChanges.alert_dispatches ?? criarTabelaVazia();

  return {
    changes: {
      evento_medicao: {
        created: measurements.created.map(mapearMedicaoLocalParaServidor),
        updated: measurements.updated.map(mapearMedicaoLocalParaServidor),
        deleted: measurements.deleted,
      },
      emergency_contacts: {
        created: emergencyContacts.created.map(mapearContatoLocalParaServidor),
        updated: emergencyContacts.updated.map(mapearContatoLocalParaServidor),
        deleted: emergencyContacts.deleted,
      },
      alerts: {
        created: alerts.created.map(mapearAlertaLocalParaServidor),
        updated: [],
        deleted: alerts.deleted,
      },
      alert_dispatches: {
        created: alertDispatches.created.map(mapearDisparoLocalParaServidor),
        updated: [],
        deleted: alertDispatches.deleted,
      },
    },
  };
}