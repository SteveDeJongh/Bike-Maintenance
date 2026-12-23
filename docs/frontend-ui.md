# Frontend UI patterns: tables, theming, layout, PWA

> Reference material split out of CLAUDE.md. A quoted cross-reference such as "see \"Strava integration\"" names a `##` section heading; CLAUDE.md's "Further docs" list says which docs/ file holds each heading.

## Sortable, configurable tables

Built from reusable pieces, not a one-off for any single page — no configurable
`<Table>` is left. Settings → Strava's Rides tab (`strava_rides`) was the last; it's
a `DataList` now (`docs/strava.md`, "Settings → Strava"). The Bikes
list, the Components list, the bike page's installed components and the Maintenance
page were tables too; they're now `DataList`s ("Bikes page", "Components page", "Bike
page" and "Maintenance page" below), still saving through `useTableViewPreferences`
(`bikes`, `components`, `bike_installed_components`, `maintenance_events`). The
Assignments page (`assignments`) is gone: `/assignments` redirects to Activity's setup
changes, and installs start from a component's Install on bike ("Component page") or
a bike's slots. A new list should be a `DataList`, not a configurable table. The bike page's old History and Ride history tables are
gone; their `bike_history`/`bike_rides` preference rows are unused.
- **The Activity page isn't a table**, but it reuses the hook and the picker. It's a
  grouped `DataList` (see "Shared building blocks" below and
  `docs/rides-and-activity.md`), whose `activity_log` preference
  stores its Fields, header sort, `kinds` and `group_by` through
  `useTableViewPreferences`.
- **`ColumnPicker`** splits into the popover and **`ColumnPickerPanel`**, the checklist
  itself, which also works inline. It takes two optional props:
  - `maxVisible`, a cap that disables further checkboxes with a hint;
  - `renderTarget`, a custom trigger such as Activity's "Fields" button;
  - `lockedColumns`, always-shown fields listed first as checked, disabled rows with a
    lock, never dragged and outside the cap.

  Tables pass none of them.
