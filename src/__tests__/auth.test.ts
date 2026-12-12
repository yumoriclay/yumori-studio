import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import { checkRecoveryCode, createAuth, getAuth, makeRecoveryCode, signIn, updateAuth } from '../auth/auth'
import { exportBackup, inspectBackup, restoreBackup } from '../lib/backup'

const store = new Map<string, string>()
;(globalThis as { sessionStorage?: unknown }).sessionStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
}

describe('owner login', () => {
  beforeEach(async () => { await db.settings.clear() })

  it('stores only a hash and signs in with the right details', async () => {
    const code = makeRecoveryCode()
    expect(code).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/)
    await createAuth('Yumi', 'clay-love-7', code)
    const a = (await getAuth())!
    expect(JSON.stringify(a)).not.toContain('clay-love-7')
    expect(JSON.stringify(a)).not.toContain(code)
    expect((await signIn('yumi ', 'clay-love-7')).ok).toBe(true)
    expect((await signIn('Yumi', 'wrong')).ok).toBe(false)
    expect((await signIn('someone', 'clay-love-7')).ok).toBe(false)
  })

  it('makes repeated wrong tries wait', async () => {
    await createAuth('yumi', 'secret1', makeRecoveryCode())
    const t = Date.now()
    for (let i = 0; i < 4; i++) expect(await signIn('yumi', 'nope', t)).toEqual({ ok: false, reason: 'wrong' })
    const r = await signIn('yumi', 'nope', t)
    expect(r).toMatchObject({ ok: false, reason: 'wait' })
    // even the right password waits during the pause
    expect(await signIn('yumi', 'secret1', t + 1000)).toMatchObject({ reason: 'wait' })
    expect((await signIn('yumi', 'secret1', t + 31_000)).ok).toBe(true)
    expect((await getAuth())!.failed).toBe(0)
  })

  it('resets the password with the recovery code', async () => {
    const code = makeRecoveryCode()
    await createAuth('yumi', 'secret1', code)
    expect(await checkRecoveryCode('AAAA-BBBB-CCCC-DDDD')).toBe(false)
    expect(await checkRecoveryCode(code.toLowerCase().replace(/-/g, ' '))).toBe(true)
    const next = makeRecoveryCode()
    await updateAuth({ recoveryCode: code }, { username: 'yumi', password: 'newpass', newRecoveryCode: next })
    expect((await signIn('yumi', 'newpass')).ok).toBe(true)
    expect(await checkRecoveryCode(code)).toBe(false)
    expect(await checkRecoveryCode(next)).toBe(true)
  })

  it('needs the current password to change the login', async () => {
    const code = makeRecoveryCode()
    await createAuth('yumi', 'secret1', code)
    await expect(updateAuth({ password: 'bad' }, { username: 'yumi', password: 'other1' })).rejects.toThrow()
    await updateAuth({ password: 'secret1' }, { username: 'Mori', password: 'other1' })
    expect((await signIn('mori', 'other1')).ok).toBe(true)
    expect(await checkRecoveryCode(code)).toBe(true) // old code kept
  })

  it('keeps the login out of backups and in place after a restore', async () => {
    await createAuth('yumi', 'secret1', makeRecoveryCode())
    await db.settings.put({ key: 'lastBackupAt', value: 1 })
    const zip = await exportBackup()
    const { manifest } = await inspectBackup(zip)
    expect((manifest.tables.settings as { key: string }[]).map((r) => r.key)).not.toContain('auth')
    await createAuth('other', 'another1', makeRecoveryCode())
    await restoreBackup(zip)
    expect((await getAuth())!.username).toBe('other')
    expect(await db.settings.get('lastBackupAt')).toBeTruthy()
  })
})
