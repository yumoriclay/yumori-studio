import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { DEFAULT_PREFERENCES, type Preferences } from '../db/types'

export function usePreferences(): Preferences {
  const row = useLiveQuery(() => db.settings.get('preferences'), [])
  return { ...DEFAULT_PREFERENCES, ...(row?.value as Partial<Preferences> | undefined) }
}

export async function updatePreferences(patch: Partial<Preferences>) {
  await db.transaction('rw', db.settings, async () => {
    const cur = (await db.settings.get('preferences'))?.value as Preferences | undefined
    await db.settings.put({ key: 'preferences', value: { ...DEFAULT_PREFERENCES, ...cur, ...patch } })
  })
}
