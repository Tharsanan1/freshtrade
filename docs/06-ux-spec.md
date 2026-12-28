# UX Specification

## UX Principle

The product must feel like a practical work tool for traders and transporters. The UI should make opportunities easier to understand, not just store listings.

The most important UI element is the compatibility breakdown. A user should instantly see:

- product is relevant,
- price gap or price match,
- date overlap or date gap,
- full or partial quantity,
- direct location or transport needed,
- available transport services if needed.

## Information Architecture

Main areas:

- Auth screens
- Role switcher
- Seller dashboard
- Buyer dashboard
- Transporter dashboard
- Create/edit forms
- Match/search results
- Account/contact settings

## Authentication Entry Points

- Production Google entry points use Google's current, unmodified sign-in assets. Their accessible
  name is `Sign in with Google`, matching the visible asset label wherever text is shown.
- The signed-out mobile header stays on one row at 320-390 CSS pixels. It keeps the `FreshTrade`
  product name visible and uses Google's approved icon-only button; the direct OAuth action remains
  available in one tap and has a touch target of at least 44 by 44 CSS pixels.
- At widths above 640 CSS pixels, the header uses the full `Sign in with Google` asset. Workspace and
  contact sign-in panels always use the full asset because they have enough room and need explicit
  provider context.
- Sign-in images have stable declared dimensions, may not be stretched or recolored, and must not
  cause horizontal overflow. Keyboard focus remains visibly distinct outside the asset boundary.
- Developer sign-in is local/test-only. Its mobile header control may collapse to a login icon, but
  it retains the full `Developer sign in` accessible name, tooltip, and 44 by 44 CSS pixel target.
- At 640 CSS pixels and below, an action-specific sign-in handoff is one unframed decision surface,
  not a card inside another card. At the 320 by 568 CSS pixel reference viewport, its title wraps to
  no more than two lines, all provider actions remain at least 44 by 44 CSS pixels even while
  pressed, and the entire handoff stays between the sticky header and fixed primary navigation
  without document scrolling or overlap. The page footer is omitted from this transient state.
- Above 640 CSS pixels, the sign-in handoff retains its centered card, lock icon, and elevation so
  the wider layout still has deliberate visual hierarchy. Provider actions are never enclosed in a
  second card or framed group at any width.

## Role Switcher

After sign-in, show a role switcher:

- Seller
- Buyer
- Transporter

This is not a permanent account type. It is a workspace mode.

The selected mode controls:

- dashboard content,
- primary action button,
- terminology,
- empty states.

## Interface Vocabulary

The same listing type must use the same noun everywhere in the interface:

- a seller creates and manages a **seller offer** (short form: **offer**),
- a buyer creates and manages a **buyer request** (short form: **request**),
- a transporter creates and manages a **transport service** (short form: **service**).

Do not use `demand` as a synonym for request or `route` as a synonym for service. A route is only a
service detail describing pickup, drop-off, or via coverage. Marketplace browse labels may remain
`Sales`, `Wanted`, and `Transport` because they describe result categories rather than owned listing
objects.

Loading labels, summary metrics, list headings, empty states, and actions must preserve these nouns.
When the total owned-listing count is zero, use `No seller offers yet`, `No buyer requests yet`, or
`No transport services yet`; do not describe that state as having no active records.

### Mobile View Transitions

- Each workspace surface starts at the top when it becomes current. This includes role changes and
  transitions between authentication loading, sign-in, and the signed-in dashboard.
- While a workspace is current, Developer sign-in, Google session hydration, account changes, and
  logout must not inherit the previous workspace surface's document scroll position. Authentication
  changes made while Browse remains current preserve its point of regard.
- After a workspace surface change, focus moves without scrolling to its programmatically focusable
  destination heading. The heading and primary action must remain fully below the actual sticky
  header at 320 CSS pixels.
