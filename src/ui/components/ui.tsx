// Primitives in the v2 design language (DESIGN.md): pills, buttons, cards, the agent mark and the
// icon set. Classes use the token names from theme.css only.

import type { Display, DisplayKind, WorkstreamState } from "@status-hub/contract"
import {
  ArrowLeft,
  ArrowUp,
  Bot,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  CircleAlert,
  CircleArrowRight,
  CircleCheck,
  Copy,
  CornerDownRight,
  ExternalLink,
  File,
  Files,
  GitFork,
  History,
  Image as ImageIcon,
  ListChecks,
  ListFilter,
  Mail,
  Maximize2,
  MessageCircleQuestion,
  MessageSquare,
  MessageSquareWarning,
  Mic,
  Minimize2,
  Minus,
  Pencil,
  PencilLine,
  Plus,
  Quote,
  Search,
  Sparkles,
  Square,
  SquareTerminal,
  TriangleAlert,
  Undo2,
  User,
  WrapText,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-solid"

import type { JSX, ParentProps } from "solid-js"
import { Show, splitProps } from "solid-js"
import { Dynamic } from "solid-js/web"

// One icon set (Lucide) at one stroke width. Sizes come from the Tailwind size classes.
const ICONS = {
  plus: Plus,
  plan: ListChecks,
  decision: GitFork,
  finding: Search,
  other: File,
  files: Files,
  reader: Maximize2,
  check: Check,
  chev: ChevronRight,
  down: ChevronDown,
  filter: ListFilter,
  x: X,
  back: ArrowLeft,
  external: ExternalLink,
  previous: ChevronLeft,
  next: ChevronRight,
  comment: MessageSquare,
  edit: Pencil,
  minus: Minus,
  up: ArrowUp,
  undo: Undo2,
  alert: CircleAlert,
  quote: Quote,
  action: CircleArrowRight,
  agent: Bot,
  done: CircleCheck,
  supersede: CornerDownRight,
  link: ExternalLink,
  question: MessageCircleQuestion,
  square: Square,
  draft: PencilLine,
  outdated: MessageSquareWarning,
  warning: TriangleAlert,
  sparkle: Sparkles,
  listChecks: ListChecks,
  history: History,
  mic: Mic,
  image: ImageIcon,
  camera: Camera,
  mail: Mail,
  person: User,
  copy: Copy,
  wrap: WrapText,
  expand: Maximize2,
  collapse: Minimize2,
  fold: ChevronsDownUp,
  unfold: ChevronsUpDown,
  terminal: SquareTerminal,
  zoomIn: ZoomIn,
  zoomOut: ZoomOut,
} as const

export type IconName = keyof typeof ICONS

export function Icon(props: { name: IconName; class?: string }) {
  return (
    <Dynamic
      component={ICONS[props.name]}
      class={`size-4 shrink-0 ${props.class ?? ""}`}
      strokeWidth={1.75}
      aria-hidden="true"
    />
  )
}

export function Card(props: ParentProps<{ class?: string; id?: string }>) {
  return (
    <section
      id={props.id}
      class={`rounded-lg border border-border bg-card p-5 text-card-foreground shadow-card ${props.class ?? ""}`}
    >
      {props.children}
    </section>
  )
}

// The status pill: one dot in the tone of its kind, and the word. Colour is never the only cue.
// No orb here: orbs are the brand mark and Home's workstream cards.
const DOT: Record<DisplayKind, string> = {
  needs: "bg-agent",
  agent: "bg-foreground",
  blocked: "bg-state-blocked",
  finished: "bg-tone-done-bar",
  active: "bg-state-active",
}

// `time` is the formatted moment the turn passed to the agent, shown after "With agent".
// `compact` drops the time on a phone, where a bar has no room for it.
export function Status(props: { display: Display; time?: string; compact?: boolean }) {
  return (
    <span class="inline-flex h-6 items-center gap-2 whitespace-nowrap rounded-pill bg-muted px-2.5 text-caption text-foreground">
      <span
        data-status-dot
        class={`size-2 shrink-0 rounded-full ${DOT[props.display.kind]}`}
        aria-hidden="true"
      />
      {props.display.label}
      <Show when={props.display.kind === "agent" && props.time}>
        <span classList={{ "max-sm:hidden": props.compact }}>· since {props.time}</span>
      </Show>
    </span>
  )
}

// A stored state in agent-authored content (`<Status state="…" />`), with no turn to consult.
const AUTHORED: Record<WorkstreamState, Display> = {
  active: { kind: "active", label: "Active", since: null },
  waiting: { kind: "needs", label: "Waiting on you", since: null },
  blocked: { kind: "blocked", label: "Blocked", since: null },
  finished: { kind: "finished", label: "Finished", since: null },
}

export function authoredDisplay(state: string): Display {
  return AUTHORED[(state in AUTHORED ? state : "active") as WorkstreamState]
}

// The word for a stored state, as the Updates feed names a state change.
export function stateLabel(state: string): string {
  return authoredDisplay(state).label
}

const BUTTON_VARIANT = {
  primary: "bg-primary text-primary-foreground",
  outline: "border-border-strong bg-secondary text-secondary-foreground",
  agent: "bg-agent text-agent-foreground",
  ghost: "bg-transparent px-2.5 text-muted-foreground",
} as const

export function Button(
  props: JSX.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: keyof typeof BUTTON_VARIANT
    size?: "sm" | "md"
  },
) {
  const [own, rest] = splitProps(props, ["variant", "size", "class"])
  const size = () => (own.size === "sm" ? "h-8 px-3.5 text-small" : "h-10 px-4.5 text-ui")
  return (
    <button
      type="button"
      {...rest}
      class={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-pill border border-transparent font-semibold cursor-pointer disabled:cursor-default disabled:opacity-45 ${size()} ${BUTTON_VARIANT[own.variant ?? "primary"]} ${own.class ?? ""}`}
    />
  )
}
