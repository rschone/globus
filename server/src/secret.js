// Random values and hashes. Web Crypto only, so Node tests run it too.
const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export const newKey = () => base64url(crypto.getRandomValues(new Uint8Array(24)))

export async function hash(text) {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))
}

/** An integer in [0, n), every one equally likely. */
export function below(n) {
  const limit = Math.floor(2 ** 32 / n) * n
  const box = new Uint32Array(1)
  do crypto.getRandomValues(box)
  while (box[0] >= limit)
  return box[0] % n
}

export const newPin = () => String(100_000 + below(900_000))
