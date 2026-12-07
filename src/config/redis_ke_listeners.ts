import Redis, { RedisOptions } from 'ioredis';
import env from './env';

const redis_ka_retry = (times: number): number | null => {
  if (times > 10) {
    return null;
  }
  return Math.min(times * 100, 3000);
};

const redis_lazy_wala: RedisOptions = {
  lazyConnect: true,
  maxRetriesPerRequest: 3,
  retryStrategy: redis_ka_retry,
};

const radis_ka_client = new Redis(env.redisurl, redis_lazy_wala);

radis_ka_client.on('error', (error) => {
  console.error('Redis error:', error);
});

radis_ka_client.on('ready', () => {
  console.log('Redis connected');
});

export default radis_ka_client;
