import { journal } from './journal'
import type { TemplateDef } from './kit'
import { sky } from './sky'
import { sweet } from './sweet'
import { wonderland } from './wonderland'
import { reelCovers, stories } from './vertical'
import { carousels } from './carousels'

export * from './kit'

/** All built-in templates. Ids are permanent (designs remember them). */
export const TEMPLATES: TemplateDef[] = [...sweet, ...sky, ...journal, ...wonderland, ...carousels, ...stories, ...reelCovers]

export function getTemplate(id: string) {
  return TEMPLATES.find((t) => t.id === id)
}
