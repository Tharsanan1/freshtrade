# Domain and Matching Specification

## Domain Model

### User

Represents a signed-in account holder.

Important properties:

- `id`
- `email`
- `display_name`
- `preferred_language`
- contact methods
- timestamps

One user can own seller offers, buyer requests, and transport services.

### Product

Represents a canonical marketplace product.

Important properties:

- `id`
- `slug`
- `name_en`
- `default_unit`
- `aliases`
- `status`

Product identity is the hard matching boundary. Matching must use `product_id`, not free text.

### DS Division

Represents a Sri Lankan Divisional Secretariat division.

Important properties:

- `id`
- `official_code`
- `name_en`
- `district`
- `province`
- `centroid`
- geometry reference

Listings store DS division IDs. Geometry is loaded separately for map display.

### Seller Offer

A seller offer is an intent to sell product.

Important properties:

- owner user,
- product,
- available quantity,
- minimum unit price,
- available date range,
- origin DS division,
- delivery DS divisions,
- status.

The seller origin is always a possible pickup location. Delivery DS divisions are extra locations the seller can transport to.

### Buyer Request

A buyer request is an intent to buy product.

Important properties:

- owner user,
- product,
- required quantity,
- maximum unit price,
- needed date range,
- collection/receiving DS divisions,
- status.

Buyer collection/receiving DS divisions are locations where the buyer can collect goods or arrange receiving.

### Transport Service

A transport service is a transporter's published coverage.

Important properties:

- owner user,
- pickup DS divisions,
- drop-off DS divisions,
- via DS divisions,
- schedule type,
- active date range,
- weekdays for recurring service,
- directionality,
- status.

Pickup and drop-off sets can overlap. A DS division can be both pickup and drop-off.

## Status Values

Use these listing statuses:

- `draft`: owner is editing; not visible in search.
- `published`: visible in search.
- `paused`: owner temporarily hides listing.
- `fulfilled`: owner indicates need was met.
- `expired`: date range is in the past or system marks expired.
- `cancelled`: owner cancelled; not visible.
- `deleted`: soft deleted; not visible.

Search and matching should only consider `published` records.

## Date Lifecycle and Expiry

"Today" means the Asia/Colombo calendar date. A small time helper computes it
from the Worker runtime using `Intl.DateTimeFormat` with `timeZone:
'Asia/Colombo'`; production and local environments always use the real date.
An optional `TEST_CURRENT_DATE` binding is honoured only when `APP_ENV ===
"test"` so integration tests can pin a deterministic today (the shared test-env
helper provides `2026-06-03`).

End dates are inclusive. A listing is **stale** when its end date is before
today (`end_date < today`). A listing whose end date equals today is still
current and visible.

### Automatic expiry sweep

A Cloudflare Cron Trigger runs an hourly scheduled handler that atomically and
idempotently marks `published` and `paused` seller offers, buyer requests, and
transport services whose inclusive end date is before today as `expired` and
bumps `updated_at`. The sweep is idempotent: rows already `expired` are not
touched again, so replaying it is safe.

### Defense in depth (before the sweep)

Stale rows are unavailable even before the sweep runs:

- Marketplace search excludes stale `published` rows by date.
- Matching candidate loaders exclude stale `published` rows by date; transport
  suggestion loaders do the same.
- Public contact reveal for a stale `published` row returns `404`.
- An owner-source match endpoint (`/seller/offers/{id}/matches` and
  `/buyer/requests/{id}/matches`) returns `409 CONFLICT` when the source listing
  is stale, paused, or otherwise not `published`. A stale/paused/non-published
  source cannot return matches.

Read-time guards receive the explicit current date from route env and must not
consult the wall clock implicitly.

### Publish-path validation

No API path may publish a stale range. Create with `status: "published"`,
publish, unpause, and date-changing PATCH all reject an end date before today
with `VALIDATION_ERROR` on the domain end-date field (`available_to`,
`needed_to`, or `active_to`). `draft` create and date PATCHes on a `draft`
listing keep the previous draft semantics: a draft may hold a past range while
the owner edits, but it cannot be published until the range is current.
Every submitted date must also be a real calendar date in strict `YYYY-MM-DD`
form; lexical comparisons happen only after this validation succeeds.

Lifecycle transitions are strict: publish accepts only `draft`, pause only
`published`, unpause only `paused`, and renew only effectively `expired`.
This prevents an expired listing from bypassing renewal through another status
endpoint after its dates are edited.

### Renewal