- Programmatic destination focus remains available to assistive technology after every view change.
  Touch and pointer navigation must not paint a keyboard-only outline on the destination heading;
  keyboard navigation must retain that visible outline.
- Browse is the deliberate exception: leaving the marketplace saves its successfully rendered view
  and scroll position, and returning restores both without issuing another search.
- Primary destination changes participate in browser session history. Browse uses the clean `/` URL;
  seller, buyer, and transporter workspaces use the allowlisted `?view=seller`, `?view=buyer`, and
  `?view=transporter` URLs. Back and Forward restore the matching surface, selected navigation item,
  focus behavior, and destination-specific scroll behavior without a document reload.
- Reloading an allowlisted workspace URL restores that workspace. Missing, unknown, or duplicate
  `view` values resolve to Browse and are removed from the canonical URL; URL input may never select
  an arbitrary component or role. Unrelated query values and the hash remain intact.
- Creation and exact-listing edit intents remain one-time transitions. They may choose the initial
  workspace, but are consumed after use and are never replayed by Back or Forward navigation.
- View changes must not flash an intermediate inherited position. Scroll and focus restoration happen
  before paint, and no fixed header height may be hard-coded into the behavior.
- Once authentication state is known, the mobile `Sell`, `Buy`, and `Transport` navigation items are
  the signed-out user's primary creation entry because the desktop hero actions are hidden on mobile.
  They must carry the corresponding create intent into action-specific sign-in copy and through
  authentication, then open the requested create form exactly once.
- Closing that automatically opened form reveals the matching workspace. Later workspace visits must
  not reopen it. For an already signed-in user, the same navigation items remain ordinary workspace
  switches and never open a create form automatically.
- Primary touch actions provide immediate pressed feedback using paint-only transforms or color
  changes that do not move surrounding content. The four bottom-navigation labels remain fully
  readable without truncation at 320 CSS pixels, and only the current destination carries
  `aria-current="page"`.

## Seller Dashboard

Primary tasks:

- create seller offer,
- manage seller offers,
- view buyer matches for each offer.

Dashboard layout:

- top role switcher,
- primary action: Create seller offer,
- summary counts,
- offer list,
- each offer has View matches, Edit, Pause/Resume, and Delete.

Offer card should show:

- product name,
- quantity available,
- min price,
- available date range,
- origin DS,
- number of delivery DS divisions,
- status.

## Buyer Dashboard

Primary tasks:

- create buyer request,
- manage buyer requests,
- view seller matches for each request.

Request card should show:

- product name,
- quantity required,
- max price,
- needed date range,
- number of collection DS divisions,
- status.

Each request has View matches, Edit, Pause/Resume, and Delete.

## Transporter Dashboard

Primary tasks:

- create transport service,
- manage services.

Service card should show:

- service title,
- schedule summary,
- pickup count,
- drop-off count,
- via count,
- directionality,
- status.

Each service has Edit, Pause/Resume, and Delete.

### Owner Dashboard Card Clarity

Seller, buyer, and transporter owner cards must be immediately understandable on a 320-390
CSS pixel viewport. The following is a hard contract for every owner listing card:

- DS division names come from a single `id -> name_en` map, lazily loaded once when an
  authenticated user first enters any workspace and retained across marketplace and persona
  switches. It is never loaded during anonymous marketplace browsing. A failed load is swallowed
  silently and cards fall back to a humanized DS id that never renders uppercase database tokens
  (no `GALLE`, no `ds_galle`).
- Seller card copy: `From <origin division>`; delivery is `Delivers to <first area>` plus
  `+N area`/`+N areas` for the remaining divisions, or `Pickup only` when there are no delivery
  divisions.
- Buyer card copy: `Collects in <first collection division>` plus the same `+N area`/`+N areas`
  summary for the remaining divisions.
