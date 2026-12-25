// Renders the restricted MDX tree the server stored. Only the component names the server allows
// are handled; anything else renders its children, so an unknown node can never run.

import type { BlockView, TreeNode } from "@threadwrangler/contract"
import {
  deadLink,
  fileOf,
  type Piece,
  rowsOf,
  type sectionsOf,
  staysOpen,
} from "@threadwrangler/core"
import type { DiffFileView, Tok } from "@threadwrangler/pages/code-model"
import { For, type JSX, Match, Show, Switch } from "solid-js"
import type { Actions } from "../actions.ts"
import { ActionRequired } from "../components/ActionRequired.tsx"
import { AskBlock, AskStack } from "../components/Ask.tsx"
import { CodeBlock, type LineComments } from "../components/CodeBlock.tsx"
import { Decision, Decisions } from "../components/Decision.tsx"
import { Diagram } from "../components/Diagram.tsx"
import { DiffAsset, DiffBlock } from "../components/DiffBlock.tsx"
import { Finished } from "../components/Finished.tsx"
import { HtmlFrame } from "../components/HtmlFrame.tsx"
import { Image, imageSrc } from "../components/Image.tsx"
import { MessageCard } from "../components/Message.tsx"
import { Notification } from "../components/Notification.tsx"
import { PartShell, type PartSlots } from "../components/Part.tsx"
import { Alert, Details, FootnoteRef, Footnotes, Link } from "../components/Prose.tsx"
import { Requirements } from "../components/Requirements.tsx"
import { type FoldSlots, SectionShell } from "../components/Section.tsx"
import { Steps } from "../components/Steps.tsx"
import { Timeline } from "../components/Timeline.tsx"
import { authoredDisplay, Icon, Status } from "../components/ui.tsx"
import { WorkRow } from "../components/WorkInProgress.tsx"
import { FileLink, FileRows, FileText, useFiles } from "../files/FileRows.tsx"

export type Ctx = {
  thread: string
  block: BlockView
  actions: Actions
  assetUrl: (name: string) => string
  // Lets a code or diff line start a comment; absent where comments are not offered (cards).
  lines?: LineComments
  // The pieces of the block that take comments of their own; absent on cards.
  parts?: PartSlots
  // The page says this block's work may have stopped.
  stopped?: boolean
  // The block's collapsible headings; absent on cards.
  folds?: FoldSlots & { sections: ReturnType<typeof sectionsOf> }
}

export function Blocks(props: { node: TreeNode; ctx: Ctx }) {
  return <Node node={props.node} ctx={props.ctx} />
}

function Children(props: { node: TreeNode; ctx: Ctx }) {
  const sections = () => props.ctx.folds?.sections.pieces.get(props.node)
  return (
    <Show
      when={sections()}
      fallback={
        <For each={props.node.children ?? []}>{(c) => <Node node={c} ctx={props.ctx} />}</For>
      }
    >
      {(pieces) => <Pieces pieces={pieces()} ctx={props.ctx} />}
    </Show>
  )
}

function Pieces(props: { pieces: Piece[]; ctx: Ctx }) {
  return (
    <For each={props.pieces}>
      {(piece) =>
        "node" in piece ? (
          <Node node={piece.node} ctx={props.ctx} />
        ) : (
          <SectionShell
            section={piece.section}
            folds={props.ctx.folds as FoldSlots}
            heading={(chevron) => <Node node={piece.heading} ctx={props.ctx} chevron={chevron} />}
          >
            <Pieces pieces={piece.children} ctx={props.ctx} />
          </SectionShell>
        )
      }
    </For>
  )
}

// A list item is its own shell (a <ul> takes only <li>); every other piece is wrapped in one.
function Node(props: { node: TreeNode; ctx: Ctx; chevron?: JSX.Element }): JSX.Element {
  const part = props.ctx.parts?.map.get(props.node)
  const slots = props.ctx.parts
  const content = () => <Content node={props.node} ctx={props.ctx} chevron={props.chevron} />
  const node = () =>
    !part || !slots || part.kind === "item" ? (
      content()
    ) : (
      <PartShell part={part} slots={slots}>
        {content()}
      </PartShell>
    )
  if (!props.ctx.folds || !staysOpen(props.node, props.ctx.block)) return node()
  return <div class="md-keep">{node()}</div>
}

