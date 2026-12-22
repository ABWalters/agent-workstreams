// A batch id the viewer makes itself: a ULID (26 Crockford base32 characters, a 48-bit time then 80
// random bits). The viewer sends it with a batch, so a POST that is retried after a lost response
// finds the batch it already made. Old viewers send no id; the hub then makes one.
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

export const isBatchId = (id: string) => ULID.test(id)

export function newBatchId(now: number = Date.now()): string {
  let time = ""
  let rest = now
  for (let i = 0; i < 10; i++) {
    time = ALPHABET[rest % 32] + time
    rest = Math.floor(rest / 32)
  }
  // 256 is a multiple of 32, so taking a byte modulo 32 is unbiased.
  const random = crypto.getRandomValues(new Uint8Array(16))
  let tail = ""
  for (const byte of random) tail += ALPHABET[byte % 32]
  return time + tail
}
