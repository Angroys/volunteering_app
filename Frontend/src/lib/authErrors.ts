import type { AuthError } from '@supabase/supabase-js';

// Supabase answers in English. These are our own words for it; tr() has them in Russian and Romanian.
const CODE = 'That code is wrong or has expired. Type the one the app shows now.';
const EMAIL = 'Check the email address.';
const TOO_MANY = 'Too many tries. Wait a few minutes and try again.';
const SIGN_IN = 'Your session has ended. Sign in again.';

const BY_CODE: Record<string, string> = {
  invalid_credentials: 'Wrong email or password.',
  email_not_confirmed: 'Confirm your email first. The link is in your inbox.',
  email_address_invalid: EMAIL,
  email_address_not_authorized: EMAIL,
  same_password: 'That’s your current password. Pick a new one.',
  over_request_rate_limit: TOO_MANY,
  over_email_send_rate_limit: TOO_MANY,
  mfa_verification_failed: CODE,
  mfa_verification_rejected: CODE,
  mfa_challenge_expired: CODE,
  otp_expired: 'That link has expired. Ask for a new one.',
  signup_disabled: 'New accounts are closed right now.',
  user_banned: 'This account is blocked.',
  session_not_found: SIGN_IN,
  session_expired: SIGN_IN,
  refresh_token_not_found: SIGN_IN,
  bad_jwt: SIGN_IN,
};

/** Sign-up treats this like a new address, so it never tells who has an account. */
export const alreadyRegistered = (e: AuthError) =>
  e.code === 'user_already_exists' || e.code === 'email_exists' || /already (been )?registered/i.test(e.message);

/** English text to show for a Supabase sign-in error. Pass it through tr(). */
export const authErrorText = (e: AuthError): string => {
  if (e.code && BY_CODE[e.code]) return BY_CODE[e.code];
  if (e.code === 'weak_password') {
    return (e as AuthError & { reasons?: string[] }).reasons?.includes('pwned')
      ? 'This password is on a list of leaked passwords. Pick another one.'
      : 'This password is too weak. Make it longer and mix letters with numbers.';
  }
  if (e.name === 'AuthRetryableFetchError' && !e.status) return 'No connection. Check your internet and try again.';
  if (e.name === 'AuthSessionMissingError') return SIGN_IN;
  if (e.status === 429) return TOO_MANY;
  if (e.code === 'validation_failed') {
    if (/email/i.test(e.message)) return EMAIL;
    if (/code|totp/i.test(e.message)) return CODE;
  }
  return 'That didn’t work. Try again in a minute.';
};
