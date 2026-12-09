export const PARENTESCOS_VALIDOS = [
  'CONJUGE',
  'FILHO_A',
  'IRMAO_A',
  'PAI_MAE',
  'AMIGO_A',
  'CUIDADOR_A',
  'OUTRO',
] as const;

export const CANAIS_COMUNICACAO_VALIDOS = [
  'WHATSAPP',
  'SMS',
  'EMAIL',
  'LIGACAO',
] as const;

export const STATUS_CONTATO_VALIDOS = [
  'ATIVO',
  'INATIVO',
  'BLOQUEADO',
] as const;

export type ParentescoContato = (typeof PARENTESCOS_VALIDOS)[number];
export type CanalComunicacao = (typeof CANAIS_COMUNICACAO_VALIDOS)[number];
export type StatusContato = (typeof STATUS_CONTATO_VALIDOS)[number];

/** Payload aceito pela API ao cadastrar um contato de emergência (suporta camelCase do mobile e snake_case do banco). */
export interface CreateEmergencyContactInput {
  id?: string;
  id_contato_emergencia?: string;
  nome: string;
  telefone: string;
  parentesco: string;
  canalPreferencial?: string;
  canal_preferencial?: string;
  status?: string;
}

/** Payload aceito pela API ao atualizar parcialmente um contato de emergência. */
export interface UpdateEmergencyContactInput {
  nome?: string;
  telefone?: string;
  parentesco?: string;
  canalPreferencial?: string;
  canal_preferencial?: string;
  status?: string;
}

/** Dados já normalizados e validados enviados da camada Service para a camada Repository. */
export interface CreateEmergencyContactRecord {
  id_contato_emergencia?: string;
  id_cliente: string;
  nome: string;
  telefone: string;
  parentesco: ParentescoContato;
  canal_preferencial: CanalComunicacao;
  status: StatusContato;
}

/** Campos permitidos para atualização no repositório. */
export interface UpdateEmergencyContactRecord {
  nome?: string;
  telefone?: string;
  parentesco?: ParentescoContato;
  canal_preferencial?: CanalComunicacao;
  status?: StatusContato;
}

/** Representação da tabela `contato_de_emergencia` no PostgreSQL. */
export interface EmergencyContactRow {
  id_contato_emergencia: string;
  id_cliente: string;
  nome: string;
  telefone: string;
  parentesco: ParentescoContato;
  status: StatusContato;
  canal_preferencial: CanalComunicacao;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
}