// Paths of attached files show as rows or links; everything else renders as itself.
function Content(props: { node: TreeNode; ctx: Ctx; chevron?: JSX.Element }): JSX.Element {
  const files = useFiles()
  const rows = () => files && rowsOf(props.node, files.look())
  const link = () => files && fileOf(props.node, files.look())
  return (
    <Show
      when={rows()}
      fallback={
        <Show
          when={link()}
          fallback={
            <Show
              when={files && deadLink(props.node, files.look())}
              fallback={<Plain {...props} />}
            >
              <Children node={props.node} ctx={props.ctx} />
            </Show>
          }
        >
          {(file) => <FileLink file={file()} />}
        </Show>
      }
    >
      {(list) => <FileRows files={list()} />}
    </Show>
  )
}

function Plain(props: { node: TreeNode; ctx: Ctx; chevron?: JSX.Element }): JSX.Element {
  const attr = (name: string) =>
    props.node.attributes?.find((a) => a.name === name)?.value ?? undefined
  return (
    <Switch fallback={<Children node={props.node} ctx={props.ctx} />}>
      <Match when={props.node.type === "root"}>
        <Children node={props.node} ctx={props.ctx} />
      </Match>
      {/* Only the viewer's diff of a changed block makes these (tree-diff.ts). */}
      <Match when={props.node.type === "ins"}>
        <ins>
          <Children node={props.node} ctx={props.ctx} />
        </ins>
      </Match>
      <Match when={props.node.type === "del"}>
        <del>
          <Children node={props.node} ctx={props.ctx} />
        </del>
      </Match>
      <Match when={props.node.type === "paragraph"}>
        <p class="my-2 text-body text-foreground">
          <Children node={props.node} ctx={props.ctx} />
        </p>
      </Match>
      <Match when={props.node.type === "heading"}>
        <Heading
          depth={Number(props.node.depth ?? 2)}
          id={props.node.id as string | undefined}
          chevron={props.chevron}
        >
          <HeadingText node={props.node} ctx={props.ctx} chevron={props.chevron} />
        </Heading>
      </Match>
      <Match when={props.node.type === "list"}>
        <Show
          when={props.node.ordered}
          fallback={
            <ul class="my-2 ml-5 list-disc text-body text-foreground marker:text-muted-foreground">
              <Children node={props.node} ctx={props.ctx} />
            </ul>
          }
        >
          <ol class="my-2 ml-5 list-decimal text-body text-foreground marker:text-muted-foreground">
            <Children node={props.node} ctx={props.ctx} />
          </ol>
        </Show>
      </Match>
      <Match when={props.node.type === "listItem"}>
        <ListItem node={props.node} ctx={props.ctx} />
      </Match>
      <Match when={props.node.type === "table"}>
        <div class="my-3 overflow-x-auto">
          <table class="w-full border-collapse text-left text-small">
            <For each={props.node.children ?? []}>
              {(row, r) => (
                <tr class="border-b border-border">
                  <For each={row.children ?? []}>
                    {(cell, c) => {
                      const align = () =>
                        (props.node.align as (string | null)[] | undefined)?.[c()] ?? "left"
                      return r() === 0 ? (
                        <th
                          scope="col"
                          class="py-2 pr-3 text-small font-semibold text-foreground"
                          style={{ "text-align": align() as "left" }}
                        >
                          <Children node={cell} ctx={props.ctx} />
                        </th>
                      ) : (
                        <td
                          class="py-2 pr-3 align-top text-foreground"
                          style={{ "text-align": align() as "left" }}
                        >
                          <Children node={cell} ctx={props.ctx} />
                        </td>
                      )
                    }}
                  </For>
                </tr>
              )}
            </For>
          </table>
        </div>
      </Match>
      <Match when={props.node.type === "blockquote"}>
        <blockquote class="my-3 border-l-2 border-border-strong pl-4 text-muted-foreground">
          <Children node={props.node} ctx={props.ctx} />
        </blockquote>
      </Match>
      <Match when={props.node.type === "alert"}>
        <Alert kind={String(props.node.kind)}>
          <Children node={props.node} ctx={props.ctx} />
        </Alert>
      </Match>
      <Match when={props.node.type === "thematicBreak"}>
        <hr class="my-5 border-border" />
      </Match>
      <Match when={props.node.type === "delete"}>
        <del class="text-muted-foreground">
          <Children node={props.node} ctx={props.ctx} />
        </del>
      </Match>
      <Match when={props.node.type === "image"}>
        <Image
          src={props.ctx.assetUrl(String(props.node.asset ?? ""))}
          alt={String(props.node.alt ?? "")}
        />
      </Match>
      <Match when={props.node.type === "footnoteReference"}>
        <FootnoteRef
          n={Number(props.node.n)}
          id={String(props.node.ref)}
          target={String(props.node.target)}
        />
      </Match>
      <Match when={props.node.type === "footnotes"}>
        <Footnotes
          items={
            (props.node.children ?? []) as unknown as { n: number; id: string; backs: string[] }[]
          }
          render={(i) => <Children node={props.node.children?.[i] as TreeNode} ctx={props.ctx} />}
        />
      </Match>
      <Match when={props.node.type === "mermaid"}>
        <Diagram
          svg={props.node.svg as string | undefined}
          narrow={props.node.narrow as string | undefined}
          source={String(props.node.value ?? "")}
        />
      </Match>
      <Match when={props.node.type === "requirements"}>
        <Requirements
          node={props.node}
          thread={props.ctx.thread}
          block={props.ctx.block.id}
          parts={props.ctx.parts}
          folds={props.ctx.folds}
          words={(node) => <Children node={node} ctx={props.ctx} />}
        />
      </Match>
      <Match when={props.node.type === "timeline"}>
        <Timeline
          node={props.node}
          parts={props.ctx.parts}
          words={(node) => <Children node={node} ctx={props.ctx} />}
        />
      </Match>
      <Match when={props.node.type === "codeBlock"}>
        <CodeBlock
          n={Number(props.node.n)}
          lang={String(props.node.lang ?? "")}
          title={props.node.title as string | undefined}
          start={Number(props.node.start ?? 1)}
          hl={(props.node.hl as number[] | undefined) ?? []}
          lines={(props.node.lines as Tok[][] | undefined) ?? []}
          lc={props.ctx.lines}
        />
      </Match>
      <Match when={props.node.type === "diffBlock"}>
        <DiffBlock
          n={Number(props.node.n)}
          title={props.node.title as string | undefined}
          fold={(props.node.fold as string[] | undefined) ?? []}
          files={(props.node.files as DiffFileView[] | undefined) ?? []}
          lc={props.ctx.lines}
        />
      </Match>
      <Match when={props.node.type === "code" || props.node.type === "inlineCode"}>
        <code class="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-caption text-foreground">
          {String(props.node.value ?? "")}
        </code>
      </Match>
      <Match when={props.node.type === "strong"}>
        <strong class="font-semibold">
          <Children node={props.node} ctx={props.ctx} />
        </strong>
      </Match>
      <Match when={props.node.type === "emphasis"}>
        <em>
          <Children node={props.node} ctx={props.ctx} />
        </em>
      </Match>
      <Match when={props.node.type === "link"}>
        <Link url={String(props.node.url ?? "")} title={props.node.title as string | undefined}>
          <Children node={props.node} ctx={props.ctx} />
        </Link>
      </Match>
      <Match when={props.node.type === "text"}>
        <FileText value={String(props.node.value ?? "")} />
      </Match>
      <Match when={props.node.type === "break"}>
        <br />
      </Match>
      <Match
        when={props.node.type === "mdxJsxFlowElement" || props.node.type === "mdxJsxTextElement"}
      >
        <Switch fallback={<Children node={props.node} ctx={props.ctx} />}>
          <Match when={props.node.name === "Notification"}>
            <Notification>
              <Children node={props.node} ctx={props.ctx} />
            </Notification>
          </Match>
          <Match when={props.node.name === "details"}>
            <Details
              open={props.node.attributes?.some((a) => a.name === "open") ?? false}
              summary={<Children node={splitDetails(props.node).summary} ctx={props.ctx} />}
            >
              <Children node={splitDetails(props.node).rest} ctx={props.ctx} />
            </Details>
          </Match>
          <Match when={props.node.name === "summary"}>{null}</Match>
          <Match when={props.node.name === "br"}>
            <br />
          </Match>
          <Match when={props.node.name === "kbd"}>
            <kbd class="rounded-sm border border-border-strong bg-muted px-1 font-mono text-caption">
              <Children node={props.node} ctx={props.ctx} />
            </kbd>
          </Match>
          <Match when={props.node.name === "sub"}>
            <sub>
              <Children node={props.node} ctx={props.ctx} />
            </sub>
          </Match>
          <Match when={props.node.name === "sup"}>
            <sup>
              <Children node={props.node} ctx={props.ctx} />
            </sup>
          </Match>
          <Match
            when={props.node.name === "Message" && props.ctx.block.interactive?.type === "message"}
          >
            <MessageCard block={props.ctx.block} actions={props.ctx.actions} />
          </Match>
          <Match when={props.node.name === "WorkInProgress"}>
            <WorkRow
              block={props.ctx.block}
              title={String(attr("title") ?? "")}
              stopped={props.ctx.stopped}
            >
              <Children node={props.node} ctx={props.ctx} />
            </WorkRow>
          </Match>
          <Match when={props.node.name === "Status"}>
            <Status display={authoredDisplay(String(attr("state") ?? "active"))} />
          </Match>
          <Match when={props.node.name === "Image"}>
            <Image
              src={imageSrc(attr("file") ?? attr("asset"), props.ctx.assetUrl)}
              svg={attr("svg")}
              alt={attr("alt")}
            />
          </Match>
          <Match when={props.node.name === "Diff"}>
            <DiffAsset
              n={Number(attr("n") ?? 1)}
              src={attr("file") ? props.ctx.assetUrl(String(attr("file"))) : undefined}
              title={attr("title")}
              fold={String(attr("fold") ?? "")
                .split(/\s+/)
                .filter(Boolean)}
              lc={props.ctx.lines}
            />
          </Match>
          <Match when={props.node.name === "Html"}>
            <HtmlFrame
              src={attr("file") ? props.ctx.assetUrl(String(attr("file"))) : undefined}
              height={attr("height")}
              alt={attr("alt")}
            />
          </Match>
          <Match when={props.node.name === "Decision"}>
            <Decision
              question={String(attr("question") ?? "")}
              by={String(attr("by") ?? "")}
              at={String(attr("at") ?? "")}
              reason={attr("reason")}
              actedOn={attr("actedOn")}
              supersededBy={attr("supersededBy")}
            >
              <Children node={props.node} ctx={props.ctx} />
            </Decision>
          </Match>
          <Match when={props.node.name === "Decisions"}>
            <Decisions node={props.node} />
          </Match>
          <Match when={props.node.name === "Finished"}>
            <Finished />
          </Match>
          <Match when={props.node.name === "Ask" && props.ctx.block.interactive?.type === "ask"}>
            <AskBlock
              block={props.ctx.block}
              ask={
                props.ctx.block.interactive as Extract<
                  NonNullable<BlockView["interactive"]>,
                  { type: "ask" }
                >
              }
              actions={props.ctx.actions}
            />
          </Match>
          <Match when={props.node.name === "Asks" && props.ctx.block.interactive?.type === "asks"}>
            <AskStack
              block={props.ctx.block}
              stack={
                props.ctx.block.interactive as Extract<
                  NonNullable<BlockView["interactive"]>,
                  { type: "asks" }
                >
              }
              actions={props.ctx.actions}
            />
          </Match>
          <Match when={props.node.name === "Steps"}>
            <Steps block={props.ctx.block} actions={props.ctx.actions} />
          </Match>
          <Match when={props.node.name === "ActionRequired"}>
            <ActionRequired
              block={props.ctx.block}
              label={String(attr("label") ?? "Mark done")}
              actions={props.ctx.actions}
            >
              <Children node={props.node} ctx={props.ctx} />
            </ActionRequired>
          </Match>
        </Switch>
      </Match>
    </Switch>
  )
}

