// The loader of an opening page (design: docs/design/2026-12-23-page-loader). It lies over the
// page's own column, so it can stay a moment after the content is there: the line reels into the
// orb, and the orb lands on the status dot. All timing is the core's.

import {
  LINE_MAX_WIDTH,
  LINE_ORB,
  LINE_REEL_MS,
  LINE_TRAILS,
  type LineFrame,
  type LoaderLine,
  lineAt,
  lineDash,
  lineFrame,
  lineRest,
  loaderLine,
  mixFor,
  type Opening,
  openingWords,
  trailDash,
} from "@threadwrangler/core"
import { createEffect, createMemo, createSignal, Index, on, onCleanup, Show } from "solid-js"
import { Orb } from "../components/Orb.tsx"
import { homeHref } from "../panel.ts"
import { nextFrame } from "../platform.ts"
import "./loader.css"

const LAND_MS = 300
const LAND_AFTER_MS = 140
const STOP_MS = 700
const GONE_MS = 520
const WIDE_FROM = 560

const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches
const easeOut = (u: number) => 1 - (1 - u) ** 3
const clamp = (u: number) => Math.min(1, Math.max(0, u))

export function PageLoader(props: {
  id: string
  title?: string
  // The empty space in the page's column where the drawing goes.
  stage?: HTMLElement
  opening: Opening
  onRetry: () => void
}) {
  const reduced = reducedMotion()
  const [box, setBox] = createSignal<{ left: number; top: number; width: number }>()
  const [gone, setGone] = createSignal(false)
  const line = createMemo<LoaderLine>(() => {
    const width = Math.min(box()?.width || 326, LINE_MAX_WIDTH)
    return loaderLine(width, width >= WIDE_FROM)
  })
  let root: HTMLDivElement | undefined
  let track: SVGPathElement | undefined
  let mover: HTMLDivElement | undefined
  const trails: SVGPathElement[] = []

  const measure = () => {
    const rect = props.stage?.getBoundingClientRect()
    if (rect && props.stage?.isConnected) {
      setBox({ left: rect.left, top: rect.top, width: rect.width })
    }
  }
  createEffect(() => {
    if (!props.stage) return
    queueMicrotask(measure)
    window.addEventListener("resize", measure)
    onCleanup(() => window.removeEventListener("resize", measure))
  })
  createEffect(() => {
    if (props.opening.phase !== "offline") return
    window.addEventListener("online", props.onRetry)
    onCleanup(() => window.removeEventListener("online", props.onRetry))
  })

  const place = (x: number, y: number, scale = 1) => {
    if (mover) mover.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
  }
  const dash = (path: SVGPathElement | undefined, to: { array: number[]; offset: number }) => {
    path?.setAttribute("stroke-dasharray", to.array.join(" "))
    path?.setAttribute("stroke-dashoffset", String(to.offset))
  }
  const hideTrails = () => {
    for (const trail of trails) trail.style.opacity = "0"
  }
  const draw = (frame: LineFrame) => {
    place(frame.x, frame.y)
    dash(track, lineDash(line().length, frame.drawn, frame.drawn))
    LINE_TRAILS.forEach((tail, i) => {
      const path = trails[i]
      if (path) path.style.opacity = String(tail.opacity)
      dash(path, trailDash(line(), frame, tail.length))
    })
  }
  // Runs `step` each frame with the milliseconds since now, until it returns false or is replaced.
  let run = 0
  const animate = (step: (elapsed: number) => boolean) => {
    const mine = ++run
    const from = performance.now()
    const tick = () => {
      if (mine === run && step(performance.now() - from)) nextFrame(tick)
    }
    tick()
  }
  onCleanup(() => run++)

  // Where the drawing is, for the states that leave from it.
  let now: LineFrame | undefined
  const still = (head: number, drawn: number) => {
    const point = lineAt(line(), head)
    place(point.x, point.y)
    dash(track, lineDash(line().length, drawn, drawn))
    hideTrails()
  }

  const moving = () => props.opening.phase === "loading" || props.opening.phase === "slow"
  const failed = () => props.opening.phase === "failed" || props.opening.phase === "offline"
  const visible = () =>
    !gone() && !!box() && (moving() || failed() || (props.opening.phase === "ready" && leaving()))
  const leaving = () => props.opening.shown

  // Loading and slow are one run: the line keeps its pace when the words arrive. Memos, so the
  // effects below run when the answer changes, not on every change of phase.
  const running = createMemo(() => visible() && moving())
  const stopping = createMemo(() => visible() && failed())
  const arrived = createMemo(() => props.opening.phase === "ready")
  createEffect(
    on([running, line], ([go]) => {
      if (!go) return
      if (reduced) {
        now = undefined
        still(lineRest(line()), line().length)
        return
      }
      animate((elapsed) => {
        now = lineFrame(line(), elapsed)
        draw(now)
        return true
      })
    }),
  )
  // The orb stops part way through the third row, and the rest of the line is gone.
  createEffect(
    on([stopping, line], ([stop]) => {
      if (!stop) return
      const { cut, length } = line()
      const from = now
      if (reduced || !from) {
        run++
        still(cut, cut)
        return
      }
      const go = (cut - from.head + length) % length
      hideTrails()
      animate((elapsed) => {
        const u = easeOut(clamp(elapsed / STOP_MS))
        still(from.head + go * u, from.drawn + (cut - from.drawn) * u)
        return u < 1
      })
    }),
  )
  createEffect(
    on(arrived, (ready) => {
      if (!ready) return
      const done = setTimeout(() => setGone(true), leaving() ? GONE_MS : 0)
      onCleanup(() => clearTimeout(done))
      if (!leaving() || reduced) return
      const from = now
      if (!from) return
      run++
      // The content is in the document a frame later; a finished page has no dot to land on.
      nextFrame(() => {
        const dot = document.querySelector(".page-bar [data-status-dot]")?.getBoundingClientRect()
        const frame = root?.querySelector("svg")?.getBoundingClientRect()
        animate((elapsed) => {
          const u = clamp(elapsed / LINE_REEL_MS)
          dash(track, lineDash(line().length, from.head, from.drawn * (1 - u * u)))
          if (track) track.style.opacity = String(1 - 0.75 * u)
          hideTrails()
          const m = clamp((elapsed - LAND_AFTER_MS) / LAND_MS)
          const ease = m * m * (3 - 2 * m)
          if (dot && frame && dot.width > 0) {
            const x = dot.left + dot.width / 2 - frame.left
            const y = dot.top + dot.height / 2 - frame.top
            place(
              from.x + (x - from.x) * ease,
              from.y + (y - from.y) * ease,
              1 - (1 - dot.width / LINE_ORB) * ease,
            )
            if (mover) mover.style.opacity = String(clamp((1 - m) / 0.14))
          } else if (mover) mover.style.opacity = String(1 - u)
          return elapsed < LAND_AFTER_MS + LAND_MS
        })
      })
    }),
  )

  const words = () => openingWords(props.opening.phase)

  return (
    <>
      {/* Said once, at the delay, then the slow or failed words. */}
      <p class="sr-only" role="status">
        {moving() && !words() ? `Opening ${props.title ?? "the page"}` : ""}
      </p>
      <Show when={visible()}>
        <div
          ref={root}
          class="page-loader"
          classList={{
            "page-loader-dead": failed(),
            "page-loader-leaving": props.opening.phase === "ready",
            "page-loader-still": reduced,
          }}
          style={{
            left: `${box()?.left}px`,
            top: `${box()?.top}px`,
            width: `${box()?.width}px`,
            "--loader-ink": `var(--orb-${mixFor(props.id).core})`,
          }}
        >
          <div class="relative" style={{ width: `${line().width}px` }} aria-hidden="true">
            <svg
              class="block overflow-visible"
              aria-hidden="true"
              width={line().width}
              height={line().height}
              viewBox={`0 0 ${line().width} ${line().height}`}
            >
              <path ref={track} class="page-loader-line page-loader-track" d={line().d} />
              <Index each={LINE_TRAILS}>
                {(_, i) => (
                  <path
                    ref={(el) => {
                      trails[i] = el
                    }}
                    class="page-loader-line page-loader-trail"
                    d={line().d}
                  />
                )}
              </Index>
            </svg>
            <div ref={mover} class="page-loader-orb">
              <Orb size={LINE_ORB} id={props.id} />
            </div>
          </div>
          <div role={words() ? "alert" : undefined}>
            <Show when={reduced && moving() && !words()}>
              <p class="mt-5 text-body">Opening…</p>
            </Show>
            <Show when={words()}>
              {(said) => (
                <Show
                  when={failed()}
                  fallback={
                    <div class="page-loader-say">
                      <p class="text-body">
                        {said().title} <span class="text-muted-foreground">{said().detail}</span>
                      </p>
                      <button
                        type="button"
                        class="mt-4 min-h-11 rounded-pill border border-border-strong px-5 text-ui font-semibold"
                        onClick={props.onRetry}
                      >
                        Try again
                      </button>
                    </div>
                  }
                >
                  <div class="page-loader-say">
                    <h2 class="font-serif text-heading font-medium">{said().title}</h2>
                    <p class="mt-1.5 text-body text-muted-foreground">{said().detail}</p>
                    <div class="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        class="min-h-11 rounded-pill bg-primary px-5 text-ui font-semibold text-primary-foreground"
                        onClick={props.onRetry}
                      >
                        Try again
                      </button>
                      <a
                        href={homeHref()}
                        class="inline-flex min-h-11 items-center px-2 text-ui font-medium text-muted-foreground no-underline"
                      >
                        Back to Threadwrangler
                      </a>
                    </div>
                  </div>
                </Show>
              )}
            </Show>
          </div>
        </div>
      </Show>
    </>
  )
}
