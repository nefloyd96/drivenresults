import 'server-only'
import { createHash, randomBytes } from 'node:crypto'

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

/** 256-bit random token for the guest confirmation link. Only its hash is stored. */
export function createGuestToken() {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: hashGuestToken(token) }
}

export function hashGuestToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export function isGuestToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value)
}