function ListItem(props: { node: TreeNode; ctx: Ctx }) {
  const part = props.ctx.parts?.map.get(props.node)
  const kind = () =>
    `my-1 ${props.node.spread ? "" : "md-tight"} ${
      typeof props.node.checked === "boolean" ? "md-task" : ""
    }`
  const nested = () => props.node.children?.filter((c) => c.type === "list") ?? []
  const own = () => ({
    ...props.node,
    children: props.node.children?.filter((c) => c.type !== "list"),
  })
  const sublists = () => <For each={nested()}>{(c) => <Node node={c} ctx={props.ctx} />}</For>
  const body = () => (
    <>
      <Show when={typeof props.node.checked === "boolean"}>
        <span
          role="img"
          aria-label={props.node.checked ? "Done" : "Not done"}
          class="mr-2 inline-flex size-4 translate-y-0.5 items-center justify-center rounded-sm border border-border-strong"
          classList={{ "border-agent bg-agent text-agent-foreground": !!props.node.checked }}
        >
          <Show when={props.node.checked}>
            <Icon name="check" class="size-3" />
          </Show>
        </span>
      </Show>
      <Children node={own()} ctx={props.ctx} />
    </>
  )
  if (!part || !props.ctx.parts) {
    return (
      <li class={kind()}>
        {body()}
        {sublists()}
      </li>
    )
  }
  return (
    <PartShell as="li" class={kind()} part={part} slots={props.ctx.parts} after={sublists()}>
      {body()}
    </PartShell>
  )
}

