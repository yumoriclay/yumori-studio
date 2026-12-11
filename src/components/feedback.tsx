import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Button, Modal } from './ui'

/* ───────────── Toasts ───────────── */

type ToastKind = 'success' | 'error' | 'info'
interface Toast { id: number; kind: ToastKind; message: string }

const ToastCtx = createContext<(message: string, kind?: ToastKind) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

/* ───────────── Confirm ───────────── */

interface ConfirmOptions {
  title: string
  message: ReactNode
  confirmLabel?: string
  danger?: boolean
}
const ConfirmCtx = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false)
/** `if (await confirm({...})) doIt()` */
export const useConfirm = () => useContext(ConfirmCtx)

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const toast = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = ++seq.current
    setToasts((t) => [...t.slice(-3), { id, kind, message }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500)
  }, [])

  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...o, resolve })), [])
  const close = (v: boolean) => { pending?.resolve(v); setPending(null) }

  return (
    <ToastCtx.Provider value={toast}>
      <ConfirmCtx.Provider value={confirm}>
        {children}
        <Modal open={!!pending} onClose={() => close(false)} title={pending?.title ?? ''} size="sm"
          footer={<>
            <Button variant="ghost" onClick={() => close(false)}>Cancel</Button>
            <Button variant={pending?.danger ? 'danger' : 'primary'} onClick={() => close(true)} data-autofocus>
              {pending?.confirmLabel ?? 'Confirm'}
            </Button>
          </>}>
          <div className="flex gap-3">
            {pending?.danger && <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger" />}
            <div className="text-[0.95rem] leading-relaxed text-ink-soft">{pending?.message}</div>
          </div>
        </Modal>
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-auto lg:top-6">
          {toasts.map((t) => (
            <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'}
              className="pop-in pointer-events-auto flex max-w-md items-start gap-2.5 rounded-2xl bg-ink px-4 py-3 text-[0.9rem] text-white shadow-lift">
              {t.kind === 'success' && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint" />}
              {t.kind === 'error' && <AlertTriangle className="mt-0.5 size-4 shrink-0 text-blush" />}
              {t.kind === 'info' && <Info className="mt-0.5 size-4 shrink-0 text-butter" />}
              <span className="flex-1">{t.message}</span>
              <button aria-label="Dismiss" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="opacity-70 hover:opacity-100"><X className="size-4" /></button>
            </div>
          ))}
        </div>
      </ConfirmCtx.Provider>
    </ToastCtx.Provider>
  )
}
