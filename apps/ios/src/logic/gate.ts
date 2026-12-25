// Shuts a server's ports when it is removed, so nothing queued is sent or stored afterwards.
export function createGate() {
  let closed = false
  return {
    close() {
      closed = true
    },
    // A call made once closed never settles: nothing is sent and no retry follows.
    call:
      <A extends unknown[], R>(send: (...args: A) => Promise<R>) =>
      (...args: A): Promise<R> =>
        closed ? new Promise<R>(() => {}) : send(...args),
    write:
      <A extends unknown[]>(store: (...args: A) => void) =>
      (...args: A): void => {
        if (!closed) store(...args)
      },
  }
}
