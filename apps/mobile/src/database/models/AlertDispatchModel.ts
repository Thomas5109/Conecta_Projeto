import { Model } from '@nozbe/watermelondb';
import { text, date, readonly } from '@nozbe/watermelondb/decorators';
import type { CanalComunicacao } from './EmergencyContactModel';

export type StatusEnvioAlerta =
  | 'PENDENTE'
  | 'PROCESSANDO'
  | 'ENVIADO'
  | 'FALHA'
  | 'ENTREGUE';

export default class AlertDispatch extends Model {
  static table = 'alert_dispatches';

  @text('alerta_id') alertaId: string;
  @text('contato_emergencia_id') contatoEmergenciaId: string;
  @text('canal_comunicacao') canalComunicacao: CanalComunicacao;
  @text('status_envio') statusEnvio: StatusEnvioAlerta;

  @date('data_hora_envio') dataHoraEnvio: Date | null;
  @date('data_hora_recebimento') dataHoraRecebimento: Date | null;
  @text('sync_status') statusSincronizacao: string;

  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}