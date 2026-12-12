import { useLiveQuery } from 'dexie-react-hooks'
import { History, RotateCcw } from 'lucide-react'
import { useConfirm } from '../../components/feedback'
import { Button, EmptyState, Modal } from '../../components/ui'
import { db } from '../../db/db'
import { formatDateTime } from '../../lib/format'
import { MAX_VERSIONS } from '../store'
import { useBlobUrl } from '../templateThumbs'
import type { DesignVersion } from '../types'

function Thumb({ blob }: { blob?: Blob }) {
  const url = useBlobUrl(blob)
  return url ? <img src={url} alt="" className="h-20 w-16 shrink-0 rounded-lg object-cover ring-1 ring-cocoa/10" /> : <div className="h-20 w-16 shrink-0 rounded-lg bg-petal" />
}

export function VersionHistory({ open, onClose, designId, onRestore }: { open: boolean; onClose: () => void; designId: string; onRestore: (v: DesignVersion) => void }) {
  const versions = useLiveQuery(() => (open ? db.designVersions.where('designId').equals(designId).reverse().sortBy('savedAt') : []), [open, designId]) ?? []
  const confirm = useConfirm()
  return (
    <Modal open={open} onClose={onClose} title="Version history" size="md">
      <p className="mb-4 text-[0.85rem] text-ink-soft">
        A version is kept every time you press Save (Ctrl+S), before a resize and before restoring. The last {MAX_VERSIONS} are kept.
      </p>
      {versions.length === 0
        ? <EmptyState decor="cloud" title="No saved versions yet">Press Save in the editor to keep a version you can come back to.</EmptyState>
        : (
          <ul className="space-y-2">
            {versions.map((v) => (
              <li key={v.id} className="flex items-center gap-3 rounded-2xl bg-cream p-2.5 ring-1 ring-cocoa/10">
                <Thumb blob={v.thumb} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-[0.9rem] text-cocoa-deep">{v.label}</div>
                  <div className="text-[0.75rem] text-ink-soft">{formatDateTime(v.savedAt)} · {v.snapshot.width}×{v.snapshot.height}</div>
                </div>
                <Button size="sm" variant="outline" icon={<RotateCcw className="size-3.5" />} onClick={async () => {
                  if (await confirm({ title: 'Restore this version?', message: 'Your current design is saved as a version first, so nothing is lost. You can also undo.', confirmLabel: 'Restore' })) {
                    onRestore(v)
                    onClose()
                  }
                }}>Restore</Button>
              </li>
            ))}
          </ul>
        )}
      <div className="mt-3 flex items-center gap-1.5 text-[0.75rem] text-ink-soft"><History className="size-3.5" />Auto-save keeps your latest work at all times.</div>
    </Modal>
  )
}
