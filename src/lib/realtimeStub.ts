/**
 * Stands in for @supabase/realtime-js in the browser bundle (see resolve.alias in vite.config.ts).
 *
 * The portal never opens a live channel (and its security policy blocks web sockets), but the
 * Supabase client always bundles the realtime library: about 50 KB of code on every first visit.
 * The client only constructs it and passes it the access token, so those calls do nothing here.
 * Anything that would need a live channel fails loudly. To use Realtime one day, remove the alias.
 */
const off = () => { throw new Error('Realtime is not part of this build. Remove the alias in vite.config.ts to use it.') }

export class RealtimeClient {
  setAuth(): Promise<void> { return Promise.resolve() }
  getChannels(): [] { return [] }
  removeAllChannels(): Promise<[]> { return Promise.resolve([]) }
  channel = off
  removeChannel = off
}
