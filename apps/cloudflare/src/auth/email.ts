// Sending mail, as a port. No provider is chosen yet (that needs a domain).
export type Email = { to: string; subject: string; text: string }
export type EmailSender = { send(email: Email): Promise<void> }

export const unconfiguredSender: EmailSender = {
  async send() {
    throw new Error("no email sender is configured")
  },
}
