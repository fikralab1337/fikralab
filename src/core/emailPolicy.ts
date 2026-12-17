const OFFICIAL_GMAIL_REGEX = /^[a-z0-9](?:[a-z0-9.+_-]{0,62}[a-z0-9])?@gmail\.com$/i;

export function normalizeEmailAddress(rawEmail: string): string {
  return rawEmail.trim();
}

export function canonicalizeEmailAddress(rawEmail: string): string {
  return normalizeEmailAddress(rawEmail).toLowerCase();
}

export function isOfficialGmailAddress(rawEmail: string): boolean {
  const clean = normalizeEmailAddress(rawEmail);
  if (!clean || clean.length > 254) return false;
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return false;
  const localPart = clean.slice(0, atIndex);
  if (localPart.includes('..')) return false;
  return OFFICIAL_GMAIL_REGEX.test(clean);
}

export interface AuthProviderSubject {
  email?: string | null;
  emailVerified?: boolean;
  providerData?: ReadonlyArray<{ providerId?: string | null }>;
}

export function isGoogleOAuthSubject(user: AuthProviderSubject | null | undefined): boolean {
  if (!user || !Array.isArray(user.providerData)) return false;
  return user.providerData.some((provider) => provider?.providerId === 'google.com');
}

export function isPasswordAuthSubject(user: AuthProviderSubject | null | undefined): boolean {
  if (!user || !Array.isArray(user.providerData) || user.providerData.length === 0) {
    return true;
  }
  return user.providerData.some((provider) => provider?.providerId === 'password');
}

export type AccountEligibilityResult =
  | { ok: true; authProvider: 'google' | 'password'; canonicalEmail: string }
  | { ok: false; reason: 'unverified' | 'gmail-only' };

export function validateAuthenticatedAccountEligibility(
  user: AuthProviderSubject | null | undefined
): AccountEligibilityResult {
  if (!user) {
    return { ok: false, reason: 'unverified' };
  }

  const canonicalEmail = canonicalizeEmailAddress(user.email ?? '');
  const hasGoogle = isGoogleOAuthSubject(user);
  const usesPassword = isPasswordAuthSubject(user);

  // Email/password accounts must always use an official @gmail.com address.
  if ((usesPassword || !hasGoogle) && !isOfficialGmailAddress(canonicalEmail)) {
    return { ok: false, reason: 'gmail-only' };
  }

  // Never trust domain alone as proof of ownership; require verified email or verified Google OAuth.
  if (user.emailVerified !== true || !canonicalEmail) {
    return { ok: false, reason: 'unverified' };
  }

  return {
    ok: true,
    authProvider: hasGoogle && !usesPassword ? 'google' : hasGoogle ? 'google' : 'password',
    canonicalEmail,
  };
}

