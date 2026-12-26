import { Server, Socket } from 'socket.io';
import { user_daayitwa, verify } from '@prisma/client';
import prisma from '../../config/db';
import { verify_token } from '../../utils/jwt';
import { bindSocketServer, chat_ok, sendmess } from './chat.khalnaayak';

export interface acha_wala_sock extends Socket {
  data: {
    userId?: string;
    role?: user_daayitwa;
  };
}

const roomname = (requestId: string): string => {
  return `chat:${requestId}`;
};

const sock_auth = async (
  socket: acha_wala_sock,
  next: (err?: Error) => void
): Promise<void> => {
  try {
    const authToken =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : undefined;
    const headerAuth =
      typeof socket.handshake.headers.authorization === 'string' &&
      socket.handshake.headers.authorization.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7).trim()
        : undefined;

    const rawToken = authToken || headerAuth;
    if (!rawToken) {
      next(new Error('Authentication required'));
      return;
    }

    const payload = verify_token(rawToken);
    const currentUser = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        role: true,
        verificationStatus: true,
        isSuspended: true,
        tokenVersion: true,
      },
    });

    if (
      !currentUser ||
      currentUser.isSuspended ||
      currentUser.verificationStatus !== verify.verified ||
      (payload.tv ?? 0) !== (currentUser.tokenVersion ?? 0)
    ) {
      next(new Error('Unauthorized socket connection'));
      return;
    }

    socket.data.userId = currentUser.id;
    socket.data.role = currentUser.role;
    next();
  } catch {
    next(new Error('Invalid socket token'));
  }
};

const registerchat = (io: Server): void => {
  bindSocketServer(io);

  io.use((socket, next) => {
    void sock_auth(socket as acha_wala_sock, next);
  });

  io.on('connection', (socket: acha_wala_sock) => {
    const userId = socket.data.userId;
    if (!userId) {
      socket.disconnect(true);
      return;
    }

    void socket.join(`user:${userId}`);

    socket.on(
      'chat:join',
      async (
        requestId: string,
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          await chat_ok(userId, requestId);
          await socket.join(roomname(requestId));
          if (ack) {
            ack({ ok: true });
          }
        } catch (error) {
          await socket.leave(roomname(requestId));
          if (ack) {
            ack({
              ok: false,
              error:
                error instanceof Error ? error.message : 'Unable to join chat',
            });
          }
        }
      }
    );

    socket.on('chat:leave', async (requestId: string) => {
      if (typeof requestId === 'string' && requestId) {
        await socket.leave(roomname(requestId));
      }
    });

    socket.on(
      'chat:send',
      async (
        payload: { requestId: string; body: string },
        ack?: (res: { ok: boolean; data?: unknown; error?: string }) => void
      ) => {
        try {
          const saved = await sendmess(userId, payload.requestId, payload.body);
          if (ack) {
            ack({ ok: true, data: saved });
          }
        } catch (error) {
          if (payload?.requestId) {
            try {
              await chat_ok(userId, payload.requestId);
            } catch {
              await socket.leave(roomname(payload.requestId));
            }
          }
          if (ack) {
            ack({
              ok: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Unable to send message',
            });
          }
        }
      }
    );

    socket.on(
      'chat:typing',
      async (
        payload: { requestId: string; isTyping: boolean },
        ack?: (res: { ok: boolean; error?: string }) => void
      ) => {
        if (!payload?.requestId) {
          return;
        }
        try {
          await chat_ok(userId, payload.requestId);
          socket.to(roomname(payload.requestId)).emit('chat:typing', {
            requestId: payload.requestId,
            userId,
            isTyping: Boolean(payload.isTyping),
          });
          if (ack) {
            ack({ ok: true });
          }
        } catch (error) {
          await socket.leave(roomname(payload.requestId));
          if (ack) {
            ack({
              ok: false,
              error:
                error instanceof Error
                  ? error.message
                  : 'Chat access denied',
            });
          }
        }
      }
    );
  });
};

export { roomname, sock_auth, registerchat };