- Transport card shows one named route, `<first pickup> to <first drop-off>`, with an accessible
  arrow used only as a visual aid and the word `to` kept as visible text. Extra pickup and drop-off
  divisions are summarized as `+N pickup`/`+N pickups` and `+N drop-off`/`+N drop-offs` with
  correct plurals. The via count appears only when nonzero, as `1 via point`/`N via points`.
  Schedule and directionality remain visible. The redundant `Locations`, `Pickups`, `Drops`, and
  `Midpoints` blocks are replaced by this one concise route/count treatment.
- Visible dates are humanized and never raw ISO. A range such as `2026-08-17` to `2026-08-26`
  displays as `17 Aug – 26 Aug` (typographic en dash); a same-day range displays once; a cross-year
  range includes the year on both ends. Formatting is UTC-safe so the displayed calendar day does
  not shift with the runtime timezone. Each visible date is wrapped in a semantic `time` element
  whose `dateTime` attribute preserves the machine-readable `YYYY-MM-DD` value.
- Decorative meta icons use existing `lucide-react` icons marked `aria-hidden`; visible text remains
  the source of meaning, never color or icons alone.
- The product name is clamped to at most two lines with `min-width: 0` flex constraints so the status
  badge and the whole card stay within 320 CSS pixels with no horizontal scrolling.

### Destructive Listing Actions

- Delete always opens a modal alert dialog naming the exact offer, request, or service.
- Cancel receives initial focus and Escape cancels while no request is running.
- The dialog traps keyboard focus, locks background interaction, and disables both actions while the
  delete request is pending.
- API errors remain in the open dialog and are announced without losing context.
- Success removes the listing and its summary contribution immediately, announces a persistent
  status message, and moves focus to the workspace heading if the invoking control no longer exists.
- Delete is a soft delete and is not reversible from the product UI.
- On mobile, the dialog is a compact bottom sheet with actions at least 44 CSS pixels high.

### Unsaved Form Work

- Seller, buyer, and transporter create/edit forms must compare the current values with the exact
  values present when the form opened.
- Close, Cancel, or Escape closes an unchanged form immediately. A changed form opens an
  `alertdialog` titled "Unsaved changes" instead of clearing the values.
- The warning actions are "Keep editing" and "Discard changes". "Keep editing" receives initial
  focus, Escape has the same safe result, and focus returns to the field or control that initiated
  the close attempt.
- "Discard changes" resets and closes the form, then returns focus to the original Create or Edit
  trigger when it still exists.
- Reverting every value to its opening state makes the form clean again and removes the warning.
- Dirty forms register the browser's native unload warning so a reload or tab close cannot silently
  erase work.
- While a create/update request is running, Close, Cancel, and Escape are disabled. The form stays
  open on request failure with all entered values intact.
- On mobile, the unsaved-work warning is a compact bottom sheet with two actions at least 44 CSS
  pixels high and no horizontal overflow at 320 CSS pixels.
- Every populated create/edit listing form reflows inside a 320 CSS pixel modal without horizontal
  scrolling or clipped controls. Long multilingual product names truncate within the product control,
  while quantity units and field actions remain fully visible.
- Do not expose a partial-draft promise until the API and D1 schema can persist incomplete records.
  The current `draft` status still requires a complete, valid listing and is not an interruption
  recovery mechanism.

### Workspace Failure Recovery

- A failed offer, request, or transport-service load must never render the corresponding empty
  state. Show an inline `alert` that names the failed resource and offers a retry action.
- Retrying keeps the alert in place with a busy label, prevents repeat taps, and moves focus to the
  workspace heading after a successful recovery. A repeated failure keeps the retry available.
- Previously loaded cards and metrics remain visible if a later refresh fails. Failure must not
  replace known data with an empty array.
- Pause, Resume, Edit, and View matches expose an in-flight verb on the initiating card and disable
  that card's actions until the request settles.
- A failed Pause or Resume leaves the visible status unchanged and announces a contextual error. A
  failed Edit leaves the user in the workspace. A failed match request must not be cached or
  described as zero matches; the same action remains available for retry.
