// Voice to text and the agents' timings. The key is typed here once and never shown.
import type { SettingsResponse } from "@threadwrangler/contract"
import {
  LANGUAGES,
  NUDGE_CHOICES,
  sayTidyDays,
  sayTidyHours,
  TIDY_NUDGE_CHOICES,
  TIDY_SILENT_CHOICES,
  TIDY_UNREAD_CHOICES,
  UNDO_CHOICES,
} from "@threadwrangler/core"
import { createSignal, For, Show } from "solid-js"
import { Button } from "../components/ui.tsx"
import { settings } from "../platform.ts"
import { control, Row, Section, Toggle } from "./parts.tsx"

const KEY = { saved: "Set", server: "Set on the server", none: "Not set" }

function Key(props: { source: SettingsResponse["voiceKey"]["source"] }) {
  const [editing, setEditing] = createSignal(false)
  const [result, setResult] = createSignal("")
  let field: HTMLInputElement | undefined
  const run = async (send: () => Promise<string | null>, done: string) => {
    setResult("")
    const failed = await send()
    setResult(failed ?? done)
    return !failed
  }
  const save = async () => {
    const key = field?.value ?? ""
    if (!key.trim()) return
    if (await run(() => settings.saveKey(key), "The key works and is saved.")) setEditing(false)
  }
  return (
    <>
      <Row label="OpenAI key" note={KEY[props.source]}>
        <Show when={props.source !== "none"}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void run(settings.testKey, "The key works.")}
          >
            Test key
          </Button>
        </Show>
        <Button variant="outline" size="sm" onClick={() => setEditing(!editing())}>
          {editing() ? "Cancel" : props.source === "saved" ? "Replace…" : "Save a key"}
        </Button>
        <Show when={props.source === "saved"}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (window.confirm("Remove the key? You cannot undo this.")) {
                void run(settings.removeKey, "The key is removed.")
              }
            }}
          >
            Remove
          </Button>
        </Show>
      </Row>
      <Show when={editing()}>
        <Show
          when={window.isSecureContext}
          fallback={
            <p class="mt-2 text-small text-muted-foreground">
              Open the server over https, or on its own computer, to type a key.
            </p>
          }
        >
          <div class="mt-3 flex flex-wrap gap-2">
            <input
              ref={field}
              type="password"
              autocomplete="off"
              spellcheck={false}
              aria-label="OpenAI key"
              placeholder="Paste it here"
              class={`${control} min-w-0 flex-1`}
            />
            <Button onClick={() => void save()}>Test and save</Button>
          </div>
        </Show>
      </Show>
      <p role="status" class="mt-2 text-small text-muted-foreground">
        {result()}
      </p>
      <p class="text-small text-muted-foreground">
        The server has no sign-in. Anyone who can reach it on your private network can replace or
        remove the key, but nobody can read it back.
      </p>
    </>
  )
}

export function Voice(props: { data: SettingsResponse; off: boolean }) {
  const value = () => props.data.settings
  const choice = (label: string, unit: string, chosen: number, list: number[]) => (
    <select
      class={control}
      aria-label={label}
      value={String(chosen)}
      onChange={(e) => {
        const n = Number(e.currentTarget.value)
        void settings.save(unit === "minutes" ? { nudgeMinutes: n } : { undoSeconds: n })
      }}
    >
      <For each={[...new Set([...list, chosen])].sort((a, b) => a - b)}>
        {(n) => (
          <option value={String(n)} selected={n === chosen}>
            {n} {unit}
          </option>
        )}
      </For>
    </select>
  )
  const pick = (
    label: string,
    key: "tidyUnreadDays" | "tidyNudgeHours" | "tidySilentDays",
    list: number[],
    say: (n: number) => string,
  ) => (
    <select
      class={control}
      aria-label={label}
      value={String(value()[key])}
      onChange={(e) => void settings.save({ [key]: Number(e.currentTarget.value) })}
    >
      <For each={[...new Set([...list, value()[key]])].sort((a, b) => a - b)}>
        {(n) => (
          <option value={String(n)} selected={n === value()[key]}>
            {say(n)}
          </option>
        )}
      </For>
    </select>
  )
  return (
    <>
      <Section title="Voice" note="to text" off={props.off}>
        <Key source={props.data.voiceKey.source} />
        <Row label="Languages you speak" note="None ticked: detected">
          <div class="flex flex-wrap gap-x-3">
            <For each={LANGUAGES}>
              {([code, name]) => (
                // biome-ignore lint/a11y/noLabelWithoutControl: the Toggle is the control
                <label class="flex min-h-10 items-center gap-1.5 text-small text-foreground">
                  <Toggle
                    label={name}
                    on={value().languages.includes(code)}
                    change={(on) =>
                      void settings.save({
                        languages: on
                          ? [...value().languages, code]
                          : value().languages.filter((c) => c !== code),
                      })
                    }
                  />
                  {name}
                </label>
              )}
            </For>
          </div>
        </Row>
        <Row label="Model" note={`The server’s default is ${props.data.defaultModel}`}>
          <input
            class={control}
            aria-label="Model"
            value={value().model}
            onChange={(e) => {
              const model = e.currentTarget.value.trim() || props.data.defaultModel
              void settings.save({ model })
            }}
          />
        </Row>
      </Section>
      <Section title="Tidy up" off={props.off}>
        <Row label="Archive finished ones I have read" note="When you leave the page">
          <Toggle
            label="Archive finished ones I have read"
            on={value().tidyRead}
            change={(tidyRead) => void settings.save({ tidyRead })}
          />
        </Row>
        <Row label="Archive unread finished ones after">
          {pick(
            "Archive unread finished ones after",
            "tidyUnreadDays",
            TIDY_UNREAD_CHOICES,
            sayTidyDays,
          )}
        </Row>
        <Row label="Nudge a quiet agent after" note="At most twice, never while quiet">
          {pick("Nudge a quiet agent after", "tidyNudgeHours", TIDY_NUDGE_CHOICES, sayTidyHours)}
        </Row>
        <Row label="Archive a silent one after" note="Since the last nudge, or a gone session">
          {pick("Archive a silent one after", "tidySilentDays", TIDY_SILENT_CHOICES, sayTidyDays)}
        </Row>
      </Section>
      <Section title="Agents" off={props.off}>
        <Row label="Offer a nudge after" note="When an agent has gone quiet">
          {choice("Offer a nudge after", "minutes", value().nudgeMinutes, NUDGE_CHOICES)}
        </Row>
        <Row label="Undo a send for" note="Before the agent gets it">
          {choice("Undo a send for", "seconds", value().undoSeconds, UNDO_CHOICES)}
        </Row>
      </Section>
    </>
  )
}
