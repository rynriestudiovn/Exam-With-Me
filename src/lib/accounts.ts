import { useSyncExternalStore } from 'react';
import { COMMUNITY_SERVER_URL } from './community';

export type AccountProvider = 'email' | 'google' | 'local';

export interface LinkedGoogle {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  linkedAt: string;
}

export interface TwoFactorState {
  enabled: boolean;
  secret: string;
  recoveryCodes: string[];
  enabledAt?: string;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  displayName: string;
  provider: AccountProvider;
  passwordHash?: string;
  passwordSalt?: string;
  emailVerified: boolean;
  google?: LinkedGoogle;
  twoFactor?: TwoFactorState;
  /** Tài khoản khách: không cần email/mật khẩu, không hỏi CAPTCHA khi nộp bài. */
  guest?: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  lastLoginMethod?: string;
}

export interface GoogleProfile {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

const ACCOUNTS_KEY = 'ewm-accounts-v1';
const SESSION_KEY = 'ewm-session-v1';
const CODES_KEY = 'ewm-verification-codes-v1';
const AUTH_EVENT = 'ewm-auth-changed';

function safeGet(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // localStorage không khả dụng: giữ phiên trong bộ nhớ.
  }
}

function safeRemove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function randomId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(out);
  else for (let i = 0; i < length; i += 1) out[i] = Math.floor(Math.random() * 256);
  return out;
}

function fallbackHash(input: string): string {
  // FNV-1a 64-bit dạng hex, chỉ dùng khi Web Crypto không khả dụng.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function hashPasswordWith(password: string, salt: string): Promise<string> {
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
  if (subtle) {
    try {
      const encoder = new TextEncoder();
      const key = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
      const iterations = 120000;
      const bits = await subtle.deriveBits(
        { name: 'PBKDF2', salt: encoder.encode(salt), iterations, hash: 'SHA-256' },
        key,
        256
      );
      return `pbkdf2$${iterations}$${bytesToBase64(new Uint8Array(bits))}`;
    } catch {
      // rơi xuống hàm dự phòng
    }
  }
  return `fnv$${fallbackHash(`${salt}:${password}`)}`;
}

async function verifyPassword(password: string, account: UserAccount): Promise<boolean> {
  if (!account.passwordHash || !account.passwordSalt) return false;
  if (account.passwordHash.startsWith('pbkdf2$')) {
    const parts = account.passwordHash.split('$');
    const iterations = Number(parts[1]) || 120000;
    const expected = parts[2] || '';
    const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
    if (subtle) {
      try {
        const encoder = new TextEncoder();
        const key = await subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
        const bits = await subtle.deriveBits(
          { name: 'PBKDF2', salt: encoder.encode(account.passwordSalt), iterations, hash: 'SHA-256' },
          key,
          256
        );
        return bytesToBase64(new Uint8Array(bits)) === expected;
      } catch {
        // thử hàm dự phòng
      }
    }
    return fallbackHash(`${account.passwordSalt}:${password}`) === expected;
  }
  return account.passwordHash === `fnv$${fallbackHash(`${account.passwordSalt}:${password}`)}`;
}