- Successful Pause and Resume actions update the card and metrics immediately and announce the new
  state without replacing the list with a loading screen.
- On mobile, recovery alerts fit at 320 CSS pixels without horizontal overflow. Retry and dismiss
  controls are at least 44 CSS pixels high.

### Marketplace Search Resilience

- A filter shown to the user must affect the selected listing type. Transport filters expose location,
  active dates, and chronological order; they do not expose product, price, or quantity sorting.
  Combined searches also use chronological order. Sales and Wanted searches may additionally sort by
  price or quantity.
- Filter language follows the listing type: seller dates are `Available`, buyer dates are `Needed`,
  transport dates are `Active`, and buyer prices are a `Budget`. Sort-order choices describe their
  actual effect, such as `Newest first` or `Highest price first`.
- Switching listing type clears incompatible hidden values before searching, and those values must not
  be sent as query parameters. If Transport is selected and the user chooses a product from the
  persistent marketplace search, the listing type switches to All before the product search runs and
  the selected tab reflects that change. The mobile filter sheet keeps its actions reachable at 320
  CSS pixels.
- Every result card must expose enough named location information to judge relevance without opening
  another surface. Buyer requests name a collection DS division, and transport services name both a
  pickup and drop-off DS division; anonymous count-only labels are forbidden.
- When a listing has several areas, show one stable DS name plus the remaining count. Transport cards
  may add a `via` summary after the pickup-to-drop-off route. The summary may wrap naturally at 320
  CSS pixels but must not create horizontal scrolling or obscure the contact/manage action.
- Marketplace cards and match results use the shared UTC-safe date-range formatter. Same-day ranges
  display once, same-year ranges omit the repeated year, and cross-year ranges include the year on
  both endpoints with a typographic en dash, for example `21 Jul 2026 – 21 Jul 2027`. Marketplace
  fact values and expanded match details preserve each endpoint in a semantic `time` element. A
  range must never collapse different years into identical day/month text.
- The marketplace result heading, count, active filter summary, pagination, and listing cards must
  always describe the same successfully applied query. Draft or failed filters must never label
  previously loaded cards.
- When searches overlap, only the newest request may update results, pagination, loading, error, or
  focus state. A slower response from an older request is ignored.
- Once listings are visible, a later search keeps them mounted while loading and marks the results
  region `aria-busy`. A concise live status names the listings being loaded; the page must not flash
  to a blank spinner between filter or pagination actions.
- A failed initial load is not an empty result. Do not show "0 results" or "No listings found" when
  the request failed. Show an inline alert that names the failed listing query and offers Retry.
- A successful zero-result search must not become a marketplace dead end. Sales results offer one
  primary path to post a buyer request, Wanted results offer one primary path to create a seller
  offer, and Transport results offer one primary path to publish a transport service. Keep clearing
  filters available as the lower-emphasis recovery action. The unfiltered All state remains neutral
  because the user's persona cannot be inferred safely.
- A failed refresh keeps the last successful cards, count, pagination, and applied filter summary in
  place. Immediate controls return to that applied query while Retry preserves and reruns the failed
  query.
- User-visible infrastructure failures must never expose HTTP status codes, browser fetch exceptions,
  upstream response bodies, stack traces, or similarly technical diagnostics. Preserve specific,
  actionable application guidance for non-infrastructure failures such as validation and lifecycle
  conflicts. Translate connection failures, generic authorization or missing-item responses,
  rate-limit responses, and every 5xx response into concise recovery language at the shared web API
  boundary. Show one recovery instruction rather than appending duplicate retry advice.
- A results-surface failure focuses Retry. A successful search or retry focuses the programmatically
  focusable results heading. Mobile filter-dialog failures stay inside the dialog with the draft
  intact.
- Marketplace loading, recovery, and filter controls fit at 320 CSS pixels without horizontal
  overflow. Retry, clear, and individual active-filter removal actions remain at least 44 by 44 CSS
  pixels on touch layouts.
