// Development and tests only: the mail is printed and kept in memory. A production build must not
// contain this file (scripts/check-bundle.mjs).
import type { Email, EmailSender } from "./email.ts"

export const outbox: Email[] = []

export const devSender: EmailSender = {
  async send(email) {
    outbox.push(email)
    console.log(`[threadwrangler dev-sender] to ${email.to}: ${email.text}`)
  },
}
