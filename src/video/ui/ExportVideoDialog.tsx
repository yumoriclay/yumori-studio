import { Download, Film } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '../../components/feedback'
import { Button, Field, Modal, ProgressBar } from '../../components/ui'
import { downloadBlob } from '../../lib/backup'
import { formatBytes } from '../../lib/media'
import { safeFileName } from '../../design/editor/ExportDialog'
import type { ExportQuality } from '../exportVideo'
import { formatTime, totalDuration } from '../timeline'
import type { VideoEditor } from '../useVideoEditor'

const QUALITIES: { id: ExportQuality; label: string; hint: string; bitrate: number }[] = [
  { id: 'standard', label: 'Standard', hint: 'Smaller file, great for Instagram', bitrate: 6_000_000 },
  { id: 'high', label: 'High', hint: 'Sharper details, bigger file', bitrate: 12_000_000 },
]

export function ExportVideoDialog({ open, onClose, ed, beforeExport }: { open: boolean; onClose: () => void; ed: VideoEditor; beforeExport: () => void }) {
  const p = ed.project!
  const toast = useToast()
  const total = totalDuration(p.clips)
  const [quality, setQuality] = useState<ExportQuality>('standard')
  const [name, setName] = useState(p.name)
  const [progress, setProgress] = useState<{ value: number; stage: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  useEffect(() => { if (open) { setName(p.name); setError(null) } }, [open])

  const run = async () => {
    beforeExport()
    setError(null)
    const ac = new AbortController()
    abort.current = ac
    setProgress({ value: 0, stage: 'Getting ready…' })
    const started = performance.now()
    try {
      const { exportVideo } = await import('../exportVideo')
      await ed.save()
      const blob = await exportVideo(p, { quality, signal: ac.signal, onProgress: (value, stage) => setProgress({ value, stage }) })
      const fileName = `${safeFileName(name) || 'yumori-video'}.mp4`
      downloadBlob(blob, fileName)
      await ed.setMeta({ exports: [...p.exports, { at: Date.now(), width: p.width, height: p.height, duration: total, fileName }].slice(-30) })
      toast(`MP4 saved (${formatBytes(blob.size)}, ${Math.round((performance.now() - started) / 1000)} s to render)`)
      onClose()
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') toast('Export stopped', 'info')
      else setError(e instanceof Error ? e.message : String(e))
    } finally {
      abort.current = null
      setProgress(null)
    }
  }

  const q = QUALITIES.find((x) => x.id === quality)!
  return (
    <Modal open={open} onClose={() => { if (!progress) onClose() }} title="Export MP4" footer={progress ? (
      <Button variant="outline" onClick={() => abort.current?.abort()}>Stop export</Button>
    ) : (
      <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button icon={<Download className="size-4" />} onClick={run} disabled={!p.clips.length} data-autofocus>Export MP4</Button>
      </>
    )}>
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl bg-cream px-4 py-3 ring-1 ring-cocoa/10">
          <Film className="size-6 text-cocoa" />
          <div className="text-[0.85rem]">
            <div className="font-semibold text-cocoa-deep">{p.width}×{p.height} · 30 fps · {formatTime(total)}</div>
            <div className="text-ink-soft">MP4 (H.264 + AAC) — ready to upload to Instagram. About {formatBytes(Math.round((q.bitrate + 192_000) / 8 * total))}.</div>
          </div>
        </div>
        <Field label="Quality">
          <div className="grid grid-cols-2 gap-2">
            {QUALITIES.map((x) => (
              <label key={x.id} className={`cursor-pointer rounded-2xl px-3 py-2 ring-1 ${quality === x.id ? 'bg-petal ring-cocoa' : 'bg-cream ring-cocoa/10'}`}>
                <input type="radio" name="vq" className="sr-only" checked={quality === x.id} onChange={() => setQuality(x.id)} disabled={!!progress} />
                <span className="block font-display text-cocoa-deep">{x.label}</span>
                <span className="text-[0.75rem] text-ink-soft">{x.hint}</span>
              </label>
            ))}
          </div>
        </Field>
        <Field label="File name"><input className="field" value={name} disabled={!!progress} onChange={(e) => setName(e.target.value)} aria-label="File name" /></Field>
        {progress && (
          <div className="space-y-1">
            <ProgressBar value={progress.value} label={progress.stage} />
            <p className="text-[0.75rem] text-ink-soft">Keep this tab open. Rendering happens on your device — nothing is uploaded.</p>
          </div>
        )}
        {error && <p role="alert" className="rounded-2xl bg-petal px-3 py-2 text-[0.85rem] text-danger">{error}</p>}
      </div>
    </Modal>
  )
}
