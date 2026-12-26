import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { user_daayitwa } from '@prisma/client';
import env from '../config/env';
import redis from '../config/redis_ke_listeners';
import { unauth_error } from './errors';

export interface jwtpload {
  userId: string;
  role: user_daayitwa;
  tv?: number;
  jti?: string;
}

const jwt_ka_raaz = {
  accessSecret: env.jwtaccesssecret,
  refreshSecret: env.jwtrefreshsecret,
  accessExpiresIn: env.jwtaccessexpiresin as SignOptions['expiresIn'],
  refreshExpiresIn: env.jwtrefreshexpiresin as SignOptions['expiresIn'],
};

const sign_token = (payload: Omit<jwtpload, 'jti'>): string => {
  return jwt.sign(
    {
      userId: payload.userId,
      role: payload.role,
      tv: payload.tv ?? 0,
    },
    jwt_ka_raaz.accessSecret,
    {
      expiresIn: jwt_ka_raaz.accessExpiresIn,
    }
  );
};

const refresh_token = async (
  payload: Omit<jwtpload, 'jti'>
): Promise<string> => {
  const jti = crypto.randomUUID();
  const token = jwt.sign(
    {
      userId: payload.userId,
      role: payload.role,
      tv: payload.tv ?? 0,
      jti,
    },
    jwt_ka_raaz.refreshSecret,
    { expiresIn: jwt_ka_raaz.refreshExpiresIn }
  );

  const decoded = jwt.decode(token) as { exp?: number } | null;
  const ttlSeconds = decoded?.exp
    ? Math.max(1, decoded.exp - Math.floor(Date.now() / 1000))
    : 7 * 24 * 60 * 60;

  await redis.set(`refresh:${payload.userId}:${jti}`, '1', 'EX', ttlSeconds);
  return token;
};

const verify_token = (token: string): jwtpload => {
  try {
    const decoded = jwt.verify(token, jwt_ka_raaz.accessSecret);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      !('userId' in decoded) ||
      !('role' in decoded)
    ) {
      throw new unauth_error('Invalid access token payload');
    }
    return decoded as jwtpload;
  } catch (error) {
    if (error instanceof unauth_error) {
      throw error;
    }
    throw new unauth_error('Invalid or expired access token');
  }
};

const verify_refresh_token = (token: string): jwtpload => {
  try {
    const verified = jwt.verify(token, jwt_ka_raaz.refreshSecret);
    if (
      typeof verified !== 'object' ||
      verified === null ||
      !('userId' in verified) ||
      !('role' in verified) ||
      !('jti' in verified)
    ) {
      throw new unauth_error('Invalid refresh token payload');
    }
    return verified as jwtpload;
  } catch (error) {
    if (error instanceof unauth_error) {
      throw error;
    }
    throw new unauth_error('Invalid or expired refresh token');
  }
};

const rotate_token = async (
  token: string,
  expectedTokenVersion?: number
): Promise<{ accessToken: string; refreshToken: string; userId: string }> => {
  const decoded = verify_refresh_token(token);

  if (!decoded.jti) {
    throw new unauth_error('Invalid refresh token identifier');
  }

  if (
    expectedTokenVersion !== undefined &&
    (decoded.tv ?? 0) !== expectedTokenVersion
  ) {
    throw new unauth_error('Refresh token has been revoked');
  }

  const key = `refresh:${decoded.userId}:${decoded.jti}`;
  const exists = await redis.get(key);
  if (!exists) {
    throw new unauth_error('Refresh token revoked or already used');
  }

  await redis.del(key);

  const tv = expectedTokenVersion ?? decoded.tv ?? 0;
  const accessToken = sign_token({
    userId: decoded.userId,
    role: decoded.role,
    tv,
  });
  const refreshToken = await refresh_token({
    userId: decoded.userId,
    role: decoded.role,
    tv,
  });

  return { accessToken, refreshToken, userId: decoded.userId };
};

const revoke_token = async (userId: string, jti?: string): Promise<void> => {
  if (jti) {
    await redis.del(`refresh:${userId}:${jti}`);
    return;
  }

  const keys = await redis.keys(`refresh:${userId}:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
};

export {
  jwt_ka_raaz,
  sign_token,
  refresh_token,
  verify_token,
  verify_refresh_token,
  rotate_token,
  revoke_token,
};
