// What a tap on the page has to know before it opens the comment box: whether words are selected,
// and when a link was last followed. A link inside selectable text is pressed by the native view,
// which does not stop the tap around it.
export const selection = { active: false, linkAt: 0 }