- Pagination is absent when the applied query has zero or one page. Multiple pages use a uniquely
  labelled results-pages navigation landmark with Previous, current-page status, and Next controls.
  Both controls remain at least 44 CSS pixels high at 320 CSS pixels. After a successful page change,
  the new results heading scrolls fully below the sticky header and receives programmatic focus; a
  failed page request preserves the current cards and position.

### Mobile Marketplace Control Reachability

- At 640 CSS pixels and below, the listing-type and filter controls remain available while the user
  browses deep into the results. Once the normal summary bar reaches the sticky application header,
  show a compact pinned control bar directly below that header with 16 CSS pixel viewport gutters.
  Desktop behavior does not change.
- The pinned bar keeps All, Sales, Wanted, Transport, and the filter action visible. Every control is
  at least 44 by 44 CSS pixels, the complete bar is no taller than 64 CSS pixels at a 320 CSS pixel
  viewport, and the page may not gain horizontal overflow.
- Applied-filter chips and Clear All remain visible in the normal summary bar. While pinned, collapse
  that detail into the existing numeric badge on the filter action so result cards retain useful
  viewport space. Opening the filter sheet exposes the full applied state and its removal controls.
- Pinning may not change document height or move result cards. Preserve the normal bar's measured
  layout footprint while the same listing-type and filter controls move into their fixed position;
  do not render a duplicate control set. A control that holds focus through pinning or restoration
  remains the same focused DOM control without scrolling.
- A successful listing-type change made from the pinned bar scrolls the refreshed results heading
  fully below both sticky bars and moves focus to it. A failed change preserves the prior cards and
  position and focuses the existing recovery action. Scrolling back above the pin threshold restores
  the normal summary bar without a visual jump.

### Marketplace Search Continuity

- Every successfully applied marketplace query has a canonical, reloadable relative URL. The URL
  stores listing type, product, selected varieties, DS areas, the visible price range, date range,
  sort, order, and page. Defaults are omitted so the unfiltered first page remains `/`.
- User-facing listing types are `type=sales`, `type=wanted`, and `type=transport`. Repeated
  `variety` and `area` parameters preserve multi-selection; scalar parameters must occur exactly
  once. IDs, dates, prices, sort values, orders, and page numbers are parsed through strict
  allowlists. Invalid or duplicate scalar values are removed during canonicalization instead of
  becoming hidden application state.
- Transport URLs cannot retain product, variety, price, or price/quantity sorting. Varieties cannot
  survive without a parent product. Unknown parameters used by navigation, authentication, contact
  return, attribution, or future features and the URL hash remain untouched.
- Prices in the UI and shareable URL are Sri Lankan rupees and may include up to two decimal places.
  The marketplace API consumes integer LKR cents, so the web boundary converts exactly before the
  request. A visible Rs. 500 filter must send `50000`, never `500`.
- Only a successful search replaces the current Browse history entry. Draft filters and failed
  searches do not change the URL, results heading, filter summary, or current cards. Refinements use
  `replaceState`, not `pushState`, so Back returns to the previous destination instead of replaying
  every tab or filter tap.
- A direct or reloaded product-category URL waits for the product catalog, expands the category to
  all leaf products, and then issues one marketplace request. It may not briefly commit an
  incomplete exact-product query.
- Workspace navigation preserves the current marketplace parameters alongside its allowlisted
  `view` parameter. Returning to Browse restores the in-memory result set without another request;
  reloading Browse reconstructs and runs the exact URL query.
- Contact sign-in return URLs retain the complete canonical marketplace search and hash while adding
  the one-time contact intent. Consuming that intent removes only `contact`; the user's listing type,
  filters, sorting, and page remain in place.

### Product Selection States

