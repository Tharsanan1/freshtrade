# Product Requirements

## Vision

FreshTrade is Sri Lanka's direct agricultural exchange and clearinghouse — inspired by real price distortion in staple foods like Keeri Samba rice, where hoarding intermediaries create artificial scarcity between farmers, mills, shops, and households.

Rather than acting as a passive classifieds board, FreshTrade works like an order-book marketplace for fresh produce and transport:

- **Direct price transparency:** Area-by-area ask/bid price discovery exposes true farm-gate and buyer prices across all 332 DS divisions so market equilibrium replaces dealer opacity.
- **Any-size order matching:** Even 5 backyard coconuts can match a household bid, a pooled apartment order, or a 1,000-unit retail shop order alongside everyday drivers and dedicated lorries.
- **3-way deal coordination & verified handoff:** Matched sellers, buyers, and transporters confirm terms together, choose who pays transport (buyer, seller, or 50/50 split), and verify pickup/delivery with role-scoped handoff codes.
- **Phased clearinghouse roadmap:** Stage 1 delivers the expanded Sri Lankan crop catalog, live Area Price Board, and 3-way Trade Deal lifecycle. Later stages add standing recurring orders with auto-approve thresholds, apartment/neighborhood demand pooling, crowd-sourced trip capacity and trust ratings, and regulated Sri Lanka escrow rails (PayHere / LankaQR / bank escrow partner) for instant farmer payout at pickup.

## Personas

### Account Holder

An account holder is any signed-in user. A single account can use multiple personas.

Needs:

- Sign up and sign in.
- Manage basic profile and contact methods.
- Switch between seller, buyer, and transporter modes.
- See only their own listings in management views.
- Discover relevant listings from other users.

### Seller

A seller has goods available to sell.

Needs:

- Create a seller offer.
- Select product from catalog.
- Enter quantity available.
- Enter minimum acceptable unit price.
- Enter available date range.
- Select origin DS division where goods are located.
- Select DS divisions they can deliver to, if any.
- Publish, pause, edit, expire, or cancel an offer.
- See product-relevant buyer requests with compatibility details.
- See transport services when a buyer is relevant but location needs help.

### Buyer

A buyer wants to purchase goods.

Needs:

- Create a buyer request.
- Select product from catalog.
- Enter quantity needed.
- Enter maximum acceptable unit price.
- Enter needed date range.
- Select DS divisions where they can collect or receive goods.
- Publish, pause, edit, expire, or cancel a request.
- See product-relevant seller offers with compatibility details.
- See transport services when a seller is relevant but location needs help.

### Transporter

A transporter can move goods between DS divisions.

Needs:

- Create a transport service.
- Select pickup DS divisions.
- Select drop-off DS divisions.
- Optionally select via/covered DS divisions.
- Define date availability as one date range or recurring weekdays within an active range.
- Mark service as one-way or bidirectional.
- Publish, pause, edit, expire, or cancel a service.
- Be discoverable as a suggested service for seller/buyer pairs.

## Core User Journeys

### Journey 1: Seller Creates Offer

1. User signs in.
2. User chooses Seller mode.
3. User clicks Create Seller Offer.
4. User selects product `coconut`.
5. User enters quantity `100`.
6. User enters minimum unit price `10 LKR`.
7. User selects date range.
8. User selects origin DS division.
9. User optionally selects delivery DS divisions on the map.
10. User publishes the offer.
11. System shows matching buyer requests for `coconut` with compatibility breakdowns.

Acceptance criteria:

- Product is selected from catalog, not raw text only.
- Quantity must be greater than zero.
- Price must be zero or greater, but published offers should normally require price greater than zero.
- Start date must be on or before end date.
- Origin DS division is required.
- Delivery DS divisions are optional.
- Published offer appears in buyer search results for the same product.

### Journey 2: Buyer Creates Request

1. User signs in.
2. User chooses Buyer mode.
3. User clicks Create Buyer Request.
4. User selects product `coconut`.
5. User enters quantity `20`.
6. User enters maximum unit price `8 LKR`.
7. User selects date range.
8. User selects collection/receiving DS divisions.
9. User publishes the request.
10. System shows seller offers for `coconut`, including offers with price gaps.

Acceptance criteria:

- Buyer request for coconut at Rs. 8 sees seller coconut offers at Rs. 10 with `price.status = "gap"`.
- Buyer request for coconut at Rs. 11 sees seller coconut offers at Rs. 10 with `price.status = "matched"`.
- Product mismatch results are not shown.

### Journey 3: Transporter Creates Service

1. User signs in.
2. User chooses Transporter mode.
3. User clicks Create Transport Service.
4. User enters service title.
5. User selects pickup DS divisions.
6. User selects drop-off DS divisions.
7. User optionally selects via DS divisions.
8. User chooses one-way or bidirectional.
9. User chooses date range or recurring weekdays.
10. User publishes the service.
11. System can suggest the service for compatible seller/buyer location gaps.

