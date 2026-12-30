import type {
  EmailSecurityAuditResult,
  RegisteredEmailAccount,
  UserRole
} from '../types';
import {
  FirebaseUser,
  registerWithEmailAccount,
  sendPasswordResetToEmail,
  signInWithEmailAccount,
  signInWithGoogleAccount
} from '../firebase';

export interface EmailAuthResponse {
  ok: boolean;
  token?: string;
  account?: RegisteredEmailAccount;
  audit?: EmailSecurityAuditResult;
  isAdminEmail?: boolean;
  adminSetupRequired?: boolean;
  notRegistered?: boolean;
  blockedByAudit?: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  firebaseVerificationSent?: boolean;
  firebaseProviderDisabled?: boolean;
  loginMethod?: 'password' | 'firebase' | 'qr';
  qrLoginToken?: string;
  qrLoginPayload?: string;
  message?: string;
  exp?: number;
}

export interface EmailAuditResponse {
  ok: boolean;
  isAdminEmail?: boolean;
  audit?: EmailSecurityAuditResult;
  message?: string;
}

export interface QrPassIssueResponse {
  ok: boolean;
  account?: RegisteredEmailAccount;
  qrLoginToken?: string;
  qrLoginPayload?: string;
  message?: string;
}

function getFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code?: unknown }).code || '');
  }
  return '';
}

export function buildQrLoginUrl(qrPayload: string): string {
  if (typeof window === 'undefined') return qrPayload;
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set('qrlogin', qrPayload);
  return url.toString();
}

export async function auditEmailSecurity(email: string): Promise<EmailAuditResponse> {
  try {
    const res = await fetch('/api/auth/audit-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: email.trim() })
    });
    return (await res.json()) as EmailAuditResponse;
  } catch {
    return { ok: false, message: 'Tidak dapat terhubung ke server audit email.' };
  }
}

export async function registerEmailAccount(params: {
  name: string;
  nip: string;
  jabatan: string;
  role: Exclude<UserRole, 'admin_tu'>;
  email: string;
  password: string;
}): Promise<EmailAuthResponse> {
  const cleanEmail = params.email.trim().toLowerCase();
  let firebaseIdToken: string | undefined;
  let emailVerified = false;
  let firebaseVerificationSent = false;
  let firebaseProviderDisabled = false;

  // Best-effort Firebase Email/Password registration for native verification emails
  try {
    const fbUser = await registerWithEmailAccount(cleanEmail, params.password);
    firebaseIdToken = await fbUser.getIdToken();
    emailVerified = fbUser.emailVerified;
    firebaseVerificationSent = true;
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (code === 'auth/operation-not-allowed') {
      firebaseProviderDisabled = true;
    }
    // Continue to server registration + security audit regardless (e.g. if already exists in Firebase or provider disabled)
  }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        name: params.name.trim(),
        nip: params.nip.trim(),
        jabatan: params.jabatan.trim(),
        role: params.role,
        email: cleanEmail,
        password: params.password,
        firebaseIdToken,
        emailVerified
      })
    });
    const data = (await res.json()) as EmailAuthResponse;
    return {
      ...data,
      ok: Boolean(res.ok && data.ok),
      firebaseVerificationSent,
      firebaseProviderDisabled
    };
  } catch {
    return { ok: false, message: 'Tidak dapat terhubung ke server pendaftaran.' };
  }
}

export async function loginWithEmailPassword(
  email: string,
  password: string
): Promise<EmailAuthResponse> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password })
    });
    const data = (await res.json()) as EmailAuthResponse;
    if (res.ok && data.ok && data.token && data.account) {
      return { ...data, ok: true, loginMethod: 'password' };
    }

    // If not found in local store, attempt Firebase Email/Password sign-in as fallback
    if (data.notRegistered) {
      try {
        const fbUser = await signInWithEmailAccount(cleanEmail, password);
        return await exchangeFirebaseUserSession(fbUser);
      } catch {
        // Keep original server response
      }
    }

    return {
      ...data,
      ok: false,
      adminSetupRequired: Boolean(data.adminSetupRequired || res.status === 428)
    };
  } catch {
    return { ok: false, message: 'Tidak dapat terhubung ke server otentikasi.' };
  }
}

export async function loginWithQrCode(qrCode: string): Promise<EmailAuthResponse> {
  try {
    const res = await fetch('/api/auth/login-qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ qrCode: qrCode.trim() })
    });
    const data = (await res.json()) as EmailAuthResponse;
    return {
      ...data,
      ok: Boolean(res.ok && data.ok),
      loginMethod: 'qr'
    };
  } catch {
    return { ok: false, message: 'Tidak dapat terhubung ke server verifikasi QR.' };
  }
}

export async function claimAdminEmailPassword(
  email: string,
  password: string
): Promise<EmailAuthResponse> {
  try {
    const res = await fetch('/api/auth/admin-claim-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password })
    });
    const data = (await res.json()) as EmailAuthResponse;
    return { ...data, ok: Boolean(res.ok && data.ok), loginMethod: 'password' };
  } catch {
    return { ok: false, message: 'Tidak dapat terhubung ke server aktivasi Admin.' };
  }
}

