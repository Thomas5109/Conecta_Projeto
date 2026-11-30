import { Model } from '@nozbe/watermelondb';
import { text, date, readonly } from '@nozbe/watermelondb/decorators';

export type ParentescoContato =
  | 'CONJUGE'
  | 'FILHO_A'
  | 'IRMAO_A'
  | 'PAI_MAE'
  | 'AMIGO_A'
  | 'CUIDADOR_A'
  | 'OUTRO';

export type CanalComunicacao = 'WHATSAPP' | 'SMS' | 'EMAIL' | 'LIGACAO';

export type StatusContato = 'ATIVO' | 'INATIVO' | 'BLOQUEADO';

export const OPCOES_PARENTESCO: { valor: ParentescoContato; rotulo: string }[] = [
  { valor: 'CONJUGE', rotulo: 'Cônjuge' },
  { valor: 'FILHO_A', rotulo: 'Filho(a)' },
  { valor: 'PAI_MAE', rotulo: 'Pai / Mãe' },
  { valor: 'IRMAO_A', rotulo: 'Irmão(ã)' },
  { valor: 'CUIDADOR_A', rotulo: 'Cuidador(a)' },
  { valor: 'AMIGO_A', rotulo: 'Amigo(a)' },
  { valor: 'OUTRO', rotulo: 'Outro' },
];

export const OPCOES_CANAL: { valor: CanalComunicacao; rotulo: string }[] = [
  { valor: 'WHATSAPP', rotulo: 'WhatsApp' },
  { valor: 'SMS', rotulo: 'SMS' },
  { valor: 'LIGACAO', rotulo: 'Ligação' },
];

export default class EmergencyContact extends Model {
  static table = 'emergency_contacts';

  @text('cliente_id') clienteId: string;
  @text('nome') nome: string;
  @text('telefone') telefone: string;
  @text('parentesco') parentesco: ParentescoContato;
  @text('canal_preferencial') canalPreferencial: CanalComunicacao;
  @text('status') status: StatusContato;

  // Mantém vínculo com 'sync_status' do SQLite sem colidir com o syncStatus interno do WatermelonDB
  @text('sync_status') statusSincronizacao: string;

  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;

  /** Retorna apenas os dígitos com DDI 55 para disparo via API do WhatsApp (ex.: 5565912345678) */
  get telefoneWhatsApp(): string {
    const digitos = this.telefone.replace(/\D/g, '');
    return digitos.startsWith('55') ? digitos : `55${digitos}`;
  }
}