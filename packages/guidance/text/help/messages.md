---

name: messages
title: Messages to approve
description: "Message blocks: an email or chat you draft for the user, and the approval steps before anything is sent. Load it before you write a Message or act on a message response."
group: Ask and hear back
tasks: "draft an email or chat for approval, send it"
covers: [Message]
---

## Rules

A `Message` is an email or chat message you draft. Use it for anything sent in the user's name. **Never send a message the user has not approved. The server never sends anything.**

- One per block. The message is one `text` fence, sent exactly as written.
- `type="email"` takes `to=` (one address, `Name <a@b.example>` or bare) and `subject=`. `type="chat"` takes `app=` (Slack, WhatsApp), `to=` (a name) and optionally `link=`, an https address to the conversation.
- `send="agent"` if you can send it yourself, else `send="user"`: the user copies it or opens it in their own app.
- Limits: subject {{limit.messageSubject}} characters, text {{limit.messageBody}} characters.

The user approves (as written or edited), rejects with a note, or skips. `get_responses` returns `kind: "message"` with `decision`: `approve`, `reject`, `skip`, or `sent` when the user sent it themselves. An approval or `sent` has `message` (`to`, `subject`, `body`), `edited`, and for an approval `current`. A rejection has its note in `text`.

After an `approve`:

1. Send only if `current` is true. False means the draft changed after the approval: wait for a new one.
2. Send `message` exactly, to exactly that recipient. It may differ from your draft.
3. Write the block again with that text and `sent="<ISO time>"`. The server refuses `sent=` for any text or recipient the user did not approve.
4. If you could not send, write the block with `failed="short reason"` and no `sent=`. The user then sends it.

A changed draft, subject or recipient needs approval again. On `reject` you may put a new draft in the same block. On `skip` or `sent`, do not send and do not redraft. A decided message stays on the page as one row; it is never turned into a `Decision`.

## Examples

### An email you can send

````mdx
<Message type="email" to="Mara Lindqvist <mara@northfield-tents.example>" subject="Marquee for 9 May: can you hold it?" send="agent">
```text
Hi Mara,

Could you hold the 6 x 12 m marquee until Friday?
```
</Message>
````
