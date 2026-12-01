import { Model } from '@nozbe/watermelondb';
import { text, date, readonly } from '@nozbe/watermelondb/decorators';

export default class Alert extends Model {
  static table = 'alerts';

  @text('evento_medicao_id') eventoMedicaoId: string;
  @text('texto_notificacao') textoNotificacao: string;
  @date('data_hora_geracao') dataHoraGeracao: Date;
  @text('sync_status') statusSincronizacao: string;

  @readonly @date('created_at') createdAt: Date;
  @readonly @date('updated_at') updatedAt: Date;
}