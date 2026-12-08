export type Claims = { id: string; name: string }

// Reads display claims only; the signature is the server's job, never trusted here.
export function readClaims(token: string): Claims | null {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
    const { sub, name } = JSON.parse(new TextDecoder().decode(bytes))
    return typeof sub === 'string' && typeof name === 'string' ? { id: sub, name } : null
  } catch {
    return null
  }
}