// A <details> element's summary and the rest of its content. The parser may wrap the summary in a
// paragraph of its own.
function splitDetails(node: TreeNode): { summary: TreeNode; rest: TreeNode } {
  const isSummary = (c: TreeNode) => c.name === "summary"
  const kids = node.children ?? []
  let summary: TreeNode | undefined
  const rest: TreeNode[] = []
  for (const kid of kids) {
    if (!summary && isSummary(kid)) summary = kid
    else if (!summary && kid.type === "paragraph" && kid.children?.some(isSummary)) {
      summary = kid.children.find(isSummary)
      const others = kid.children.filter((c) => !isSummary(c))
      if (others.some((c) => c.type !== "text" || String(c.value ?? "").trim())) {
        rest.push({ ...kid, children: others })
      }
    } else rest.push(kid)
  }
  return {
    summary: summary ?? { type: "summary", children: [{ type: "text", value: "Details" }] },
    rest: { type: "root", children: rest },
  }
}

// The chevron stays with the title's last word, so it never wraps to a line of its own.
function HeadingText(props: { node: TreeNode; ctx: Ctx; chevron?: JSX.Element }) {
  const kids = () => props.node.children ?? []
  const last = () => kids().at(-1)
  const words = () => /^(.*?)(\S+\s*)$/s.exec(String(last()?.value ?? ""))
  return (
    <Show
      when={props.chevron && last()?.type === "text" && words()}
      fallback={
        <>
          <Children node={props.node} ctx={props.ctx} />
          {props.chevron}
        </>
      }
    >
      <For each={kids().slice(0, -1)}>{(c) => <Node node={c} ctx={props.ctx} />}</For>
      {words()?.[1]}
      <span class="whitespace-nowrap">
        {words()?.[2].trimEnd()}
        {props.chevron}
      </span>
    </Show>
  )
}

function Heading(props: {
  depth: number
  id?: string
  chevron?: JSX.Element
  children: JSX.Element
}) {
  const anchor = () =>
    props.id ? (
      <a class="md-anchor" href={`#${props.id}`} aria-label="Link to this heading">
        #
      </a>
    ) : null
  return (
    <Switch>
      <Match when={props.depth <= 1}>
        <h2 id={props.id} class="md-heading mt-5 font-serif text-title font-medium text-foreground">
          {props.children}
          {anchor()}
        </h2>
      </Match>
      <Match when={props.depth === 2}>
        <h3
          id={props.id}
          class="md-heading mt-5 font-serif text-heading font-medium text-foreground"
        >
          {props.children}
          {anchor()}
        </h3>
      </Match>
      <Match when={props.depth >= 3}>
        <h4 id={props.id} class="md-heading mt-4 text-strong font-semibold text-foreground">
          {props.children}
          {anchor()}
        </h4>
      </Match>
    </Switch>
  )
}
