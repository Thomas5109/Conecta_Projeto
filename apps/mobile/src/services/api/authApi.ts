import { Platform } from 'react-native';
import type { LoginResponse } from '../../types/auth.types';
import {
    removerToken,
    removerUsuario,
    salvarToken,
    salvarUsuario,
} from '../storage/localData';
import { syncData } from '../sync';
import { postJson } from './apiClient';

export async function fazerLogin(
    identificador: string,
    senha: string,
): Promise<LoginResponse> {
    const valor = identificador.trim();
    const credenciais = valor.includes('@')
        ? { email: valor.toLowerCase(), senha }
        : { cpf: valor.replace(/\D/g, ''), senha };

    const resposta = await postJson<LoginResponse>('/login', credenciais);

    await salvarUsuario(resposta.usuario);

    if (Platform.OS !== 'web' && typeof salvarToken === 'function') {
        await salvarToken(resposta.token);
        void syncData().catch((err) => console.log('Sync pendente (login):', err));
    }

    return resposta;
}

export async function fazerLogout(): Promise<void> {
    await removerUsuario();

    if (Platform.OS !== 'web' && typeof removerToken === 'function') {
        await removerToken();
    }
}