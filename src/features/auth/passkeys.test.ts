import assert from 'node:assert/strict'
import test from 'node:test'
import { browserHasPasskeys, passkeyCancelled, passkeyMessage } from './passkeys.ts'
import { schoolEmail } from './emailCode.ts'

test('closing the prompt is not an error, however deep the browser hides it', () => {
  assert.equal(passkeyCancelled({ name: 'NotAllowedError' }), true)
  assert.equal(passkeyCancelled({ name: 'WebAuthnUnknownError', cause: { name: 'NotAllowedError' } }), true)
  assert.equal(passkeyCancelled({ code: 'ERROR_CEREMONY_ABORTED' }), true)
  assert.equal(passkeyCancelled({ code: 'webauthn_verification_failed' }), false)
  assert.equal(passkeyCancelled(undefined), false)
})
test('each failure says what to do next', () => {
  assert.match(passkeyMessage({ code: 'webauthn_credential_exists' }, 'add'), /already set up/)
  assert.match(passkeyMessage({ cause: { name: 'InvalidStateError' } }, 'add'), /already set up/)
  assert.match(passkeyMessage({ code: 'webauthn_credential_not_found' }, 'signIn'), /email code/)
  assert.match(passkeyMessage({ status: 429 }, 'signIn'), /too many tries/)
  assert.match(passkeyMessage(new Error('x'), 'signIn'), /email code/)
})
test('a browser without passkeys is recognised', () => { assert.equal(browserHasPasskeys(), false) })
test('the school address can be typed without its ending', () => {
  assert.equal(schoolEmail(' Ana.Cruz '), 'ana.cruz@student.ateneo.edu')
  assert.equal(schoolEmail('ana.cruz@'), 'ana.cruz@student.ateneo.edu')
  assert.equal(schoolEmail('ana@gmail.com'), 'ana@gmail.com')
  assert.equal(schoolEmail('  '), '')
})
