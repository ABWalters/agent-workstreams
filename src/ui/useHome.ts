// Home's controller for a view, with the address bar kept in step: the tab and the filter live in
// the URL.
import { createHome, type HomeController, type HomeTab, searchWith } from "@status-hub/core"
import { onCleanup, onMount } from "solid-js"
import { nextFrame, ports } from "./platform.ts"
import { showCarried } from "./shelf.ts"
import { useStore } from "./useStore.ts"

export function useHome() {
  const home = createHome(ports, location, nextFrame)
  const state = useStore(home)
  onMount(() => {
    const onHash = () => {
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
  const choose = (tab: HomeTab) => {
    history.replaceState(null, "", `#${tab}`)
    home.choose(tab)
  }
  const chooseSessions = (ids: string[]) => {
    const query = searchWith(location.search, ids)
    history.replaceState(null, "", `${location.pathname}${query}${location.hash}`)
    home.chooseSessions(ids)
  }
  return { state, choose, chooseSessions, reread: home.refresh as HomeController["refresh"] }
}