The shared product picker used by marketplace search, seller offers, and buyer requests must keep
navigation, hover, press, and selection visually distinct. Opening a category must never make the
first replacement product look selected merely because it rendered under the pointer. Hover styling
is neutral and limited to devices whose primary pointer can hover. Touch interaction uses transient
pressed feedback. A selected product exposes `aria-pressed="true"` and uses both a check icon and a
visible ring; color is not its only state cue. Every CSS custom property referenced by the web styles
must resolve to a declared design-system token.

## Create Seller Offer Flow

Recommended layout:

1. Product
2. Quantity and price
3. Date range
4. Location
5. Notes and contact
6. Review and publish

Fields:

- product selector with search,
- quantity input,
- unit display,
- min price input,
- date range picker,
- origin DS selector,
- delivery DS selector,
- notes textarea,
- save draft button,
- publish button.

Location selection should open the DS division map.

## Create Buyer Request Flow

Recommended layout:

1. Product
2. Quantity and price
3. Date range
4. Collection/receiving locations
5. Notes and contact
6. Review and publish

Fields:

- product selector with search,
- quantity input,
- unit display,
- max price input,
- date range picker,
- collection DS selector,
- notes textarea,
- save draft button,
- publish button.

## Create Transport Service Flow

Recommended layout:

1. Service basics
2. Schedule
3. Pickup/drop-off coverage
4. Notes and contact
5. Review and publish

Fields:

- title,
- directionality segmented control,
- schedule type segmented control,
- active date range,
- weekday selector for recurring schedule,
- pickup DS selector,
- drop-off DS selector,
- via DS selector,
- notes textarea,
- save draft button,
- publish button.

## Match Result Card

Every match card must show compatibility information. Avoid hiding mismatches behind a modal.

Card sections:

- primary identity: product, counterpart title, owner display name if allowed.
- commercial: price and quantity.
- timing: date status.
- location: direct or transport needed.
- transport suggestions preview.
- actions: view details, reveal contact.

At 320 CSS pixels, the counterpart title and commercial summary each use the full match-card
reading width and wrap to no more than two lines for the reference seeded match. A fact-derived
readiness summary follows both text rows instead of competing with them horizontally. The raw
compatibility score remains sorting metadata and is not shown as a readiness claim. All compatibility
signals remain visible inline; the responsive reflow must not move mismatches into a modal or
disclosure. At wider breakpoints, the title and readiness summary may share the horizontal header.

### Status Labels

Use explicit labels:

- Product match
- Price match
- Price gap Rs. X
- Buyer can pay Rs. X above ask
- Full quantity
- Partial quantity
- Dates overlap
- Date gap X days
- Direct location
- Transport needed
- Transport available
- No transporter found yet

Do not use color alone.

## Compatibility Visual Priority

Show the highest-impact mismatch first:

1. price gap,
2. date gap,
3. transport needed,
4. partial quantity.

The readiness summary uses the four actionable dimensions: price, quantity, dates, and handoff.
`Ready to connect` appears only when price matches, the full quantity is available, dates overlap,
and handoff is either direct or covered by an available transporter. Otherwise show
`1 issue to discuss` or `N issues to discuss`. A location gap and missing transport are one unresolved
handoff issue, not two. The detailed compatibility signals remain the explanation and the raw score
must never overrule them with a contradictory `Strong match` label.

## Transport Suggestions UI

When location is transport needed:

- show a "Transport options" section,
- list up to 3 suggested transport services,
- show pickup/drop-off coverage summary,
- show schedule summary,
- allow view contact for transporter.

If no transport is found:

- show "No matching transporter yet".
- do not hide the seller/buyer opportunity.

## Contact Reveal UI

Contact details should be behind a deliberate action:

- button: View contact
- if logged out: open a named modal that identifies the exact listing and owner before prompting
  sign-in
- if logged in: reveal allowed methods without navigating away from marketplace context
- Google sign-in must preserve an allowlisted listing type and listing ID through OAuth, consume that
  return intent once, and reveal the originally selected contact
