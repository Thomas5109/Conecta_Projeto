import { Q, type Model } from '@nozbe/watermelondb';
import database from '../database';
import { syncData } from '../../services/sync';
import EmergencyContact, {
  type CanalComunicacao,
  type ParentescoContato,
} from '../models/EmergencyContactModel';

export interface NovoContatoEmergenciaInput {
  clienteId: string;
  nome: string;
  telefone: string;
  parentesco: ParentescoContato;
  canalPreferencial: CanalComunicacao;
}

export interface AtualizarContatoEmergenciaInput {
  nome?: string;
  telefone?: string;
  parentesco?: ParentescoContato;
  canalPreferencial?: CanalComunicacao;
}

function normalizarCanalComunicacao(canal?: string | null): CanalComunicacao {
  const valor = String(canal ?? '').trim().toUpperCase();
  if (valor === 'SMS' || valor === 'WHATSAPP') {
    return valor;
  }
  return 'WHATSAPP';
}

export async function listarContatosEmergencia(
  clienteId: string,
): Promise<EmergencyContact[]> {
  const collection = database.get<EmergencyContact>('emergency_contacts');
  return collection
    .query(
      Q.where('cliente_id', clienteId),
      Q.where('status', 'ATIVO'),
      Q.sortBy('created_at', Q.desc),
    )
    .fetch();
}

export async function salvarContatoEmergencia(
  dados: NovoContatoEmergenciaInput,
): Promise<EmergencyContact> {
  const collection = database.get<EmergencyContact>('emergency_contacts');

  const contatoCriado = await database.write(async () => {
    return collection.create((contato) => {
      contato.clienteId = dados.clienteId;
      contato.nome = dados.nome.trim();
      contato.telefone = dados.telefone.trim();
      contato.parentesco = dados.parentesco;
      contato.canalPreferencial = normalizarCanalComunicacao(
        dados.canalPreferencial,
      );
      contato.status = 'ATIVO';
      contato.statusSincronizacao = 'pending';
    });
  });

  // Dispara a sincronização imediatamente em segundo plano (fora do database.write)
  void syncData().catch((err) => console.log('Sync pendente (contato):', err));

  return contatoCriado;
}

export async function atualizarContatoEmergencia(
  id: string,
  dados: AtualizarContatoEmergenciaInput,
): Promise<EmergencyContact> {
  const collection = database.get<EmergencyContact>('emergency_contacts');

  const contatoAtualizado = await database.write(async () => {
    const contato = await collection.find(id);
    return contato.update((registro) => {
      if (dados.nome !== undefined) {
        registro.nome = dados.nome.trim();
      }
      if (dados.telefone !== undefined) {
        registro.telefone = dados.telefone.trim();
      }
      if (dados.parentesco !== undefined) {
        registro.parentesco = dados.parentesco;
      }
      if (dados.canalPreferencial !== undefined) {
        registro.canalPreferencial = normalizarCanalComunicacao(
          dados.canalPreferencial,
        );
      }
      registro.statusSincronizacao = 'pending';
    });
  });

  // Dispara a sincronização imediatamente em segundo plano (fora do database.write)
  void syncData().catch((err) =>
    console.log('Sync pendente (atualização contato):', err),
  );

  return contatoAtualizado;
}

async function prepararExclusaoDisparosOrfaosContato(
  contato: EmergencyContact,
): Promise<readonly Model[]> {
  if (contato.syncStatus !== 'created') {
    return [];
  }

  const alertDispatchesCollection = database.get('alert_dispatches');
  const disparosOrfaos = await alertDispatchesCollection
    .query(Q.where('contato_emergencia_id', contato.id))
    .fetch();

  return disparosOrfaos.map((disparo) => disparo.prepareMarkAsDeleted());
}

export async function removerContatoEmergencia(id: string): Promise<void> {
  const collection = database.get<EmergencyContact>('emergency_contacts');

  await database.write(async () => {
    const contato = await collection.find(id);
    const operacoesDisparosOrfaos = await prepararExclusaoDisparosOrfaosContato(contato);

    await database.batch(
      ...operacoesDisparosOrfaos,
      contato.prepareMarkAsDeleted(),
    );
  });

  // Dispara a sincronização imediatamente em segundo plano (fora do database.write)
  void syncData().catch((err) =>
    console.log('Sync pendente (exclusão contato):', err),
  );
}