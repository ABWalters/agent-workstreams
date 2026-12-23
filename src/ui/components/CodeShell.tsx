// The frame shared by code, terminal and diff blocks: a title bar with icon tools (wrap, copy,
// expand), and a body whose sideways scroll shows that there is more.
import { createSignal, type JSX, onCleanup, onMount, type ParentProps, Show } from "solid-js"
import { copyText } from "../clipboard.ts"
import "./code.css"
import { Icon, type IconName } from "./ui.tsx"

export function ToolButton(props: {
  icon: IconName
  label: string
  tip?: string
  pressed?: boolean
  flash?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      class="code-tool tip"
      aria-label={props.label}
      aria-pressed={props.pressed}
      data-tip={props.tip ?? props.label}
      data-flash={props.flash ? "" : undefined}
      onClick={() => props.onClick()}
    >
      <Icon name={props.icon} />
    </button>
  )
}

export function CodeShell(props: {
  title: string
  note?: string
  term?: boolean
  wraps?: boolean
  copy?: () => string
  copyLabel?: string
  tools?: JSX.Element
  children: JSX.Element
}) {
  const [max, setMax] = createSignal(false)
  const [chosen, setWrap] = createSignal<boolean | null>(null)
  const wrap = () => chosen() ?? props.wraps ?? false
  const [copied, setCopied] = createSignal<"" | "done" | "failed">("")
  let timer: ReturnType<typeof setTimeout> | undefined
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMax(false)
  document.addEventListener("keydown", onKey)
  onCleanup(() => {
    document.removeEventListener("keydown", onKey)
    clearTimeout(timer)
  })
  const copy = async () => {
    const ok = await copyText(props.copy?.() ?? "")
    setCopied(ok ? "done" : "failed")
    clearTimeout(timer)
    timer = setTimeout(() => setCopied(""), ok ? 1500 : 4000)
  }
  const said = () => ({ "": "", done: "Copied", failed: "Copy failed" })[copied()]
  return (
    <figure
      class="code"
      data-max={max() ? "" : undefined}
      data-wrap={wrap() ? "" : undefined}
      data-term={props.term ? "" : undefined}
    >
      <figcaption class="code-head">
        <Show when={props.term}>
          <Icon name="terminal" />
        </Show>
        <span class="code-name">
          <span class="code-title">{props.title}</span>
          <Show when={props.note}>
            <span class="code-note">{props.note}</span>
          </Show>
        </span>
        <span class="code-tools">
          {props.tools}
          <ToolButton
            icon="wrap"
            label="Wrap lines"
            tip={wrap() ? "Stop wrapping" : "Wrap lines"}
            pressed={wrap()}
            onClick={() => setWrap(!wrap())}
          />
          <Show when={props.copy}>
            <ToolButton
              icon={copied() === "done" ? "check" : copied() === "failed" ? "alert" : "copy"}
              label={props.copyLabel ?? "Copy"}
              tip={said() || props.copyLabel || "Copy"}
              flash={!!copied()}
              onClick={copy}
            />
          </Show>
          <ToolButton
            icon={max() ? "collapse" : "expand"}
            label={max() ? "Collapse" : "Expand"}
            onClick={() => setMax(!max())}
          />
        </span>
        <span class="sr-only" aria-live="polite">
          {said()}
        </span>
      </figcaption>
      <div class="code-body">{props.children}</div>
    </figure>
  )
}

// Lines that scroll sideways. A fade and an arrow on the right edge say there is more, as touch
// screens show no scrollbar until you drag.
export function CodeScroll(props: ParentProps) {
  let box!: HTMLDivElement
  let lines!: HTMLDivElement
  const [more, setMore] = createSignal(false)
  const measure = () => setMore(box.scrollWidth - box.clientWidth - box.scrollLeft > 1)
  onMount(() => {
    if (typeof ResizeObserver === "undefined") return
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    watch.observe(lines)
    onCleanup(() => watch.disconnect())
  })
  return (
    <div class="code-wrap" data-more={more() ? "" : undefined}>
      <div class="code-scroll" ref={box} onScroll={measure}>
        <div class="code-lines" ref={lines}>
          {props.children}
        </div>
      </div>
      <Show when={more()}>
        <span class="code-fade" aria-hidden="true">
          <Icon name="chev" />
        </span>
      </Show>
    </div>
  )
}
