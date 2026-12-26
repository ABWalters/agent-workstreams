// Requirements set as type, as the web page does (src/ui/components/Requirements.tsx): rules as
// headlines, Given/When/Then in a quiet column, and long specs folded to name and outcome.
import { pageNode, type TreeNode } from "@threadwrangler/contract"
import {
  foldId,
  requirementsOf,
  type Scenario,
  scenarioSection,
  startsGroup,
} from "@threadwrangler/core"
import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { Icon, T } from "../ui/kit.tsx"
import { color, font, pt } from "../ui/theme.ts"
import { usePage } from "./context.ts"
import { Inline } from "./Inline.tsx"
import { useNotes } from "./notes-context.ts"
import { PageText } from "./PageText.tsx"
import { Part } from "./Part.tsx"
import { type } from "./text.ts"

// From this width the rule hangs in a column of its own.
const WIDE = 600

function Words({ node, style }: { node: TreeNode; style: object | object[] }) {
  return (
    <PageText style={style}>
      <Inline nodes={node.children ?? []} />
    </PageText>
  )
}

function Step({ node, gap }: { node: TreeNode; gap: boolean }) {
  const n = pageNode(node)
  return (
    <Part node={node}>
      <View style={[styles.step, gap && styles.group]}>
        <T style={styles.kw}>
          {n?.type !== "reqStep" ? (
            ""
          ) : n.was ? (
            <>
              <T style={[styles.kw, type.struck]}>{n.was}</T>
              {"\n"}
              <T style={[styles.kw, styles.added]}>{n.kw}</T>
            </>
          ) : (
            n.kw
          )}
        </T>
        <View style={styles.grow}>
          <Words node={node} style={styles.text} />
        </View>
      </View>
    </Part>
  )
}

const steps = (s: Scenario) =>
  s.steps.map((step, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the tree is fixed for each version
    <Step key={i} node={step} gap={startsGroup(step, i)} />
  ))