- local developer sign-in must reveal the originally selected non-owned listing immediately; it must
  not reopen the sign-in prompt because of stale client auth state
- valid owner email, Sri Lankan phone, and WhatsApp methods must become direct `mailto:`, `tel:`, and
  `https://wa.me/` actions. Email accepts a practical ASCII local part, an alphanumeric/hyphen domain,
  and at least one dotted domain suffix; control characters and URI query/fragment/escape delimiters
  are rejected. Phone accepts only `0` plus 9 digits or `94` plus 9 digits, with an optional leading
  `+` and spaces, parentheses, or hyphens; normalize it to `94` plus 9 digits. Validate the normalized
  value immediately before building the URI. Any failed validation keeps the original value as plain
  text and never creates a link
- the dialog must trap focus, lock background interaction, close with Escape, and return focus to the
  invoking View contact button or a programmatically focusable results heading (`tabindex="-1"`) when
  the original button no longer exists
- loading and recoverable failure states stay inside the same dialog and retain listing context
- on mobile, use a scroll-safe bottom sheet with no horizontal overflow and controls at least 44 CSS
  pixels high
- Workspace match cards use the same validated direct actions for buyer, seller, and transporter
  reveals; a user must never have to copy a valid phone number or email address from plain text.
- A successful inline reveal focuses the first direct contact action. If no valid action exists, focus
  the revealed person's heading instead. A failed reveal keeps the opportunity visible, announces a
  contextual error, focuses the reveal trigger, and changes that trigger into an in-place retry.
- Inline match and transporter contact controls remain at least 44 CSS pixels high and expose both a
  text loading label and `aria-busy` while a request is pending.

Contact methods can include:

- phone,
- WhatsApp,
- email,
- note.

## Contact Settings UI

- The signed-in account menu contains one clear `Contact settings` action.
- Settings open in the standard labelled, focus-contained form modal and return focus to the account
  menu button when closed.
- Account email is read-only; email, phone, and WhatsApp each have an independent visibility toggle.
- Phone and WhatsApp toggles are disabled until their corresponding number is present. Clearing a
  number also turns its toggle off.
- Explain that enabled details are visible only to signed-in people who deliberately open an active
  listing's contact dialog.
- When no method is enabled, show a non-blocking warning that people cannot contact the account
  through marketplace listings. Saving zero visible methods remains valid.
- Server validation appears beside the affected input and moves focus to the first invalid field.
- Save success remains visible in the modal. Loading and retryable failure states use the same modal.
- At 320 CSS pixels, the modal has no horizontal overflow, its body scrolls independently, and its
  fixed Close/Save actions remain reachable with controls at least 44 CSS pixels high.
- A role workspace with at least one published item and zero marketplace-visible contact methods
  shows a compact contact-readiness notice between the page header and activity summary. Empty,
  paused-only, loading, and contact-settings failure states must not show the notice.
- Notice copy names the relevant audience and item type: buyers/offers for sellers, sellers/requests
  for buyers, and customers/transport services for transporters. Its action opens the existing
  `Contact settings` modal; it must never create a second settings flow or enable a method implicitly.
- The notice can be dismissed for the current signed-in session, and that dismissal applies across
  all three role workspaces. Removing the last visible contact method after previously having one
  re-enables the reminder.
- Saving a visible method removes the notice without a page reload. If that removes the button that
  opened the modal, closing returns focus to the account menu button; otherwise focus returns to the
  notice action. Dismissing the notice moves focus to the workspace heading.
- At 320 CSS pixels, the notice must not cause horizontal overflow, must remain in normal document
  flow above the fixed navigation, and both action and dismiss controls must be at least 44 CSS pixels
  high.

## Stale and Expired Listings

Stale and expired listings are not discoverable:

- A listing whose inclusive end date is before today (Asia/Colombo calendar)
  never appears in marketplace search, match results, or contact reveal, even
  before the hourly expiry sweep runs.