A future page can adopt the same UX without rework:
- `frontend/src/hooks/useTableViewPreferences.ts` — headless hook owning a table's
  column order/visibility and sort state, backed by `TableViewPreference` via
  `useTableViewPreference`/`useUpdateTableViewPreference` (`api/queries.ts`/
  `api/mutations.ts`). Takes a `tableKey` plus the page's own column/sort constants
  (e.g. `BIKE_LIST_COLUMNS`) — it doesn't know about Bikes specifically. Returns
  `orderedColumns`, `toggleColumn`, `reorderColumn`, `onHeaderDragEnd` (a ready-made
  dnd-kit `DragEndEvent` handler — wire it straight into a `<DndContext>`, no need to
  hand-translate drag ids into a `reorderColumn` call), `sortColumn`/`sortDirection`/
  `setSort`, and `saveError`/`clearSaveError`. Its `useState` initializers seed from
  the preferences query's data **once**, on mount. The saved sort is read as a pair
  (`savedSort`, `utils/savedSort.ts`): the saved direction is kept only with a saved
  column that's still a valid sort; an invalid or missing column (e.g. an old table's
  column left on the same `table_key`) falls back to `defaultSort` for both, so a list
  never opens on its default column in a stale direction. The calling page must not render
  the component that calls this hook until that query has resolved (`RidesTab` and
  every DataList page gate on their preference query). If a page ever needs to swap
  `tableKey` on an already-mounted component (e.g. tabs that don't unmount), it must
  force a remount via `key={tableKey}` rather than relying on the hook to notice the
  change. An optional `extraData` getter lets a page keep one more piece of state in
  the same `TableViewPreference` row alongside columns/sort, spread into every save
  the hook makes so toggling a column never silently drops it (a `PATCH` replaces the
  whole `data` value, no deep merge) — Activity, Bikes, Components and Maintenance
  keep their kinds, filters and grouping this way; the tables omit it.
- `frontend/src/components/datatable/ColumnPicker.tsx` — the "+" icon/popover column
  picker (rendered as the last `<Table.Th>` in the header row, not floated above the
  table), with a draggable "Visible" section and a static "Available" section.
  `frontend/src/components/datatable/DraggableHeaderCell.tsx` — the configurable
  columns' header cell: also draggable, directly in the live table, via the same
  `@dnd-kit/core`/`@dnd-kit/sortable`/`@dnd-kit/utilities` machinery. Both the popover
  and the live headers can reorder columns; they write through the same hook state, so
  either one stays in sync with the other. Dragging and click-to-sort never conflict
  on the same header cell because each `DraggableHeaderCell` has a **separate drag
  handle glyph** next to its clickable sort label — drag listeners only attach to the
  handle (see `useColumnDragHandle`), not the whole cell, which is the standard dnd-kit
  pattern for combining drag with another click behavior on the same element.
  `columns` in `TableViewPreference#data` is one ordered array: presence means
  visible, position means display order (no separate unordered "visible" list).
  `DraggableHeaderCell`'s `sortable` prop (default `true`) renders the label as
  plain, non-clickable text when `false`, for a table whose configurable columns are
  drag-to-reorder only, never click-to-sort (no current table uses it).
- `frontend/src/components/datatable/useColumnDragHandle.ts` /
  `useColumnDragSensors.ts` — small shared pieces behind both drag surfaces (the
  popover rows and the live headers): a `useSortable` wrapper returning ref/style/
  handle props, and the `PointerSensor` activation-distance setup (so a plain click
  doesn't register as a drag attempt).
- **Pinned columns:** a page still writes its own `<Table>` body; pinned,
  special-cased columns stay hand-coded around the hook-driven ones. A pinned column is
  one with a real navigation target ("pinned" means "clickable").
- **No card view any more.** The card view (`DataCardList` + `MobileSortControl`) went
  with the Assignments page, its last user. `strava_rides` never had one: its bulk
  select, "select all matching" and conditional row actions need their own design, so
  it scrolls sideways on a phone (`Table.ScrollContainer`). Revisit that with a
  deliberate design (or a move to `DataList`), not by reviving the old cards.
- **Columns cost data:** don't add per-row computed or aggregated columns to a list
  without checking that the data behind them is batched for that scale (see
  `Component#total_distance`'s note above).

**Non-configurable tables** (a plain `<Table>` with no `TableViewPreference` behind
it — the Settings pages) need the same phone-width
consideration without any of this mechanism: wrap in Mantine's own
`Table.ScrollContainer` with a sensible `minWidth` so the table scrolls
horizontally instead of overflowing the page. Skip the wrapper only for a table
genuinely short enough to fit at 390px wide (2–3 short text columns, no inputs).

## Shared building blocks

Three pieces pages build on, so summary rows, lists and section headings look and behave
the same.

- **`TileRow`** (`components/TileRow.tsx`): the row for summary tiles (Home, Activity,
  the Bikes pages).
  - `<TileRow label="Summary" minTileWidth={140}>{tiles}</TileRow>`. The tiles stay the
    page's own; the layout is `.tile-row` in `index.css`.
  - It never wraps. Tiles share the width (`flex: 1 1 0`) down to `minTileWidth`, so on
    a laptop nothing scrolls. Only then does it scroll sideways: snapping tile to tile,
    no scrollbar, and a body-coloured fade on each edge with more to see.
  - The fades come from `useHorizontalOverflow`, whose edge maths is `overflowEdges`
    (`utils/horizontalOverflow.ts`).
  - The row is a `role="group"` named by `label`. Tiles aren't focus stops.
  - Minimums today: Home 220px, Activity 140px, Components and Maintenance 150px.
- **`DataList`** (`components/datalist/`): the list style for anything that isn't a
  configurable `<Table>`. Activity, the Bikes table, the Components list, the bike
  page's installed components and Rides, the Bike setup checklist and the Maintenance
  page use it.
  - **`DataList`** `({ template, minWidth, stacked })`: one CSS grid in a Paper, which
    scrolls sideways inside itself below `minWidth`. `stacked` drops the grid for a
    phone layout.
  - **Columns:** `dataListTemplate({ leading, main, fields })` builds the template
    (fixed leading tracks, one flexible main track, one per field), and
    `dataListMinWidth` its minimum width.
  - **Field widths:** `fieldMinWidth(label, valueMin = 84)` is a field column's
    minimum: wide enough for its values and for its header label (estimated at 6.5px a
    character plus the sort arrow). Every DataList uses it both for the field's
    `minmax(<min>px, auto)` track and in `dataListMinWidth`, so a narrow page scrolls
    the list sideways instead of squeezing the headers together.
  - **`DataListHeader`** `({ columns, sortColumn?, order?, onSort? })`: the darker band of
    small dimmed labels. Each column is `{ key, label?, sortable?, align?,
    description?, hint? }`, one per track. Sortable ones show an arrow when active and call
    `onSort`; the caller decides the first direction and the flip. A list that doesn't
    sort (Bike setup) leaves out the sort props and marks every column `sortable:
    false`. `hint` is a dimmer second part after " · " ("Label · blank uses brand +
    model").
    - **Labels never overlap:** each stays on one line and truncates with an ellipsis
      (the text, never the arrow). The full label shows in a tooltip when it's cut off.
      A column with a `description` always gets a tooltip ("Total time · Over the
      component's whole life").
  - **`DataListRow`** `({ ariaLabel, onOpen, tone, stacked, onHoverChange })`: the whole row is a
    button (Enter/Space, the caller's accessible name), styled by `.data-list-row`.
    Without `onOpen` it's a plain row on the same grid and styling, with no button role,
    hover or click: the Bike setup checklist's rows, which are full of inputs, are these.
    `tone` is `warning` (the no-bike orange), `muted` (a retired or already-tracked row),
    `highlight` (a deep-linked row, or the row of a hovered chart marker: the warning
    tint plus a short bar at the left edge), `error` (a row the server rejected) or
    `session` (a service session's header and its services on the Maintenance page:
    half the band background, via `color-mix`). `onHoverChange(hovered)` reports
    pointer enter/leave and keyboard focus/blur.
  - **`DataListBand`** `({ title, aside })`: a full-width row between data rows, such as
    Activity's week bands and the Maintenance page's month and component bands.
  - **Alignment:** the header and every row are subgrids of the one parent grid, so a
    field column is as wide as its widest value across all rows and cells always line
    up. Each child of a row is one cell, and a cell may span tracks (`gridColumn`).
  - **`FieldsPicker`**: the "Fields" pill over `ColumnPicker`, with a cap and optional
    locked fields (`fieldPickerState`, `canToggleField`, `canAddField` in
    `dataListModel.ts`). A `ColumnOption`'s optional `description` shows under its
    checkbox. Saving stays with the caller's `useTableViewPreferences`.
- **`PageSection`** (`components/PageSection.tsx`): a section heading on the page
  background, used by the bike page's sections.
  - `<PageSection id title summary foldedSummary actions storageKey>{body}</PageSection>`.
  - **Left:** a chevron button (rotated −90° when folded; `aria-expanded`,
    `aria-controls` the body, "Collapse/Expand <title>"), then the title (`Title
    order={3}`; a click on it folds too, as a mouse shortcut) over a dimmed summary.
  - **Right:** the section's actions, wrapping under the title on a phone.
  - **Body:** the content, usually its own Paper panel, in Mantine `Collapse` with
    `keepMounted={false}`. A folded body isn't rendered, so its queries don't run until
    it's opened. Reduced motion gets a 1ms transition, not 0: a 0ms one fires no
    `transitionend` and `Collapse` would never finish.
  - **Folded,** the summary switches to `foldedSummary`, which says what's hidden.
  - **Remembered per device** in localStorage (`utils/collapseState`, `useCollapsed`),
    keyed per section and shared across bikes: `bikePage.collapsed.installed`,
    `.serviceHistory` and `.rides` (`BIKE_SECTION_STORAGE_KEYS`). Not per account: Rides
    may be folded on a phone and not on a desktop. Every read and write is guarded, and
    anything unreadable means open. Without a `storageKey` a section starts open.
- **Charts** (`components/charts/`): `@mantine/charts` over Recharts, always
  lazy-loaded so Recharts stays out of the main bundle.
  - **`lazyChart(() => import('./MyChart'))`** wraps a chart module's default export
    in `React.lazy` + `Suspense`, with `ChartPlaceholder` holding the chart's `height`
    meanwhile. The chart module imports `@mantine/charts/styles.css` itself, so the
    stylesheet ships in the chart's chunk too.
  - **`timeTicks(from, to, plotWidth)`** (`timeAxis.ts`): calendar-aligned ticks
    (midnights, month or year starts) at about one per 72px, with a matching label
    format, for any numeric time x-axis.
  - Use Mantine's chart (`LineChart`, `BarChart`, ...) and pass what it has no series
    for as Recharts children (`ReferenceArea`, `ReferenceDot` with a custom `shape`).
    Colours are theme variables only (`var(--mantine-color-<name>-filled)`,
    `--mantine-primary-color-filled`), so dark mode needs nothing extra. Users: the
    component page's service chart (`docs/service-requirements.md`, "Service chart")
    and the Activity chart (`docs/rides-and-activity.md`, "Activity chart"), also
    rendered by home's weekly chart (`docs/dashboard.md`, "Weekly chart") with its
    optional `onBucketClick`, and by the bike page's distance chart ("Bike page")
    with its optional single-series props.
  - **Bike colours: `useBikeColor()`** (`useBikeColor.ts`, over `bikeColor(bikeId,
    bikeIds)` in `bikeColor.ts`) gives `(bikeId) => colour` for any chart, legend or
    card that colours by bike. A bike's colour is its place among the user's bikes
    ordered by id (retired ones included), from an 8-colour palette that alternates
    dark and light shades and leaves out grey, green, lime and teal. So the same bike
    is the same colour everywhere, whatever is in range or filtered out, and adding a
    bike never moves another's colour (deleting one moves the ones after it). Ids
    alone wouldn't do: they're global, so one user's bikes collide. The hook reads
    the cached `['bikes']` list and falls back to the id until it loads.
    `NO_BIKE_COLOR` / `OTHER_BIKES_COLOR` are grey, `OUTDOOR_COLOR` the primary
    colour, `INDOOR_COLOR` blue.
- **When to use which:**
  - summary numbers go in a `TileRow`;
  - a list whose rows open something goes on `DataList`, and so does a list of rows of
    inputs (plain rows, no `onOpen`);
  - a bike page section's heading is a `PageSection`;
  - a dense, column-configurable management table with a mobile card view stays a
    configurable `<Table>` ("Sortable, configurable tables" above).

## Bikes page

`/bikes` (`pages/Bikes.tsx`, `components/bikes/`), in the Home/Activity look.

- **Header:** "Bikes" with a dimmed "3 active · 1 retired" (`bikesHeaderLine`), and a
  primary **+ Add bike** (`BikeFormModal`, then `/bikes/:id/setup`).
- **Tiles** (`BikesSummaryTiles`, a `TileRow` at 160px): Active bikes, Total distance,
  This year, Components tracked, and "Service due · soon" (orange when non-zero).
  `bikeTileTotals` sums them over active bikes.
- **Toolbar** (`BikesToolbar`):
  - **Left:** Cards | Table, then (cards) the card sort: Most urgent, Last ridden,
    Distance, Name.
  - **Right:** "Show retired bikes", plus (table) `FieldsPicker`.
  - **Phone:** always cards, so the switch and Fields are hidden and the sort always
    shows. The saved view is untouched.
- **Saved view** (`useBikesView`): the `bikes` `TableViewPreference` holds the table's
  `columns`/`sort_column`/`sort_direction`, plus `view` (`cards`/`table`), `card_sort`
  and `show_retired`, each save sending the full object. Unknown saved values fall back
  to cards, Most urgent and retired hidden.
- **Cards** (`BikeListCard`): an auto-fill grid,
  `minmax(min(380px, 100%), 1fr)`, so a phone doesn't overflow.
  - **Each card** is one link to the bike, with nothing clickable inside. It shows:
    - the name, a type chip, make/model and `BikeStatusChip`;
    - Total, This year, Rides and Avg power;
    - **Components:** up to three mounted parts (`next_service`), each a `WearBar`
      and `componentWearValue`: what's left or over, or, for a part with no interval,
      "7,744 km total" over a faint empty track. Then a dimmed "+X more components…"
      (`moreComponentsLine`), plain text since the card is a link. With nothing
      installed: "No components installed.";
    - the last ride (`lastRideLine`; the year only when it isn't this year, via
      `formatShortDate`, which Home's panels share), pinned to the card's bottom.
      Grid items stretch, so cards in a row match in height and their last-ride
      lines line up.
  - **Sorts** (`sortBikeCards`): Most urgent is `sortByUrgency` (`utils/bikeCard.ts`)
    on `status_counts`; Last ridden is `compareLastRidden`, newest first (Home's
    bike cards use the same order); Distance is highest first; Name is
    A–Z.
  - **`AddBikeCard`** closes the grid: a button that opens the new-bike modal, with a
    separate link to the Strava gear tab.
  - **Retired bikes,** when shown, follow as slim muted rows (`RetiredBikeRows`): the
    name, "Retired Mar 2025", the total distance, rides, and the years ridden
    (`retiredYearRange`).
- **Table** (`BikesTable`, a `DataList`):
  - **Columns:** the name in bold over make/model, then the chosen Fields
    (`BIKE_LIST_COLUMNS`: Type, Status, Distance, This year, Rides, Last ride, Avg
    power, Time, Elevation, First ride, Purchased on, Installed components; the first
    seven are the default).
  - **Cells:** Status is a chip. Distance is bold, and other metrics are dimmed and
    right-aligned.
  - **Sorting:** header click sorts, starting A–Z for text and biggest-first for
    numbers and dates; clicking again flips it. Status sorts by urgency.
  - **Order** (`sortBikesTable`): retired bikes last with a muted row, whatever the
    sort; nulls last.
  - **No row actions:** the row opens the bike, and Edit/Delete are in the bike page
    header's "⋯" menu.
- **Data:** `GET /bikes` (`BikesController#index`, `?tz=`) adds `ride_count`,
  `distance_this_year` (from local Jan 1), `last_ride_activity_type`,
  `status_counts` and `next_service` to the stats it already returned. `next_service`
  is up to three mounted components: those with an enabled requirement first (due,
  warning, then ok; highest `fraction_used` first), then, to fill the three, those
  with none, in category order (`Component::CATEGORY_ORDER`, a copy of the
  frontend's `COMPONENT_CATEGORIES`; custom categories after) and then by label.
  - **Batching:** every stat is one grouped query, and statuses come from one
    `worst_result_by_component` call, so adding bikes adds no queries (a spec checks).
  - **Lifetime totals** for parts with no requirement come from the batched
    `Maintenance::LifetimeDistanceQuery`.

## Components page

`/components` (`pages/Components.tsx`, `components/componentList/`), in the
Bikes/Activity look.

- **Terms** (`componentState`, `utils/componentState.ts`; see
  `docs/components-and-setup.md`, "Installed, spare and retired"): every count, pill,
  band and Bike cell goes through it.
- **Header:** "Components" with the dimmed "Every part you track, on a bike or on the
  shelf", and a primary **+ New component** (`ComponentFormModal`).
- **Tiles** (`ComponentsSummaryTiles`, a `TileRow` at 150px, `componentTileCounts`):
  Installed, Spares, "Service due · soon" (orange when either is non-zero), With
  intervals ("9 of 37") and Retired. They count the whole list, whatever the filters.
  Due, soon and With intervals count non-retired components, spares included, so a
  spare chain that needs waxing shows. With intervals means at least one enabled
  requirement.
- **Toolbar** (`ComponentsToolbar`, Activity's shape; `Dot`, `Pill` and `FilterMenu`
  are shared from `components/toolbar/ToolbarPills.tsx`):
  - **Row 1, left:** Installed / Spare / Retired toggles, with a dot (primary, blue,
    grey) and a count. The default is Installed + Spare.
  - **Row 1, right** (from `sm`): Group by Category | Bike | None, then
    `FieldsPicker`. On a phone a **View** button opens `ComponentsViewSheet` (Group
    by and Sort) instead, and Fields is hidden.
  - **Row 2:** search ("Search name, brand or model", over label, brand and model),
    then single-select Category, Bike and Service status (Due, Soon, OK, No interval)
    pills, then Clear filters when any of those is set. The Bike filter matches
    installed components on that bike plus spares and retired components last on it.
    "Soon" is the warning status.
- **Saved view** (`useComponentsView`): the `components` `TableViewPreference` holds
  `columns`/`sort_column`/`sort_direction` plus `states`, `group_by`, `category`,
  `bike_id` and `service`, each save sending the full object. The search text isn't
  saved, as on Activity. Unknown saved values fall back to the defaults, and a saved
  category or bike that no longer exists reads as unset. Columns saved by the old
  table (`service_status`, `current_bikes`) fall back to the default Fields
  (`componentListPreferenceData`). The server checks `group_by` per table key.
- **List** (`ComponentsList`, a `DataList`):
  - **Component** (main): the label, with brand · model dimmed under it.
  - **Bike** (`ComponentBikeCell`):
    - **Installed:** the bike, linked, and "since Nov 2". A shared indoor cassette
      reads "Juan Solo +1" (the band's bike first under Group by Bike) and "Trainer
      only, shared".
    - **Spare:** "Spare" in blue, then "Last on <bike>" or "Never installed".
    - **Retired:** "Retired Mar 2", then "Last on <bike>".
  - **Service** (`ComponentServiceCell`): the worst enabled requirement's `WearBar`
    plus `componentWearValue` ("4 km left", "16 days left", "120 km over"). With no
    requirement it shows a faint bar and "No interval". A rotating spare serviced since
    it came off reads "Wax · ready" in teal (`spareReadyLabel`).
  - **Fields** (`COMPONENT_LIST_FIELDS`): Lifetime (bold) and Acquired by default,
    then Brand, Model, Category and Retired on, sized with `fieldMinWidth`.
  - **Retire** stays as a small pill at the end of each non-retired row (kept on
    purpose) and opens `RetireComponentModal`. The row opens `/components/:id`. Edit
    and Delete aren't on the list.
  - **Sorting** (`sortComponents`): header click on every column. **Service** is most
    urgent first (due, warning, then ok, highest `fraction_used` first), with no
    interval always last. **Bike** goes installed by bike, then spares by last bike,
    then never installed, then retired. Lifetime and the dates start biggest/newest
    first; clicking again flips it. Ties go A–Z by label.
  - **Grouping** (`groupComponents`, `DataListBand`s; sorting applies within each):
    - **Category** (default): one band per category in the app's order
      (`useAllCategories`).
    - **Bike:** one band per bike with installed components, A–Z. A shared cassette
      appears under each bike it's on. Then Spare, then Retired (when that pill is
      on).
    - **None:** a flat list.

    Bands read "Chain · 4 · 1 due · 2 soon" (`bandSummary`), with zero parts left out.
    Grouping is done in the browser from the payload.
  - **Empty states:** "No components yet" with + New component, and "No components
    match these filters" with Clear filters (or a hint when every state pill is off).
  - **Phone:** stacked rows, each with the name and Retire, the bike line on one row,
    and the wear. The bands stay.
- **Data:** `GET /components` (`ComponentsController#index`) adds, batched:
  - `WearFields` from one `worst_result_by_component`;
  - `has_enabled_requirement`;
  - `lifetime_distance_meters` (`Maintenance::LifetimeDistanceQuery`);
  - `assigned_since` (the earliest open assignment's `started_at`);
  - `rotates`;
  - `latest_service` (`Maintenance::LatestServiceQuery`, one `DISTINCT ON`);
  - `worst_requirement_name`, the driving requirement's name from the same worst
    result (the Log service picker's "Wax due" chip).

  "Ready" is decided on the frontend from these raw values and
  `last_bike.removed_at`.

## Component page

`/components/:id` (`pages/ComponentDetail.tsx`, `components/component/`): the one
place for a part's whole life. Everything comes from `GET /components/:id`.

- **Header** (`ComponentPageHeader`):
  - a dimmed "← Components" link;
  - the label with a category chip and a status chip: the worst *enabled* interval as
    Due, Soon or OK (`worstRequirementStatus`), none without intervals, and "Retired
    <date>" once retired;
  - a dimmed line: brand/model · "Acquired <date>" · where it is
    (`componentPlacement`/`placementText`). That reads "On Soloist since Oct 15 · All
    rides", lists both bikes for a shared cassette, or says "Spare · last on <bike>",
    "Never installed", or, once retired, "Last on <bike>". Bike names are links;
  - the notes;
  - **actions:** Log service (primary, no service type preselected), Edit, Retire or
    Un-retire, and a ⋯ menu with **Install on bike…** (not for a retired component;
    see "Install on bike" in `docs/components-and-setup.md`) and **Delete**. Delete is enabled only when the payload
    says `deletable`; otherwise the menu shows "Has history. Retire it instead."
    (see "Deleting a component" in `docs/components-and-setup.md`). Confirming
    deletes the component, then returns to `/components`.
- **`MaintenanceAlertBanners`,** scoped to the component.
- **Tiles** (`ComponentStatTiles`): Lifetime distance, Lifetime time, Total climb,
  Avg power (from `lifetime_stats`), Installations and Services.
- **Service intervals** (`ComponentIntervalsSection`, a `PageSection`):
  - **Summary:** "2 intervals · 1 due" (`intervalsSummary`; due and soon among
    enabled intervals).
  - **Pills:** "+ Add from category defaults" opens the inline checklist, and
    "+ Custom interval" opens `AddCustomServiceIntervalModal`.
  - **Rows** (a grid, `.interval-row` in `index.css`; a phone stacks it): enabled
    first, disabled ones muted with an "Off" chip. Each row shows:
    - the name with a status chip, and the rule (`requirementRuleText`: "Every 200 km
      or 90 days · Drip wax or Immersion wax");
    - a wear bar with "196 / 200 km since Drip wax" (`requirementProgressText`);
    - what's left in the status colour;
    - "Last done Nov 14" / "Since install";
    - an edit button (`EditServiceIntervalModal`, or the inline
      `CustomRequirementEditor` for a custom interval);
    - a ⋯ menu: Log <service> per satisfier (with the "also clears" confirm),
      Enable/Disable, turn the **category's** notifications off or on, Dismiss until
      next sync (warning/due only), and Delete.
  - **Selecting a row:** an enabled row's name and rule are a button (`aria-pressed`)
    that selects it for the chart: a raised background and a primary left edge. The
    edit button and ⋯ sit outside it. Disabled rows aren't selectable. The selection
    lives on `ComponentDetail` (so Maintenance history can follow it) and defaults to
    the worst enabled requirement (`worstRequirement`, the header chip's rule).
  - **The service chart** (`serviceChart/ServiceChartPanel`, under the last row
    inside the same Paper, on the hover background): see "Service chart" in
    `docs/service-requirements.md`. "Hide chart" folds it to a "Show chart" bar.
  - The editor pieces are in `components/serviceIntervals/`.
- **Maintenance history** and **Installation history:** side by side in a wrapping
  flex (`1 1 520px` / `1 1 440px`), each a `PageSection`.
  - **Maintenance** ("7 events"): date | a teal wrench | the service with a note line
    (`eventNoteLine`: the notes, "Session with <others>", "Off the bike") | "at
    1,160 km" (distance at service; see "Core logic" in `docs/data-model.md`). Newest
    first, ten then "Show all". A row opens its session's `ServiceSessionViewModal`,
    or else the event's edit form. **`?event=<id>`** (from Activity and the bike page)
    shows that row: it unfolds the section (`PageSection`'s `openOnMount`), scrolls to
    the row, highlights it (`DataListRow`'s `highlight` tone) and opens it.
    - **Filter** (header, hidden with one enabled interval): All, then each enabled
      interval. It follows the chart's selection: selecting an interval row sets it,
      and picking it by hand changes only the list. An interval shows the events in its
      service history ("Service chart" in `docs/service-requirements.md`). The summary
      reads "4 of 7 events · showing Wax", and "Show all" counts after filtering. A
      deep-linked event the filter hides switches it to All first.
    - **Gap** (under an interval filter): a second line under "at 1,160 km", in the
      primary colour: "+200 km", "+12.5 hrs", "+28 days", or "first" — dimmed, with
      "Didn't extend the due point", for a service that didn't move the due point. On
      a phone it shares the "at" line.
    - **Hover link:** hovering, tapping or focusing a chart marker highlights its row
      (no scroll, no timeout); hovering or focusing a row enlarges and rings its
      marker and shows its tooltip, when the event is in the chart's range.
  - **Installations** ("3 installations · 2 bikes", `installationsSummary`): every
    assignment by `installationStatus` (`utils/installationStatus.ts`: `current` |
    `retired_bike` | `past`) -- current ones, then open ones left on a retired bike
    (a grey "Retired bike" chip and grey icon, never "Current"), then past ones, each
    newest first (`sortInstallations`). Each row has a bike icon (primary while
    current), the bike with a "Current" chip and "Jun 2 → Sep 30, 2026 · Trainer only"
    (`installationRangeText`), and the stint's distance. A row opens that
    installation's `AssignmentDetailModal`. The header's **+ Add installation** (not
    for a retired component) opens Install on bike, the natural place to back-fill
    history; the row it creates is scrolled to and briefly highlighted
    (`installationRowId`).
- **Collapse keys:** `componentPage.collapsed.intervals`, `.maintenance`,
  `.installations` and `.chart` (Hide chart), remembered per device
  (`componentSections.ts`).
- **`#intervals`** (the installation modal's "No service intervals" link) scrolls to
  Service intervals and unfolds it.

### Installation modal

`AssignmentDetailModal` (`components/forms/`, pieces in `components/installation/`)
is a **quick look at one installation**. The component page is the home for
everything else: editing intervals, maintenance history and every installation.
- **Opened from:**
  - the bike page's installed components and component history rows;
  - Home's bike cards;
  - Activity's setup rows;
  - the component page's Installation history.

  It reads the assignment from the bike's `GET /bikes/:id` (all assignments, current
  and ended) and the component's `GET /components/:id`, and follows the slot after a
  swap.
- **Title:** "INSTALLATION · <CATEGORY>" over the label, like the ride modal.
- **Where it is** (`whereItIs`):
  - current: "On <bike> since <date>", the `RideContextChip` ("All rides" as text),
    and "· also on <bikes>" for a shared cassette;
  - past: "Was on <bike> · <start> → <end>" and the chip.
- **Current installations** also get:
  - the **Swap** pill;
  - Log service, Edit installation and Remove from bike (`installationActions`);
  - a read-only **Service status**: one row per enabled interval with "Last done …",
    a wear bar and what's left (`serviceStatusRows`), or "No service intervals"
    linking to the component page's `#intervals`.

  **On a retired bike** (`installationStatus` `retired_bike`): "On <bike> (retired) since
  <date>"; Edit installation and Remove from bike stay, the swap pill, Log service and
  service status are hidden.

  **Past** ones get only Edit installation and no service status, since the intervals
  describe the component now, not that stint. Edit installation (both) has **Delete
  installation** (outline red, `confirmDelete`): it removes the record outright -- a
  mistaken install, or a stint to re-add elsewhere -- and closes the installation modal
  too. Moving a stint to another bike or component is delete, then + Add installation.
- **Both** show **This installation** (Distance, Time, Elevation, Avg power when
  metered) with "Lifetime across all installations: <km> · <hrs>" under it.
- **Footer:** "Open component page →".
- **Links out** close the modal first.

## Bike page

`/bikes/:id` (`pages/BikeDetail.tsx`), in the Home look. The page only assembles
sections; each one loads its own data. Top to bottom: header, tiles, banners, the
distance chart (`BikeDistanceCard`), Up next and rotation (`BikeOverviewRow`), then
three collapsible `PageSection`s: Installed components, Service & component history,
and Rides. On a phone the distance chart comes after Up next and rotation instead, so
what's due stays near the top.

- **`BikePageHeader`:**
  - **Above it:** a dimmed "← Bikes" link.
  - **Left:**
    - the name, the type chip, and `BikeStatusChip` (`bikeStatusCounts` of
      `overview.mounted`, Home's rule), or "Retired Mar 2025" for a retired bike;
    - a dimmed line of make/model · `Linked to Strava gear "…"` (or "Not linked to
      Strava gear", a link to the gear tab) · "Riding since …".
  - **Right:** Log service (the batch service modal), Set up components, and a ⋯ menu
    with Edit bike and Delete bike.
  - **There's no separate retire action:** a bike is retired with Edit bike's "Retired
    on" date, which doesn't end its assignments (unlike a component's Retire).
- **`BikeStatTiles`:** a `TileRow` of Total distance, This year (from local Jan 1),
  Moving time, Elevation, Avg power and Rides.
- **`MaintenanceAlertBanners scope={{ bikeId }}`**, unchanged, under the tiles. They
  partly duplicate Up next: same requirements, but banner-eligible ones only, with
  dismiss actions.
- **`BikeDistanceCard`** (`bikeDistanceChartModel.ts`): this bike's riding over time,
  full width. Not rendered, so never fetched, for a bike with `ride_count` 0.
  - **Data:** the Activity chart reused, with no backend of its own:
    `useActivityChart` with `bikeId`, `split: 'bike'`, the viewer's `tz` and explicit
    `from`/`to`/`bucket` from `bikeChartRequest(range, first_ride_on, now)`. Dates are
    local and `to` is always today. Week is the last 7 days and Month the last 30, by
    day. Year (the default) is the 12 months ending with this one, by month, but never
    before the month of the bike's first ride, so empty months before the bike existed
    neither show nor drag the average down. All is by month from the first ride's month.
    `first_ride_on` is an instant, so its month is taken in local time.
  - **Header:** "Distance", "Moving time" or "Rides", then "by day" or "by month"
    (`bikeChartTitle`), over a dimmed range and total (`bikeChartSubtitle`:
    `rangeLabel` · the total, "Jan 1 – Dec 22 · 6,240 km"). There's no average in the
    subtitle: the chart draws it. While a new range loads, the previous chart stays,
    dimmed, and the title, subtitle and empty text follow the data shown
    (`rangeOfResponse`), not the switch.
  - **Controls:** Measure (Distance / Time / Rides) and Date range (Week / Month /
    Year / All) `SegmentedControl`s on the right, wrapping under the title when
    narrow. They live in the card, not `ActivityChartControls` (no Climbing, Split
    or Bars). Both are remembered per device and shared by all bikes
    (`BIKE_CHART_STORAGE_KEYS` in `bikeSectionsModel.ts`, read by
    `readBikeChartView`); an invalid stored value falls back to Distance and Year.
  - **Chart:** the lazy `ActivityChart`, 220px, in the primary colour (one bike, so
    there's nothing for `useBikeColor` to tell apart), with no legend. It uses the
    chart's optional props (`docs/rides-and-activity.md`, "Activity chart"): values
    above the bars in place of the y-axis, the current month lighter, the average of
    complete months as a dashed line on monthly bars only (`bikeChartAverage`; none
    with no complete month), and no per-bike rows in the tooltip.
  - **Click a bar:** Activity on that day's or month's rides on this bike
    (`bikeBucketUrl`: `bucketActivityUrl` with this bike's series key, so a click
    beside the segment or Enter still filters to the bike).
  - **States:** the placeholder at the chart's height while loading; "No rides on
    this bike in the last 7 days" (30 days, 12 months: `bikeChartEmptyMessage`) in the
    plot area, with the switches still usable; one dimmed line with Retry on an error.
  - **Phone:** after `BikeOverviewRow`, a 160px plot, and each switch on its own
    full-width line under the title.
- **The card row:** a wrapping flex row.
  - **`BikeUpNext`** (`flex: 2 1 520px`) is Home's `upNextItems` on
    `overview.attention`/`upcoming`. Each row is laid out on the card's grid: the part
    and requirement over "196 / 200 km" | `WearBar` | what's left, in the status colour
    | an outline Log service (`LogServiceForItemButton`, shared with Home's
    `UpNextRow`).
  - **`RotationCard`** (`flex: 1 1 340px`): one per `rotationGroups(mounted, off_bike)`
    group (a rotating category with a mounted part and an off-bike partner), stacked.
    Each has the shared `RotationSplitBar` (also Home's strip), the
    `rotationSummaryLine` and a hint to swap with the pill. With no rotation there's no
    column, and Up next takes the full width.
- **`InstalledComponentsCard`** (a `DataList`; columns and sort in the
  `bike_installed_components` preference):
  - **Section header:** "Installed components" with "13 installed · 1 empty slot", and
    the Fields and "+ Track component type" (`addableSlotOptions`) pills as actions.
    Folded: "13 installed · 1 due · 2 soon · 1 empty slot" (`installedFoldedSummary`;
    soon is warning, zero parts dropped). The panel holds only the DataList. The part
    that renders it stays mounted while folded (Fields needs its preference state); only
    the list is skipped.
  - **Columns:** Category (the default sort, by the bike page's category order:
    `orderSlots`) | `ComponentSwapPill` | Ride context (a chip for indoor-only or
    outdoor-only, dimmed "All rides" for both) | Wear
    (`WearBar` plus `componentWearValue`, from `overview.mounted`; a faint bar and "No
    interval" without one) | Fields (defaults: This install, Lifetime in bold,
    Installed on). The whole-life metrics are labelled Lifetime, Total time, Total
    climb and Avg power, and this install's are This install, Time, Elevation and Avg
    power. `INSTALLED_COMPONENT_COLUMN_DESCRIPTIONS` tells the two spans apart in the
    header tooltip and the Fields picker.
  - **Rows:** built by `installedRows` (an unsplit slot takes any open assignment of its
    category; a split slot only its own context). A filled row opens
    `AssignmentDetailModal` and has no buttons. **Remove from bike** lives in that
    modal.
  - **Empty slots** stay in place, muted, with `EmptySlotPill`: a dashed menu that
    installs a component immediately (`useInstallComponentForm`'s defaults: the bike's
    `created_at` for a slot with no history, else now; the category's default ride
    context for an unsplit slot), creates one, or stops tracking the slot.
    Eligibility is `activeElsewhereByComponent` plus the shared-indoor rule; retired
    components aren't offered. Start date and ride context can be changed afterwards
    with Edit installation.
  - **Phone:** the same rows stacked: category, pill, wear, and the fields on one
    dimmed line.
- **Service & component history** (`BikeServiceHistorySection`): "Latest 5 of each",
  the component timeline full width, then the two cards below side by side (each
  `flex: 1 1 460px`, wrapping).
  - **Folded:** "18 services · 22 component changes" (`serviceHistoryFoldedSummary`).
    Services is the service feed's `kind_counts.service`. The section and
    `BikeServiceCard` both use `bikeServiceFeedParams`, so it's one cached request,
    which still runs while folded. Changes is `historyRows(...).length`.
- **`ComponentTimelineCard`** (`componentTimelineModel.ts`, `timelineColors.ts`): one
  row per slot with a bar per installation over time. Positioned elements, not
  Recharts. Not on a phone (below `sm`, where Component history covers it) and not for
  a bike with no installations; neither renders it, so neither fetches.
  - **Data:** `bike.component_assignments` (with `distance_meters`) and
    `bike_component_slots` from `GET /bikes/:id`, and `GET /bikes/:id/timeline_services`
    (`useBikeTimelineServices`, see Data below) for markers and the detail strip. The
    section unmounts it when folded, so that request doesn't run then.
  - **Range:** 6 mo (default) | 1 yr | All (`timelineRange`). The right edge is now, or
    for a retired bike the end of its `retired_on` day, where its open installations
    stop. 6 mo and 1 yr count calendar months back from it (the day clamped to the
    month's end); All starts at the bike's earliest installation. The range and the
    Show services switch are remembered per device and shared by all bikes
    (`BIKE_TIMELINE_STORAGE_KEYS` in `bikeSectionsModel.ts`, `readTimelineView`).
  - **Rows** (`buildTimeline`): one per tracked slot, plus one for a category with
    installations in range but no slot (named "(no longer tracked)" in its bars'
    aria-labels). A category is split into "Cassette · Outdoor" and "Cassette · Indoor"
    when it has an indoor side (an `indoor_only` installation or slot) and an outdoor
    side (a `both` or `outdoor_only` installation, or an `outdoor_only` slot), over all
    time so rows don't change with the range. A `both` installation from before the
    split goes Outdoor. The assignment validations keep a row's bars from overlapping.
  - **Changed or unchanged:** a row changed when an installation starts or ends inside
    the range, `from < moment <= to`, counting distinct moments, so a swap is one
    change and a removal with nothing after it is one. On All the start of each row's
    first installation (the original part) isn't a change. Changed rows come first,
    most changes first, then the bike page's category order (`useAllCategories`,
    Outdoor before Indoor); unchanged rows follow in category order.
  - **Header:** "Component timeline" over a dimmed "8 changes in 3 of 14 slots since
    Jun 22, 2026" (`timelineSummary`). On the right, the Show services pill (off by
    default; on, "Services · 24", counting the markers shown) and the 6 mo | 1 yr | All
    switch.
  - **Changed rows:** the slot name (120px) and a 32px track. Each bar is a `<button>`
    showing the component's label and the whole installation's distance on this bike,
    even when the range cuts it. The track is measured: `barContent` (with a canvas
    `measureText` at the bar's font) picks label and distance, the label alone, or just
    the colour, so a label is never cut off. A gap shows the empty track; a very short
    installation is at least a 4px sliver. Clicking opens `AssignmentDetailModal`
    through the section's `onOpenAssignment`; the aria-label names the slot, component,
    dates and distance (`barAriaLabel`).
  - **The fold line:** a `<button aria-expanded>` reading "11 slots unchanged", their
    names (truncated) and Show all. Open, the unchanged rows follow, 24px and quieter
    (dimmed names), an empty slot as an empty track, and the button says Hide. It
    starts folded on each visit. With nothing unchanged there's no line; with nothing
    changed, "No component changes in this range" sits above it.
  - **Time axis** under the last row: `timeTicks` (`components/charts/timeAxis.ts`) on
    the measured track, with "Today" (or the retirement date) at the right edge and any
    tick too close to it dropped.
  - **Service markers** (Show services on): small diamonds on a row's top edge, on
    unchanged rows too when they're open (`serviceMarkers`). Decorative: they take no
    clicks and are hidden from screen readers. Clusters may overlap.
  - **The detail strip** at the bottom of the card, a fixed line: "Chain S2 · Aug 22 –
    Oct 3 · 940 km on this bike · 5 services" (`barDetail`) for the bar last pointed
    at or focused, kept after the pointer leaves. It starts on the top row's latest
    installation (`defaultDetailBar`). This replaces a tooltip, and it's how a bar too
    narrow for its label is read.
  - **Colours** (`timelineColors.ts`): in a rotating category
    (`ComponentCategorySetting#rotates`) each component has its own colour, from a
    palette that starts with primary shades and alternates dark and light (`radar-8`,
    `radar-3`, `indigo-8`, `cyan-3`, `grape-8`, `yellow-3`), each with a white or
    black label. Slots are given in order of each component's first installation on
    this bike, so a colour never changes with the range. Everything else is grey,
    which differs by scheme (`ComponentTimelineCard.module.css`: `gray-3` with black
    text, `dark-4` with `dark-0` in dark mode). Every pair is at least 4.5:1, checked
    against the theme's real values in `timelineColors.test.ts` (the custom scales live
    in `src/themeColors.ts` for that). Bars have a 1px `default-border` edge, since
    light bars are faint against the card. The distance on a bar is a lighter weight,
    never dimmed. A legend names the rotating components shown, plus "Everything
    else"; there's none when nothing rotates.
- **`BikeRidesSection`:** "Rides", "N on this bike", and "Open in Activity →"
  (`activityUrl`). Folded: "214 on this bike · last ride today" (`ridesSummary`;
  today, yesterday, or `formatShortDate`). The list is a child component, so a folded
  Rides never fetches the feed. The body is the Activity page's `ActivityList` on the activity feed
  (this bike, rides), with the saved Fields and Group by (`readActivityView`, read
  only), a header sort of its own that isn't saved, Load more, and `RideDetailModal`.
  There's no odometer column and no indoor/outdoor filter; the feed has neither.
- **`BikeServiceCard`:** the bike's latest 5 service items from the activity feed
  (date | wrench | `ServiceChips`), and "All N →" to Activity filtered the same way. A
  session opens `ServiceSessionViewModal`; a session-less event opens its component.
- **`ComponentHistoryCard`:** ended installations, latest first (`historyRows`).
  - **Wording:** "Chain S2 → Chain S1" when another installation in the same category
    and ride context starts at the instant this one ended (how the one-step swap
    writes it), else "Removed …".
  - **Each row:** the category and distance ran underneath, and the lifetime distance
    on the right.
  - **Five show;** "All N →" expands in place, then "Show less". A row opens its
    installation modal.
- **Data:** `GET /bikes/:id` (`?tz=`) computes statuses once and adds `ride_count`,
  `distance_this_year`, `strava_gear` (`{ gear_id, name }`, the name from the gear
  cache) and `overview`.
  - **`overview.attention` and `overview.upcoming`** come from `Maintenance::UpNext`
    with `bike_id:`: parts mounted on this bike only, and its own nearest five ok
    items.
  - **`overview.mounted` and `overview.off_bike`** come from `Bikes::CardComponents`.
  - **Both builders** are the same ones Home's `GET /dashboard` uses.
  - **`GET /bikes/:id/timeline_services`** (`BikesController#timeline_services`,
    `Bikes::TimelineServices`): every service on a component while that component was
    installed on this bike, an assignment on the bike with `started_at <=
    performed_at < ended_at` (or still open), as `[{ id, component_id,
    component_assignment_id, performed_at, service_type_name }]`. A service done while
    the part was off the bike isn't included; it belongs on the component's page. One
    query, through `current_user.bikes` (another user's bike 404s), not paginated. One
    component can't have two overlapping installations on one bike, so a service
    matches once; the lateral join keeps `Maintenance::EventBikeSql`'s latest-started
    pick as a guard. A shared trainer cassette on two bikes at once shows its services
    on both bikes' timelines. Its key, `['bike_timeline_services', id]`, is in the
    `history` and `setup` invalidation groups.

## Maintenance page

`/maintenance-events` (`pages/MaintenanceEvents.tsx`, `components/maintenanceLog/`),
in the Activity look. The nav item and heading say "Maintenance". The route kept its
old path.

- **Naming:** user-facing text calls one `MaintenanceEvent` a **service** and a
  `ServiceSession` a **service session**, everywhere on this page and in
  `MaintenanceEventFormModal` ("Log service", "Edit service", "Delete service").
- **Header:** "Maintenance" with the dimmed line "Every service you've logged, in
  sessions or one at a time". On the right:
  - **Log service** (outline) opens the Log service modal with no component, so
    it starts with the component picker (see "Log service modal" below).
  - **Log service session** (primary) opens `BatchServiceModal` for
    `defaultSessionBike`: the active bike ridden most recently, else the first by name,
    switchable in the modal's header. It's disabled with no active bike. Both session
    modals are documented in `docs/service-requirements.md`, "Batch service logging".
  - **On a phone:** "86 services this year" replaces the dimmed line, and one 44px Log
    service menu offers "One component" and "Service session on a bike".
- **Tiles** (`MaintenanceLogTiles`, a `TileRow` at 150px, `maintenanceTiles`):
  - Services this year, Sessions (this year) and Last service, from `meta.tiles`. These
    are unfiltered, and "this year" is in the viewer's zone.
  - **Due · soon**, orange when non-zero. It's `componentTileCounts` over
    `useComponents()`, the Components tile's own count, so the two pages can't
    disagree.
  - **Most serviced** ("Chain S1 · 14"), this year.
- **Toolbar** (`MaintenanceLogToolbar`, Activity's shape):
  - **Row 1, left:** the Sessions (filled teal dot) and Single events (teal ring) pills,
    each with a count. At least one stays on.
  - **Row 1, right:** Group by Month | Component | None, then `FieldsPicker` (cap 5).
  - **Row 2:** the search ("Search service, component or note"), then Bike, Category
    and Service type `FilterMenu`s and `DateRangePill` (`components/toolbar/`, shared
    with Activity; presets from `presetRange` in `activity/dateRanges.ts`; default
    This year, "All time" clears it). Clear filters shows when anything differs from
    the defaults.
  - **Phone:** a full-width search and a View button, badged with the number of
    non-default choices (`viewBadgeCount`), that opens `MaintenanceLogViewSheet` (the
    kind pills, Group by, Sort and Fields). The filter pills scroll sideways under it,
    and the targets are 44px.
- **Saved view** (`useMaintenanceLogView`): the `maintenance_events`
  `TableViewPreference` holds:
  - `columns`, `sort_column` and `sort_direction`;
  - `kinds`, `group_by`, `bike_id`, `category` and `service_type_id`;
  - `date_preset` (`"all"` for All time) and `date_range` (a custom from/to).

  Every save sends the full object. The search text isn't saved. `readMaintenanceView`
  validates it all on load, and the old table's columns fall back to the default
  Fields. The server checks `group_by` (`month`, `component`, `none`).
- **List** (`MaintenanceLogList`, a `DataList`; `buildMaintenanceRenderList` decides
  the rows):
  - **Columns** (`maintenanceListLayout`): Date (day over date) | an icon gutter |
    Service | the Fields | a trailing column for "View session ›".
    - **Service:** the type, its time, a "↺ Wax" outline chip per requirement it
      resets, and the notes dimmed under it.
    - **Fields** (`maintenanceLogFields.ts`): Component (linked, category under it),
      Bike ("Off the bike" dimmed), Component km (bold) and Since last by default.
      Category, Bike km and Logged on are available too.
  - **Service sessions:** a header row (wrench, "Service session", time, a teal
    "3 services" chip, the note, the bike, "View session ›") with its services under
    it on a teal line-and-dot gutter. Both use the `session` tone. When filters hide
    some services the chip reads "2 of 3 services". A session split across Load more
    pages keeps one header.
  - **Grouping:**
    - **Month** (default): bands "November 2026 · 18 services · 5 sessions · 9
      components", with totals from `meta.month_totals`. They're right across Load
      more, and a month has one band. The date shows on each day's first row.
    - **Component:** a band per component ("Chain S1 · 14 services",
      `meta.component_totals`) and no session headers. A session's service gets a
      dimmed "Session" link instead.
    - **None:** no bands, and every row shows its date. Session headers stay.
  - **Sorting:** Date (default newest first), Component km and Since last, by header
    click. A field sort flattens the list (no bands or session headers) with a dimmed
    note under the toolbar. The saved grouping returns with Date.
  - **Clicks:** a session header opens `ServiceSessionViewModal`, and a service opens
    `MaintenanceEventFormModal` in edit mode, which now has **Delete service**. The
    Component link only navigates. The accessible names read "Drip wax, Chain S1,
    Nov 14, open".
  - **Empty states:** "No services logged yet" (no last service at all) with Log
    service, otherwise "No services match these filters" with Clear filters.
  - **Footer:** Load more and "Showing 14 of 86".
- **Phone:** the same list stacked. Each band becomes a small header above its own
  card (`splitIntoCards`).
  - **A service:** the icon, the type, the date on the right, then "Chain S2 · Off the
    bike · at 1,020 km" (`phoneMetaLine`).
  - **A session:** a header (icon, "Service session", date, "Libre CR/DL · 3
    services"), then its services indented, type over component, with the component km
    on the right.
- **Data:** `GET /maintenance_events` is `Maintenance::EventLog`, scoped through
  `current_user`.
  - **Params:** `kinds[]` (`session`, `single`), `bike_id`, `category`,
    `service_type_id`, `from`/`to` with `tz`, `q`, `group`, `sort` (`date`,
    `component_km`, `since_last`), `order`, and `cursor` or `page`, `per_page`.
  - **Returns:** `{ events, sessions, meta, next_cursor }`.
  - **One base relation** for the page, the counts and the band totals.
    - **The bike** is the session's bike, or for a single service the bike its
      component was on at `performed_at`. That's `Maintenance::EventBikeSql`, shared
      with `Activity::Feed`. Both the Bike filter and the Bike column use it.
    - **`q`** matches the service type name, the component's label, brand and model,
      the service's notes and its session's notes. A session-note match brings in
      every service in that session.
  - **Paging:**
    - **Date order** (Month and None): keyset on `(performed_at,
      COALESCE(service_session_id, 0), id)`. A session's services share
      `performed_at`, so they stay together.
    - **Component grouping and the field sorts:** offset paging. The field sorts
      compute over the whole filtered set, then slice. That's fine at hundreds of
      services; a cached distance would be the next step if it ever isn't.
  - **Per service, all batched:**
    - **Component km at the service:** `Maintenance::EventDistanceQuery`, shared with
      the component page's history. It counts rides before `performed_at` under the
      assignments' `RideContextSql`.
    - **Since last:** the difference from the previous service of the same type on the
      same component, across all the user's services whatever the filters
      (`LAG(id)`); null for the first. A split indoor/outdoor slot counts only its own
      rides.
    - **Bike km:** the bike's rides before `performed_at`, as its odometer counts them;
      null off the bike.
    - **`resets`:** the names of the component's enabled requirements whose effective
      satisfiers include the type, today's ones (`satisfier_owner`/`effective_name`).
  - **`sessions`:** by id, with `event_count` and `matching_count`.
  - **`meta`:**
    - `total`;
    - `kind_counts`, under every filter but kinds: sessions counted as sessions,
      single services as services;
    - `tiles`;
    - `month_totals` for the page's months, with local month bounds from Ruby's zone
      via `width_bucket`;
    - `component_totals`.
- **Invalidation:** the key is `['maintenance_events', 'log', …]`. That's in `history`
  (every service and session write, rides, assignments, bikes) and in `intervals`,
  because requirement and satisfier edits change the reset chips.

### Log service modal

`MaintenanceEventFormModal` (`components/forms/`, pieces in `components/logService/`,
pure logic in `logServiceModel.ts`): logging or editing **one service** on one
component. Every single-service entry point opens it; a fresh form mounts on every
open, so a reopened modal starts from its opener's component and type again.

- **Versions:**
  - **Log from the Maintenance page:** no component, so the component picker
    comes first and everything below says "Pick a component first".
  - **Log from a component** (`defaultComponentId`): the component page's Log
    service, its intervals rows' split button (`defaultServiceTypeId` too), Home's
    Needs attention / next service, and the installation modal. No picker.
  - **Edit** (`event`): from a row on the Maintenance page or the component page's
    maintenance history.
  - **Edit in session:** an edit whose event has a `service_session_id`.
- **Title** (`LogServiceTitle`, lifted like the installation modal's): "LOG
  SERVICE" / "EDIT SERVICE" over the label, a neutral category chip, and "On
  <bike> since <date> · 1,356 km lifetime" (`componentPlacement`; bikes linked;
  "Off the bike · last on <bike>" for a spare, "Retired · last on …"). Without a
  component it reads "One component", with "Doing several on one bike? Log a
  service session" when the opener passes `onLogSession` (the Maintenance page,
  which closes this and opens `BatchServiceModal` for its default bike).
- **Component picker** (`ComponentPicker`, a Mantine `Combobox` with
  `Combobox.Search`): closed, the label, "Chain · on Juan Solo · 1,356 km lifetime"
  (`pickerLine`) and the worst requirement as a chip ("Wax due" red, "Clean soon"
  orange; `statusChip` from `worst_requirement_name`). `componentPickerGroups`, from
  `useComponents()`: Needs attention (due, then soon, most used first), one group per
  active bike, most recently ridden first (`compareLastRidden` from `bikesList.ts`, the
  Bikes page's Last ridden order: never-ridden bikes last, ties A–Z), each labelled
  with a dimmed "· ridden today" / "ridden yesterday" / "ridden Nov 16" (`riddenDetail`,
  from `last_ride_on` via `relativeDay`; nothing for a never-ridden bike), its mounted
  components in category order (a shared cassette under each bike), Spares
  ("last on …", and `spareReadyLabel`'s "<type> · ready" chip), and Retired behind
  the footer's "Show retired". A component in Needs attention also shows in its own
  group. Search matches label, brand and model across every group. Switching
  component keeps the date and notes, and keeps the type when it's one of the new
  component's pills or a type tagged for (or universal to) its category
  (`serviceTypeAfterComponentChange`) — tags filter, they never forbid — else takes
  the new default.
- **Service** (`ServicePills`, `servicePills`): one pill per satisfier of the
  component's enabled requirements, requirement then position order, with the
  requirement dimmed inside ("Drip wax · Wax"; a type satisfying two names both),
  then up to three recent other types logged on it, then a dashed **Other type ▾**:
  the shared `ServiceTypePicker` through its `renderTarget`, scoped to the category,
  inline create included. The selected pill is primary-tinted with a primary border.
  The default (`defaultServiceTypeId`) is the opener's type, else the first satisfier
  of the most urgent requirement (worst status, then most used).
- **Done on** (`DoneOnField`): the date/time picker with **Now** and **After last
  ride** (when the latest ride this component counted toward, before the modal
  opened, ended: `moved_at + elapsed_time`, never after now), and "Last ride before
  this: Hill repeats, Nov 14, 9:15 am" for the chosen time. Both come from
  `useLastRideBefore`, `GET /activity?kinds[]=ride&component_id=&before=&per_page=1`
  (its `component_id` filter is exactly "counted toward": assignment windows and
  ride context). Edit in session: disabled with a lock, "Part of the <date> service
  session on <bike> · change the date there" (`useServiceSession`), the link opening
  `ServiceSessionViewModal` stacked on top; no shortcuts.
- **Notes:** `ServiceNotesField` ("Notes · optional", "Products used, what you
  noticed"), shared with `BatchServiceModal`.
- **What this resets** (`ResetsPanel`, `resetRows`): an inset panel, one row per
  enabled requirement — name and rule (`requirementRuleText`), the current
  `WearBar`, and the outcome. A satisfier of the chosen type gets an arrow to a
  near-empty teal bar and "196 km → 0 · resets" (the used amount on the driving
  dimension); the rest read "Not affected" with the name dimmed. With no
  requirements: "No service intervals on this component" and a link to
  `/components/:id#intervals`. Editing: "What this service reset", bars dimmed,
  and "Reset at 1,160 km" (the component's distance at the service). It reflects
  today's requirements.
- **Spacing:** the form body has `pb="xl"` (32px), so the last section (the panel,
  or notes) sits clearly further from the footer than the sections from each other.
- **Footer:** Delete (outline red, edit only, the existing confirm) on the left;
  Cancel and the primary on the right — "Log Drip wax" (`primaryAction`), or Save
  changes when editing, disabled with a tooltip reason ("Pick a component first",
  "Pick a service type").

## Theming

Light/dark/system appearance lives entirely in the frontend, built on
Mantine's color-scheme support — nothing on the backend:
- `frontend/src/main.tsx` — `theme.colors.dark` (near-black body + layered
  grey surfaces) and `theme.colors.radar` (the phosphor-green accent,
  `primaryColor: 'radar'`, scheme-aware `primaryShade`, `autoContrast: true`),
  plus `defaultColorScheme="auto"` and `colorSchemeManager` on
  `MantineProvider`.
- `frontend/src/index.css` — a few `[data-mantine-color-scheme='dark']`
  rules that lift Paper/Modal/AppShell-header one shade above the near-black
  body (they default to the same `--mantine-color-body` var as the page).
  The modal's sticky header gets the same dark-6 as its content, so it doesn't
  show as a black band. Non-full-screen modals also get a 1px edge: `dark-4` with
  `--mantine-shadow-xl` in dark mode, and the default border colour with Mantine's
  own shadow in light mode. Full-screen (mobile) modals skip it.
  Table rows and Popover/Menu dropdowns already layer correctly from the
  `dark` palette alone, via Mantine's own CSS — no extra rules needed there.
- `frontend/index.html` — a small inline script setting
  `data-mantine-color-scheme` on `<html>` before React mounts, to avoid a
  flash of the wrong theme on load (there's no SSR to render Mantine's
  `ColorSchemeScript` component server-side, so it's hand-written instead,
  reading the same localStorage key `localStorageColorSchemeManager` uses).
- `frontend/src/pages/settings/AppearancePage.tsx` — the user-facing control:
  `ThemeCards`, a radio group of System (Mantine's `auto`, the default),
  Light and Dark cards calling `useMantineColorScheme().setColorScheme` at once.
  Each card's preview is drawn from the theme object (`previewPalette`), not the
  active scheme's CSS variables, so it shows its own scheme: the one deliberate
  place both schemes appear together.

The accent is a custom 10-shade "radar" green used as `primaryColor` in both
modes (a deep, readable-on-white shade in light mode; a bright phosphor-green
shade in dark mode). `SERVICE_STATUS_COLORS` in `constants.ts` deliberately
uses `teal`, not `green`, for "ok," so a service-status badge never reads as
the same color as the accent.

The choice is persisted with Mantine's `localStorageColorSchemeManager`
(plain browser localStorage), not a backend preference in the style of
`TableViewPreference`. `TableViewPreference` exists because column layout is
account-level state a user expects to follow them to any device they log in
on; appearance is a per-browser display preference, and — unlike a column
layout — it has to be resolved *before* React even mounts to avoid a flash of
the wrong theme, which a server round trip can't satisfy without SSR. Plain
localStorage is simpler and sufficient here.

Never hardcode a color (hex or otherwise) in a component. Use a Mantine theme
token/CSS variable (`var(--mantine-color-*)`, a named color like `"teal"` or
`"red"`, or `"radar"`) so every surface stays correct across both color
schemes without a per-component light/dark branch.

## Layout and navigation

The app works as one responsive web app on desktop and phone — no separate
native client. `frontend/src/components/Layout.tsx` (the authenticated
route tree's shell, rendered by `RequireAuth`) swaps between a desktop
sidebar and a mobile bottom tab bar at Mantine's `sm` breakpoint (48em /
768px) .

- **`frontend/src/hooks/useIsMobile.ts`** is the one shared breakpoint
  check for anything that needs real JS branching (not just CSS
  visibility) — `useMediaQuery(MOBILE_BREAKPOINT_QUERY, false, {
  getInitialValueInEffect: false })`. `MOBILE_BREAKPOINT_QUERY` is
  `` `(max-width: ${em(767.98)})` ``, **not** a plain `(max-width: 768px)` —
  Mantine's `sm` breakpoint (the nav shell's own CSS, `AppShell.Navbar`'s
  `breakpoint="sm"` among others) resolves to `min-width: 48em`/768px
  exactly, so a JS query that's inclusive of 768px would disagree with that
  CSS at the exact boundary (CSS: desktop; JS: mobile, both true at once).
  `em(767.98)` lands a hair under 48em instead, so the two can never both
  match at the same width . `index.css`'s iOS-input-zoom fix uses the same
  `767.98px` value for its own media query, for the same reason — keep
  both in sync if this breakpoint ever changes. The
  `getInitialValueInEffect: false` option matters too: Mantine's hook
  otherwise returns a default value on the first render and only corrects
  itself one render later inside a `useEffect`, which would flash the
  desktop layout on a phone for a frame — this app is pure CSR (no SSR), so
  reading `window.matchMedia` synchronously on the first render is always
  safe and skips that flash entirely. Anything that needs the viewport width in JS reuses this — never a fresh media query.
- **iOS input zoom**: Safari zooms the whole page in when a tapped input's
  font-size is under 16px, and Mantine's default `sm` inputs render at
  14px. `index.css` bumps every editable field to 16px below the
  `767.98px` breakpoint only (desktop keeps Mantine's own sizing) via three
  classes confirmed empirically against this app's actual rendered markup,
  not assumed from Mantine's docs: `.mantine-Input-input` (every field
  built on the base `Input` component — `TextInput`, `NumberInput`,
  `Select`, `Autocomplete`, `Textarea`, and every `@mantine/dates` input,
  which all reuse the same component under the hood), `.mantine-
  PillsInputField-field` (`MultiSelect`/`TagsInput`'s own typing field — a
  different internal component, so it doesn't carry `Input-input`), and
  `.mantine-PasswordInput-innerInput` (`PasswordInput` renders its field as
  its own "innerInput" part rather than reusing `Input-input` either).
  Checkbox/Radio inputs are excluded — nothing to type into, no zoom risk.
  Deliberately not a disabled-zoom viewport meta (`user-scalable=no`/
  `maximum-scale=1`) — that breaks pinch-zoom accessibility for everyone,
  not just this one input-focus case.
- **Prefer Mantine's `hiddenFrom`/`visibleFrom` props, or a component's own
  native per-breakpoint config, over `useIsMobile()`** wherever a plain CSS
  show/hide is enough — pure CSS can never flash, since the browser
  resolves it before paint, with no React render involved at all. `Layout`
  itself needs no JS breakpoint check whatsoever: `AppShell`'s `navbar`
  prop has a real per-breakpoint `collapsed: { mobile, desktop }` config
  (hidden entirely below `sm`, no burger toggle, no React state), the
  header's `UserMenu` is wrapped in `visibleFrom="sm"`, and the footer
  (which has no equivalent per-breakpoint `collapsed` config of its own —
  just a plain boolean) is instead given a **responsive height** object
  (`{ base: <height>, sm: 0 }`) so it collapses to zero through the exact
  same breakpoint CSS `navbar.breakpoint` uses. Never drive a shell piece's visibility from `useIsMobile()`: two different visibility mechanisms for the same boundary can disagree right at it (at exactly 768px both the sidebar and the tab bar would show); one mechanism can't. (A 0-height footer
  still needs an explicit `overflow: hidden` — a 0-height box doesn't clip
  its children by default, so the tab labels' own intrinsic line-height
  otherwise peeks out below the page on desktop.)
- **Content width:** every authenticated page's content stops at
  `--app-content-max-width` (1440px), defined once in `index.css` `:root` and
  applied once in `Layout`: a `.app-content` wrapper (max-width plus
  `margin-inline: auto`) inside `AppShell.Main`, around the email banner and the
  `Outlet`. So a new page gets it without doing anything, and no page sets its
  own `Container`, `size` or max width. Main's `padding="md"` stays outside the
  cap; the header, the sidebar and the tab bar stay full width; modals and
  drawers portal out and keep their own sizes. The cap first bites at about
  1692px of window width (220px sidebar + 32px padding + 1440), so phones,
  tablets and laptops never see it. Outside it is the plain body background, no
  border or panel. Fades (TileRow, home's bike row) and sticky bars are
  positioned inside their own boxes, so they follow the content edges.
  `--app-readable-width` (720px) is the one narrower inner limit, for a form page
  or a block of prose (Settings' form sections, descriptions and notes); never
  for a list, a `TileRow` or a chart. There's no full-width opt-out: a wider
  variant would need a per-route signal (a route `handle` read in `Layout`) and
  nothing needs it yet.
- **`frontend/src/components/navDestinations.ts`** is the single config
  array every nav surface reads from — `NAV_DESTINATIONS` (path, label,
  a `@tabler/icons-react` icon, an optional `tab: true` flag, and an optional
  `badge` key), in the desktop sidebar's own display order. `TAB_DESTINATIONS` (built from a
  separate `MOBILE_TAB_ORDER` path list — the tab bar's own order,
  Home/Bikes/Activity/Components, isn't the same as the sidebar's) and
  `MORE_DESTINATIONS` (everything without `tab: true`) are both derived
  from the one array, never a second hand-maintained list. Adding a page
  later means adding one entry here and deciding whether it's a tab or
  goes in the mobile "More" sheet — the sidebar always shows all of them.
  `isDestinationActive(destination, pathname)` is the one active-route
  rule every surface uses: exact match for `/` (Home), prefix match for
  everything else — so `/bikes/:id`/`/bikes/:id/setup` highlight Bikes,
  `/components/:id` highlights Components, and `/settings/*` (Settings →
  Strava included) highlights Settings, with no per-item overrides.
- **Strava lives in Settings.** The old top-level Strava page is Settings → Strava
  (`/settings/strava`, `pages/settings/StravaPage.tsx`, the first section): the
  connection card, four tiles, then the Gear and Rides tabs (`?tab=gear|rides`,
  `&gear=<id>`), described in `docs/strava.md` ("Settings → Strava"). Every link goes through `stravaSettingsPath`
  (`utils/stravaPaths.ts`); there's no `/strava` route or redirect. Account → Sign-in
  methods still lists the Strava *sign-in* identity separately: unlinking it there
  removes the `UserIdentity` only, so sync (the `StravaCredential`) keeps working.
- **Settings' sections are one config:** `pages/settings/settingsSections.ts`'s
  `SETTINGS_SECTIONS` (key, path, label, icon, group, optional `badge`, description),
  in order and grouped by `SETTINGS_GROUPS`:
  - Sync: Strava;
  - Tracking: Component categories, Service types, Bike types, Service alerts;
  - You: Appearance, Account.

  The desktop section menu, the phone section list and each page's header all read
  it, so adding a section is one entry and one route. "Service alerts"
  (`/settings/service-alerts`, `ServiceAlertsPage`, the `NotificationSetting` row)
  was "Notifications". There's no redirect from `/settings/notifications`.
- **`SettingsLayout`** picks the frame from `useIsMobile()`, whose synchronous first
  read means no flash of the wrong one:
  - **Desktop and tablet:**
    - The page header is "Settings" with the dimmed line `SETTINGS_TAGLINE`.
    - Then `SettingsSectionMenu` (`components/settings/`), a
      `<nav aria-label="Settings sections">`:
      - group labels;
      - 40px React Router `NavLink`s, whose `aria-current="page"` drives the
        active style (the panel surface, a border, semibold);
      - Strava's `navBadgeCount` as an orange pill.
    - The menu and the section share a wrapping flex row (menu `1 1 220px`, max
      240px; section `999 1 560px`), so the menu stacks above the section before
      the phone breakpoint.
    - `/settings` (`SettingsIndex`) redirects to the first section.
  - **Phone:**
    - `/settings` is `SettingsSectionList`:
      - a featured Strava card, with the connection line and an orange issue line
        and border when gear or rides need a decision;
      - the Tracking and You groups as cards of 56px rows, each with an icon, a
        label, its current value and a chevron;
      - the You group ends with Sign out (`useSignOut`, the same action as the
        user menu and the More sheet).
    - A section page shows no menu, only a 44px "‹ Settings" back link above it.
      The one exception is Bike types' editor (`?type=`), a second screen, whose
      link is "‹ Bike types" (`settingsBackLink`).
    - The More sheet's Settings entry (`/settings`) opens the list.
- **The phone list's values** (`settingsSectionList.ts`, each blank until its query
  loads) come only from queries that are already cached or small per-user lists:
  - **Strava card:** `GET /strava/status`, already mounted by `Layout`. Its
    `last_synced_at`, `attention_count` and `unmapped_gear_count`
    (`StravaGear.unmapped_for`) give the connection and issue lines.
  - **Component categories:** `useAllCategories` (`component_category_settings`).
  - **Service types and Bike types:** their list queries.
  - **Service alerts:** `notification_settings` ("On · 5%" / "Off").
  - **Appearance:** `useMantineColorScheme`, which is local.
  - **Account:** `['me']`, for the email.
- **Every section page starts with `SettingsPageHeader`**
  (`components/settings/SettingsPageHeader.tsx`, `section` key and an optional
  `actions` slot, e.g. "Add type"). It shows the section's title and description
  from the config, and is the page's only heading.
- **Nav badges:** a destination's `badge` (only `'stravaAttention'`, on Settings)
  shows a count via `navBadgeCount` -- beside Settings in the sidebar and the More
  sheet, on Strava in Settings' section menu, and summed on the mobile More
  tab's icon (`moreTabBadgeCount`); hidden at 0 and when Strava isn't connected. The
  count is `GET /strava/status`' `attention_count` (`StravaActivity.needs_attention_for`,
  the same definition as the Rides tab badge and Home's sync strip), read through
  `useNavBadgeSources` from the `['strava', 'status']` query `Layout` already mounts,
  so it costs no extra request; the `gear` invalidation group (ride ignores, gear
  decisions, sync completion) refreshes it with the tab badge.
- **Mobile's "More" sheet** (a bottom `Drawer`, opened by the tab bar's
  fifth slot) lists `MORE_DESTINATIONS` plus two items that aren't nav
  destinations at all — "Account settings" (a direct link to
  `/settings/account`) and "Sign out" (an action, not a route) . The More tab itself shows
  active whenever the current route matches any `MORE_DESTINATIONS` entry
  (via the same `isDestinationActive`), and tapping any item inside the
  sheet closes it.
- **The iPhone home indicator**: `index.html`'s viewport meta carries
  `viewport-fit=cover` (required before `env(safe-area-inset-*)` resolves
  to anything on iOS at all — without it every inset reads as `0`). The
  tab bar's own height is a `calc()` of a fixed content height plus
  `env(safe-area-inset-bottom)`, which is what `AppShell` reads to reserve
  the right amount of bottom padding under page content automatically —
  the inset itself is applied as the footer's own `padding-bottom`, below
  the fixed-height tab row, not stacked on top of it.
- **`frontend/src/components/AppModal.tsx`** is the one shared wrapper every form modal renders through — **new modals must
  use this instead of Mantine's `Modal` directly.** On mobile it goes
  `fullScreen` with a slide-up transition (every modal is easier to use
  that way on a phone, and the `size="xl"` ones — `BatchServiceModal` and
  `CategoryServiceRequirementsModal` — are
  cramped otherwise); desktop keeps each modal's own `size` exactly as
  before. Mantine's own Modal header is already `position: sticky; top:
  0` unconditionally, so close stays reachable above a long scroll with
  no extra work. An optional `footer` prop (adopted by
  `BatchServiceModal` and `MaintenanceEventFormModal`, the two modals
  with one clear primary submit/cancel row) renders that row `position:
  sticky; bottom: 0` — respecting `env(safe-area-inset-bottom)` — on
  mobile, inline exactly as before on desktop.
  `CategoryServiceRequirementsModal` has no such single row (it's a
  management surface — a scrollable list of templates, each
  independently editable — not one form), so it doesn't use `footer`;
  its own two nested sub-forms (new template, apply-to-components) each
  sticky their *own* action row the same way via a local
  `StickyMobileActions` helper instead. `BatchServiceModal`/
  `CategoryServiceRequirementsModal` additionally only mount `AppModal`
  (and everything inside it) while actually open — unlike every other
  modal, their content owns a live per-instance query
  (`useServiceableComponents`, the templates list) not worth keeping
  alive just to animate a close, so closing them is an instant unmount
  with no exit transition; every other modal's `AppModal` stays mounted
  through `opened` flipping to `false` so its close transition can play.
- **Date pickers on mobile**: `frontend/src/components/
  MobileDatePickerDefaults.tsx` (wraps `<App/>` in `main.tsx`, nested
  inside the outer `MantineProvider`) sets `dropdownType="modal"` on
  every `DatePickerInput`/`DateTimePicker` below the mobile breakpoint —
  a popover-anchored dropdown clips or gets pushed off-screen inside an
  `AppModal` that's gone `fullScreen`, since there's no sensible anchor
  point left. It's a *nested* `MantineThemeProvider`, not a plain
  `createTheme()` call like `main.tsx`'s own `DateTimePicker` format
  defaults, specifically because it has to react to `useIsMobile()` —
  Mantine's theme `components` defaultProps mechanism is otherwise a
  static object, not responsive to viewport size. `DateInput` (9 usages)
  is deliberately excluded — unlike `DatePickerInput`/`DateTimePicker`,
  it doesn't extend `PickerInputBase` and has no `dropdownType` prop at
  all in this Mantine version; swapping those 9 usages to
  `DatePickerInput` just to gain modal mode would trade `DateInput`'s
  direct-keyboard-entry typing for a click-to-open-calendar UX, a real
  behavior change, not a drop-in — left as a plain popover on mobile
  instead.
- **Touch targets**: any small tappable element in a
  place a phone user actually taps gets a `MOBILE_TAP_TARGET_STYLE`
  (`frontend/src/utils/touchTarget.ts`, `minHeight`/`minWidth: 44` via
  `inline-flex` centering, so it grows the tappable box without changing
  the element's own visual size) — gated behind `useIsMobile()` wherever
  the same element also renders on desktop (the dashboard `BikeCard`'s
  bike-name link and "Log service" button, `UpNextRow`'s "Log
  service" button, the bike page's Up next Log service), or applied
  unconditionally in a component that only ever renders on mobile.
- Every route under `Layout` either is a top-level `NAV_DESTINATIONS`
  entry, a settings section reachable from the desktop section menu or
  the phone section list (each phone section has a "‹ Settings" back link), or already has a visible "Back to…" link
  (`BikeDetail`, `ComponentDetail`, `BikeSetup`) — confirmed deliberately,
  since an installed PWA has no browser back button to fall back on.

## Settings pages

The tracking sections, Account and Appearance under Settings (Strava has its own,
`docs/strava.md`). Each opens with `SettingsPageHeader`
(on a phone its actions become a full-width button) and ends with a dimmed note.
Tags are `SettingsChips`: `TagChip` is a neutral pill, and `AllChip` is the dashed
"all"/"none" pill.

**Width** (inside the app's content cap, "Layout and navigation"): on desktop the
section menu (220–240px) and the section body sit together inside the 1440px cap.
A form section (Account, Appearance, Service alerts) stops at
`--app-readable-width`, header included, so its Save stays beside the form. A list
section (Strava, Component categories, Service types, Bike types' list and editor)
uses the body's full width. `SettingsPageHeader`'s description and the dimmed
notes stop at the readable width everywhere.

- **Component categories** (`ComponentCategorySettingsPage`,
  `components/settings/categories/`): a `DataList` with one row per category in
  `useAllCategories()` order.
  - **Row:** the name (a Custom chip for a custom category), the non-retired part
    count (`partCountsByCategory` over the Components list, `componentState`'s
    rule), the three `Switch` columns, the requirement names, and a chevron
    (`aria-expanded`).
  - **Switches** (Tracked / Several at once / Rotates) save on toggle, through the
    same `PATCH /component_category_settings/:category`. The old staged table
    with one Save is gone. Untracked rows are dimmed but stay editable.
  - **One row opens at a time, kept in `?open=<category>`**
    (`categorySettingsPath`; Service alerts links here). The open row shows its
    requirements (interval, satisfiers, Edit), + Add service requirement, the
    defaults for new parts (ride context and brands), and the alert setting
    (`categoryAlertLine`). Those last two each edit inline with their own Save.
  - **Add category** opens a small modal: the same slug rule, created at once with
    the defaults.
- **Service types** (`ServiceTypesPage`): the search and category filter
  (`filterServiceTypes`), then a `DataList` whose rows open `ServiceTypeEditModal`.
- **Bike types** (`BikeTypesPage`, `components/settings/bikeTypes/`): a list of
  types beside an editor for the selected one, with no modal.
  - **Layout:** a wrapping flex row, with the list at `1 1 220px` (max 280px) and
    the editor at `999 1 420px`, so the editor stacks under the list when the
    window is narrow.
  - **The list** (`BikeTypeList`) is alphabetical (`sortBikeTypes`). Each row is
    a React Router link to `?type=<id>`, at least 56px tall, with
    `aria-current` on the selected one:
    - The name, and a dimmed line (`listSubline`): "7 parts · Libre CR/DL",
      "3 parts · 2 bikes" or "9 parts · no bikes yet".
    - "Parts" counts only the preset's *trackable* categories (`checkedCount`),
      the same number as the editor's count.
    - The list shows the saved name, so it doesn't re-sort until a rename saves.
  - **Links, not a listbox:** on desktop the links `replace` and keep the scroll
    position, so Back leaves the page; on a phone they push.
  - **Selection** (`selectBikeType`): `?type=` when it names a type. Otherwise
    desktop selects the first type (without rewriting the URL), and a phone
    shows the list.
  - **The editor** (`BikeTypeEditor`, keyed by id):
    - **Name.**
    - **"Used by"** (`usedBy`/`usedByText`, non-retired bikes): one or two
      bike names, each linked; "Used by 3 bikes"; or "No bikes use this type
      yet".
    - **Categories:** "Pre-check on setup · 7 of 12" with Check all and Clear
      all, then a grid of checkbox tiles (real `<label>`s). The grid holds the
      trackable categories only (`trackableCategories`), in
      `useAllCategories()` order. A checked tile uses the
      `--mantine-primary-color-light` tint, the same as a selected toolbar
      pill.
    - **Footer:** Delete type, and the save status.
  - **Saving as you go** (`useBikeTypeAutosave`):
    - **Categories:** the checkboxes are optimistic. A burst of clicks goes out
      as one PATCH of the full `default_categories`, 500 ms after the last
      click (`createDebouncedSaver`: one request in flight, then at most one
      follow-up). Each array is built from the *stored* one (`toggleCategory`,
      `checkAll`, `clearAll`), so a category untracked since the preset was
      made survives. A failure rolls back to the last saved array. A pending
      change is flushed on unmount, so switching type doesn't drop it.
    - **The name** saves on blur or Enter. `validateBikeTypeName` checks it
      inline first: "Enter a name", or "That name's already taken. Try
      another." for a case-insensitive duplicate. An invalid name is never
      sent. Escape reverts.
    - **Status:** "Saved · only affects bikes you set up from now on",
      "Saving…", or a red "Couldn't save. Try again", where "Try again"
      resends what failed.
  - **Add bike type** creates the type at once as "New bike type" (made unique
    by `uniqueNewName`) with no categories, then opens it with the name
    selected (router state `focusName`).
  - **Delete type** uses `confirmDelete` with `deleteMessage`, e.g. "Libre CR/DL
    uses this type. It keeps its parts and loses the type." Afterwards the next
    type is selected, or the previous one if it was last
    (`selectionAfterDelete`).
  - **No types:** the shared `EmptyState` (`components/EmptyState.tsx`) with
    Add bike type.
  - **Phone:** two screens. `/settings/bike-types` is the list, with Add as the
    header's full-width button. `?type=<id>` is the editor alone, with tiles
    one or two per row at 44px and Delete stacked under the status.

- **Service alerts** (`ServiceAlertsPage`): three panels.
  - **Show service alerts.**
  - **Warn me early:** the threshold, with the live example (`serviceAlertExample`).
  - **Categories with their own setting:** `categoryOverrides`.

  Save sits in the header.

- **Account** (`AccountPage`, `components/settings/account/`): four `<section>`
  panels.
  - **Profile:** name and email; the email status beside its label (`emailStatus`).
  - **Password:** Change or Set password. The form is in a modal (it was inline).
    There's no "Last changed" line, because no password timestamp is stored.
  - **Sign-in methods** (`signInRows`): Link or Unlink. Unlink is disabled with a
    tooltip on the last way to sign in.
    - Google shows only when already linked, since its sign-in isn't built.
    - Strava's row has no ride-sync note, because its sign-in identity and the
      sync credential are separate records (`docs/auth.md`).
  - **Delete account:** a red-bordered panel with today's `confirmDelete` /
    password re-auth.
- **Appearance** (`AppearancePage`): the Theme panel (`ThemeCards`, see "Theming").
  The choice is stored per device; three cards to a row on a phone.

The phone layouts reuse each list's stacked `DataListRow`s: category rows expand
on tap, with the switches as labelled rows inside. Tap targets are 44px
(`MOBILE_TAP_TARGET_STYLE`).

## PWA

Installable (`manifest.webmanifest`, home-screen icons, standalone
display) so the app can be added to a phone's home screen and launch
without browser chrome — no offline support or push notifications yet;
both are deliberately deferred (no service worker in this app at all).

- **`frontend/public/manifest.webmanifest`**: `name`/`short_name`,
  `start_url`/`scope` both `/`, `display: "standalone"`. `background_color`
  and `theme_color` are both the **dark-mode body color**
  (`theme.colors.dark[7]`, `#0A0A0A` — see "Theming" above), not the icon
  artwork's own `#0F3B3A` teal background, so an installed app's splash
  screen matches the page underneath it rather than the icon's own frame.
- **`frontend/public/icons/`**: `icon-192.png`/`icon-512.png` (full-bleed
  standard icons, `purpose: "any"`), `icon-maskable-512.png` (the same
  artwork shrunk to 80% on the same background — Android's masked-icon
  shapes crop into the full-bleed canvas, so maskable art needs that
  margin to avoid losing content at the edges, `purpose: "maskable"`),
  `apple-touch-icon.png` (180×180, iOS's own icon, no manifest support
  needed for it), `favicon-32.png` (the browser-tab icon).
- **`index.html`**: links the manifest and both icons; iOS has no native
  manifest support at all, so the actual "launches standalone, no Safari
  chrome, right name/icon" behavior on iOS comes entirely from
  `apple-mobile-web-app-capable`/`apple-mobile-web-app-title`/
  `apple-mobile-web-app-status-bar-style` metas (plus `mobile-web-app-capable`,
  the non-prefixed equivalent other engines have since adopted — both are
  kept since iOS still only honors its own prefixed one).
  `apple-mobile-web-app-status-bar-style` is `"black"`, not
  `"black-translucent"` — translucent would let page content draw under
  the status bar, which needs `env(safe-area-inset-top)` handling the app doesn't do (only the tab bar's bottom inset is handled — see
  "Layout and navigation" above); opaque `"black"` keeps the status bar
  reserving its own space instead. Two `theme-color` metas, one per
  `prefers-color-scheme`, match `main.tsx`'s light (Mantine's default
  white) and dark (`#0A0A0A`) body colors exactly, same reasoning as the
  manifest's own `background_color`/`theme_color`.
- **iOS standalone auth caveat — to test once deployed** (this can only
  really be verified on the real deployed custom domain over HTTPS, not
  locally): an installed (standalone) iOS PWA keeps its own cookie jar,
  separate from Safari's. Expected behavior per sign-in path, to confirm
  once there's a real deployment:
  - **Email/password** (`/login`): works normally — it's a same-origin
    form POST, never leaves the PWA's own webview, so the session cookie
    lands exactly where it's set.
  - **Strava/Google OAuth**: the redirect to the provider's own domain and
    back may open in an in-app browser sheet (`SFSafariViewController`)
    rather than staying inside the installed app's own webview, depending
    on iOS version and how the link was activated — if so, the callback's
    `Set-Cookie` may land in that sheet's own storage, not the PWA's,
    leaving the PWA looking signed-out even though the browser sheet
    itself shows a successful callback. Needs a real-device check; if this
    bites, the fix is almost certainly on Strava/Google's end (can't
    control how iOS chooses to present an external-domain redirect from
    inside a standalone web app), not something this app's code can patch
    around.
  - **Email verification / password reset links**: these arrive in an
    email client, so tapping one opens Safari (or whatever the system
    default browser is), never the installed PWA directly, regardless of
    platform — by design, not a bug to fix; the resulting session lives in
    Safari's own storage, separate from the PWA's.

