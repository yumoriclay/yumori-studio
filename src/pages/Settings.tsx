import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, Camera, Download, ExternalLink, KeyRound, Lock, HardDrive, PackagePlus, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useConfirm, useToast } from '../components/feedback'
import { Button, Field, Modal, PageHeader, ProgressBar } from '../components/ui'
import { BACKUP_TABLES, db } from '../db/db'
import { updatePreferences, usePreferences } from '../hooks/usePreferences'
import { backupFileName, downloadBlob, exportBackup, inspectBackup, restoreBackup } from '../lib/backup'
import { fetchCatalog, importCatalog } from '../lib/catalogImport'
import { formatBytes } from '../lib/media'
import { ensureBuiltInAssets } from '../lib/seed'
import { PASSWORD_MIN, getAuth, lockNow, makeRecoveryCode, setAutoLock, updateAuth } from '../auth/auth'
import { INSTAGRAM_REQUIREMENTS, INSTAGRAM_SOURCES, getInstagramConnector } from '../integrations/instagram'

function Section({ id, icon, title, children, desc }: { id?: string; icon: ReactNode; title: string; desc?: string; children: ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-24 p-5 sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-petal text-cocoa">{icon}</span>
        <div>
          <h2 className="text-lg font-semibold">{title}</h2>
          {desc && <p className="text-[0.88rem] text-ink-soft">{desc}</p>}
        </div>
      </div>
      {children}
    </section>
  )
}

