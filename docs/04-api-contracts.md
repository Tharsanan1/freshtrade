# API Contracts

The formal OpenAPI contract is in [api.openapi.yaml](contracts/api.openapi.yaml).

## API Style

- Base path: `/api`
- Format: JSON
- Auth: session cookie or bearer token
- Validation: request bodies validated with Zod or equivalent
- Error format: consistent JSON envelope
- Pagination: cursor or page-based; MVP contract uses page-based

## Response Envelope

Successful responses:

```json
{
  "data": {},
  "meta": {}
}
```

Error responses:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields need attention.",
    "fields": {
      "quantity_available": "Quantity must be greater than 0."
    }
  }
}
```

## Error Codes

Use these codes:

- `UNAUTHENTICATED`
- `FORBIDDEN`
- `NOT_FOUND`
- `VALIDATION_ERROR`
- `CONFLICT`
- `RATE_LIMITED`
- `INTERNAL_ERROR`

## Authentication Endpoints

Required endpoints:

- `GET /api/me`
- `GET /api/session`
- `GET /api/auth/config`
- `GET /api/auth/google/start`
- `GET /api/auth/google/callback`
- `POST /api/auth/logout`
- `POST /api/dev/login`

Production authentication uses Google OAuth with D1-backed session cookies. `POST /api/dev/login`
exists only for local development and automated tests.

Auth implementation requirement:

- No protected endpoint may trust `user_id` from request body.
- Current user must come from validated session context.
- Google OAuth must validate one-time state and only accept verified Google email profiles.
- Dev auth shortcuts must be disabled in production and hidden from production UI.

## Catalog Endpoints

### List Products

`GET /api/products?q=&status=active`

Returns canonical products.

Use product IDs in all listing create/update calls.

### List DS Divisions

`GET /api/geo/ds-divisions?q=&district_id=&province_id=`

Returns DS division metadata without heavy geometry.

### Get DS Division GeoJSON

`GET /api/geo/ds-divisions.geojson`

Returns simplified GeoJSON suitable for map display.

May be served as a static asset instead of Worker API if easier.

## Seller Offer Endpoints

### Create Seller Offer

`POST /api/seller/offers`

Required body:

```json
{
  "product_id": "prod_coconut",
  "title": "Fresh coconuts",
  "quantity_available": 100,
  "quantity_unit": "piece",
  "min_price_lkr_cents": 1000,
  "available_from": "2026-06-01",
  "available_to": "2026-06-10",
  "origin_ds_id": "ds_colombo_thimbirigasyaya",
  "delivery_ds_ids": ["ds_colombo-colombo"],
  "notes": "Can deliver nearby.",
  "status": "draft"
}
```

Publish can happen at create time only if validation passes.

### List My Seller Offers

`GET /api/seller/offers?status=published&page=1&page_size=20`

Returns only current user's offers.

### Get Seller Offer

`GET /api/seller/offers/{offer_id}`

Owner view includes private management fields.

### Update Seller Offer

`PATCH /api/seller/offers/{offer_id}`

Only owner can update.

### Publish Seller Offer

`POST /api/seller/offers/{offer_id}/publish`

Server validates all publish requirements.

### Pause Seller Offer

`POST /api/seller/offers/{offer_id}/pause`

### Resume Seller Offer

`POST /api/seller/offers/{offer_id}/unpause`

Resumes a paused offer. Rejects with `VALIDATION_ERROR` on `available_to` when
the offer's inclusive end date is before today (Asia/Colombo calendar); the
owner must renew instead.

### Renew Seller Offer

`POST /api/seller/offers/{offer_id}/renew`

Body:

```json
{
  "available_from": "2026-06-05",
  "available_to": "2026-06-15"
}
```

Rules:

- Owner only.
- Both fields required. New `available_from` must be `>=` today; `available_to`
  `>=` `available_from`.
- Allowed only when the persisted/effective offer is expired, including a stale
  `published` or `paused` row whose inclusive end date is before today.
- Atomically updates the dates, sets `status = "published"`, `published_at`,
  and `updated_at`, and returns the full offer including `delivery_ds_ids`.
- Deleted, cancelled, fulfilled, and current (non-expired) offers return `409
CONFLICT`.

### Delete Seller Offer

`DELETE /api/seller/offers/{offer_id}`

Owner-only soft delete. Returns `204`. Deleted offers are excluded from owner lists, marketplace,
matching, contact reveal, and all subsequent owner operations.

### Search Buyers For Seller Offer

`GET /api/seller/offers/{offer_id}/matches?page=1&page_size=20`

Returns product-relevant buyer requests with compatibility reports.

## Buyer Request Endpoints

### Create Buyer Request

`POST /api/buyer/requests`

Required body:

```json
{
  "product_id": "prod_coconut",
  "title": "Need coconuts",
  "quantity_required": 20,
  "quantity_unit": "piece",
  "max_price_lkr_cents": 1100,
  "needed_from": "2026-06-02",
  "needed_to": "2026-06-05",
  "collection_ds_ids": ["ds_colombo-colombo"],
  "notes": "Can collect from selected divisions.",
  "status": "draft"
}
```

### List My Buyer Requests

`GET /api/buyer/requests?status=published&page=1&page_size=20`

### Get Buyer Request

`GET /api/buyer/requests/{request_id}`

### Update Buyer Request

`PATCH /api/buyer/requests/{request_id}`

### Publish Buyer Request

`POST /api/buyer/requests/{request_id}/publish`

### Pause Buyer Request

`POST /api/buyer/requests/{request_id}/pause`

### Resume Buyer Request

`POST /api/buyer/requests/{request_id}/unpause`

Resumes a paused request. Rejects with `VALIDATION_ERROR` on `needed_to` when
the request's inclusive end date is before today; the owner must renew instead.

### Renew Buyer Request

`POST /api/buyer/requests/{request_id}/renew`

Body:

```json
{
  "needed_from": "2026-06-05",
  "needed_to": "2026-06-15"
}
```

Rules:

- Owner only.
- Both fields required. New `needed_from` must be `>=` today; `needed_to` `>=`
  `needed_from`.
- Allowed only when the persisted/effective request is expired, including a
  stale `published` or `paused` row whose inclusive end date is before today.
- Atomically updates the dates, sets `status = "published"`, `published_at`,
  and `updated_at`, and returns the full request including `collection_ds_ids`
  and `acceptable_varieties`.
- Deleted, cancelled, fulfilled, and current (non-expired) requests return
  `409 CONFLICT`.

### Delete Buyer Request

`DELETE /api/buyer/requests/{request_id}`

Owner-only soft delete. Returns `204`. Deleted requests are excluded from owner lists, marketplace,
matching, contact reveal, and all subsequent owner operations.

### Search Sellers For Buyer Request

`GET /api/buyer/requests/{request_id}/matches?page=1&page_size=20`

Returns product-relevant seller offers with compatibility reports.

## Transport Service Endpoints

### Create Transport Service

`POST /api/transporter/services`

Required body:

```json
{
  "title": "Monday coconut route",
  "schedule_type": "weekly_recurring",
  "active_from": "2026-06-01",
  "active_to": "2026-12-31",
  "weekday_mask": 1,
  "directionality": "one_way",
  "pickup_ds_ids": ["ds_a"],
  "dropoff_ds_ids": ["ds_c"],
  "via_ds_ids": ["ds_b"],
  "notes": "Small lorry available.",
  "status": "draft"
}
```

### List My Transport Services

`GET /api/transporter/services?status=published&page=1&page_size=20`

### Get Transport Service

`GET /api/transporter/services/{service_id}`

### Update Transport Service

`PATCH /api/transporter/services/{service_id}`

### Publish Transport Service

`POST /api/transporter/services/{service_id}/publish`

### Pause Transport Service

`POST /api/transporter/services/{service_id}/pause`

### Resume Transport Service

`POST /api/transporter/services/{service_id}/unpause`

Resumes a paused service. Rejects with `VALIDATION_ERROR` on `active_to` when
the service's inclusive end date is before today; the owner must renew instead.

### Renew Transport Service

`POST /api/transporter/services/{service_id}/renew`

Body:

```json
{
  "active_from": "2026-06-05",
  "active_to": "2026-12-31"
}
```

Rules:

- Owner only.
- Both fields required. New `active_from` must be `>=` today; `active_to` `>=`
  `active_from`.
- Allowed only when the persisted/effective service is expired, including a
  stale `published` or `paused` row whose inclusive end date is before today.
- Atomically updates the dates, sets `status = "published"`, `published_at`,
  and `updated_at`, and returns the full service including `pickup_ds_ids`,
  `dropoff_ds_ids`, and `via_ds_ids`.
- Deleted, cancelled, fulfilled, and current (non-expired) services return
  `409 CONFLICT`.

### Delete Transport Service

`DELETE /api/transporter/services/{service_id}`

Owner-only soft delete. Returns `204`. Deleted services are excluded from owner lists, marketplace,
contact reveal, transport suggestions, and all subsequent owner operations.

## Public Marketplace Search

`GET /api/marketplace/listings`

Returns published, non-expired seller offers, buyer requests, and transport services. Supported query
parameters are:

- `mode`: `sell`, `buy`, or `transport`; omit it to combine all three types.
- `product_id` or comma-separated `product_ids`: includes selectable descendants of a parent product;
  applies to seller and buyer listings only.
- comma-separated `ds_ids`: matches seller origins/delivery areas, buyer collection areas, or transport
  pickup/drop-off areas according to the listing type.
- `min_price` and `max_price`: integer LKR cents; applies to seller and buyer listings only.
- `available_from` and `available_to`: inclusive ISO date-overlap filters.
- `sort_by`: `published_at`, `price`, or `quantity`; `sort_order`: `asc` or `desc`. A transport-only
  search is ordered chronologically because transport listings have no comparable price or quantity.
  The marketplace UI exposes price and quantity sorting only when `mode` is `sell` or `buy`.
- `page` and `page_size`; page size is clamped to `1..100`.

Every item includes `id`, `mode`, `owner`, `title`, `date_from`, `date_to`, `location_summary`,
`published_at`, and `created_at`. Seller and buyer items also include product, quantity, unit, and
price fields. Transport items include schedule type and directionality.

`location_summary` is a decision-ready, human-readable contract, not a count-only label:

- Seller: the origin DS English name, followed by `(+N delivery area)` or `(+N delivery areas)` when
  delivery areas exist.
- Buyer: the alphabetically first collection DS English name, followed by `(+N more)` for remaining
  collection areas.
- Transport: compact pickup and drop-off summaries joined by `→`; append `via` and the compact via
  summary when via areas exist.
- Missing location data is rendered as `Location not specified`; published listing validation should
  make that fallback unreachable for buyer and transport records.

The response uses the standard list envelope and pagination metadata. It never exposes private
contact details; those remain behind the authenticated contact-reveal endpoint.

## Contact Reveal

### Contact Settings

`GET /api/me/contact-settings`

Returns the signed-in account email and the independently stored email, phone, and WhatsApp
marketplace visibility controls. New accounts return all methods private by default.

`PUT /api/me/contact-settings`

Body:

```json
{
  "email_visible": false,
  "phone": null,
  "whatsapp": {
    "value": "077 123 4567",
    "marketplace_visible": true
  }
}
```

Rules:

- User must be logged in.
- `email_visible` and every supplied `marketplace_visible` value must be boolean.
- Phone and WhatsApp accept a Sri Lankan `0` plus 9 digits or `94` plus 9 digits, with an optional
  leading `+` and spaces, parentheses, or hyphens.
- Saved values are canonical `+94` plus 9 digits.
- `null` removes the channel; an omitted channel is invalid so updates are explicit.
- The response returns the complete saved settings object, including read-only `account_email`.

### Reveal Listing Contact

`POST /api/contact-reveals`

Body:

```json
{
  "target_type": "sell_offer",
  "target_id": "sell_offer_123"
}
```

Rules:

- User must be logged in.
- Target must be visible. A stale `published` row (end date before today,
  Asia/Colombo calendar) is treated as unavailable, so public stale contact
  reveal returns `404` even before the expiry sweep runs.
- Response returns only owner-approved contact methods. `owner.email` is `null` when email sharing is
  disabled.
- A successful response may contain no contact methods when the owner has not opted in.
- System records an idempotent contact reveal event.

## Validation Rules By Endpoint

"Today" means the Asia/Colombo calendar date. End dates are inclusive; a
listing is stale when its end date is before today. No API path may publish a
stale range: create with `status: "published"`, publish, unpause, and
date-changing PATCH all reject an end date before today with `VALIDATION_ERROR`
on the domain end-date field (`available_to`, `needed_to`, or `active_to`). A
`draft` may hold a past range while the owner edits, but it cannot be published
until the range is current. All date inputs must be real calendar dates in
strict `YYYY-MM-DD` form. Publish accepts only `draft`, pause only `published`,
unpause only `paused`, and renew only effectively `expired`; invalid lifecycle
transitions return `409 CONFLICT`.

### Seller Offer Create/Publish

- `product_id` must exist and be active.
- `quantity_available > 0`.
- `quantity_unit` equals product default unit for MVP.
- `min_price_lkr_cents >= 0`.
- `available_from <= available_to`.
- `origin_ds_id` must exist.
- all `delivery_ds_ids` must exist.

### Buyer Request Create/Publish

- `product_id` must exist and be active.
- `quantity_required > 0`.
- `quantity_unit` equals product default unit for MVP.
- `max_price_lkr_cents >= 0`.
- `needed_from <= needed_to`.
- at least one `collection_ds_id`.
- all `collection_ds_ids` must exist.

### Transport Service Create/Publish

- `title` required.
- `schedule_type` is `date_range` or `weekly_recurring`.
- `active_from <= active_to`.
- if weekly recurring, `weekday_mask` between 1 and 127.
- if date range, `weekday_mask` may be null.
- `directionality` is `one_way` or `bidirectional`.
- at least one pickup DS.
- at least one drop-off DS.

## Pagination

MVP response:

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "page_size": 20,
    "total": 42,
    "has_next": true
  }
}
```

Future high-volume implementation can switch to cursor pagination. Keep response shape extensible.
