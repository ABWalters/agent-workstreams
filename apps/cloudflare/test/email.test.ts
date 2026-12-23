import { expect, test, vi } from "vitest"
import { cloudflareSender } from "../src/auth/cloudflare-sender.ts"

const mail = { to: "owner@example.com", subject: "Your sign-in code", text: "Code: 123456" }

test("sends through the binding from the configured address", async () => {
  const send = vi.fn(async () => ({ messageId: "m" }))
  await cloudflareSender({ send }, " hub@example.com ").send(mail)
  expect(send).toHaveBeenCalledWith({ from: "hub@example.com", ...mail })
})

test("refuses to start without a from address or a binding", () => {
  const send = vi.fn(async () => ({ messageId: "m" }))
  expect(() => cloudflareSender({ send }, " ")).toThrow("EMAIL_FROM")
  expect(() => cloudflareSender(undefined, "hub@example.com")).toThrow("EMAIL")
})
