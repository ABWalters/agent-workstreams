// What the agent writes. Everything Gherkin-shaped on this board is drawn from these two texts.
const SHORT=`Rule: A customer can cancel an order until packing starts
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
    And the page says “We have started packing your order”
    But she can send it back after delivery

  Scenario: Packing has already started
    Given packing has started
    When Mia opens her order
    Then there is no Cancel button
    And the page explains how to return it`
const LONG=SHORT+`

Rule: Cancelling pays back everything the customer paid
  Scenario: Paid by card
    Given Mia paid £24 by card, £4 of it for delivery
    When her order is cancelled
    Then £24 goes back to that card

  Scenario: Paid with a gift card and a card
    Given Mia paid £10 by gift card and £14 by card
    When her order is cancelled
    Then each card gets back what it paid
    But an *expired* gift card is replaced with a new one

Rule: Engraving closes cancelling sooner than packing
  An engraved mug cannot be sold again.

  Scenario: The mug is on the engraving bench
    Given Mia ordered an engraved mug
    And engraving has started
    When she confirms the cancellation
    Then the order is not cancelled
    And the page says “We have started engraving your mug”

  Scenario: One engraved mug and one plain mug
    Given engraving has started on one of the two
    When she confirms the cancellation
    Then *neither* mug is cancelled
    But she can send the plain one back

Rule: Staff can cancel for a customer until the parcel leaves
  Scenario: The customer phones during packing
    Given packing has started
    And the parcel is still in the building
    When staff cancel the order
    Then the order is cancelled
    And the packing screen tells the packer to stop

  Scenario: The parcel is on the van
    Given the parcel has left
    When staff open the order
    Then they can only start a return

Rule: The customer gets one message about it
  Scenario: The order is cancelled
    When an order is cancelled
    Then the customer gets one email with the amount and the date to expect it

  Scenario: The order is not cancelled
    When a cancellation comes too late
    Then the page says so at once
    But no email is sent`
const esc=s=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;")
const em=s=>esc(s).replace(/\*([^*]+)\*/g,"<strong>$1</strong>")
function parse(src){const rules=[];let r,s,g
 for(const raw of src.split("\n")){const l=raw.trim();if(!l)continue
  let m
  if(m=l.match(/^Rule:\s*(.+)/)){rules.push(r={title:m[1],note:"",scenarios:[]});s=null}
  else if(m=l.match(/^Scenario:\s*(.+)/)){r.scenarios.push(s={title:m[1],groups:[]})}
  else if(s&&(m=l.match(/^(Given|When|Then|And|But)\s+(.+)/))){if(!/And|But/.test(m[1]))s.groups.push(g={role:m[1].toLowerCase(),steps:[]});g.steps.push({kw:m[1],text:m[2]})}
  else if(r&&!s)r.note+=(r.note?" ":"")+l}
 return rules}
const outcome=s=>s.groups.find(g=>g.role==="then").steps[0].text
