// Everything before a hub is open: choosing it, and signing in where it asks.
import { useState } from "react"
import { hubName, type SavedHub } from "../../logic/hubs.ts"
import { OFFICIAL } from "../../native/official.ts"
import { Hosted } from "./Hosted.tsx"
import { Action, Found, Link, Screen, Title } from "./kit.tsx"
import { OwnHub } from "./OwnHub.tsx"
import { Welcome } from "./Welcome.tsx"

type Props = {
  // A hosted hub without a sign-in here, or null to choose one.
  hub: SavedHub | null
  ended: boolean
  auto: boolean
  // Leaves "Add your own hub" for the hub that was open.
  onBack?: (() => void) | undefined
  onOpen: (hub: SavedHub, signIn?: boolean) => void
  onSignedIn: (hub: SavedHub) => void
  onOther: () => void
}

type Step = { at: "welcome" } | { at: "own" } | { at: "local"; origin: string }

export function Entrance({ hub, ended, auto, onBack, onOpen, onSignedIn, onOther }: Props) {
  const [step, setStep] = useState<Step>({ at: onBack || !OFFICIAL ? "own" : "welcome" })
  // The official hub without a sign-in is the welcome screen, unless it has just ended.
  if (hub && (ended || hub.origin !== OFFICIAL)) {
    return (
      <Hosted
        origin={hub.origin}
        ended={ended}
        auto={auto}
        onSignedIn={() => onSignedIn(hub)}
        onOther={onOther}
      />
    )
  }
  const official = OFFICIAL
  if (step.at === "welcome" && official) {
    return (
      <Welcome
        official={official}
        onSignedIn={() => onSignedIn({ origin: official, hosted: true })}
        onOwn={() => setStep({ at: "own" })}
      />
    )
  }
  if (step.at === "local") {
    return (
      <Screen
        foot={
          <>
            <Action
              label="Open server"
              onPress={() => onOpen({ origin: step.origin, hosted: false })}
            />
            <Link label="Use another address" onPress={() => setStep({ at: "own" })} />
          </>
        }
      >
        <Title then="It has no sign-in.">Found your server.</Title>
        <Found name={hubName(step.origin, official)}>
          Anyone who can reach this address can read your threads and answer for you. Keep it on a
          private network.
        </Found>
      </Screen>
    )
  }
  return (
    <OwnHub
      onBack={onBack ?? (official ? () => setStep({ at: "welcome" }) : undefined)}
      onFound={(origin, kind) => {
        if (kind === "hosted") onOpen({ origin, hosted: true }, true)
        else setStep({ at: "local", origin })
      }}
    />
  )
}
