// A timeline, as the web page draws it (src/ui/components/Timeline.tsx): a line down each column,
// a ring for each event, a filled dot for the one that matters and a tick where a run ends.
import type { TreeNode } from "@threadwrangler/contract"
import { type TimelineCell, type TimelineRow, timelineOf } from "@threadwrangler/core"
import { StyleSheet, View } from "react-native"
import Svg, { Line } from "react-native-svg"
import { color, font } from "../ui/theme.ts"
import { Inline } from "./Inline.tsx"
import { PageText } from "./PageText.tsx"
import { Part } from "./Part.tsx"
import { type } from "./text.ts"

function Words({ node, style }: { node: TreeNode; style: object | object[] }) {
  return (
    <PageText style={style}>
      <Inline nodes={node.children ?? []} />
    </PageText>
  )
}

function Cell({ row, cell, columns }: { row: TimelineRow; cell: TimelineCell; columns: boolean }) {
  const { moment } = cell
  const ends = !!moment?.result
  return (
    <View style={[styles.cell, { paddingTop: row.room }]}>
      {cell.live && (
        <View
          style={[
            styles.line,
            cell.first && styles.fromFirst,
            cell.last && !ends ? { height: row.room + 8 } : styles.through,
          ]}
        />
      )}
      {row.wait && (
        <>
          <View style={[styles.broken, { top: 18, height: Math.max(0, row.room - 14) }]}>
            <Dashes height={Math.max(0, row.room - 14)} />
          </View>
          <View style={[styles.wait, { height: row.room }]}>
            <PageText style={styles.waitText}>{row.wait}</PageText>
          </View>
        </>
      )}
      {moment && (
        <>
          <Part node={moment.what}>
            <View style={[styles.moment, !columns && styles.inRow]}>
              <View style={[styles.dot, moment.key && styles.filled]} />
              <Words node={row.time} style={columns ? styles.time : [styles.time, styles.aside]} />
              <View style={!columns && styles.grow}>
                <Words node={moment.what} style={styles.text} />
              </View>
            </View>
          </Part>
          {moment.result && (
            <Part node={moment.result}>
              <View style={styles.result}>
                <View style={styles.tick} />
                <Words node={moment.result} style={styles.resultText} />
              </View>
            </Part>
          )}
        </>
      )}
    </View>
  )
}

// The line through a long wait, broken into dashes.
function Dashes({ height }: { height: number }) {
  return (
    <Svg width={2} height={height}>
      <Line
        x1={1}
        y1={0}
        x2={1}
        y2={height}
        stroke={color.foreground}
        strokeWidth={2}
        strokeDasharray="4 3"
      />
    </Svg>
  )
}

function Across() {
  return (
    <View style={styles.across}>
      <Svg width="100%" height={2}>
        <Line
          x1="0"
          y1={1}
          x2="100%"
          y2={1}
          stroke={color.foreground}
          strokeWidth={2}
          strokeDasharray="6 4"
        />
      </Svg>
    </View>
  )
}

export function Timeline({ node }: { node: TreeNode }) {
  const model = timelineOf(node)
  const columns = model.tracks.length > 0
  return (
    <View style={styles.box}>
      {columns && (
        <View style={styles.row}>
          {model.tracks.map((track, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the tree is fixed for each version
            <View key={i} style={[styles.grow, styles.track]}>
              <Words node={track} style={styles.trackText} />
            </View>
          ))}
        </View>
      )}
      {model.rows.map((row, i) =>
        row.all ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: as above
          <View key={i} style={{ minHeight: row.room + 40 }}>
            <View style={[StyleSheet.absoluteFill, styles.row]} pointerEvents="none">
              {row.cells.map((cell, k) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: one for each column
                <View key={k} style={styles.grow}>
                  {cell.live && <View style={[styles.line, styles.through]} />}
                </View>
              ))}
            </View>
            <View style={{ paddingTop: row.room + 4 }}>
              <Part node={row.all}>
                <View style={styles.shared}>
                  <Across />
                  <View style={styles.sharedLabel}>
                    <Words node={row.time} style={styles.sharedText} />
                    <View style={styles.shrink}>
                      <Words node={row.all} style={styles.sharedText} />
                    </View>
                  </View>
                  <Across />
                </View>
              </Part>
            </View>
          </View>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: as above
          <View key={i} style={styles.row}>
            {row.cells.map((cell, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: one for each column
              <View key={k} style={styles.grow}>
                <Cell row={row} cell={cell} columns={columns} />
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { marginVertical: 10, maxWidth: 560 },
  row: { flexDirection: "row", gap: 14 },
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
  track: { paddingBottom: 14 },
  trackText: { fontFamily: font.bold, fontSize: 15, lineHeight: 20 },
  cell: { flexGrow: 1, minHeight: 20 },
  line: { position: "absolute", left: 5, top: 0, width: 2, backgroundColor: color.foreground },
  fromFirst: { top: 8 },
  through: { bottom: 0 },
  moment: { paddingLeft: 24 },
  inRow: { flexDirection: "row", gap: 10, paddingLeft: 26, paddingBottom: 4 },
  dot: {
    position: "absolute",
    zIndex: 1,
    left: -1,
    top: 3,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: color.foreground,
    backgroundColor: color.background,
  },
  filled: { backgroundColor: color.foreground },
  time: {
    fontSize: 13,
    lineHeight: 20,
    color: color.mutedForeground,
    fontVariant: ["tabular-nums"],
  },
  aside: { width: 40, textAlign: "right" },
  text: type.body,
  result: { paddingLeft: 24, paddingTop: 5 },
  resultText: { fontFamily: font.serifMedium, fontSize: 18, lineHeight: 23 },
  tick: {
    position: "absolute",
    left: 0,
    top: 16,
    bottom: -1,
    width: 12,
    borderTopWidth: 2,
    borderColor: color.foreground,
    backgroundColor: color.background,
  },
  broken: {
    position: "absolute",
    left: 0,
    width: 12,
    alignItems: "center",
    backgroundColor: color.background,
  },
  wait: { position: "absolute", left: 76, top: 0, justifyContent: "center" },
  waitText: { fontFamily: font.serifMedium, fontSize: 21, lineHeight: 26 },
  shared: { flexDirection: "row", alignItems: "center", gap: 6 },
  across: { flex: 1, minWidth: 12 },
  sharedLabel: { flexDirection: "row", gap: 6, maxWidth: "75%" },
  sharedText: { fontFamily: font.bold, fontSize: 15, lineHeight: 22 },
})