`POST /api/seller/offers/{id}/renew`, `POST /api/buyer/requests/{id}/renew`,
and `POST /api/transporter/services/{id}/renew` let an owner revive an expired
listing. The request body uses each domain's explicit from/to field names
(`available_from`/`available_to`, `needed_from`/`needed_to`,
`active_from`/`active_to`); both are required. The new start must be `>=`
today and the new end `>=` the new start.

Renew is allowed only when the persisted/effective listing is expired,
including a stale `published` or `paused` row that has not yet been swept. The
endpoint atomically updates the dates, sets `status = "published"`,
`published_at = now`, and `updated_at = now`, and returns the normal full
resource shape including the domain's DS-division arrays. Deleted, cancelled,
fulfilled, and current (non-expired) listings return `409 CONFLICT`.

## Date Semantics

Date range fields use `YYYY-MM-DD`.

Date ranges are inclusive:

```text
overlaps = start_a <= end_b AND start_b <= end_a
```

The app should interpret date-only values using Sri Lanka local calendar semantics. Store event timestamps separately in UTC.

## Money Semantics

Store money as integer cents:

- Rs. 10.00 is `1000`.
- Rs. 8.50 is `850`.

UI can display whole rupees when cents are zero.

Seller price:

- `min_price_lkr_cents`: seller's minimum acceptable unit price.

Buyer price:

- `max_price_lkr_cents`: buyer's maximum acceptable unit price.

Price compatibility:

```text
matched if buyer.max_price_lkr_cents >= seller.min_price_lkr_cents
gap if buyer.max_price_lkr_cents < seller.min_price_lkr_cents
```

## Quantity Semantics

MVP assumes one unit per product. Do not match coconut pieces against coconut kilograms.

Quantity status:

- `full`: seller available quantity >= buyer required quantity.
- `partial`: seller available quantity > 0 and seller available quantity < buyer required quantity.
- `none`: seller available quantity <= 0. Published listings should not normally be in this state.

## Location Semantics

Seller side location set:

```text
seller_available_ds_ids = [origin_ds_id] union delivery_ds_ids
```

Buyer side location set:

```text
buyer_accessible_ds_ids = collection_ds_ids
```

Direct location match:

```text
direct if intersection(seller_available_ds_ids, buyer_accessible_ds_ids) is not empty
transport_needed otherwise
```

When direct location does not match, search for transporter suggestions.

## Transporter Compatibility

A transporter can connect a seller and buyer when:

- service is `published`,
- service date availability is compatible with the trade date context,
- service pickup coverage intersects seller side DS IDs,
- service drop-off coverage intersects buyer side DS IDs.

For bidirectional services, the reverse direction can also match:

- pickup coverage intersects buyer side DS IDs,
- drop-off coverage intersects seller side DS IDs.

Via DS divisions:

- Via DS divisions are additional coverage signals.
- MVP must not require road path computation.
- Via DS divisions may be shown in UI and may boost confidence, but pickup/drop-off sets define the connection.

Transport date compatibility:

- For `date_range`, service range must overlap the seller/buyer overlap if one exists.
- If seller/buyer dates do not overlap, compare service range against the union window and report weaker confidence.
- For `weekly_recurring`, at least one active weekday must occur inside the relevant date window.

## Matching Inputs

Match request from buyer perspective:

```json
{
  "viewer_role": "buyer",
  "buy_request_id": "buy_req_123",
  "page": 1,
  "page_size": 20
}
```

Match request from seller perspective:

```json
{
  "viewer_role": "seller",
  "sell_offer_id": "sell_offer_123",
  "page": 1,
  "page_size": 20
}
```

## Matching Algorithm

### Buyer Looking For Sellers

1. Load buyer request.
2. Verify buyer request is owned by current user or public search is allowed.
3. Find seller offers where:
   - `seller_offer.status = "published"`,
   - `seller_offer.product_id = buyer_request.product_id`.
4. For every candidate seller offer, compute compatibility report.
5. If location direct match is false, query transporter suggestions.
6. Sort by compatibility score descending.
7. Return paginated results.

### Seller Looking For Buyers

1. Load seller offer.
2. Verify seller offer is owned by current user or public search is allowed.
3. Find buyer requests where:
   - `buy_request.status = "published"`,
   - `buy_request.product_id = seller_offer.product_id`.
4. For every candidate buyer request, compute compatibility report.
5. If location direct match is false, query transporter suggestions.
6. Sort by compatibility score descending.
7. Return paginated results.

## Compatibility Report

Every result must include a compatibility report.

Required sections:

