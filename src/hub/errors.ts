// An error the agent or the viewer can act on: the message says what to change.
export class HubError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 | 413 | 422 | 429 | 502 | 503 = 400,
  ) {
    super(message)
  }
}

export const notFound = (what: string) => new HubError(`no ${what}`, 404)

// A batch with at least one bad item is rejected whole. Each problem names its item index.
export class BatchError extends HubError {
  constructor(readonly items: { index: number; error: string }[]) {
    super(
      items
        .map((item) => (item.index < 0 ? item.error : `item ${item.index + 1}: ${item.error}`))
        .join("; "),
    )
  }
}
