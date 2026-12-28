# Map and Location Specification

## Goal

Users must select Sri Lankan DS divisions from a map and from a searchable list. Map selection is the primary experience, but list selection is required for accessibility and mobile fallback.

## Geographic Unit

The platform uses Divisional Secretariat divisions as the location unit.

All business records store DS division IDs:

- seller origin,
- seller delivery coverage,
- buyer collection/receiving coverage,
- transporter pickup coverage,
- transporter drop-off coverage,
- transporter via/covered divisions.

## Data Source

Use a stable Sri Lanka DS division boundary source. The currently identified source is the Sri Lanka NSDI ArcGIS layer for Divisional Secretariat divisions:

<https://gisapps.nsdi.gov.lk/server/rest/services/SLNSDI/Survey_10k/MapServer/3>

The source supports GeoJSON-style access through ArcGIS query parameters. Implementation agents must verify license and data usage terms before production launch.

## Data Import Requirements

Create an import process that produces:

- `ds_divisions` database seed rows,
- simplified frontend GeoJSON,
- optional high-detail GeoJSON archive for future use.

Each DS division feature must map to a stable internal ID.

Recommended internal ID format:

```text
ds_{official_code}
```

If official code is missing, use a deterministic slug:

```text
ds_{province_slug}_{district_slug}_{division_slug}
```

Never use array index as ID.

## GeoJSON Properties

Frontend GeoJSON features should include:

```json
{
  "id": "ds_12345",
  "type": "Feature",
  "properties": {
    "id": "ds_12345",
    "official_code": "12345",
    "name_en": "Example DS Division",
    "district_id": "district_colombo",
    "district_name_en": "Colombo",
    "province_id": "province_western",
    "province_name_en": "Western"
  },
  "geometry": {
    "type": "Polygon",
    "coordinates": []
  }
}
```

The database and GeoJSON must use the same `id`.

## Geometry Optimization

The full DS division boundary dataset can be heavy. The frontend map should use simplified geometry.

Requirements:

- Keep enough shape detail for Sri Lanka DS divisions to be recognizable.
- Keep file size acceptable for mobile networks.
- Prefer lazy loading when map modal/screen opens.
- Cache aggressively with versioned filenames.

Suggested assets:

- `public/geo/ds-divisions.v1.simplified.geojson`
- `data/geo/ds-divisions.v1.full.geojson` for source/archive if needed

## Map Interaction Modes

The map selector must support different modes depending on persona and field.

### Seller Offer Map

Fields:

- `origin_ds_id`: single select.
- `delivery_ds_ids`: multi select.

Interaction:

- First choose origin mode or delivery mode.
- Origin mode allows one selected DS division.
- Delivery mode allows many selected DS divisions.
- Origin should be visually distinct from delivery coverage.

Colors:

- origin: strong blue
- delivery: green
- hover: neutral highlight

### Buyer Request Map

Fields:

- `collection_ds_ids`: multi select.

Interaction:

- Click DS division to toggle selected/unselected.
- Selected divisions represent places where buyer can collect or receive goods.

Colors:

- collection/receiving: purple or teal
- hover: neutral highlight

### Transport Service Map

Fields:

- `pickup_ds_ids`: multi select.
- `dropoff_ds_ids`: multi select.
- `via_ds_ids`: multi select.

Interaction:

- Mode control: Pickup, Drop-off, Via.
- Click DS division to toggle membership in active mode.
- A DS division may belong to multiple sets.
- If a DS division is both pickup and drop-off, show a combined visual state.

Colors:

- pickup: blue
- drop-off: orange
- via: gray
- pickup + drop-off: split or striped pattern if feasible

## Non-Map Selection Fallback

Every map selector must include:

- search input,
- an explicit Map/List segmented control at every geographic level,
- selected DS division list,
- district/province filters if data is large,
- remove buttons for selected divisions.

Keyboard-only users must be able to complete all location tasks without the map.

Typing a non-empty search query must switch the selector to List view so matching controls are immediately visible and keyboard reachable. Clearing the query must not clear current selections. Map and List are two views of the same selection state.

## Selector Dialog Contract

The location selector is a modal dialog and this behavior is a hard contract:

- The dialog has an accessible name and description.
- Opening moves focus to the search field.
- `Tab` and `Shift+Tab` remain within the dialog.
- `Escape` closes the dialog.
- The page or parent modal behind the selector is inert and hidden from assistive technology.
- Closing or confirming restores focus to the exact control that opened the selector.
- Page scrolling is locked while the selector is open and restored to its previous state on close.
- Nested use inside offer, request, transport, and marketplace filter dialogs must preserve the parent dialog's prior modal state.

## Mobile Behavior

On mobile:

- Map opens as a full-screen route/location picker.
- Primary action remains visible at the bottom: `Confirm Selection`.
- Selected count is visible.
- Search is prominent.
- Map controls must not overlap OS/browser UI.
- Map/List, zoom, close, result, remove, and save controls have touch targets of at least 44 by 44 CSS pixels.
- The selector content scrolls independently; adding selected divisions must never push the primary action outside the viewport.
- The map uses Pointer Events so one finger or a pen can pan and two fingers can pinch-zoom. The
  gesture remains anchored under the user's fingers and is constrained to the Sri Lanka boundary.
- A tap selects a location. Movement beyond the drag threshold must never toggle the polygon under
  the gesture, including when the browser emits a follow-up click.
- Zoom/reset buttons and List view remain available as complete non-drag alternatives.

## Desktop Behavior

On desktop:

- Map can appear in a large modal or dedicated page section.
- Left panel may contain mode controls and selected list.
- Map occupies most available width.
- Save and cancel controls are always visible.

## Location Labels

When displaying selected DS divisions:

Format:

```text
{DS division name}, {District}
```

Example:

```text
Thimbirigasyaya, Colombo
```

Future localization should allow Sinhala and Tamil display names.

## Matching Location Rules

Seller side:

```text
origin_ds_id union delivery_ds_ids
```

Buyer side:

```text
collection_ds_ids
```

Direct match exists when the two sets intersect.

Transport suggestions use:

- seller side as pickup candidates,
- buyer side as drop-off candidates,
- reverse allowed only when transporter service is bidirectional.

## Map Component Contract

Reusable component:

```ts
type DsDivisionMapSelectorProps = {
  mode: 'seller_offer' | 'buyer_request' | 'transport_service';
  value: {
    origin_ds_id?: string | null;
    delivery_ds_ids?: string[];
    collection_ds_ids?: string[];
    pickup_ds_ids?: string[];
    dropoff_ds_ids?: string[];
    via_ds_ids?: string[];
  };
  onChange: (nextValue: DsDivisionMapSelectorProps['value']) => void;
  disabled?: boolean;
};
```

Component requirements:

- Must not mutate props.
- Must emit stable DS division IDs.
- Must display selected counts.
- Must support clear-all for each multi-select group.
- Must handle unknown/missing DS IDs gracefully.

## Empty States

If map data fails to load:

- show a useful error,
- keep list search available if metadata is loaded,
- allow retry.

If no DS division matches search:

- show "No DS divisions found" and keep current selections.
