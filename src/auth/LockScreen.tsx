import { Copy, Download, Eye, EyeOff, KeyRound, Lock } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Button, Decor } from '../components/ui'
import { downloadBlob } from '../lib/backup'
import { PASSWORD_MIN, checkRecoveryCode, createAuth, getAuth, makeRecoveryCode, signIn, updateAuth } from './auth'

type Mode = 'setup' | 'login' | 'forgot' | { code: string; after: 'setup' | 'reset' }

function Frame({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-gradient-to-br from-petal via-paper to-lavender-light px-4 py-10">
      <Decor id="cloud" className="absolute -left-6 top-10 w-28 opacity-80" />
      <Decor id="star" className="absolute right-10 top-16 size-6" />
      <Decor id="sparkle" className="absolute bottom-16 left-12 size-5" />
      <Decor id="flower" className="absolute bottom-10 right-8 size-8" />
      <main className="pop-in relative w-full max-w-sm rounded-[2rem] bg-paper px-6 pb-7 pt-6 shadow-lift ring-1 ring-cocoa/10 sm:px-8">
        <div className="mb-5 flex flex-col items-center text-center">
          <img src="/brand/logo-circle.webp" alt="" className="size-16 drop-shadow-sm" />
          <p className="mt-2 font-display text-[1.15rem] font-semibold tracking-[0.06em] text-cocoa-deep">YUMORI <span className="text-rose">STUDIO</span></p>
          <p className="font-hand text-[1.1rem] text-cocoa">Your Little Creative Space.</p>
          <h1 className="mt-4 text-[1.3rem] font-semibold">{title}</h1>
          {subtitle && <p className="mt-1 text-[0.86rem] text-ink-soft">{subtitle}</p>}
        </div>
        {children}
      </main>
    </div>
  )
}

function Input({ label, type = 'text', value, onChange, autoComplete, autoFocus }: {
  label: string; type?: string; value: string; onChange: (v: string) => void; autoComplete: string; autoFocus?: boolean
}) {
  const [show, setShow] = useState(false)
  const id = useId()
  const isPw = type === 'password'
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[0.82rem] text-ink-soft">{label}</label>
      <div className="relative">
        <input id={id} className={`field ${isPw ? 'pr-12' : ''}`} type={isPw && !show ? 'password' : isPw ? 'text' : type} value={value}
          onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} autoFocus={autoFocus} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        {isPw && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-controls={id}
            className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-cocoa/70 hover:bg-petal">
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
    </div>
  )
}

function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p role="alert" className="rounded-2xl bg-petal px-3.5 py-2.5 text-[0.85rem] text-danger">{children}</p> : null
}