export function loadAccounts(): UserAccount[] {
  try {
    const parsed = JSON.parse(safeGet(ACCOUNTS_KEY) || '[]');
    return Array.isArray(parsed) ? (parsed as UserAccount[]) : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: UserAccount[]) {
  safeSet(ACCOUNTS_KEY, JSON.stringify(accounts));
}

let cachedAccount: UserAccount | null = null;

function readSessionAccount(accounts: UserAccount[]): UserAccount | null {
  const id = safeGet(SESSION_KEY);
  if (!id) return null;
  return accounts.find((item) => item.id === id) || null;
}

function refreshCache() {
  cachedAccount = readSessionAccount(loadAccounts());
}

refreshCache();

function emitAuthChange() {
  refreshCache();
  try {
    window.dispatchEvent(new Event(AUTH_EVENT));
  } catch {
    // ignore
  }
}

export function subscribeAuth(callback: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === SESSION_KEY || event.key === ACCOUNTS_KEY) callback();
  };
  window.addEventListener(AUTH_EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(AUTH_EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
}

export function getAuthSnapshot(): UserAccount | null {
  return cachedAccount;
}

export function useAuthAccount(): UserAccount | null {
  return useSyncExternalStore(subscribeAuth, getAuthSnapshot, getAuthSnapshot);
}

function updateAccountRecord(userId: string, updater: (account: UserAccount) => UserAccount): UserAccount | null {
  const accounts = loadAccounts();
  let next: UserAccount | null = null;
  const mapped = accounts.map((item) => {
    if (item.id !== userId) return item;
    next = { ...updater(item), updatedAt: new Date().toISOString() };
    return next;
  });
  saveAccounts(mapped);
  emitAuthChange();
  return next;
}

export function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function passwordStrength(password: string): { score: number; label: string } {
  const value = String(password || '');
  let score = 0;
  if (value.length >= 6) score += 1;
  if (value.length >= 10) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  const label = score <= 1 ? 'Yếu' : score <= 2 ? 'Trung bình' : score <= 3 ? 'Khá' : score === 4 ? 'Mạnh' : 'Rất mạnh';
  return { score: Math.min(5, score), label };
}

export async function createEmailAccount(input: {
  name: string;
  displayName: string;
  email: string;
  password: string;
}): Promise<UserAccount> {
  const email = normalizeEmail(input.email);
  const name = String(input.name || '').trim();
  const displayName = String(input.displayName || name).trim();
  if (!name) throw new Error('Hãy nhập họ và tên.');
  if (!displayName) throw new Error('Hãy nhập tên hiển thị.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email không hợp lệ.');
  if (String(input.password || '').length < 6) throw new Error('Mật khẩu cần ít nhất 6 kí tự.');
  const accounts = loadAccounts();
  if (accounts.some((item) => normalizeEmail(item.email) === email)) {
    throw new Error('Email này đã có tài khoản. Hãy đăng nhập hoặc đặt lại mật khẩu.');
  }
  const salt = bytesToBase64(randomBytes(16));
  const passwordHash = await hashPasswordWith(input.password, salt);
  const now = new Date().toISOString();
  const account: UserAccount = {
    id: randomId('user'),
    email,
    name,
    displayName,
    provider: 'email',
    passwordHash,
    passwordSalt: salt,
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
  };
  saveAccounts([...accounts, account]);
  return account;
}

export async function authenticateEmail(
  emailInput: string,
  password: string
): Promise<{ ok: boolean; account?: UserAccount; error?: string }> {
  const email = normalizeEmail(emailInput);
  const account = loadAccounts().find((item) => normalizeEmail(item.email) === email);
  if (!account) return { ok: false, error: 'Không tìm thấy tài khoản với email này.' };
  if (!account.passwordHash) {
    return { ok: false, error: 'Tài khoản này đăng nhập bằng Google hoặc chưa đặt mật khẩu. Hãy dùng Google hoặc đặt lại mật khẩu.' };
  }
  const ok = await verifyPassword(password, account);
  if (!ok) return { ok: false, error: 'Mật khẩu không đúng.' };
  return { ok: true, account };
}

export async function createOrLinkGoogleAccount(profile: GoogleProfile): Promise<UserAccount> {
  const accounts = loadAccounts();
  const email = normalizeEmail(profile.email);
  if (!profile.sub || !email) throw new Error('Google không trả về đủ thông tin tài khoản.');
  const now = new Date().toISOString();
  const linked: LinkedGoogle = {
    sub: String(profile.sub),
    email,
    name: profile.name || '',
    picture: profile.picture || '',
    linkedAt: now,
  };
  const byGoogle = accounts.find((item) => item.google?.sub === linked.sub);
  const byEmail = accounts.find((item) => normalizeEmail(item.email) === email);
  const existing = byGoogle || byEmail;
  if (existing) {
    const updated = updateAccountRecord(existing.id, (account) => ({
      ...account,
      google: { ...linked, linkedAt: account.google?.linkedAt || now },
      name: account.name || profile.name || email.split('@')[0],
      emailVerified: true,
    }));
    return updated || existing;
  }
  const account: UserAccount = {
    id: randomId('user'),
    email,
    name: String(profile.name || email.split('@')[0]).trim(),
    displayName: String(profile.name || email.split('@')[0]).trim(),
    provider: 'google',
    emailVerified: true,
    google: linked,
    createdAt: now,
    updatedAt: now,
  };
  saveAccounts([...accounts, account]);
  return account;
}

export async function linkGoogleToAccount(userId: string, profile: GoogleProfile): Promise<UserAccount> {
  const accounts = loadAccounts();
  const email = normalizeEmail(profile.email);
  const other = accounts.find((item) => item.id !== userId && item.google?.sub === String(profile.sub));
  if (other) throw new Error('Tài khoản Google này đã được liên kết với một tài khoản khác trong ứng dụng.');
  const current = accounts.find((item) => item.id === userId);
  if (!current) throw new Error('Không tìm thấy tài khoản hiện tại.');
  const updated = updateAccountRecord(userId, (account) => ({
    ...account,
    google: {
      sub: String(profile.sub),
      email,
      name: profile.name || '',
      picture: profile.picture || '',
      linkedAt: new Date().toISOString(),
    },
    emailVerified: true,
  }));
  if (!updated) throw new Error('Không thể liên kết tài khoản Google.');
  return updated;
}

export function unlinkGoogleFromAccount(userId: string): UserAccount {
  const account = loadAccounts().find((item) => item.id === userId);
  if (!account) throw new Error('Không tìm thấy tài khoản.');
  if (!account.passwordHash) {
    throw new Error('Hãy đặt mật khẩu trước khi hủy liên kết Google để không bị khóa tài khoản.');
  }
  const updated = updateAccountRecord(userId, (item) => ({ ...item, google: undefined }));
  if (!updated) throw new Error('Không thể hủy liên kết Google.');
  return updated;
}

export async function changeAccountPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<UserAccount> {
  if (String(newPassword || '').length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 kí tự.');
  const account = loadAccounts().find((item) => item.id === userId);
  if (!account) throw new Error('Không tìm thấy tài khoản.');
  if (account.passwordHash) {
    const ok = await verifyPassword(currentPassword, account);
    if (!ok) throw new Error('Mật khẩu hiện tại không đúng.');
  }
  const salt = bytesToBase64(randomBytes(16));
  const passwordHash = await hashPasswordWith(newPassword, salt);
  const updated = updateAccountRecord(userId, (item) => ({
    ...item,
    passwordHash,
    passwordSalt: salt,
    provider: item.provider === 'local' || item.provider === 'google' ? (item.google ? 'google' : 'email') : item.provider,
  }));
  if (!updated) throw new Error('Không thể đổi mật khẩu.');
  return updated;
}

export async function resetPasswordByEmail(emailInput: string, newPassword: string): Promise<UserAccount> {
  if (String(newPassword || '').length < 6) throw new Error('Mật khẩu mới cần ít nhất 6 kí tự.');
  const email = normalizeEmail(emailInput);
  const account = loadAccounts().find((item) => normalizeEmail(item.email) === email);
  if (!account) throw new Error('Không tìm thấy tài khoản với email này.');
  const salt = bytesToBase64(randomBytes(16));
  const passwordHash = await hashPasswordWith(newPassword, salt);
  const updated = updateAccountRecord(account.id, (item) => ({
    ...item,
    passwordHash,
    passwordSalt: salt,
    provider: 'email',
  }));
  if (!updated) throw new Error('Không thể đặt lại mật khẩu.');
  return updated;
}

export function setAccountTwoFactor(userId: string, state: TwoFactorState | undefined): UserAccount {
  const updated = updateAccountRecord(userId, (item) => ({ ...item, twoFactor: state }));
  if (!updated) throw new Error('Không thể cập nhật xác minh 2 lớp.');
  return updated;
}

export function consumeRecoveryCode(userId: string, codeInput: string): boolean {
  const code = String(codeInput || '').trim().toUpperCase();
  const account = loadAccounts().find((item) => item.id === userId);
  if (!account?.twoFactor?.recoveryCodes?.length) return false;
  if (!account.twoFactor.recoveryCodes.includes(code)) return false;
  updateAccountRecord(userId, (item) => ({
    ...item,
    twoFactor: item.twoFactor
      ? { ...item.twoFactor, recoveryCodes: item.twoFactor.recoveryCodes.filter((itemCode) => itemCode !== code) }
      : undefined,
  }));
  return true;
}

export function updateAccountRecordFull(userId: string, patch: Partial<UserAccount>): UserAccount | null {
  return updateAccountRecord(userId, (item) => ({ ...item, ...patch, id: item.id }));
}

export function startSession(userId: string, method = 'password') {
  const accounts = loadAccounts();
  const exists = accounts.find((item) => item.id === userId);
  if (!exists) throw new Error('Không tìm thấy tài khoản để đăng nhập.');
  const now = new Date().toISOString();
  saveAccounts(
    accounts.map((item) => (item.id === userId ? { ...item, lastLoginAt: now, lastLoginMethod: method, updatedAt: now } : item))
  );
  safeSet(SESSION_KEY, userId);
  emitAuthChange();
}

export function signOut() {
  safeRemove(SESSION_KEY);
  emitAuthChange();
}

/** Đăng nhập nhanh bằng tài khoản khách (lưu trên máy này, không cần email/mật khẩu/mã xác thực). */
export function signInAsGuest(displayName = 'Khách'): UserAccount {
  const accounts = loadAccounts();
  const existing = accounts.find((item) => item.guest);
  if (existing) {
    startSession(existing.id, 'guest');
    return loadAccounts().find((item) => item.id === existing.id) || existing;
  }
  const now = new Date().toISOString();
  const account: UserAccount = {
    id: randomId('guest'),
    email: 'khach@local',
    name: displayName,
    displayName,
    provider: 'local',
    emailVerified: true,
    guest: true,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
    lastLoginMethod: 'guest',
  };
  saveAccounts([...accounts, account]);
  safeSet(SESSION_KEY, account.id);
  emitAuthChange();
  return account;
}

/** Tạo tài khoản cục bộ cho bản cũ đã có dữ liệu, để bản cập nhật không hỏi lại onboarding. */
export function ensureLegacySession(displayName: string): UserAccount {
  const existing = loadAccounts();
  if (existing.length) {
    const first = existing[0];
    if (!safeGet(SESSION_KEY)) safeSet(SESSION_KEY, first.id);
    emitAuthChange();
    return first;
  }
  const now = new Date().toISOString();
  const account: UserAccount = {
    id: randomId('user'),
    email: 'hocvien@local',
    name: displayName || 'Học viên',
    displayName: displayName || 'Học viên',
    provider: 'local',
    emailVerified: true,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
    lastLoginMethod: 'legacy',
  };
  saveAccounts([account]);
  safeSet(SESSION_KEY, account.id);
  emitAuthChange();
  return account;
}

/* ---------- Mã xác minh email ---------- */
type CodePurpose = 'register' | 'reset' | 'verify' | '2fa';

interface StoredCode {
  email: string;
  purpose: CodePurpose;
  code: string;
  expiresAt: number;
}

function loadCodes(): Record<string, StoredCode> {
  try {
    const parsed = JSON.parse(safeGet(CODES_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredCode>) : {};
  } catch {
    return {};
  }
}

function saveCodes(codes: Record<string, StoredCode>) {
  safeSet(CODES_KEY, JSON.stringify(codes));
}

export async function requestVerificationCode(
  emailInput: string,
  purpose: CodePurpose
): Promise<{ code: string; sent: boolean; message: string }> {
  const email = normalizeEmail(emailInput);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email không hợp lệ.');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const codes = loadCodes();
  codes[`${purpose}:${email}`] = { email, purpose, code, expiresAt: Date.now() + 10 * 60 * 1000 };
  saveCodes(codes);

  const payload = JSON.stringify({ email, code, purpose });
  let sent = false;
  let message = 'Chưa cấu hình dịch vụ gửi mail. Mã xác minh đang hiển thị ngay bên dưới để bạn dùng.';
  try {
    const base = window.desktop ? COMMUNITY_SERVER_URL : '';
    const url = `${base}/api/auth/send-code`;
    if (window.desktop?.communityRequest) {
      const res = await window.desktop.communityRequest({
        url,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        timeoutMs: 12000,
      });
      if (res.ok) {
        try {
          const data = JSON.parse(res.text) as { ok?: boolean; sent?: boolean; configured?: boolean; message?: string };
          if (data.ok && data.sent) {
            sent = true;
            message = 'Đã gửi mã xác minh tới email của bạn. Hãy kiểm tra hộp thư (cả thư rác).';
          } else {
            message = data.message || message;
          }
        } catch {
          // giữ thông báo mặc định
        }
      }
    } else {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; sent?: boolean; configured?: boolean; message?: string };
      if (data.ok && data.sent) {
        sent = true;
        message = 'Đã gửi mã xác minh tới email của bạn. Hãy kiểm tra hộp thư (cả thư rác).';
      } else if (data.message) {
        message = data.message;
      }
    }
  } catch {
    // Không có mạng hoặc Worker chưa bật: vẫn dùng mã hiển thị trong app.
  }
  return { code, sent, message };
}

export function verifyVerificationCode(emailInput: string, purpose: CodePurpose, codeInput: string): { ok: boolean; error?: string } {
  const email = normalizeEmail(emailInput);
  const key = `${purpose}:${email}`;
  const codes = loadCodes();
  const stored = codes[key];
  const code = String(codeInput || '').replace(/\s+/g, '');
  if (!stored) return { ok: false, error: 'Hãy bấm gửi mã xác minh trước.' };
  if (Date.now() > stored.expiresAt) return { ok: false, error: 'Mã xác minh đã hết hạn. Hãy gửi lại mã mới.' };
  if (!/^\d{6}$/.test(code)) return { ok: false, error: 'Mã xác minh gồm 6 chữ số.' };
  if (stored.code !== code) return { ok: false, error: 'Mã xác minh không đúng.' };
  delete codes[key];
  saveCodes(codes);
  return { ok: true };
}

/* ---------- TOTP 2FA (Google Authenticator / Authy) ---------- */
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(): string {
  const bytes = randomBytes(20);
  let bits = '';
  for (let i = 0; i < bytes.length; i += 1) bits += bytes[i].toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += BASE32_ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

function base32Decode(secretInput: string): Uint8Array {
  const secret = String(secretInput || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (let i = 0; i < secret.length; i += 1) {
    const index = BASE32_ALPHABET.indexOf(secret[i]);
    if (index < 0) continue;
    bits += index.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return new Uint8Array(bytes);
}

function base32Encode(bytes: Uint8Array): string {
  let bits = '';
  for (let i = 0; i < bytes.length; i += 1) bits += bytes[i].toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) out += BASE32_ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

async function hmacSha1(keyBytes: Uint8Array, messageBytes: Uint8Array): Promise<Uint8Array> {
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined;
  if (subtle) {
    const keyData = new Uint8Array(keyBytes).buffer;
    const msgData = new Uint8Array(messageBytes).buffer;
    const key = await subtle.importKey('raw', keyData, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const sig = await subtle.sign('HMAC', key, msgData);
    return new Uint8Array(sig);
  }
  // HMAC-SHA1 dự phòng (JS thuần, ngắn gọn) để chạy cả khi không có Web Crypto.
  const blockSize = 64;
  const k = new Uint8Array(blockSize);
  k.set(keyBytes.slice(0, blockSize));
  if (keyBytes.length > blockSize) {
    const hashed = sha1(keyBytes);
    k.set(hashed, 0);
  }
  const oKey = new Uint8Array(blockSize);
  const iKey = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i += 1) {
    oKey[i] = k[i] ^ 0x5c;
    iKey[i] = k[i] ^ 0x36;
  }
  const inner = sha1(concatBytes(iKey, messageBytes));
  return sha1(concatBytes(oKey, inner));
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function sha1(data: Uint8Array): Uint8Array {
  const ml = data.length * 8;
  const padded = new Uint8Array(((data.length + 9 + 63) >> 6) << 6);
  padded.set(data, 0);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(ml / 0x100000000), false);
  view.setUint32(padded.length - 4, ml >>> 0, false);
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 80; i += 1) {
      const n = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (n << 1) | (n >>> 31);
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i += 1) {
      let f = 0;
      let k = 0;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }
  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return out;
}

export async function generateTotp(secret: string, offset = 0): Promise<string> {
  const counter = Math.floor(Date.now() / 1000 / 30) + offset;
  const msg = new Uint8Array(8);
  const view = new DataView(msg.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);
  const digest = await hmacSha1(base32Decode(secret), msg);
  const index = (digest[digest.length - 1] & 0x0f) % digest.length;
  if (index + 4 > digest.length) return '';
  const code =
    ((digest[index] & 0x7f) << 24) |
    ((digest[index + 1] & 0xff) << 16) |
    ((digest[index + 2] & 0xff) << 8) |
    (digest[index + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

export async function verifyTotp(secret: string, codeInput: string): Promise<boolean> {
  const code = String(codeInput || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = await generateTotp(secret, offset);
    if (expected && expected === code) return true;
  }
  return false;
}

export function generateRecoveryCodes(count = 8): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = randomBytes(4);
    out.push(base32Encode(bytes).slice(0, 8));
  }
  return out;
}

export function totpUri(email: string, secret: string): string {
  const issuer = 'Exam With Me';
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}
