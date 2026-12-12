import { db } from '../db/db'

/**
 * A simple owner lock for this device. The password is never stored: only a salted
 * PBKDF2-SHA-256 hash. A recovery code (shown once at setup) can reset the password.
 *
 * This keeps other people who use the same laptop or phone out of the app. It does not
 * encrypt the data in the browser's storage; someone with developer tools and time could
 * still read it. The login stays on this device and is not part of backups.
 */
export interface AuthRecord {
  username: string
  salt: string
  hash: string
  recoverySalt: string
  recoveryHash: string
  iterations: number
  autoLockMinutes: number
  failed: number
  lockedUntil: number
  createdAt: number
  updatedAt: number
}

const KEY = 'auth'
const SESSION = 'yumori-unlocked'
const ITERATIONS = 310_000

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function derive(secret: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, key, 256)
  return b64(bits)
}

/** Constant-time string compare. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

const normUser = (u: string) => u.trim().toLowerCase()
const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '')

export async function getAuth(): Promise<AuthRecord | null> {
  return ((await db.settings.get(KEY))?.value as AuthRecord | undefined) ?? null
}

export const PASSWORD_MIN = 6

/** Readable recovery code, e.g. "K7PM-2QXD-9TRB-4WHN" (no 0/O/1/I). */
export function makeRecoveryCode(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const r = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(r, (n) => abc[n % abc.length]).join('').match(/.{4}/g)!.join('-')
}

export async function createAuth(username: string, password: string, recoveryCode: string, autoLockMinutes = 15) {
  if (!normUser(username)) throw new Error('Choose a username.')
  if (password.length < PASSWORD_MIN) throw new Error(`The password needs at least ${PASSWORD_MIN} characters.`)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const rsalt = crypto.getRandomValues(new Uint8Array(16))
  const now = Date.now()
  const rec: AuthRecord = {
    username: username.trim(),
    salt: b64(salt), hash: await derive(`${normUser(username)}\n${password}`, salt, ITERATIONS),
    recoverySalt: b64(rsalt), recoveryHash: await derive(normCode(recoveryCode), rsalt, ITERATIONS),
    iterations: ITERATIONS, autoLockMinutes, failed: 0, lockedUntil: 0, createdAt: now, updatedAt: now,
  }
  await db.settings.put({ key: KEY, value: rec })
  markUnlocked()
  return rec
}

export type SignInResult = { ok: true } | { ok: false; reason: 'wrong' | 'wait'; waitSeconds?: number }

/** Wrong attempts beyond 5 make the next try wait (30 s, doubling, max 15 min). */
export async function signIn(username: string, password: string, now = Date.now()): Promise<SignInResult> {
  const a = await getAuth()
  if (!a) return { ok: true }
  if (a.lockedUntil > now) return { ok: false, reason: 'wait', waitSeconds: Math.ceil((a.lockedUntil - now) / 1000) }
  const salt = unb64(a.salt)
  const hash = await derive(`${normUser(username)}\n${password}`, salt, a.iterations)
  if (same(hash, a.hash)) {
    await db.settings.put({ key: KEY, value: { ...a, failed: 0, lockedUntil: 0 } })
    markUnlocked()
    return { ok: true }
  }
  const failed = a.failed + 1
  const lockedUntil = failed >= 5 ? now + Math.min(15 * 60_000, 30_000 * 2 ** (failed - 5)) : 0
  await db.settings.put({ key: KEY, value: { ...a, failed, lockedUntil } })
  return lockedUntil ? { ok: false, reason: 'wait', waitSeconds: Math.ceil((lockedUntil - now) / 1000) } : { ok: false, reason: 'wrong' }
}

export async function checkRecoveryCode(code: string): Promise<boolean> {
  const a = await getAuth()
  if (!a) return false
  if (a.lockedUntil > Date.now()) return false
  const ok = same(await derive(normCode(code), unb64(a.recoverySalt), a.iterations), a.recoveryHash)
  if (!ok) {
    const failed = a.failed + 1
    await db.settings.put({ key: KEY, value: { ...a, failed, lockedUntil: failed >= 5 ? Date.now() + Math.min(15 * 60_000, 30_000 * 2 ** (failed - 5)) : 0 } })
  }
  return ok
}

/** Change login details. Requires the current password, or a valid recovery code. */
export async function updateAuth(proof: { password?: string; recoveryCode?: string }, next: { username: string; password: string; newRecoveryCode?: string }) {
  const a = await getAuth()
  if (!a) throw new Error('No login is set up.')
  const okPassword = proof.password != null && same(await derive(`${normUser(a.username)}\n${proof.password}`, unb64(a.salt), a.iterations), a.hash)
  const okCode = proof.recoveryCode != null && same(await derive(normCode(proof.recoveryCode), unb64(a.recoverySalt), a.iterations), a.recoveryHash)
  if (!okPassword && !okCode) throw new Error(proof.password != null ? 'The current password is not right.' : 'The recovery code is not right.')
  const rec = await createAuth(next.username, next.password, next.newRecoveryCode ?? '', a.autoLockMinutes)
  // Keep the old recovery code unless a new one was issued.
  if (!next.newRecoveryCode) await db.settings.put({ key: KEY, value: { ...rec, recoverySalt: a.recoverySalt, recoveryHash: a.recoveryHash, createdAt: a.createdAt } })
  else await db.settings.put({ key: KEY, value: { ...rec, createdAt: a.createdAt } })
}

export async function setAutoLock(minutes: number) {
  const a = await getAuth()
  if (a) await db.settings.put({ key: KEY, value: { ...a, autoLockMinutes: minutes, updatedAt: Date.now() } })
}

/* Session: unlocked until the tab/app is closed, "Lock now", or auto-lock after inactivity. */
export function markUnlocked() { try { sessionStorage.setItem(SESSION, String(Date.now())) } catch { /* private mode */ } }
export function isUnlockedSession() { try { return !!sessionStorage.getItem(SESSION) } catch { return false } }
export function lockNow() {
  try { sessionStorage.removeItem(SESSION) } catch { /* ignore */ }
  window.dispatchEvent(new Event('yumori-lock'))
}
