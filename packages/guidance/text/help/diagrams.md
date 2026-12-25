---

name: diagrams
title: Diagrams
description: "Mermaid diagrams in a fence: when a diagram beats prose, and its size limit. Load it before you add a flow, sequence or state diagram."
group: Write the page
tasks: "draw a flow or sequence"
covers: [mermaid]
---

## Rules

A fenced `mermaid` block is drawn when it is written. An invalid diagram rejects the call and names the line that failed; fix it and send again.

- Use a diagram for flow, ownership, sequence or state, where it explains better than prose. Keep it to about 15 nodes, and do not repeat in prose what it shows.
- Prefer `flowchart TD`: a wide diagram is redrawn top-down on a phone.
- The source is capped at 20,000 characters.

## Examples

### A flow, top to bottom

````mdx
```mermaid
flowchart TD
  A[Agent writes the page] --> B[User answers]
  B --> C[Agent acts on the answer]
```
````
