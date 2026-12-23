// "Send and open next": a send asked for by its key moves on. A send made any other way stays where
// it is. Undo is the send's own snackbar, which comes along and leads back.
export function createSendNext(deps: {
  // Where to go once the page sent from has nothing left for the user ("/" is Home).
  leaving: () => string
  open: (href: string) => void
}) {
  let to: string | null = null
  return {
    // Read before the send, which takes the page out of the list.
    arm() {
      to = deps.leaving()
    },
    disarm() {
      to = null
    },
    sent() {
      const next = to
      to = null
      if (next) deps.open(next)
    },
  }
}
