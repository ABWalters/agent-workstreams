// Who may use this hub: the one rule every sign-in, token and request is held to. It is read each
// time, so changing OWNER_EMAIL locks out what was issued before.
export function mayUse(env: { OWNER_EMAIL: string }, user: { email?: unknown } | null | undefined) {
  const owner = env.OWNER_EMAIL?.trim().toLowerCase()
  return !!owner && typeof user?.email === "string" && user.email.trim().toLowerCase() === owner
}
