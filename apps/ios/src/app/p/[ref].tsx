// A tapped push: the hub turns its reference into a page.
import { router, Stack, useLocalSearchParams } from "expo-router"
import { pushPath } from "../../logic/links.ts"
import { PageView } from "../../ui/PageView.tsx"

export default function Pushed() {
  const { ref } = useLocalSearchParams<{ ref: string }>()
  const path = pushPath({ ref })
  if (!path) return null
  return (
    <>
      <Stack.Screen options={{ title: "" }} />
      <PageView
        path={path}
        onHome={() => router.dismissTo("/")}
        onPage={(id) => router.replace({ pathname: "/thread/[id]", params: { id } })}
      />
    </>
  )
}
