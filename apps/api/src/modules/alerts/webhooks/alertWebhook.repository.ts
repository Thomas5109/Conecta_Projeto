import { PrismaClient } from '@prisma/client';

export class AlertWebhookRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async confirmarEntregaPorIdExterno(
    idMensagemExterna: string,
    dataRecebimento: Date,
  ): Promise<number> {
    // Obs.: se o model no schema.prisma estiver em PascalCase, use `this.prisma.envioAlerta`
    const resultado = await this.prisma.envio_alerta.updateMany({
      where: {
        id_mensagem_externa: idMensagemExterna,
        status_de_envio: { not: 'ENTREGUE' },
        deleted_at: null,
      },
      data: {
        status_de_envio: 'ENTREGUE',
        data_e_hora_do_recebimento: dataRecebimento,
        updated_at: dataRecebimento,
      },
    });

    return resultado.count;
  }

  async atualizarStatusPorIdExterno(
    idMensagemExterna: string,
    status: 'ENVIADO' | 'FALHA',
  ): Promise<number> {
    const resultado = await this.prisma.envio_alerta.updateMany({
      where: {
        id_mensagem_externa: idMensagemExterna,
        deleted_at: null,
      },
      data: {
        status_de_envio: status,
        ...(status === 'ENVIADO' ? { data_e_hora_do_envio: new Date() } : {}),
      },
    });

    return resultado.count;
  }
}