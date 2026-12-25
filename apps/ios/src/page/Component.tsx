// The components that need nothing from their block: pictures, previews, decisions and status. A
// name the app does not know draws what is inside it, as the web page does.
import { attrOf, displayStatus, type ThreadState, type TreeNode } from "@threadwrangler/contract"
import { decisionOf } from "@threadwrangler/core"
import { View } from "react-native"
import { Pill } from "../ui/kit.tsx"
import { usePage } from "./context.ts"
import { Decision, Decisions } from "./Decision.tsx"
import { DiffFile } from "./DiffFile.tsx"
import { Html } from "./Html.tsx"
import { type Draw, Nodes } from "./Node.tsx"
import { Picture } from "./Picture.tsx"

export function Asset({ name, svg, alt }: { name?: string; svg?: string; alt?: string }) {
  const { asset, look, sizes } = usePage()
  // The hub stores no pictures for an attached file.
  return (
    <Picture
      {...(name && !look.inFile ? { uri: asset(name) } : {})}
      {...(name && sizes?.[name] ? { size: sizes[name] } : {})}
      {...(svg ? { svg } : {})}
      {...(alt ? { alt } : {})}
    />
  )
}

export function Component({ node, draw }: { node: TreeNode; draw: Draw }) {
  const { asset } = usePage()
  const attr = (name: string) => attrOf(node, name)
  const inner = <Nodes nodes={node.children ?? []} draw={draw} />
  switch (node.name) {
    case "Image":
      return <Asset name={attr("file") ?? attr("asset")} svg={attr("svg")} alt={attr("alt")} />
    case "Html": {
      const file = attr("file")
      return <Html uri={file && asset(file)} height={attr("height")} alt={attr("alt")} />
    }
    case "Diff":
      return (
        <DiffFile
          name={attr("file")}
          n={Number(attr("n") ?? 1)}
          title={attr("title")}
          fold={String(attr("fold") ?? "")
            .split(/\s+/)
            .filter(Boolean)}
        />
      )
    case "Decision":
      return <Decision d={decisionOf(node)}>{inner}</Decision>
    case "Decisions":
      return <Decisions node={node} />
    case "Status": {
      const state = (attr("state") ?? "active") as ThreadState
      return (
        <View style={{ alignSelf: "flex-start" }}>
          <Pill text={displayStatus(state, { turn: "you", since: null }).label} />
        </View>
      )
    }
    case "Finished":
      // The page's own card says it.
      return null
    default:
      return inner
  }
}
