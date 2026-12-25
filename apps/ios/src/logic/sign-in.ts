// A sign-in ends at most this long after it was made (the hub's refreshAbsolute).
const LASTS_MS = 90 * 86_400_000

export const lastDay = (since: number) =>
  new Date(since + LASTS_MS).toLocaleDateString("en-GB", { day: "numeric", month: "long" })
