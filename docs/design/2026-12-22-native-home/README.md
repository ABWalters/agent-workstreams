# Native Home for iPhone and iPad

Three builds of Home that use the system's own bars around the cards. A workstream's page stays
the web page. [Board](board.html), sample data only.

**Shipped** as the native app in `apps/ios` (PRs #6 and #8).

![Home on iPhone](shots/A-home-iphone.webp)
![Workstream page on iPhone](shots/A-page-iphone.webp)
![Swipe on iPhone](shots/A-swipe-iphone.webp)
![Home on iPad, landscape](shots/A-home-ipad-landscape.webp)
![Page in split view](shots/A-page-splitview.webp)

## Options

- **A, pill and list (recommended).** One pill at the bottom switches between Needs you, With
  agent and Idle. On an iPad the same list stays beside the page.
- **B and C.** Other layouts for the same screens, shown on the board.

## Recommendations on the board

- **A.** The same structure at every size, so resizing a window never changes how Home works.
- Home opens on Today beside the list on a wide screen. Opening the first workstream would mark it
  as seen before the user chose it.
- "Start a workstream" becomes a round button beside the pill.
- Test one thing in Expo Go before building the native shell.
