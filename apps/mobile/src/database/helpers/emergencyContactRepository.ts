import { Q } from '@nozbe/watermelondb';
import database from '../database';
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

  return database.write(async () => {
    return collection.create((contato) => {
      contato.clienteId = dados.clienteId;
      contato.nome = dados.nome.trim();
      contato.telefone = dados.telefone;
      contato.parentesco = dados.parentesco;
      contato.canalPreferencial = dados.canalPreferencial;
      contato.status = 'ATIVO';
      contato.statusSincronizacao = 'pending';
    });
  });
}

export async function removerContatoEmergencia(id: string): Promise<void> {
  const collection = database.get<EmergencyContact>('emergency_contacts');

  await database.write(async () => {
    const contato = await collection.find(id);
    await contato.markAsDeleted();
  });
}