- `product`
- `price`
- `quantity`
- `date`
- `location`
- `transport`
- `score`
- `summary_labels`

Example:

```json
{
  "product": {
    "status": "matched",
    "product_id": "prod_coconut",
    "name": "Coconut"
  },
  "price": {
    "status": "gap",
    "seller_min_price_lkr_cents": 1000,
    "buyer_max_price_lkr_cents": 800,
    "gap_lkr_cents": 200,
    "buyer_headroom_lkr_cents": 0
  },
  "quantity": {
    "status": "full",
    "seller_available_quantity": 100,
    "buyer_required_quantity": 20,
    "matched_quantity": 20,
    "unit": "piece"
  },
  "date": {
    "status": "overlap",
    "seller_available_from": "2026-06-01",
    "seller_available_to": "2026-06-10",
    "buyer_needed_from": "2026-06-02",
    "buyer_needed_to": "2026-06-05",
    "overlap_from": "2026-06-02",
    "overlap_to": "2026-06-05",
    "gap_days": 0
  },
  "location": {
    "status": "direct",
    "seller_side_ds_ids": ["ds_a", "ds_b"],
    "buyer_side_ds_ids": ["ds_b"],
    "direct_overlap_ds_ids": ["ds_b"]
  },
  "transport": {
    "status": "not_required",
    "suggestions": []
  },
  "score": {
    "value": 82,
    "label": "Strong"
  },
  "summary_labels": [
    "Product match",
    "Price gap Rs. 2",
    "Quantity available",
    "Dates overlap",
    "Direct location match"
  ]
}
```

## Compatibility Status Values

### Product

Product can only be:

- `matched`

Product mismatches are filtered out before report creation.

### Price

- `matched`: buyer maximum is greater than or equal to seller minimum.
- `gap`: buyer maximum is below seller minimum.
- `unknown`: price data missing. Published MVP listings should avoid this.

### Quantity

- `full`: seller can satisfy buyer requested quantity.
- `partial`: seller can satisfy only part of buyer requested quantity.
- `none`: seller cannot satisfy any quantity.

### Date

- `overlap`: seller and buyer date ranges overlap.
- `gap_before`: seller availability ends before buyer need begins.
- `gap_after`: seller availability starts after buyer need ends.
- `unknown`: date data missing.

### Location

- `direct`: seller side and buyer side DS sets intersect.
- `transport_needed`: no direct overlap.
- `unknown`: location data missing.

### Transport

- `not_required`: direct location match exists.
- `available`: direct location match does not exist, and at least one transporter can connect.
- `not_found`: direct location match does not exist, and no transporter was found.
- `not_checked`: transport lookup was skipped or failed.

## Score

Score is for sorting only. It must never hide product-relevant results.

Suggested score:

```text
base product match: 20
price matched: +25
price gap but within 10 percent: +15
price gap but over 10 percent: +5
date overlap: +20
date gap <= 7 days: +8
quantity full: +15
quantity partial: +8
location direct: +20
transport available: +10
```

Clamp score to `0..100`.

Labels:

- `80..100`: Strong
- `55..79`: Good
- `30..54`: Negotiation needed
- `0..29`: Weak but relevant

The numeric score and its band are ranking metadata, not a user-facing readiness claim. A high score
can still contain a material price, quantity, date, or handoff issue. Product UI must derive its
readiness summary from the compatibility dimensions and keep the concrete tradeoffs visible.

## Sorting

Sort by:

1. score descending,
2. price matched before price gap,
3. date overlap before date gap,
4. direct location before transport needed,
5. newest listing first.

Do not sort alphabetically by product because all results for a match search share the same product.

## Edge Cases

### Buyer Max Price Is Higher Than Seller Price

This is a match. Show buyer headroom:

```text
buyer_headroom = buyer_max_price - seller_min_price
```

### Seller Quantity Is Lower Than Buyer Need

Show partial match.

Do not hide unless quantity is zero or listing inactive.

### Dates Do Not Overlap

Show the result with `date.status` as `gap_before` or `gap_after`.

### Direct Location Fails

Show the result with `location.status = "transport_needed"`.

Then look for transporters.

### Transporter Exists But Dates Do Not Align

Show transporter only if the API is explicitly asked for loose suggestions. Default transporter suggestions should have date compatibility.

### Same User Owns Both Sides

Default behavior: exclude self-owned opposite-side listings from public match results unless `include_self=true` is passed for testing.

## Match Report Contract

The formal schema is in [matching-report.schema.json](contracts/matching-report.schema.json).
