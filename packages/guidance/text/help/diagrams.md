---

name: diagrams
title: Diagrams
shown: help topic "diagrams"
---

## Rules

A fenced `mermaid` block in any Markdown is a diagram. The server draws it when the block is written. An invalid diagram rejects the call and names the line that failed; fix it and send again.

- Use a diagram where it explains flow, ownership, sequence or state better than prose. Keep it to about 15 nodes, and do not repeat in prose what it shows.
- On a phone a wide diagram is drawn again to fit, turning left-to-right into top-down where needed. Prefer `flowchart TD` anyway, so both look alike.
- The source is capped at 20,000 characters.

## Examples

### A flow, top to bottom

````mdx
## Flow

```mermaid
flowchart TD
  A[Agent writes the page] --> B[User answers]
  B --> C[Agent acts on the answer]
```
````
