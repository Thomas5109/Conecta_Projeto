import 'dotenv/config';
import { buildApp } from "./app.js";
import prisma from './infrastructure/database/Prisma.database.js';
import {
  iniciarWorkerAlertas,
  pararWorkerAlertas,
} from './modules/alerts/alertDispatch.worker.js';

const app = buildApp();

app.addHook('onReady', async () => {
  iniciarWorkerAlertas(prisma);
});

app.addHook('onClose', async () => {
  pararWorkerAlertas();
});

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? '0.0.0.0';

try {
    await app.listen({
        port,
        host,
    }).then(() => {
      console.log('Servidor rodando!');
    });
} catch (error) {
    app.log.error(error);
    process.exit(1);
}