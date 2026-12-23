// Production mail through Cloudflare Email Sending (the `send_email` binding). The from address is
// a setting, on a domain that has been onboarded to Email Sending.
import type { EmailSender } from "./email.ts"

export function cloudflareSender(
  binding: SendEmail | undefined,
  from: string | undefined,
): EmailSender {
  const address = from?.trim()
  if (!binding || !address) throw new Error("set EMAIL_FROM and the EMAIL send_email binding")
  return {
    async send({ to, subject, text }) {
      await binding.send({ from: address, to, subject, text })
    },
  }
}
