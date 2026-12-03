import { createSuaronServer } from './app.ts';

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST?.trim();

async function bootstrap() {
  const bundle = await createSuaronServer();

  const onListening = () => {
    console.log(
      `[SUARON AUCTION] API & Socket.IO sunucusu http://${HOST || 'localhost'}:${PORT} üzerinde hazır.`
    );
  };

  if (HOST) {
    bundle.httpServer.listen(PORT, HOST, onListening);
  } else {
    bundle.httpServer.listen(PORT, onListening);
  }

  const shutdown = async () => {
    await bundle.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown();
  });
  process.on('SIGTERM', () => {
    void shutdown();
  });
}

bootstrap().catch((err) => {
  console.error('[SUARON AUCTION] Başlatma hatası:', err);
  process.exit(1);
});
