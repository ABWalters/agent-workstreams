// Invented content only. Each page is one thread with one diagram.
export const PAGES = {
  sequence: { title: "Reserving a book", lede: "What happens between the click and the shelf", place: "Village library", 
    before: "The van runs once a day, so a reservation made after four waits for the next one.",
    head: "Who tells whom", after: "The text goes out when the book is on the shelf, not when it leaves the store.",
    src: `sequenceDiagram
  participant R as Reader
  participant L as Library
  participant S as Store
  R->>L: Reserves a book
  L->>S: Asks for it
  Note over R,S: 16:00 Van leaves
  S-->>L: Book arrives
  L->>L: Checks the label
  L-->>R: Text: ready to collect` },
  flowchart: { title: "When the frost alarm rings", lede: "Who gets woken, and when", place: "Greenhouse alerts",
    before: "Most cold nights need nobody. The heater deals with them alone.",
    head: "From cold to call", after: "Ten minutes is how long the heater needs on the coldest night so far.",
    src: `flowchart TD
  A([Below 2 °C]) --> B[Heater on]
  B --> C{Warmer in ten minutes?}
  C -->|Yes| D[Write it down]
  C -->|No| E[Ring Sam]
  E -.->|No answer| F[Ring Noor]` },
  state: { title: "The life of a loan", lede: "Every state a borrowed book can be in", place: "Village library",
    before: "A book can be renewed twice, unless somebody else is waiting for it.",
    head: "States of a loan", after: "“Lost” is not the end: a book that turns up goes back on the shelf.",
    src: `stateDiagram-v2
  [*] --> Shelf
  Shelf --> Loan: borrowed
  Loan --> Loan: renewed
  Loan --> Late: three weeks
  Loan --> Shelf: returned
  Late --> Lost: two months
  Lost --> [*]` },
}
export const HARD = {
  sequence: `sequenceDiagram
  participant R as Reader
  participant L as Library
  R->>+L: Renews online
  alt Nobody waiting
  L-->>R: Three more weeks
  else Somebody waiting
  L--xR: Please return it
  end
  deactivate L
  Note right of R: Twice at most`,
  flowchart: `flowchart TD
  A[Sensor] ==> B[(Readings)]
  subgraph box [In the greenhouse]
  A
  H[Heater]
  end
  B --> C{{Every minute}}
  C --> H`,
  state: `stateDiagram-v2
  [*] --> Out
  state Out {
  [*] --> Due
  Due --> Late: a day over
  }
  Out --> [*]: returned
  note right of Out: One reader`,
}
