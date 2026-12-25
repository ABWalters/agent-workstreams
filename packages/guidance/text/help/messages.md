---

name: messages
title: Messages to approve
shown: help topic "messages"
---

## Rules

`Message` is an email or chat message you want to send. Use it for anything sent in the user's name. **Never send a message the user has not approved. The server never sends anything.**

- One per block. The message itself is one `text` fence: plain text, sent exactly as written.
- `type="email"` takes `to=` (one address, `Name <a@b.example>` or bare) and `subject=`. `type="chat"` takes `app=` (Slack, WhatsApp), `to=` (a name) and optionally `link=`, an https address that opens the conversation.
- `send="agent"` if you can send it yourself, else `send="user"`: the user copies it or opens it in their own app.
- Limits: subject {{limit.messageSubject}} characters, text {{limit.messageBody}} characters.

The user approves (as written or edited), rejects with a note, or skips. `get_responses` returns `kind: "message"` with `decision` (`approve`, `reject`, `skip`, or `sent` when the user sent it themselves). An approval or `sent` also has `message` (`to`, `subject`, `body`), `edited`, and for an approval `current`; a rejection has the note in `text`.

After an `approve`:

1. Send only if `current` is true. False means the draft changed after the approval: wait for a new one.
2. Send `message` exactly, to exactly that recipient. It may differ from your draft: the user can edit.
3. Write the block again with that text and `sent="<ISO time>"`. The server refuses `sent=` for any text or recipient the user did not approve.
4. If you could not send, write the block with `failed="short reason"` and no `sent=`. The user then sends it.

A changed draft, subject or recipient needs approval again. On `reject`, you may put a new draft in the same block. On `skip` or `sent`, do not send and do not redraft. A decided message stays on the page as one row; remove the block when it no longer matters. It is never turned into a `Decision`.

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

### A chat message the user sends

````mdx
<Message type="chat" app="Slack" to="Jonas Weir" send="user" link="https://example.slack.com/archives/D0123">
```text
Could you bring the two folding tables on Saturday?
```
</Message>
````
