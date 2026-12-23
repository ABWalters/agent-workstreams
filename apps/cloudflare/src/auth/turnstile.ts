// Server-side check of the Turnstile answer on the send-code form.
export const TURNSTILE_ACTION = "send-code"
export const TURNSTILE_HEADER = "x-turnstile-token"
const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

export async function passedTurnstile(
  request: Request,
  secret: string,
  origin: string,
): Promise<boolean> {
  const token = request.headers.get(TURNSTILE_HEADER)
  if (!token || token.length > 2048) return false
  const response = await fetch(VERIFY, {
    method: "POST",
    body: new URLSearchParams({
      secret,
      response: token,
      remoteip: request.headers.get("cf-connecting-ip") ?? "",
    }),
  }).catch(() => null)
  if (!response?.ok) return false
  const result = (await response.json()) as {
    success?: boolean
    hostname?: string
    action?: string
  }
  return (
    result.success === true &&
    result.hostname === new URL(origin).hostname &&
    result.action === TURNSTILE_ACTION
  )
}
