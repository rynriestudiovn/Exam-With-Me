import { getTeamToken } from './announcements';

export interface AdminAccount {
  id: string;
  ref: string;
  provider: 'google' | 'email' | 'local';
  status: 'online' | 'active' | 'idle' | 'inactive';
  platform: 'web' | 'desktop';
  appVersion: string;
  firstSeen: number;
  lastSeen: number;
  sessions: number;
  events: number;
  lastPage: string;
  topUsage: Array<{ key: string; count: number }>;
}

export interface AdminEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  endDate: string;
  location: string;
  type: 'event' | 'exam' | 'tournament' | 'workshop' | 'other';
  link: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminClient {
  id: string;
  name: string;
  platform: 'web' | 'desktop';
  clientId: string;
  note: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRelease {
  id: string;
  version: string;
  channel: 'stable' | 'beta';
  title: string;
  notes: string;
  downloadUrl: string;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBug {
  id: string;
  title: string;
  description: string;
  category: 'bug' | 'ui' | 'feature' | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  page: string;
  platform: string;
  appVersion: string;
  reporterRef: string;
  status: 'new' | 'investigating' | 'fixed' | 'closed';
  adminNote: string;
  createdAt: number;
  updatedAt: number;
}

export interface AdminCaptchaStatsRow {
  day: string;
  provider: string;
  success: number;
  fail: number;
}

export interface AdminCaptchaInfo {
  turnstileConfigured: boolean;
  siteKey: string;
  provider: 'auto' | 'local' | 'turnstile';
  stats: AdminCaptchaStatsRow[];
}

export interface AdminOverview {
  now: number;
  accounts: {
    total: number;
    online: number;
    active24: number;
    active7: number;
    new7: number;
    sessions: number;
    events: number;
    byProvider: { google: number; email: number; local: number };
  };
  bugs: { total: number; new: number; investigating: number; fixed: number; closed: number };
  releases: { total: number; latest: AdminRelease | null };
  clients: { total: number; enabled: number; web: number; desktop: number };
  events: { total: number; upcoming: number; next: AdminEvent | null };
  announcements: number;
  captcha: {
    turnstileConfigured: boolean;
    provider: 'auto' | 'local' | 'turnstile';
    siteKey: string;
    last7: { turnstile: { success: number; fail: number }; local: { success: number; fail: number } };
  };
  recent: AdminAccount[];
}

async function adminRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getTeamToken();
  const headers: Record<string, string> = {
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...((init?.headers as Record<string, string> | undefined) || {}),
  };
  if (token) headers['x-team-token'] = token;
  const response = await fetch(path, { ...init, headers });
  const data = (await response.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (!response.ok || !data || data.ok === false) {
    throw new Error(data?.error || `Lỗi máy chủ (${response.status}).`);
  }
  return data;
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const data = await adminRequest<{ overview: AdminOverview }>('/api/admin/overview');
  return data.overview;
}

export async function listAdminAccounts(): Promise<AdminAccount[]> {
  const data = await adminRequest<{ accounts: AdminAccount[] }>('/api/admin/accounts');
  return data.accounts || [];
}

export async function purgeAdminAccount(id: string): Promise<void> {
  await adminRequest(`/api/admin/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listAdminEvents(): Promise<AdminEvent[]> {
  const data = await adminRequest<{ events: AdminEvent[] }>('/api/admin/events');
  return data.events || [];
}

export async function createAdminEvent(input: Partial<AdminEvent>): Promise<AdminEvent> {
  const data = await adminRequest<{ event: AdminEvent }>('/api/admin/events', { method: 'POST', body: JSON.stringify(input) });
  return data.event;
}

export async function updateAdminEvent(id: string, input: Partial<AdminEvent>): Promise<AdminEvent> {
  const data = await adminRequest<{ event: AdminEvent }>(`/api/admin/events/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return data.event;
}

export async function deleteAdminEvent(id: string): Promise<void> {
  await adminRequest(`/api/admin/events/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listAdminClients(): Promise<AdminClient[]> {
  const data = await adminRequest<{ clients: AdminClient[] }>('/api/admin/clients');
  return data.clients || [];
}

export async function createAdminClient(input: Partial<AdminClient>): Promise<AdminClient> {
  const data = await adminRequest<{ client: AdminClient }>('/api/admin/clients', { method: 'POST', body: JSON.stringify(input) });
  return data.client;
}

export async function updateAdminClient(id: string, input: Partial<AdminClient>): Promise<AdminClient> {
  const data = await adminRequest<{ client: AdminClient }>(`/api/admin/clients/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return data.client;
}

export async function deleteAdminClient(id: string): Promise<void> {
  await adminRequest(`/api/admin/clients/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listAdminReleases(): Promise<AdminRelease[]> {
  const data = await adminRequest<{ releases: AdminRelease[] }>('/api/admin/releases');
  return data.releases || [];
}

export async function createAdminRelease(input: Partial<AdminRelease>): Promise<AdminRelease> {
  const data = await adminRequest<{ release: AdminRelease }>('/api/admin/releases', { method: 'POST', body: JSON.stringify(input) });
  return data.release;
}

export async function updateAdminRelease(id: string, input: Partial<AdminRelease>): Promise<AdminRelease> {
  const data = await adminRequest<{ release: AdminRelease }>(`/api/admin/releases/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return data.release;
}

export async function deleteAdminRelease(id: string): Promise<void> {
  await adminRequest(`/api/admin/releases/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function listAdminBugs(): Promise<AdminBug[]> {
  const data = await adminRequest<{ bugs: AdminBug[] }>('/api/admin/bugs');
  return data.bugs || [];
}

export async function updateAdminBug(id: string, input: { status?: string; adminNote?: string }): Promise<AdminBug> {
  const data = await adminRequest<{ bug: AdminBug }>(`/api/admin/bugs/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return data.bug;
}

export async function deleteAdminBug(id: string): Promise<void> {
  await adminRequest(`/api/admin/bugs/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function getAdminCaptcha(): Promise<AdminCaptchaInfo> {
  const data = await adminRequest<{ captcha: AdminCaptchaInfo }>('/api/admin/captcha');
  return data.captcha;
}

export interface AppBroadcast {
  id: string;
  message: string;
  level: 'info' | 'success' | 'warning';
  active: boolean;
  updatedAt: number;
}

export interface AdminLiveInfo {
  now: number;
  online: AdminAccount[];
  counts: { online: number; desktop: number; web: number; google: number; email: number; local: number };
  broadcast: AppBroadcast | null;
}

export async function getAdminLive(): Promise<AdminLiveInfo> {
  const data = await adminRequest<{ now?: number } & AdminLiveInfo>('/api/admin/live');
  return {
    now: Number(data.now) || Date.now(),
    online: data.online || [],
    counts: data.counts || { online: 0, desktop: 0, web: 0, google: 0, email: 0, local: 0 },
    broadcast: data.broadcast || null,
  };
}

/** Gửi thông báo trực tiếp tới mọi ứng dụng đang mở, hoặc tắt thông báo hiện tại. */
export async function sendAdminBroadcast(input: {
  message?: string;
  level?: string;
  active?: boolean;
}): Promise<{ broadcast: AppBroadcast | null }> {
  const data = await adminRequest<{ broadcast?: AppBroadcast | null }>('/api/admin/broadcast', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return { broadcast: data.broadcast || null };
}

export interface AdminSecurityInfo {
  totpEnabled: boolean;
  recoveryCodesLeft: number;
  hasPassword: boolean;
}

export async function getAdminSecurity(): Promise<AdminSecurityInfo> {
  const data = await adminRequest<{ security: AdminSecurityInfo }>('/api/admin/security');
  return data.security;
}

export async function setupAdminTotp(): Promise<{ secret: string; uri: string }> {
  const data = await adminRequest<{ secret: string; uri: string }>('/api/admin/security/totp/setup', {
    method: 'POST',
    body: '{}',
  });
  return { secret: data.secret, uri: data.uri };
}

export async function enableAdminTotp(code: string): Promise<string[]> {
  const data = await adminRequest<{ recoveryCodes: string[] }>('/api/admin/security/totp/enable', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  return data.recoveryCodes || [];
}

export async function disableAdminTotp(code: string): Promise<void> {
  await adminRequest('/api/admin/security/totp/disable', { method: 'POST', body: JSON.stringify({ code }) });
}

export async function saveAdminCaptcha(input: { provider: string; siteKey: string }): Promise<void> {
  await adminRequest('/api/admin/captcha', { method: 'PUT', body: JSON.stringify(input) });
}