export function Requirements({ node }: { node: TreeNode }) {
  const { page, snapshot } = usePage()
  const notes = useNotes()
  const [wide, setWide] = useState(false)
  const [local, setLocal] = useState<string[]>([])
  const model = requirementsOf(node)

  // Which scenarios the reader opened: the thread's fold store, where an entry means open.
  const id = (s: Scenario) => (notes ? foldId(notes.block.id, scenarioSection(s)) : s.key)
  const chosen = (s: Scenario) => (notes ? !!snapshot.folds[id(s)] : local.includes(s.key))
  const writing = snapshot.drafts.compose ?? snapshot.open
  const holdsWriting = (n: TreeNode): boolean => {
    const part = notes?.parts.get(n)
    const here =
      !!part &&
      !!writing &&
      writing.block === notes?.block.id &&
      notes?.layout.placeOf(writing) === notes?.layout.place(part.anchor)
    return here || !!n.children?.some(holdsWriting)
  }
  // A scenario being commented on, or one with changes marked, stays open.
  const isOpen = (s: Scenario) => chosen(s) || s.changed || holdsWriting(s.node)
  const set = (list: Scenario[], open: boolean) => {
    if (notes) {
      page.folds.set(
        list.map((s) => ({ id: id(s), hashes: [] })),
        open,
      )
      return
    }
    const keys = list.map((s) => s.key)
    setLocal((now) => [...now.filter((k) => !keys.includes(k)), ...(open ? keys : [])])
  }
  const all = model.rules.flatMap((r) => r.scenarios)
  const allOpen = all.every(isOpen)

  const folded = (s: Scenario, first: boolean) => {
    const open = isOpen(s)
    const found = notes?.sections?.state(scenarioSection(s))
    const comments = found?.comments ?? 0
    const waiting = [
      comments ? `${comments} ${comments === 1 ? "comment" : "comments"}` : "",
      found?.pending ? `${found.pending} pending` : "",
    ]
      .filter(Boolean)
      .join(", ")
    return (
      <Part node={s.title}>
        <View style={[styles.fold, wide && first && styles.noRule]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => set([s], !open)}
            style={styles.summary}
          >
            <View style={styles.chevron}>
              <Icon
                name={open ? "chevron.down" : "chevron.right"}
                size={13}
                tint={color.mutedForeground}
              />
            </View>
            <View style={styles.grow}>
              <T style={[styles.scenario, !open && styles.medium]}>
                <Inline nodes={s.title.children ?? []} />
              </T>
              {!open && <T style={styles.outcome}>{s.outcome}</T>}
              {!open && waiting ? <T style={[styles.outcome, type.bold]}>{waiting}</T> : null}
            </View>
          </Pressable>
          {open && <View style={styles.opened}>{steps(s)}</View>}
        </View>
      </Part>
    )
  }

  return (
    <View
      style={styles.box}
      onLayout={(e) => setWide(e.nativeEvent.layout.width >= WIDE)}
      collapsable={false}
    >
      {model.long && (
        <View style={styles.tools}>
          <T style={[type.small, type.muted]}>{model.summary}</T>
          <Pressable
            accessibilityRole="button"
            onPress={() => set(all, !allOpen)}
            style={styles.all}
          >
            <T style={[type.small, styles.link]}>{allOpen ? "Close all" : "Open all"}</T>
          </Pressable>
        </View>
      )}
      {model.rules.map((rule, r) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: as above
          key={r}
          style={[r > 0 && styles.next, wide && styles.columns, wide && r > 0 && styles.ruled]}
        >
          <View style={wide ? styles.about : undefined}>
            <Part node={rule.title}>
              <View accessibilityRole="header">
                <Words node={rule.title} style={type.heading} />
              </View>
            </Part>
            {rule.note && (
              <Part node={rule.note}>
                <View style={styles.note}>
                  <Words node={rule.note} style={[type.small, type.muted]} />
                </View>
              </Part>
            )}
          </View>
          <View style={[wide && styles.grow, model.long && !wide && styles.list]}>
            {rule.scenarios.map((s, i) =>
              model.long ? (
                <View key={s.key}>{folded(s, i === 0)}</View>
              ) : (
                <View key={s.key} style={wide && i === 0 ? undefined : styles.article}>
                  <Part node={s.title}>
                    <View accessibilityRole="header" style={styles.title}>
                      <Words node={s.title} style={styles.scenario} />
                    </View>
                  </Part>
                  {steps(s)}
                </View>
              ),
            )}
          </View>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { marginVertical: 10 },
  grow: { flex: 1 },
  columns: { flexDirection: "row", gap: 40, alignItems: "flex-start" },
  about: { width: 224 },
  next: { marginTop: 28 },
  ruled: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border,
    paddingTop: 24,
  },
  note: { marginTop: 6 },
  list: { marginTop: 8 },
  article: { marginTop: 20 },
  title: { marginBottom: 6 },
  scenario: { fontFamily: font.bold, fontSize: pt(15), lineHeight: pt(20) },
  medium: { fontFamily: font.medium },
  step: { flexDirection: "row", gap: 12, paddingVertical: 2 },
  group: { marginTop: 7 },
  kw: {
    width: 46,
    textAlign: "right",
    fontSize: pt(12),
    lineHeight: pt(23),
    color: color.mutedForeground,
  },
  added: { textDecorationLine: "underline", color: color.agentInk },
  text: { fontSize: pt(15), lineHeight: pt(23) },
  tools: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border,
  },
  all: { minHeight: 44, justifyContent: "center" },
  link: { color: color.agentInk },
  fold: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.border },
  noRule: { borderTopWidth: 0 },
  summary: { flexDirection: "row", gap: 10, minHeight: 44, paddingVertical: 9 },
  chevron: { width: 14, paddingTop: 3 },
  outcome: { fontSize: pt(13), lineHeight: pt(18), color: color.mutedForeground },
  opened: { paddingBottom: 14 },
})
