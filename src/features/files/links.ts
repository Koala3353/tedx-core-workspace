import { workingUrl } from '../../../supabase/functions/files/validation'

/** A pasted link only needs the URL: the name, access note and version label get plain defaults the server accepts. */
export const LINK_ACCESS_DEFAULT = 'Same as the file\'s own sharing settings in Google or Canva.'
export function linkKind(url: string) {
  return url.includes('/spreadsheets/') ? 'Google Sheet' : url.includes('/document/') ? 'Google Doc' : url.includes('/presentation/') ? 'Google Slides'
    : url.includes('/forms/') ? 'Google Form' : url.includes('/drawings/') ? 'Google Drawing' : url.includes('canva.com') ? 'Canva design'
    : url.includes('/drive/folders/') ? 'Drive folder' : 'Drive file'
}
/** Turns what someone pasted into a link the server accepts, or throws a sentence that says what to do instead. */
export function checkLink(raw: string) {
  const value = raw.trim()
  if (!value) throw new Error('Paste a link first.')
  if (/drive\.google\.com\/drive\/(u\/\d+\/)?(my-drive|home|recent|starred|shared-with-me|shared-drives)?\/?($|[?#])/.test(value)) throw new Error('That link opens your own Drive, and other people would see theirs instead. Open the folder or file first, then copy its link.')
  try { return workingUrl(/^(drive|docs)\.google\.com\/|^www\.canva\.com\//.test(value) ? 'https://' + value : value) } catch { throw new Error('That link can\'t go on a task. Use a link to a Google Drive folder or file, a Google Doc, Sheet, Slides or Form, or a Canva design. Other links can go in your committee\'s links instead.') }
}
