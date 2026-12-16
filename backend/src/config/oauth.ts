import env from './env';

const googlec = {
  clientId: env.googleclientid,
  clientSecret: env.googleclientsecret,
  callbackUrl: env.googlecallbackurl,
  authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
  scopes: ['openid', 'email', 'profile'],
};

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
  google: googlec,
  linkedin: linkedinc,
};

export { googlec, linkedinc };
export default oauthc;
