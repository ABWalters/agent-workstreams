// The address a request ends at, redirects followed.
export async function follow(url: string): Promise<string> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 8000)
  try {
    return (await fetch(url, { signal: stop.signal })).url
  } finally {
    clearTimeout(timer)
  }
}