export default function Settings() {
  const prefs = usePreferences()
  const toast = useToast()
  const confirm = useConfirm()

  useEffect(() => {
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  return (
    <>
      <PageHeader eyebrow="Settings" title="Studio settings" decor="flower" subtitle="Your profile, storage, backups and data." />
      <div className="grid gap-5 xl:grid-cols-2">
        <Section icon={<ShieldCheck className="size-5" />} title="Profile & preferences">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your name" hint="Used in the Home greeting" className="sm:col-span-2">
              <input className="field" defaultValue={prefs.ownerName} key={prefs.ownerName} placeholder="e.g. Yumi"
                onBlur={(e) => e.target.value !== prefs.ownerName && updatePreferences({ ownerName: e.target.value.trim() }).then(() => toast('Saved'))} />
            </Field>
            <Field label="Currency">
              <select className="field" value={prefs.currency} onChange={(e) => updatePreferences({ currency: e.target.value })}>
                {['IDR', 'USD', 'SGD', 'MYR', 'JPY', 'EUR'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Low stock alert at" hint="Products with this many or fewer are flagged">
              <input className="field" type="number" min={0} value={prefs.lowStockThreshold}
                onChange={(e) => updatePreferences({ lowStockThreshold: Math.max(0, Number(e.target.value) || 0) })} />
            </Field>
          </div>
        </Section>
        <LoginSection />
        <StorageSection />
        <BackupSection />
        <InstagramSection />
        <Section id="import" icon={<PackagePlus className="size-5" />} title="Import from the YUMORI CLAY website"
          desc="Copy the products listed on your website (names, prices, descriptions and photos) into the Product Library. Products already in the library (same SKU) are skipped, so your edits are never overwritten.">
          <CatalogImport />
        </Section>
        <Section icon={<RotateCcw className="size-5" />} title="Original brand artwork"
          desc="Brings back any original YUMORI CLAY logos, mascot artwork and decorations you deleted from Brand Assets. Nothing else is changed.">
          <Button variant="outline" onClick={async () => {
            try {
              const n = await ensureBuiltInAssets()
              toast(n ? `${n} original asset${n > 1 ? 's' : ''} restored` : 'All original assets are already in your library', n ? 'success' : 'info')
            } catch (e) { toast((e as Error).message, 'error') }
          }}>Restore built-in brand assets</Button>
        </Section>
        <Section icon={<Trash2 className="size-5" />} title="Erase all studio data" desc="Deletes every product, asset, style and setting stored by YUMORI STUDIO on this device. Make a backup first.">
          <Button variant="danger" onClick={async () => {
            if (!(await confirm({ title: 'Erase everything?', message: 'All products, photos, brand assets and settings on this device will be permanently deleted. This cannot be undone unless you have a backup.', confirmLabel: 'Yes, erase everything', danger: true }))) return
            if (!(await confirm({ title: 'Are you completely sure?', message: 'Last chance — this really deletes all YUMORI STUDIO data on this device.', confirmLabel: 'Erase all data', danger: true }))) return
            await db.delete()
            location.href = '/'
          }}>Erase all data…</Button>
        </Section>
      </div>
    </>
  )
}

function StorageSection() {
  const [estimate, setEstimate] = useState<{ usage?: number; quota?: number } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const toast = useToast()
  const stats = useLiveQuery(async () => {
    let originals = 0, thumbs = 0, files = 0
    await db.media.each((m) => { originals += m.size; thumbs += m.thumb?.size ?? 0; files++ })
    return {
      originals, thumbs, files,
      products: await db.products.count(), assets: await db.assets.count(), styles: await db.brandStyles.count(),
    }
  }, [])
  useEffect(() => {
    navigator.storage?.estimate?.().then(setEstimate)
    navigator.storage?.persisted?.().then(setPersisted)
  }, [stats])

  async function persist() {
    const ok = await navigator.storage?.persist?.()
    setPersisted(!!ok)
    toast(ok ? 'Storage is now protected from automatic clean-up' : 'The browser declined. Installing the app (Add to Home Screen) usually helps.', ok ? 'success' : 'info')
  }

  return (
    <Section icon={<HardDrive className="size-5" />} title="Storage" desc="Everything is stored privately in this browser on this device.">
      {estimate?.quota ? (
        <ProgressBar value={(estimate.usage ?? 0) / estimate.quota} label={`${formatBytes(estimate.usage ?? 0)} used of ${formatBytes(estimate.quota)} available`} />
      ) : <p className="text-[0.88rem] text-ink-soft">This browser does not report storage usage.</p>}
      {stats && (
        <dl className="mt-4 grid grid-cols-2 gap-2 text-[0.88rem] sm:grid-cols-3">
          {[
            ['Products', stats.products], ['Brand assets', stats.assets], ['Brand styles', stats.styles],
            ['Stored files', stats.files], ['Original files', formatBytes(stats.originals)], ['Previews', formatBytes(stats.thumbs)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-cream px-3 py-2 ring-1 ring-cocoa/10">
              <dt className="text-[0.75rem] text-ink-soft">{k}</dt><dd className="font-display text-[1.05rem] text-cocoa-deep">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3 text-[0.88rem]">
        {persisted ? <span className="rounded-full bg-mint px-3 py-1 text-[#4d6b44]">Protected storage is on</span> : (
          <>
            <Button size="sm" variant="soft" onClick={persist}>Protect my storage</Button>
            <span className="text-ink-soft">Asks the browser not to clear studio data when the device is low on space.</span>
          </>
        )}
      </div>
    </Section>
  )
}

function BackupSection() {
  const toast = useToast()
  const confirm = useConfirm()
  const [busy, setBusy] = useState<{ label: string; value: number } | null>(null)
  const abort = useRef<AbortController | null>(null)
  const [pending, setPending] = useState<{ file: File; counts: Record<string, number>; exportedAt: string } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const lastBackup = useLiveQuery(() => db.settings.get('lastBackupAt'), [])
  const [safety, setSafety] = useState<'idle' | 'busy' | 'done'>('idle')

  async function doExport() {
    abort.current = new AbortController()
    setBusy({ label: 'Preparing backup', value: 0 })
    try {
      const blob = await exportBackup((label, d, t) => setBusy({ label, value: d / t }), abort.current.signal)
      downloadBlob(blob, backupFileName())
      await db.settings.put({ key: 'lastBackupAt', value: Date.now() })
      toast(`Backup downloaded (${formatBytes(blob.size)})`)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast(`Backup failed: ${(e as Error).message}`, 'error')
      else toast('Backup cancelled', 'info')
    } finally {
      setBusy(null)
    }
  }

  async function choose(file?: File) {
    if (!file) return
    try {
      const { manifest, counts } = await inspectBackup(file)
      setSafety('idle')
      setPending({ file, counts, exportedAt: manifest.exportedAt })
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  async function doRestore() {
    if (!pending) return
    const ok = await confirm({ title: 'Replace all current data?', message: safety === 'done' ? 'Everything currently in the studio will be replaced by this backup. Your current data was saved to a file first.' : 'Everything currently in the studio will be replaced by this backup. You have not saved the current data — it cannot be brought back after this.', confirmLabel: 'Restore backup', danger: true })
    if (!ok) return
    const file = pending.file
    setPending(null)
    setBusy({ label: 'Restoring', value: 0 })
    try {
      await restoreBackup(file, (label, d, t) => setBusy({ label, value: d / t }))
      toast('Backup restored')
    } catch (e) {
      toast(`Restore failed — your existing data was left unchanged. ${(e as Error).message}`, 'error')
    } finally {
      setBusy(null)
    }
  }

  const last = lastBackup?.value as number | undefined
  return (
    <Section icon={<Archive className="size-5" />} title="Backup & restore"
      desc="A backup is one ZIP file with all your data and original photos. Keep it on Google Drive or your computer.">
      <p className="mb-4 text-[0.88rem] text-ink-soft">{last ? `Last backup: ${new Date(last).toLocaleString('en-GB')}` : 'No backup made on this device yet.'}</p>
      {busy ? (
        <div className="space-y-3">
          <ProgressBar value={busy.value} label={busy.label} />
          {abort.current && busy.label !== 'Restoring' && busy.label !== 'Reading files' && <Button size="sm" variant="ghost" onClick={() => abort.current?.abort()}>Cancel</Button>}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button icon={<Download className="size-4" />} onClick={doExport}>Download backup</Button>
          <Button variant="outline" icon={<Upload className="size-4" />} onClick={() => input.current?.click()}>Restore from backup…</Button>
          <input ref={input} type="file" accept=".zip,application/zip" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      )}
      <Modal open={!!pending} onClose={() => setPending(null)} title="Restore this backup?" size="sm"
        footer={<>
          <Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
          <Button variant="outline" icon={<Download className="size-4" />} disabled={safety === 'busy'} onClick={async () => {
            setSafety('busy')
            try { downloadBlob(await exportBackup(() => {}), backupFileName().replace('.zip', '-before-restore.zip')); await db.settings.put({ key: 'lastBackupAt', value: Date.now() }); setSafety('done') }
            catch (e) { toast(`Backup failed: ${(e as Error).message}`, 'error'); setSafety('idle') }
          }}>{safety === 'busy' ? 'Saving…' : safety === 'done' ? 'Current data saved ✓' : 'Save current data first'}</Button>
          <Button onClick={doRestore}>Restore</Button>
        </>}>
        {pending && (
          <div className="space-y-2 text-[0.9rem]">
            <p>Made on <b>{new Date(pending.exportedAt).toLocaleString('en-GB')}</b>. It contains:</p>
            <ul className="grid grid-cols-2 gap-1 text-ink-soft">
              {BACKUP_TABLES.filter((t) => pending.counts[t]).map((t) => <li key={t}>{pending.counts[t]} {t === 'media' ? 'files' : t}</li>)}
            </ul>
          </div>
        )}
      </Modal>
    </Section>
  )
}

function CatalogImport() {
  const toast = useToast()
  const [count, setCount] = useState<number | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  useEffect(() => { fetchCatalog().then((c) => setCount(c.products.length), () => setCount(0)) }, [])
  async function run() {
    setProgress(0)
    try {
      const r = await importCatalog((d, t) => setProgress(d / t))
      toast(`${r.added} product${r.added === 1 ? '' : 's'} imported${r.skipped ? `, ${r.skipped} already in library` : ''}${r.photoErrors ? `, ${r.photoErrors} photo(s) could not be loaded` : ''}`, r.photoErrors ? 'info' : 'success')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setProgress(null)
    }
  }
  if (progress !== null) return <ProgressBar value={progress} label="Importing products and photos" />
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={run} disabled={!count}>Import {count ? `${count} products` : 'products'}</Button>
      <span className="text-[0.8rem] text-ink-soft">Snapshot taken from the website on 11 Dec 2026. Stock is left empty for you to fill in.</span>
    </div>
  )
}

function InstagramSection() {
  const connected = getInstagramConnector() !== null
  return (
    <Section id="instagram" icon={<Camera className="size-5" />} title="Instagram connection"
      desc="Optional. The studio works fully without it: export your designs and post them from the Instagram app.">
      <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-cream px-3 py-1 text-[0.85rem]">
        <span className={`size-2 rounded-full ${connected ? 'bg-[#5d8a52]' : 'bg-ink-soft/50'}`} aria-hidden />
        {connected ? 'Connected' : 'Not connected'}
      </p>
      <p className="mb-2 text-[0.88rem] text-ink-soft">Automatic numbers in Analytics would need all of these:</p>
      <ul className="mb-3 list-disc space-y-1.5 pl-5 text-[0.86rem]">
        {INSTAGRAM_REQUIREMENTS.map((r) => <li key={r}>{r}</li>)}
      </ul>
      <p className="mb-3 text-[0.86rem] text-ink-soft">
        This version does not connect to Instagram and does not post for you. Analytics uses numbers you type in or import from Meta Business Suite, and imported Instagram data would be kept separate from them.
      </p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.82rem]">
        {INSTAGRAM_SOURCES.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cocoa hover:underline">{s.label} <ExternalLink className="size-3.5" /></a>)}
      </div>
    </Section>
  )
}

function LoginSection() {
  const toast = useToast()
  const auth = useLiveQuery(() => getAuth(), [])
  const [edit, setEdit] = useState(false)
  const [cur, setCur] = useState('')
  const [user, setUser] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [newCode, setNewCode] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [shownCode, setShownCode] = useState<string | null>(null)
  if (!auth) return null

  const open = () => { setUser(auth.username); setCur(''); setPw(''); setPw2(''); setNewCode(false); setErr(''); setEdit(true) }
  const save = async () => {
    if (!user.trim()) return setErr('Choose a username.')
    if (pw.length < PASSWORD_MIN) return setErr(`The new password needs at least ${PASSWORD_MIN} characters.`)
    if (pw !== pw2) return setErr('The two new passwords are not the same.')
    setBusy(true)
    try {
      const code = newCode ? makeRecoveryCode() : undefined
      await updateAuth({ password: cur }, { username: user, password: pw, newRecoveryCode: code })
      setEdit(false); toast('Login updated')
      if (code) setShownCode(code)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <Section id="login" icon={<Lock className="size-5" />} title="Login & lock"
      desc="The studio asks for your username and password every time it opens on this device.">
      <div className="space-y-4">
        <p className="text-[0.9rem]">Signed in as <b>{auth.username}</b></p>
        <Field label="Lock automatically after" hint="Counts time without taps or typing, also while the app is in the background">
          <select className="field" value={auth.autoLockMinutes} onChange={(e) => void setAutoLock(Number(e.target.value)).then(() => toast('Saved'))}>
            {[[5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [0, 'Only when I close the app or lock it']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" icon={<KeyRound className="size-4" />} onClick={open}>Change username or password</Button>
          <Button variant="ghost" icon={<Lock className="size-4" />} onClick={lockNow}>Lock now</Button>
        </div>
        <p className="text-[0.8rem] text-ink-soft">
          This keeps other people who use this laptop or phone out of the studio. It does not encrypt the stored files, so a technical person with developer tools could still get to them — keep your device itself locked too.
          Your login is not included in backups: on a new device you set up a login first, then restore your backup.
        </p>
      </div>
      <Modal open={edit} onClose={() => setEdit(false)} title="Change login" size="sm"
        footer={<><Button variant="ghost" onClick={() => setEdit(false)}>Cancel</Button><Button loading={busy} onClick={() => void save()}>Save</Button></>}>
        <div className="space-y-3.5">
          <Field label="Current password"><input className="field" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
          <Field label="Username"><input className="field" autoComplete="username" autoCapitalize="none" value={user} onChange={(e) => setUser(e.target.value)} /></Field>
          <Field label={`New password (at least ${PASSWORD_MIN} characters)`}><input className="field" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Field label="Type the new password again"><input className="field" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
          <label className="flex items-start gap-2.5 text-[0.86rem]">
            <input type="checkbox" className="mt-1 size-4" checked={newCode} onChange={(e) => setNewCode(e.target.checked)} />
            Also make a new recovery code (the old one stops working)
          </label>
          {err && <p role="alert" className="rounded-2xl bg-petal px-3.5 py-2.5 text-[0.85rem] text-danger">{err}</p>}
        </div>
      </Modal>
      <Modal open={!!shownCode} onClose={() => setShownCode(null)} title="Your new recovery code" size="sm"
        footer={<>
          <Button variant="outline" icon={<Download className="size-4" />} onClick={() => shownCode && downloadBlob(new Blob([`YUMORI STUDIO recovery code\n\n${shownCode}\n`], { type: 'text/plain' }), 'yumori-studio-recovery-code.txt')}>Save as file</Button>
          <Button onClick={() => setShownCode(null)}>I saved it</Button>
        </>}>
        <p className="mb-3 text-[0.88rem] text-ink-soft">Keep it somewhere private. It is the only way back in if you forget your password.</p>
        <p className="select-all rounded-2xl bg-butter-light px-4 py-3.5 text-center font-mono text-[1.1rem] font-semibold tracking-[0.12em] text-cocoa-deep">{shownCode}</p>
      </Modal>
    </Section>
  )
}
