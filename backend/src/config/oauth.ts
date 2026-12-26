import env from './env';

const linkedinc = {
  clientId: env.linkedinclientid,
  clientSecret: env.linkedinclientsecret,
  callbackUrl: env.linkedincallbackurl,
  authorizeUrl: 'https://www.linkedin.com/oauth/v2/authorization',
  tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
  userInfoUrl: 'https://api.linkedin.com/v2/userinfo',
  scopes: ['openid', 'profile', 'email'],
};

const oauthc = {
  linkedin: linkedinc,
};

export { linkedinc };
export default oauthc;
