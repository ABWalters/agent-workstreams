// Home's controller for a view, with the address bar kept in step: the tab and the filter live in
// the URL.
import { createHome, type HomeController, type HomeTab, searchWith } from "@threadwrangler/core"
import { createEffect, on, onCleanup, onMount } from "solid-js"
import { moved } from "./desk/route.ts"
import { filterChanged } from "./filter.ts"
import { onHome } from "./panel.ts"
import { nextFrame, ports } from "./platform.ts"
import { showCarried } from "./shelf.ts"
import { useStore } from "./useStore.ts"

// `only` is the side panel's session: its threads alone.
export function useHome(only: string | null = null) {
  const home = createHome(ports, location, nextFrame, only)
  const state = useStore(home)
  onMount(() => {
    const onHash = () => {
      // A page's # links name its blocks, not Home's tabs.
      if (!onHome()) return
      home.navigate(location.hash)
      // A list of its own starts at the top.
      if (state().awayView) window.scrollTo?.(0, 0)
    }
    window.addEventListener("hashchange", onHash)
    const stop = home.start()
    showCarried(home.refresh)
    onCleanup(() => {
      window.removeEventListener("hashchange", onHash)
      stop()
    })
  })
  // Back on Home by a move in place, which fires no hashchange.
  createEffect(
    on(
      moved,
      () => {
        if (onHome()) home.navigate(location.hash)
      },
      { defer: true },
    ),
  )
  // Beside an open page the address is the page's, so the choices stay out of it.
  const choose = (tab: HomeTab) => {
    if (!onHome()) return home.choose(tab)
    history.replaceState(null, "", `#${tab}`)
    // Navigating also leaves the Snoozed or Archived list, which the panel shows under the pills.
    home.navigate(`#${tab}`)
  }
  const chooseSessions = (ids: string[]) => {
    if (onHome()) {
      const query = searchWith(location.search, ids)
      history.replaceState(null, "", `${location.pathname}${query}${location.hash}`)
    }
    home.chooseSessions(ids)
    filterChanged()
  }
  return { state, choose, chooseSessions, reread: home.refresh as HomeController["refresh"] }
}
