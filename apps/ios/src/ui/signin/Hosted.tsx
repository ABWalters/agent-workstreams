// A hub that wants a sign-in and has none here: your own, or any whose sign-in ended.
import { hubName } from "../../logic/hubs.ts"
import { OFFICIAL } from "../../native/official.ts"
import { T } from "../kit.tsx"
import { Action, Found, Link, Screen, styles, Title } from "./kit.tsx"
import { useSignIn } from "./useSignIn.ts"

type Props = {
  origin: string
  ended: boolean
  // Just named: its sign-in pages open by themselves.
  auto: boolean
  onSignedIn: () => void
  onOther: () => void
}

export function Hosted({ origin, ended, auto, onSignedIn, onOther }: Props) {
  const { busy, error, start } = useSignIn(origin, onSignedIn, auto)
  const own = origin !== OFFICIAL
  return (
    <Screen
      foot={
        <>
          <Action label="Sign in" off={busy} onPress={() => void start()} />
          <Link label="Use another server" onPress={onOther} />
        </>
      }
    >
      {ended ? (
        <Title then="Sign in to carry on.">Your sign-in ended.</Title>
      ) : (
        <Title then="Sign in on its own page.">Found your server.</Title>
      )}
      <Found {...(own ? { name: hubName(origin, OFFICIAL) } : {})}>
        {ended
          ? "A sign-in lasts at most 90 days, or 14 days unused. What you had typed is still on this device."
          : "The app never sees your code."}
      </Found>
      {error && <T style={styles.said}>{error}</T>}
    </Screen>
  )
}