- An owner's own match endpoint returns `409 CONFLICT` when the source listing
  is stale, paused, or otherwise not currently published, so the owner is told
  to renew or resume instead of seeing empty matches.
- Expired listings remain visible to their owner in the workspace so the owner
  can renew them with a new date range. Frontend renewal UI is a follow-up;
  the backend renew endpoints are available now.

## Empty States

A successfully loaded zero-record workspace presents one clear create action inside its empty state.
Hide the duplicate page-header create action and the zero-count list header until the first offer,
request, or service exists. Loading and load-error states are not confirmed empty states: they retain
the page-header create action, and an error also provides Retry.

### No seller offers yet

Message should lead to action:

- "Create your first offer"

### No buyer requests yet

- "Create your first request"

### No transport services yet

- "Create your first service"

### No Product-Relevant Results

Only shown when no same-product opposite listings exist:

- "No published buyer requests for this product yet."
- "No published seller offers for this product yet."

Do not show this when results exist but have mismatches.

## Forms

Form behavior:

- save draft can allow incomplete data,
- publish requires all required fields,
- field-level validation messages,
- preserve user input after errors,
- disable submit during network request,
- show success toast/notice after save.

## Responsive Layout

Mobile:

- single-column forms,
- full-screen map picker,
- sticky bottom action for save/publish,
- compact match cards.

Desktop:

- two-column form sections where helpful,
- larger map modal,
- list/detail layouts for dashboard and matches.

## Accessibility

Required:

- visible focus states,
- labels for inputs,
- no color-only status,
- keyboard accessible role switcher,
- keyboard accessible map fallback,
- modal focus containment, background isolation, Escape close, and focus restoration,
- 44 by 44 CSS pixel minimum touch targets for mobile selector controls,
- semantic buttons,
- error text associated with fields.

## Design Tone

The app should feel:

- clear,
- trustworthy,
- practical,
- local to Sri Lanka,
- friendly but not decorative.

Avoid:

- marketing landing page as first screen after login,
- vague hero content,
- decorative cards that do not help tasks,
- hiding important mismatch details.

## Language Support

MVP:

- English UI acceptable.

Future:

- Sinhala and Tamil UI labels.
- Product and DS division names in Sinhala/Tamil.

Implementation should keep display strings centralized enough to localize later.

## Visual System & Progressive Enhancements

- **Ceylon Trade Ledger design tokens**: Warm earth neutrals (`#f6f4ef` canvas, `#ffffff` cards,
  `#e5e0d5` borders), deep Ceylon emerald primary (`#0f4c45`), warm harvest amber accent
  (`#c26d1f`), `Plus Jakarta Sans` display headings, `Inter` body text, and tabular numerals for
  prices, quantities, metrics, and pagination.
- **Desktop marketplace discovery**: Popular produce shortcut chips sit below the desktop search
  trigger (hidden on mobile `<= 640px` to preserve first-card density). Results render in a
  2-column grid at `>= 900px` and a compact single-column feed on mobile.
- **Desktop DS map studio**: At `>= 768px`, the DS selector uses a CSS Grid split-pane layout with
  the interactive map canvas on the left and search, mode, level, selection summary, and confirm
  controls on the right, while preserving DOM focus-trap order (`Close` first, `Confirm Selection`
  last). Map hover tooltips display the human-readable district name alongside Sinhala/Tamil labels.
- **Owner dashboard polish**: Dashboards show a progressive status filter bar (`All`, `Active`,
  `Paused`, `Expired`) only when listings span more than one status, and display live estimated
  total value previews inside seller/buyer create and edit forms.
- **Truthful match ledger**: Match cards resolve DS division IDs through the shared `dsNameMap`,
  name matched transporter pickup/drop-off coverage areas when available, and wash each signal item
  with a subtle semantic surface tint matching its status tone.
