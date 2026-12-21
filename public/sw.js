// The app shell only. This worker never touches /api, /events or /mcp (live data, and SSE must
// stream), and it never caches a page: a page without its data is worse than a clear offline note.
// - Navigations go to the network; when the hub is unreachable the cached offline page shows.
// - Built files under /assets are named by content hash, so they are cached and served first.
const VERSION = "shell-v1"
const SHELL = ["/offline.html", "/manifest.webmanifest", "/icons/icon-192.png"]
// When the hub is stopped but the HTTPS proxy stays up, the proxy answers with one of these
// instead of failing the fetch. They mean "hub unreachable", so they show the offline page.
const GATEWAY_DOWN = [502, 503, 504]

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)))
  self.skipWaiting()
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== VERSION).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (/^\/(api|events|mcp)(\/|$)/.test(url.pathname)) return

  if (request.mode === "navigate") {
    event.respondWith(navigate(request))
    return
  }
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone()
              void caches.open(VERSION).then((cache) => cache.put(request, copy))
            }
            return response
          }),
      ),
    )
  }
})

// A failed fetch or a gateway error from the proxy shows the offline page. The gateway error is
// not returned, and it is never cached (this worker only caches hashed assets).
function navigate(request) {
  return fetch(request).then(
    (response) => (GATEWAY_DOWN.includes(response.status) ? offline() : response),
    () => offline(),
  )
}

function offline() {
  return caches.match("/offline.html")
}
