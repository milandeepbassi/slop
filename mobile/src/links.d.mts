export const SITE: string
export function onSite(value: string): boolean
export function pageFromLink(value: string | null | undefined): string | null
export function navigation(value: string, topFrame: boolean | undefined): 'load' | 'browser' | 'block'
export type AppMessage = { type: 'share'; url: string; text: string } | { type: 'open'; url: string } | { type: 'route'; url: string } | { type: 'back' }
export function readMessage(raw: string, key: string): AppMessage | null
