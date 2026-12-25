// The first screen where the build names an official hub: sign in, with no address to see.
import { T } from "../kit.tsx"
import { Action, Link, Screen, styles, Title } from "./kit.tsx"
import { useSignIn } from "./useSignIn.ts"

type Props = { official: string; onSignedIn: () => void; onOwn: () => void }

export function Welcome({ official, onSignedIn, onOwn }: Props) {
  const { busy, error, start } = useSignIn(official, onSignedIn)
  return (
    <Screen
      foot={
        <>
          <Action label="Sign in" off={busy} onPress={() => void start()} />
          <Link label="Use my own server" onPress={onOwn} />
        </>
      }
    >
      <Title then="Answer when it suits you.">Your agents’ questions, in one place.</Title>
      {error && <T style={styles.said}>{error}</T>}
    </Screen>
  )
}
