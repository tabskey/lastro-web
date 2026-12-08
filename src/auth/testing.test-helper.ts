// Test-only helper: builds an unsigned JWT-shaped token (base64url, UTF-8 payload). App code must never import it.
const b64url = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

export function makeToken(claims: Record<string, unknown>) {
  return `${b64url('{"alg":"none"}')}.${b64url(JSON.stringify(claims))}.sig`
}
