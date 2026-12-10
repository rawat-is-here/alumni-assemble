import oauthc from '../config/oauth';
import { app_ka_error, unauth_error } from '../utils/errors';

export interface authprof {
  prov: 'google' | 'linkedin';
  provid: string;
  name: string;
  email: string | null;
  purl: string | null;
}

const geturlauth = (state: string, redirecturl?: string): string => {
  if (!oauthc.google.clientId) {
    throw new app_ka_error('Google OAuth is not configured', 500);
  }

  const params = new URLSearchParams({
    client_id: oauthc.google.clientId,
    redirect_uri: redirecturl || oauthc.google.callbackUrl,
    response_type: 'code',
    scope: oauthc.google.scopes.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state,
  });

  return `${oauthc.google.authorizeUrl}?${params.toString()}`;
};

const getlinkedurl = (state: string, redirecturl?: string): string => {
  if (!oauthc.linkedin.clientId) {
    throw new app_ka_error('LinkedIn OAuth is not configured', 500);
  }

  const params = new URLSearchParams({
    client_id: oauthc.linkedin.clientId,
    redirect_uri: redirecturl || oauthc.linkedin.callbackUrl,
    response_type: 'code',
    scope: oauthc.linkedin.scopes.join(' '),
    state,
  });

  return `${oauthc.linkedin.authorizeUrl}?${params.toString()}`;
};

const verifycode = async (
  code: string,
  redirecturl?: string
): Promise<authprof> => {
  if (!oauthc.google.clientId || !oauthc.google.clientSecret) {
    throw new app_ka_error('Google OAuth is not configured', 500);
  }

  const tokenRes = await fetch(oauthc.google.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: oauthc.google.clientId,
      client_secret: oauthc.google.clientSecret,
      redirect_uri: redirecturl || oauthc.google.callbackUrl,
      grant_type: 'authorization_code',
    }),
  });

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new unauth_error('Failed to verify Google authorization code');
  }

  const userRes = await fetch(oauthc.google.userInfoUrl, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  const userData = (await userRes.json()) as {
    sub?: string;
    name?: string;
    email?: string;
  };

  if (!userRes.ok || !userData.sub) {
    throw new unauth_error('Failed to fetch Google user profile');
  }

  return {
    prov: 'google',
    provid: userData.sub,
    name: userData.name || '',
    email: userData.email || null,
    purl: null,
  };
};

const verifylinkcode = async (
  code: string,
  redirecturl?: string
): Promise<authprof> => {
  if (!oauthc.linkedin.clientId || !oauthc.linkedin.clientSecret) {
    throw new app_ka_error('LinkedIn OAuth is not configured', 500);
  }

  const tokenRes = await fetch(oauthc.linkedin.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: oauthc.linkedin.clientId,
      client_secret: oauthc.linkedin.clientSecret,
      redirect_uri: redirecturl || oauthc.linkedin.callbackUrl,
      grant_type: 'authorization_code',
    }),
  });

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new unauth_error('Failed to verify LinkedIn authorization code');
  }

  const userRes = await fetch(oauthc.linkedin.userInfoUrl, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  const userData = (await userRes.json()) as {
    sub?: string;
    name?: string;
    given_name?: string;
    family_name?: string;
    email?: string;
    profile?: string;
  };

  if (!userRes.ok || !userData.sub) {
    throw new unauth_error('Failed to fetch LinkedIn user profile');
  }

  const resolvedName =
    userData.name ||
    `${userData.given_name || ''} ${userData.family_name || ''}`.trim();

  return {
    prov: 'linkedin',
    provid: userData.sub,
    name: resolvedName,
    email: userData.email || null,
    purl: userData.profile || null,
  };
};

export { geturlauth, getlinkedurl, verifycode, verifylinkcode };
