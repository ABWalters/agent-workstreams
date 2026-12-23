# Plan

- `packages/core`: when it is quiet (`quiet.ts`), the words for it, and the Settings controller.
- Hub: `settings.json`; pushes held in `held.json` while quiet, one summary when it ends, both kept
  across restarts; a test push; the voice key in `voice-key.json`, write-only and changed only from
  a private network. The OpenAI address stays a server setting.
- App: a native Settings screen from ⋯ → Settings; "off" remembered on the device; iOS is asked
  only when you turn notifications on.
- Web: `/settings` with the shared settings; no device switch or test.

## Rules

| Question | What happens |
| --- | --- |
| What does quiet stop? | Every notification, on every device. Home and pages still update. |
| Hours past midnight | They belong to the day they start. |
| Times that touch or overlap | One quiet time, with one summary at the end. |
| A pause that ends during quiet hours | It stays quiet until the hours end. |
| Clock changes | 22:00 stays 22:00; that night is an hour shorter or longer. |
| A change that cannot be saved | The control goes back and a notice says so. |