Acceptance criteria:

- At least one pickup DS division is required.
- At least one drop-off DS division is required.
- Recurring services require active start/end dates and at least one weekday.
- Date range services require start/end dates.

### Journey 4: Buyer Searches Sellers

1. Buyer opens a buyer request.
2. Buyer sees product-relevant seller offers.
3. Each seller offer card shows:
   - product,
   - seller quantity,
   - seller minimum price,
   - date status,
   - quantity status,
   - location status,
   - transport suggestions if needed.

Acceptance criteria:

- Results include price mismatches.
- Results include date mismatches.
- Results include transport-needed location mismatches.
- Results are sorted by compatibility score, not filtered by compatibility score.

### Journey 5: Seller Searches Buyers

1. Seller opens a seller offer.
2. Seller sees product-relevant buyer requests.
3. Each buyer request card shows buyer maximum price, requested quantity, date need, location need, and transport suggestions.

Acceptance criteria:

- Same compatibility report contract is used as buyer search.
- Seller can understand why a buyer is close but not fully aligned.

## Functional Requirements

### Account and Roles

- Users can have one account.
- Users can act as any persona without creating separate accounts.
- Persona mode changes the dashboard and primary actions.
- Role selection is UI state, not a permanent account type.

### Product Catalog

- Products must be canonical records.
- Matching uses `product_id`.
- Product search UI may support aliases and Sinhala/Tamil/English display names later.
- MVP can seed a small product list.

### Seller Offers

Required fields:

- product,
- quantity available,
- unit,
- minimum unit price,
- available from date,
- available to date,
- origin DS division,
- status.

Optional fields:

- title,
- notes,
- delivery DS divisions,
- contact override.

### Buyer Requests

Required fields:

- product,
- quantity required,
- unit,
- maximum unit price,
- needed from date,
- needed to date,
- collection/receiving DS divisions,
- status.

Optional fields:

- title,
- notes,
- contact override.

### Transport Services

Required fields:

- title,
- pickup DS divisions,
- drop-off DS divisions,
- schedule type,
- active from date,
- active to date,
- directionality,
- status.

Optional fields:

- via DS divisions,
- weekdays for recurring service,
- notes,
- contact override.

### Contact Discovery

MVP requirement:

- Logged-in users can view contact methods for a relevant listing/service.
- Logged-out users cannot view private phone/email details.
- Contact action can be simple: phone, WhatsApp, email, or external note.
- Account holders can independently enable account email, phone, and WhatsApp for marketplace contact.
- New accounts expose no contact method until the account holder opts in.
- Clearing a phone or WhatsApp number removes that contact channel.

Non-goal:

- In-app chat.
- Transaction records.
- Payment records.

## Non-Functional Requirements

### Performance

- Initial page load should be fast on mobile networks.
- Map geometry should be lazy-loaded only when map UI opens.
- DS division geometry should be simplified enough for browser rendering.
- Match search should return paginated results.

### Accessibility

- All forms must be keyboard usable.
- Map selection must have a non-map fallback list/search.
- Color-coded match statuses must also have text labels.
- Inputs must have labels and field-level errors.

### Localization

MVP can be English-only, but all domain text should be structured so Sinhala and Tamil can be added later.

Data model must allow:

- product names in multiple languages,
- DS division names in multiple languages,
- UI labels through frontend i18n.

### Privacy

- Hide private contact details from logged-out users.
- Do not show full profile contact data unless the owner opted into showing it for marketplace contact.
- Email, phone, and WhatsApp visibility are independent, private-by-default controls.
- Phone and WhatsApp values must be stored as canonical Sri Lankan `+94` numbers before reveal.
- Audit fields should exist for listings.

## Product Examples

### Coconut Price Gap Example

Seller offer:

- Product: coconut
- Quantity: 100 pieces
- Minimum price: Rs. 10
- Date range: June 1 to June 10
- Origin: DS A
- Delivery coverage: DS B

Buyer request:

- Product: coconut
- Quantity: 20 pieces
- Maximum price: Rs. 8
- Date range: June 2 to June 5
- Collection coverage: DS B

Result:

- Product: matched
- Price: gap of Rs. 2
- Quantity: full
- Date: overlapping
- Location: direct
- Visibility: show result

### Coconut Price Match With Transport Needed

Seller offer:

- Product: coconut
- Minimum price: Rs. 10
- Origin: DS A
- Delivery coverage: DS A only

Buyer request:

- Product: coconut
- Maximum price: Rs. 11
- Collection coverage: DS C

Result:

- Product: matched
- Price: matched with Rs. 1 buyer headroom
- Location: transport needed
- Transporters: suggest services with pickup in DS A and drop-off in DS C
- Visibility: show result
