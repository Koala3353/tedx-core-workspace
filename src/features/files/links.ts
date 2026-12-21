import { workingUrl } from '../../../supabase/functions/files/validation'

/** A pasted link only needs the URL: the name, access note and version label get plain defaults the server accepts. */
export const LINK_ACCESS_DEFAULT = 'Same as the file\'s own sharing settings in Google or Canva.'
export function linkKind(url: string) {
  return url.includes('/spreadsheets/') ? 'Google Sheet' : url.includes('/document/') ? 'Google Doc' : url.includes('/presentation/') ? 'Google Slides' : url.includes('canva.com') ? 'Canva design' : 'Drive file'
}
/** Turns what someone pasted into a link the server accepts, or throws a sentence that says what to do instead. */
export function checkLink(raw: string) {
  const value = raw.trim()
  if (!value) throw new Error('Paste a link first.')
  if (/\/drive\/(u\/\d+\/)?folders\//.test(value)) throw new Error('Folder links can\'t go on a task, so link the file itself. To share a folder with your committee, add it to Quick links instead.')
  try { return workingUrl(value) } catch { throw new Error('That link isn\'t one we can open. Use a Google Drive, Docs, Sheets, Slides or Canva file link that starts with https://.') }
}
