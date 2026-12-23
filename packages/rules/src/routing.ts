// Which subscription gets a batch: the fresh lease holder if it subscribed, else the owner if it
// did, else any listener. Sessions match exactly, so a holder is never served through the owner's
// subscription (and the other way round). Undefined when nobody listens.
export function chooseListener(
  listening: string[],
  owner: string | null,
  holder?: string,
): string | undefined {
  if (holder !== undefined && listening.includes(holder)) return holder
  if (owner && listening.includes(owner)) return owner
  return listening[0]
}
