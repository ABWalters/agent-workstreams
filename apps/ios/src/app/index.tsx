import { Compact } from "../dashboard/Compact.tsx"
import { useWide } from "../dashboard/useWide.ts"
import { Wide } from "../dashboard/Wide.tsx"

export default function Home() {
  return useWide() ? <Wide /> : <Compact />
}
