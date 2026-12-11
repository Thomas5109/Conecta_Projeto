import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const CANAL_LEMBRETES_ID = 'lembretes-diarios';

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

export async function solicitarPermissaoNotificacoes(): Promise<boolean> {
    if (Platform.OS === 'android') {
        // Omitir "sound" faz o Android usar o som padrão do sistema automaticamente
        await Notifications.setNotificationChannelAsync(CANAL_LEMBRETES_ID, {
            name: 'Lembretes e Alarmes',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
        });
    }

    const permissaoAtual = await Notifications.getPermissionsAsync();
    if (permissaoAtual.granted) return true;

    const novaPermissao = await Notifications.requestPermissionsAsync();
    return novaPermissao.granted;
}

export async function agendarNotificacaoDiaria(
    titulo: string,
    horario: string,
): Promise<string | null> {
    const temPermissao = await solicitarPermissaoNotificacoes();
    if (!temPermissao) return null;

    const [horaTexto, minutoTexto] = horario.split(':');
    const hour = Number(horaTexto);
    const minute = Number(minutoTexto);

    if (Number.isNaN(hour) || Number.isNaN(minute)) return null;

    return Notifications.scheduleNotificationAsync({
        content: {
            title: 'Lembrete',
            body: titulo,
            sound: true,
        },
        trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour,
            minute,
            channelId: Platform.OS === 'android' ? CANAL_LEMBRETES_ID : undefined,
        },
    });
}

export async function cancelarNotificacaoAgendada(notificationId?: string): Promise<void> {
    if (!notificationId) return;
    await Notifications.cancelScheduledNotificationAsync(notificationId);
}