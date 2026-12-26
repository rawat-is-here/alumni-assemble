import http from 'http';
import { Server } from 'socket.io';
import app from './router_ka_baap';
import env, { parseCorsOrigins } from './config/env';
import prisma from './config/db';
import redis from './config/redis_ke_listeners';
import { ensureAdminAccount } from './modules/auth/auth.khalnaayak';
import { registerchat } from './modules/chat/chat.gateway';
import { start_exp } from './jobs/kaatil';
import { startmonthly } from './jobs/resetter';
import { start_clean } from './jobs/safaai_wala';

const port = env.port;
const httpserv = http.createServer(app);
const socketwalavar = new Server(httpserv, {
  cors: {
    origin: parseCorsOrigins(env.corsorigin),
    credentials: true,
  },
});

let shutdown = false;

async function startserv(): Promise<void> {
  await prisma.$connect();
  await redis.connect();
  await ensureAdminAccount();

  registerchat(socketwalavar);
  start_exp();
  startmonthly();
  start_clean();

  httpserv.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });
}

async function pyaarseshutdown(signal: string): Promise<void> {
  if (shutdown) {
    return;
  }
  shutdown = true;

  console.log(`Shutting down on ${signal}`);

  await new Promise<void>((resolve) => {
    if (!httpserv.listening) {
      socketwalavar.close();
      resolve();
      return;
    }
    socketwalavar.close(() => {
      if (httpserv.listening) {
        httpserv.close(() => resolve());
      } else {
        resolve();
      }
    });
  });

  await Promise.allSettled([redis.quit(), prisma.$disconnect()]);

  process.exit(
    signal === 'uncaughtException' || signal === 'unhandledRejection' ? 1 : 0
  );
}

process.on('SIGINT', () => {
  void pyaarseshutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void pyaarseshutdown('SIGTERM');
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
  void pyaarseshutdown('uncaughtException');
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
  void pyaarseshutdown('unhandledRejection');
});

startserv().catch(async (error) => {
  console.error('Failed to start server:', error);
  await Promise.allSettled([redis.quit(), prisma.$disconnect()]);
  process.exit(1);
});