export async function exchangeFirebaseUserSession(
  fbUser: FirebaseUser
): Promise<EmailAuthResponse> {
  try {
    const idToken = await fbUser.getIdToken();
    const res = await fetch('/api/auth/login-firebase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ idToken })
    });
    const data = (await res.json()) as EmailAuthResponse;
    return { ...data, ok: Boolean(res.ok && data.ok), loginMethod: 'firebase' };
  } catch {
    return { ok: false, message: 'Gagal memverifikasi sesi akun Google / Email.' };
  }
}

export async function loginWithGoogleVerified(): Promise<EmailAuthResponse> {
  try {
    const fbUser = await signInWithGoogleAccount();
    return await exchangeFirebaseUserSession(fbUser);
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (code === 'auth/popup-closed-by-user') {
      return { ok: false, message: 'Jendela login Google ditutup sebelum selesai.' };
    }
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.'
    };
  }
}

export async function requestPasswordResetEmail(email: string): Promise<{
  ok: boolean;
  firebaseEmailSent: boolean;
  firebaseProviderDisabled: boolean;
  message: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return {
      ok: false,
      firebaseEmailSent: false,
      firebaseProviderDisabled: false,
      message: 'Masukkan alamat email terlebih dahulu.'
    };
  }

  let firebaseEmailSent = false;
  let firebaseProviderDisabled = false;

  try {
    await sendPasswordResetToEmail(cleanEmail);
    firebaseEmailSent = true;
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (code === 'auth/operation-not-allowed') {
      firebaseProviderDisabled = true;
    }
    // auth/user-not-found is intentionally ignored to avoid account enumeration
  }

  try {
    const res = await fetch('/api/auth/request-password-reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: cleanEmail })
    });
    const data = (await res.json()) as { ok?: boolean; message?: string };
    return {
      ok: Boolean(res.ok && data.ok !== false),
      firebaseEmailSent,
      firebaseProviderDisabled,
      message:
        data.message ||
        'Jika alamat email tersebut terdaftar, instruksi & tautan reset kata sandi telah dikirim ke email Anda.'
    };
  } catch {
    return {
      ok: firebaseEmailSent,
      firebaseEmailSent,
      firebaseProviderDisabled,
      message: firebaseEmailSent
        ? 'Tautan reset kata sandi telah dikirim ke email Anda.'
        : 'Tidak dapat menghubungi server reset kata sandi.'
    };
  }
}

export async function fetchPendingEmailAccounts(token: string): Promise<{
  ok: boolean;
  accounts: RegisteredEmailAccount[];
  message?: string;
}> {
  if (!token) {
    return { ok: false, accounts: [], message: 'Sesi Administrator diperlukan.' };
  }
  try {
    const res = await fetch('/api/auth/pending-accounts', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      }
    });
    const data = (await res.json()) as {
      ok?: boolean;
      accounts?: RegisteredEmailAccount[];
      message?: string;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      accounts: Array.isArray(data.accounts) ? data.accounts : [],
      message: data.message
    };
  } catch {
    return { ok: false, accounts: [], message: 'Gagal memuat antrean persetujuan akun.' };
  }
}

export async function reviewEmailAccount(params: {
  token: string;
  accountId: string;
  action: 'approve' | 'reject';
  role?: UserRole;
  reason?: string;
}): Promise<EmailAuthResponse> {
  try {
    const res = await fetch('/api/auth/admin-review-account', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${params.token}`
      },
      body: JSON.stringify({
        accountId: params.accountId,
        action: params.action,
        role: params.role,
        reason: params.reason
      })
    });
    const data = (await res.json()) as EmailAuthResponse;
    return { ...data, ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false, message: 'Tidak dapat menyimpan keputusan persetujuan.' };
  }
}

export async function adminIssueQrLoginPass(
  token: string,
  accountId: string
): Promise<QrPassIssueResponse> {
  try {
    const res = await fetch('/api/auth/admin-issue-qr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ accountId })
    });
    const data = (await res.json()) as QrPassIssueResponse;
    return { ...data, ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false, message: 'Gagal menerbitkan Kode QR Masuk.' };
  }
}

export async function adminRevokeQrLoginPass(
  token: string,
  accountId: string
): Promise<QrPassIssueResponse> {
  try {
    const res = await fetch('/api/auth/admin-revoke-qr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ accountId })
    });
    const data = (await res.json()) as QrPassIssueResponse;
    return { ...data, ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false, message: 'Gagal mencabut Kode QR Masuk.' };
  }
}

export async function issueMyQrLoginPass(token: string): Promise<QrPassIssueResponse> {
  try {
    const res = await fetch('/api/auth/my-qr/issue', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      }
    });
    const data = (await res.json()) as QrPassIssueResponse;
    return { ...data, ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false, message: 'Gagal membuat Kode QR Masuk pribadi.' };
  }
}

export async function revokeMyQrLoginPass(token: string): Promise<QrPassIssueResponse> {
  try {
    const res = await fetch('/api/auth/my-qr/revoke', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      }
    });
    const data = (await res.json()) as QrPassIssueResponse;
    return { ...data, ok: Boolean(res.ok && data.ok) };
  } catch {
    return { ok: false, message: 'Gagal menonaktifkan Kode QR Masuk.' };
  }
}
