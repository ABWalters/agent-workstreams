// The Markdown pieces beyond plain text: links, GitHub alerts, collapsible <details> and the
// footnote list. Tree.tsx picks them by node type; each takes plain props.
import { Info, Lightbulb, OctagonAlert, ShieldAlert, TriangleAlert } from "lucide-solid"
import { type Component, createMemo, For, type JSX, Show } from "solid-js"
import { Dynamic } from "solid-js/web"
import { type LinkKind, linkKind, safeHref } from "../../shared/links.ts"
import { Icon } from "./ui.tsx"
import "./Prose.css"

// A Markdown link. An unsafe address (javascript:, data:) is shown as plain text. Anchors, in-app
// paths and mail links keep the tab; every other address opens a new one.
export function Link(props: { url: string; title?: string; children: JSX.Element }) {
  const href = createMemo(() => safeHref(props.url))
  const kind = (h: string): LinkKind => {
    try {
      return linkKind(h, location.origin, window.parent !== window)
    } catch {
      return "external"
    }
  }
  return (
    <Show when={href()} fallback={<span>{props.children}</span>}>
      {(h) => {
        const external = () => kind(h()) === "external"
        return (
          <a
            class="md-link"
            href={h()}
            title={props.title || undefined}
            target={external() ? "_blank" : undefined}
            rel={external() ? "noopener noreferrer" : undefined}
            data-external={external() ? "" : undefined}
          >
            {props.children}
          </a>
        )
      }}
    </Show>
  )
}

const ALERTS: Record<
  string,
  { title: string; icon: Component<Record<string, unknown>>; tone: string }
> = {
  note: { title: "Note", icon: Info, tone: "border-tone-neutral-bar bg-tone-neutral" },
  tip: { title: "Tip", icon: Lightbulb, tone: "border-tone-done-bar bg-tone-done" },
  important: {
    title: "Important",
    icon: ShieldAlert,
    tone: "border-tone-attention-bar bg-tone-attention",
  },
  warning: { title: "Warning", icon: TriangleAlert, tone: "border-tone-warn-bar bg-tone-warn" },
  caution: {
    title: "Caution",
    icon: OctagonAlert,
    tone: "border-tone-caution-bar bg-tone-caution",
  },
}

// `> [!NOTE]` and its kin: an icon and a title, so colour is never the only cue.
export function Alert(props: { kind: string; children: JSX.Element }) {
  const spec = () => ALERTS[props.kind] ?? (ALERTS.note as (typeof ALERTS)[string])
  return (
    <aside
      class={`my-3 rounded-md border-l-4 px-4 py-3 text-body text-foreground ${spec().tone}`}
      data-alert={props.kind}
      aria-label={spec().title}
    >
      <p class="mb-1 flex items-center gap-1.5 text-small font-semibold">
        <Dynamic component={spec().icon} class="size-4" aria-hidden="true" />
        {spec().title}
      </p>
      <div class="md-alert-body [&>:first-child]:mt-0 [&>:last-child]:mb-0">{props.children}</div>
    </aside>
  )
}

// A collapsible section. It is a native <details>, so the keyboard and screen readers work as
// they do everywhere.
export function Details(props: { open: boolean; summary: JSX.Element; children: JSX.Element }) {
  return (
    <details
      class="md-details my-3 rounded-md border border-border bg-card px-4 py-2.5"
      open={props.open}
    >
      <summary class="md-summary flex cursor-pointer select-none items-center gap-2 text-body font-medium text-foreground">
        <Icon name="chev" class="md-chevron size-4 shrink-0 text-muted-foreground" />
        <span class="min-w-0 flex-1">{props.summary}</span>
      </summary>
      <div class="pt-1">{props.children}</div>
    </details>
  )
}

export function FootnoteRef(props: { n: number; id: string; target: string }) {
  return (
    <sup class="md-footnote-ref" id={props.id}>
      <a class="md-link" href={`#${props.target}`} aria-label={`Footnote ${props.n}`}>
        {props.n}
      </a>
    </sup>
  )
}

export function Footnotes(props: {
  items: { n: number; id: string; backs: string[] }[]
  render: (index: number) => JSX.Element
}) {
  return (
    <section class="md-footnotes mt-5 border-t border-border pt-2" aria-label="Footnotes">
      <ol class="ml-5 list-decimal text-small text-muted-foreground">
        <For each={props.items}>
          {(item, i) => (
            <li id={item.id} class="my-1 pl-1">
              <div class="inline">{props.render(i())}</div>
              <For each={item.backs}>
                {(back) => (
                  <a class="md-link ml-1" href={`#${back}`} aria-label="Back to the text">
                    ↩
                  </a>
                )}
              </For>
            </li>
          )}
        </For>
      </ol>
    </section>
  )
}
