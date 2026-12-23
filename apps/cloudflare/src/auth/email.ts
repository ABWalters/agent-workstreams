// Sending mail, as a port.
export type Email = { to: string; subject: string; text: string }
export type EmailSender = { send(email: Email): Promise<void> }
