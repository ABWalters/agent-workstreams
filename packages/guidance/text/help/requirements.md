---

name: requirements
title: "Requirements: how a product behaves"
shown: help topic "requirements"
---

## Rules

A fenced `gherkin` block in a Markdown block is set as requirements: each rule a headline, its scenarios under it, Given/When/Then in a quiet column. Use it when the user must understand or check behaviour: what happens, under which conditions, and where the edges are. Not for tasks, plans (`Steps`) or questions (`Ask`). There is no sign-off: the user taps any line and writes what is wrong.

- Only these lines: `Rule:`, `Scenario:`, `Given`, `When`, `Then`, `And`, `But`. Every scenario sits under a rule and needs a `Then`.
- Write each rule as a full sentence that states the behaviour. Lines between a Rule and its first Scenario are its note (not starting Given, When or Then).
- `*stars*` make bold the words that set a scenario apart; ``backticks`` make code. No Feature, Background, outlines, tables, tags or doc strings.
- From three rules, scenarios start folded to their name and their first `Then`, so make that line the outcome.
- Context, tables, diagrams and pictures go outside the fence, as ordinary Markdown in the same or a nearby block.
- To show Gherkin source as code, use another language, such as `text`.

## Examples

### One rule with contrasting scenarios

````mdx
```gherkin
Rule: A customer can cancel an order until packing starts
  What counts is when they confirm, not when they opened the order.

  Scenario: Cancelled in time
    Given Mia has paid for an order
    And packing has not started
    When she confirms the cancellation
    Then the order is cancelled
    And she gets the full price back

  Scenario: Packing starts while she is deciding
    Given Mia opened her order before packing started
    And packing has *started since*
    When she confirms the cancellation
    Then the order is *not cancelled*
    But she can send it back after delivery
```
````
