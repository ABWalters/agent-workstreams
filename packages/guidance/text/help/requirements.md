---

name: requirements
title: "Requirements: how a product behaves"
description: "The gherkin block for how a product behaves: when to use it, its only allowed lines, and one example. Load it before you write a gherkin block."
group: Write the page
tasks: "specify behaviour"
covers: [gherkin]
---

## Rules

A fenced `gherkin` block is set as requirements: each rule is a headline with its scenarios under it. Use it when the user must check behaviour: what happens, under which conditions, and where the edges are. Not for tasks (`Steps`) or questions (`Ask`). There is no sign-off: the user taps a line and writes what is wrong.

- Only these lines: `Rule:`, `Scenario:`, `Given`, `When`, `Then`, `And`, `But`. Every scenario sits under a rule and needs a `Then`.
- Write each rule as a full sentence stating the behaviour. Lines between a Rule and its first Scenario are its note.
- `*stars*` make bold; ``backticks`` make code. No Feature, Background, outlines, tables, tags or doc strings.
- From three rules, scenarios start folded to their name and first `Then`: make that line the outcome.
- Context, tables, diagrams and pictures go outside the fence, in the same or a nearby block.

## Examples

### One rule with two scenarios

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
    Given packing has *started since*
    When she confirms the cancellation
    Then the order is *not cancelled*
```
````
