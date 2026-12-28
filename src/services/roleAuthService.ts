export interface RoleAuthStatus {
  roleAccessEnabled: boolean;
  configured: boolean;
  source: 'env' | 'claimed' | 'unset';
  adminUsername: string;
}

export interface RoleVerifyResult {
  ok: boolean;
  token?: string;
  adminUsername?: string;
  source?: 'env' | 'claimed';
  setupRequired?: boolean;
  exp?: number;
  message?: string;
}

export async function fetchRoleAuthStatus(): Promise<RoleAuthStatus> {
  try {
    const res = await fetch('/api/auth/role-status', {
      method: 'GET',
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) {
      return {
        roleAccessEnabled: true,
        configured: false,
        source: 'unset',
        adminUsername: 'admin'
      };
    }
    const data = (await res.json()) as Partial<RoleAuthStatus>;
    return {
      roleAccessEnabled: data.roleAccessEnabled !== false,
      configured: Boolean(data.configured),
      source:
        data.source === 'env' || data.source === 'claimed' || data.source === 'unset'
          ? data.source
          : 'unset',
      adminUsername: typeof data.adminUsername === 'string' && data.adminUsername.trim()
        ? data.adminUsername.trim()
        : 'admin'
    };
  } catch {
    return {
      roleAccessEnabled: true,
      configured: false,
      source: 'unset',
      adminUsername: 'admin'
    };
  }
}

export async function submitInitialAdminSetup(params: {
  username: string;
  passcode: string;
}): Promise<RoleVerifyResult> {
  try {
    const res = await fetch('/api/auth/admin-setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params)
    });
    const data = (await res.json()) as RoleVerifyResult;
    return {
      ok: Boolean(res.ok && data.ok),
      token: data.token,
      adminUsername: data.adminUsername,
      source: data.source,
      exp: data.exp,
      message: data.message
    };
  } catch {
    return { ok: false, message: 'Tidak dapat terhubung ke server verifikasi.' };
  }
}

export async function verifyAdminRolePasscode(params: {
  userId: string;
  username: string;
  role: string;
  passcode: string;
}): Promise<RoleVerifyResult> {
  try {
    const res = await fetch('/api/auth/verify-role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(params)
    });
    const data = (await res.json()) as RoleVerifyResult;
    return {
      ok: Boolean(res.ok && data.ok),
      token: data.token,
      adminUsername: data.adminUsername,
      source: data.source,
      setupRequired: Boolean(data.setupRequired || res.status === 428),
      exp: data.exp,
      message: data.message
    };
  } catch {
    return { ok: false, message: 'Tidak dapat terhubung ke server verifikasi.' };
  }
}

export async function rotateAdminCredential(params: {
  token: string;
  username: string;
  passcode: string;
}): Promise<RoleVerifyResult> {
  try {
    const res = await fetch('/api/auth/admin-rotate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${params.token}`
      },
      body: JSON.stringify({
        username: params.username,
        passcode: params.passcode
      })
    });
    const data = (await res.json()) as RoleVerifyResult;
    return {
      ok: Boolean(res.ok && data.ok),
      token: data.token,
      adminUsername: data.adminUsername,
      source: data.source,
      exp: data.exp,
      message: data.message
    };
  } catch {
    return { ok: false, message: 'Tidak dapat terhubung ke server verifikasi.' };
  }
}

export async function validateAdminRoleSession(token: string): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch('/api/auth/role-session', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      }
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { valid?: boolean };
    return Boolean(data.valid);
  } catch {
    return false;
  }
}