export function LockScreen({ hasAccount, onUnlock }: { hasAccount: boolean; onUnlock: () => void }) {
  const [mode, setMode] = useState<Mode>(hasAccount ? 'login' : 'setup')
  const [user, setUser] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => { setErr(''); setPw(''); setPw2('') }, [mode])
  useEffect(() => { if (hasAccount) void getAuth().then((a) => a && setUser((u) => u || a.username)) }, [hasAccount])

  const checkNew = () => {
    if (!user.trim()) return 'Choose a username.'
    if (pw.length < PASSWORD_MIN) return `The password needs at least ${PASSWORD_MIN} characters.`
    if (pw !== pw2) return 'The two passwords are not the same.'
    return ''
  }

  const submitSetup = async (e: FormEvent) => {
    e.preventDefault()
    const problem = checkNew(); if (problem) return setErr(problem)
    setBusy(true)
    try {
      const c = makeRecoveryCode()
      await createAuth(user, pw, c)
      setSaved(false); setMode({ code: c, after: 'setup' })
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  const submitLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (!user.trim() || !pw) return setErr('Enter your username and password.')
    setBusy(true)
    try {
      const r = await signIn(user, pw)
      if (r.ok) return onUnlock()
      setPw('')
      setErr(r.reason === 'wait' ? `Too many wrong tries. Please wait ${r.waitSeconds! >= 90 ? `${Math.ceil(r.waitSeconds! / 60)} minutes` : `${r.waitSeconds} seconds`} and try again.` : 'Username or password is not right.')
    } finally { setBusy(false) }
  }

  const submitForgot = async (e: FormEvent) => {
    e.preventDefault()
    const problem = checkNew(); if (problem) return setErr(problem)
    if (!code.trim()) return setErr('Enter your recovery code.')
    setBusy(true)
    try {
      if (!(await checkRecoveryCode(code))) return setErr('That recovery code is not right (or there were too many tries — wait a little).')
      const c = makeRecoveryCode()
      await updateAuth({ recoveryCode: code }, { username: user, password: pw, newRecoveryCode: c })
      setCode(''); setSaved(false); setMode({ code: c, after: 'reset' })
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }

  if (typeof mode === 'object') {
    const text = `YUMORI STUDIO recovery code\n\n${mode.code}\n\nUse it on the sign-in screen ("Forgot password?") if you ever forget your password.\nKeep it somewhere private.`
    return (
      <Frame title="Save your recovery code" subtitle="If you ever forget your password, this code is the only way back in. Nobody else can reset it for you.">
        <div className="space-y-4">
          <p className="select-all rounded-2xl bg-butter-light px-4 py-3.5 text-center font-mono text-[1.15rem] font-semibold tracking-[0.12em] text-cocoa-deep">{mode.code}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" icon={<Copy className="size-4" />} onClick={() => void navigator.clipboard?.writeText(mode.code)}>Copy</Button>
            <Button variant="outline" size="sm" icon={<Download className="size-4" />} onClick={() => downloadBlob(new Blob([text], { type: 'text/plain' }), 'yumori-studio-recovery-code.txt')}>Save as file</Button>
          </div>
          <p className="text-[0.8rem] text-ink-soft">Write it down or keep it in your phone's notes or password app — not on this laptop's desktop where others could find it.</p>
          <label className="flex items-start gap-2.5 text-[0.88rem]">
            <input type="checkbox" className="mt-1 size-4 accent-[var(--color-cocoa)]" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            I have saved my recovery code somewhere safe.
          </label>
          <Button className="w-full" disabled={!saved} onClick={onUnlock}>Open my studio</Button>
        </div>
      </Frame>
    )
  }

  if (mode === 'setup') {
    return (
      <Frame title="Make it yours" subtitle="Choose a username and password. The studio will ask for them every time it opens on this device.">
        <form onSubmit={submitSetup} className="space-y-3.5" noValidate>
          <Input label="Username" value={user} onChange={setUser} autoComplete="username" autoFocus />
          <Input label={`Password (at least ${PASSWORD_MIN} characters)`} type="password" value={pw} onChange={setPw} autoComplete="new-password" />
          <Input label="Type the password again" type="password" value={pw2} onChange={setPw2} autoComplete="new-password" />
          <ErrorText>{err}</ErrorText>
          <Button type="submit" className="w-full" loading={busy} icon={<Lock className="size-4" />}>Set up login</Button>
        </form>
      </Frame>
    )
  }

  if (mode === 'forgot') {
    return (
      <Frame title="Forgot password?" subtitle="Enter the recovery code you saved when you set up the login, then choose a new password.">
        <form onSubmit={submitForgot} className="space-y-3.5" noValidate>
          <Input label="Recovery code" value={code} onChange={setCode} autoComplete="off" autoFocus />
          <Input label="Username" value={user} onChange={setUser} autoComplete="username" />
          <Input label="New password" type="password" value={pw} onChange={setPw} autoComplete="new-password" />
          <Input label="Type the new password again" type="password" value={pw2} onChange={setPw2} autoComplete="new-password" />
          <ErrorText>{err}</ErrorText>
          <Button type="submit" className="w-full" loading={busy} icon={<KeyRound className="size-4" />}>Set new password</Button>
          <button type="button" onClick={() => setMode('login')} className="block w-full py-1 text-center text-[0.86rem] text-cocoa hover:underline">Back to sign in</button>
        </form>
      </Frame>
    )
  }

  return (
    <Frame title="Welcome back" subtitle="Sign in to open your studio.">
      <form onSubmit={submitLogin} className="space-y-3.5" noValidate>
        <Input label="Username" value={user} onChange={setUser} autoComplete="username" autoFocus={!user} />
        <Input label="Password" type="password" value={pw} onChange={setPw} autoComplete="current-password" autoFocus={!!user} />
        <ErrorText>{err}</ErrorText>
        <Button type="submit" className="w-full" loading={busy} icon={<Lock className="size-4" />}>Sign in</Button>
        <button type="button" onClick={() => setMode('forgot')} className="block w-full py-1 text-center text-[0.86rem] text-cocoa hover:underline">Forgot password?</button>
      </form>
    </Frame>
  )
}
