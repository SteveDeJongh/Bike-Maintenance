# Service requirements, alerts, and batch service logging

> Reference material split out of CLAUDE.md. A quoted cross-reference such as "see \"Strava integration\"" names a `##` section heading; CLAUDE.md's "Further docs" list says which docs/ file holds each heading.

## Service intervals and maintenance alerts

User-defined "this comes due every N km / N hours / N months, cleared by one or
more service types" tracking. Recording a service means creating
a `MaintenanceEvent` of that type — nothing is stored as a counter, progress is
always computed from event history, same as `Component#distance_since` above. See
the `ServiceType`/`CategoryServiceRequirement`/`ComponentServiceRequirement`/
`ServiceRequirementSatisfier`/`NotificationSetting`/`ServiceAlertDismissal` bullets
above for the data model; this section covers how status gets computed and
surfaced. The requirement/satisfier model exists to support alternative services that
clear the same requirement at different allowances (a 500 km hot wax or a 250 km
drip wax both satisfy "Chain lube"), a service that also clears a smaller one (a
200 h fork service resets a 50 h one too), calendar/moving-time dimensions, and
ride-filtered counting.

- **The due-point algorithm** (`Maintenance::RequirementStatus#call`) computes
  status independently per **active dimension** (distance/moving_time/calendar —
  whichever of a requirement's effective thresholds are actually set; more than one
  can be active at once, e.g. "50 hours or 1 year"). For each dimension, the
  **candidates** are every `MaintenanceEvent` on the component whose service type
  is one of the requirement's effective satisfiers, plus one **synthetic fallback
  point** at position 0 (dated at the component's baseline — its first
  assignment's `started_at`, else `acquired_on`) whose implicit allowance is the
  dimension's own effective threshold — this is what makes "no satisfying event
  yet" fall out of the *same* formula with no special case: due = 0 + threshold,
  i.e. today's plain fraction. The **due point** is the `MAX`, over every
  candidate, of `(that candidate's position on this dimension) + (that candidate's
  own resolved allowance for this dimension)` — because it's a max, an
  earlier/shorter service (a drip wax logged shortly after a hot wax) can never
  pull the due point earlier; a later, real service that legitimately buys further
  out still moves it forward, even past an earlier candidate's own due point. The
  **setting event** is whichever candidate produced that max (`nil` for the
  synthetic point — "no real service logged yet"); ties prefer the later one.
  Position, for distance/moving_time, is cumulative ride-filtered (the component's
  own `ride_context` ∩ the requirement's `ride_filter`) distance/moving_time up to
  and including that candidate's timestamp; for calendar, it's just the
  candidate's own date, and its due point is `date.advance(unit => amount)` using
  **that specific candidate's own** resolved calendar allowance (which can differ
  in unit from the requirement's own stated one — e.g. a satisfier that only buys
  6 months toward a 1-year requirement) — `Date#advance` handles mixed units and
  end-of-month clamping for free (Jan 31 + 1 month → Feb 28/29), confirmed standard
  Ruby/Rails behavior, not something this app implements. `driving_dimension` is
  whichever active dimension has the highest fraction-used (ties broken distance >
  moving_time > calendar, arbitrary but fixed); `status` is the worst of
  due/warning/ok across *every* active dimension, same `warning_threshold_percent`
  rule as before, generalized from two dimensions to three.
- `Maintenance::BatchedPositionQuery.call(user)` batches the distance/moving-time
  position lookups above across a whole user's requirements in one SQL pass (the
  calendar dimension needs no SQL — it's plain `Date` arithmetic over timestamps
  already in hand). Two phases: (1) in Ruby, from one cheap
  `MaintenanceEvent.group(:component_id, :service_type_id).maximum(:performed_at)`
  aggregate, find each requirement's **bounding cutoff** — any candidate event
  strictly before the most recent occurrence of the satisfier with the *largest*
  resolved allowance on a given dimension is provably dominated (its own due point
  can never exceed that satisfier's) and excluded entirely, so only a handful of
  recent events (usually one long-lived service plus a few short-lived ones since)
  ever need a real position computed; a requirement with two active numeric
  dimensions uses one shared, more conservative cutoff (the earlier of the two)
  rather than two independent ones. (2) One SQL pass over exactly the remaining
  checkpoints — a small Ruby-built `VALUES` list of `(requirement, checkpoint_at)`
  pairs (every bounded-in candidate event, plus "now") — joined to
  `component_assignments ⨝ strava_activities` the same windowed way every other
  batched query in this codebase already does, intersected with **both**
  `Maintenance::RideContextSql.predicate` (the assignment's own `ride_context`) and
  the new `Maintenance::RideFilterSql.predicate` (the requirement's `ride_filter`,
  reusing `RideContextSql`'s own indoor/outdoor predicates rather than redefining
  the indoor rule a second time) — an `AND`, which is what makes `ride_filter`
  narrow what `ride_context` already admits and never widen it, by construction.
  `.for_component(component)` (the component detail page) and `.for_user(user)`
  (everything else: banners, Dashboard, table columns) both go through
  `BatchedPositionQuery` — one implementation, not two separate per-component vs.
  per-user code paths that could drift apart; `.for_component` just calls it scoped
  to the component's own user and filters the result down to that one component's
  requirements afterward. `.worst_status_by_component(user)`/
  `.worst_result_by_component(user)` reduce `.for_user`'s results to one
  status/`Result` per component (due > warning > ok, ties broken by the higher
  `fraction_used`) for the `service_status` table column and the Dashboard's own
  per-component display; `results:` takes an already-loaded `.for_user` list. A component with no
  enabled requirement has no entry — rendered as a dash, not an `ok` badge.
- `strava_activities.moving_time` is nullable with no backfill for rows synced
  before it was added (`20261015223545_add_analytics_fields_to_strava_activities`)
  — `SUM()` already silently skips nulls, matching every other `moving_time`
  consumer in this app, but a moving-time requirement under-counts historical
  rides until the user runs a full Strava refresh (see "Strava integration" below)
  to backfill it; not fixed as part of this feature.
- Banner eligibility (`Result#banner_eligible?`) is stricter than just "not ok": the
  component must be currently installed (an assignment with `ended_at: nil`), not
  retired, have notifications enabled for its category
  (`NotificationSetting.effective_for`), and not be currently suppressed by a
  `ServiceAlertDismissal`. Ineligible requirements still compute and show a real
  status everywhere else (component page, table columns) — eligibility only gates
  the banners.
- API: `ServiceTypesController`, `CategoryServiceRequirementsController` (plus
  `POST .../:id/apply`), `ComponentServiceRequirementsController` (plus `POST
  .../apply_defaults`), `ServiceRequirementSatisfiersController` (nested under
  either owner for `#create`/`#reorder` — `PATCH .../satisfiers/reorder` takes the
  owner's complete, reordered satisfier id list or the whole request is rejected —
  flat `/service_requirement_satisfiers/:id` for `#update`/`#destroy`; a create or
  reorder against a **linked** `ComponentServiceRequirement` is rejected outright:
  "Linked requirements use their template's satisfiers — edit the category default
  instead"), `NotificationSettingsController` (singleton, upsert like
  `TableViewPreference`), `MaintenanceAlertsController#index` (`GET
  /maintenance_alerts`, banner-eligible statuses only), `ServiceAlertDismissalsController`
  (`#create`, `#dismiss_all` with an optional `status` param). Both the index and
  `dismiss_all` take optional `bike_id`/`component_id` filters, applied *after*
  banner-eligibility, via the one shared
  `Maintenance::RequirementStatus.banner_eligible_for_user(user, bike_id:, component_id:)`
  — so a scoped banner's "dismiss all" can never touch anything the matching index
  call didn't itself show. Unscoped (every alert at once) still works for backwards
  compatibility, but the frontend never calls either endpoint that way now — see
  below. Every alert also carries `requirement_name`, `setting_event`
  (`{id, service_type_name, performed_at} | nil`) and a raw, unformatted
  `setting_position` (meters/seconds/a date string, matching `driving_dimension` —
  the backend never pre-formats this into a sentence, same API-returns-raw-values
  convention as everywhere else) alongside `bike_ids`: every bike the component
  currently has an active (`ended_at: nil`) assignment on — usually one, but a
  category with `allows_multiple_assignments` can have the same component mounted
  `indoor_only` on two bikes at once, and that alert belongs on both bikes' pages,
  unfiltered by whichever `bike_id` the request happened to scope to.
  `ComponentsController#show` includes every enabled-or-not requirement's full
  computed status (`service_requirements`, including its resolved `satisfiers` and
  `setting_event`/`setting_position`); `ComponentsController#index` and
  `BikesController#show` (per installed component) include just the batched
  `service_status` summary.
- Frontend: `MaintenanceAlertBanners` takes a required `scope` prop
  (`{ bikeId } | { componentId }`, `types/models.ts`'
  `MaintenanceAlertScope`) and renders on `BikeDetail`/`ComponentDetail` only, just
  below the page title — not in `Layout.tsx`, which doesn't render it at all. The
  Dashboard's "Up next" panel (see "Dashboard" below) is the app-wide
  overview; these two banners are the equivalent, scoped detail. A red "due" list
  and a collapsed-by-default yellow "warning" count, each item linking to its
  component with a "dismiss until next sync" control, each banner with its own
  "dismiss all" (scoped to both that banner's own status *and* the page's
  `bikeId`/`componentId`, via `useDismissAllServiceAlerts(scope)` — so dismissing
  the due banner on one bike never also clears warnings, or another bike's alerts).
  No modals/toasts. On `ComponentDetail` (where the component is already named by
  the page) each item reads just `"{requirement name} — {status}"` rather than
  repeating the component label, and the banner title counts services rather than
  components, since every item there is already the one known component; on
  `BikeDetail` both stay `"{component label} — {requirement name}"` and the
  components-count title, unchanged from before this scoping existed.
- **Settings → Component categories** lists each category's templates by name,
  and its expanded row shows each one's interval (`formatRequirementInterval`:
  "Every 200 km", or every set dimension joined with "or"), its satisfiers, and
  Edit, which opens `CategoryServiceRequirementsModal` on that template
  (`editRequirementId`). "+ Add service requirement" opens it on the new form
  (`startCreating`). The modal is `CategoryServiceRequirementsModal.tsx` (one
  template per row — name; three threshold inputs, km/hours/calendar amount+unit,
  each independently clearable, ≥1 required; a `SegmentedControl` for
  `ride_filter` with a dimmed "Calendar time keeps counting on indoor rides" note
  next to the calendar field whenever the filter isn't "all"; an ordered
  "Satisfied by" list — `SatisfiersEditor`/`SatisfierRow`, a `ServiceTypePicker`
  with inline create plus per-dimension allowance override inputs only shown for a
  dimension the requirement actually has, each with a "same as requirement"
  placeholder when unset, reorder via up/down `ActionIcon`s wired straight to
  `PATCH .../satisfiers/reorder`, remove disabled on the last satisfier; the
  apply-to-components checklist, deduped by "already linked to this template," not
  by service type) . A brand-new template's satisfiers are collected
  locally as drafts (`DraftSatisfierRow`) and submitted together with the template
  in one transactional create call, so "at least one satisfier" is never left with
  a gap. These pieces (`SatisfiersEditor`/`SatisfierRow`/`DraftSatisfierRow`, the
  unit conversion helpers, the `CALENDAR_UNIT_OPTIONS`/`RIDE_FILTER_OPTIONS`
  constants) live in `frontend/src/components/forms/serviceRequirementHelpers.ts`
  (plain functions/constants) and `serviceRequirementShared.tsx` (components —
  split into two files only so the JSX one satisfies react-refresh's
  "components-only export" rule) and are reused as-is by `ComponentDetail`'s own
  custom-requirement editor below — "Custom requirements edit satisfiers inline
  with the same editor as Settings" is implemented literally as shared code, not a
  second copy.
- **The component page's Service intervals** (`ComponentIntervalsSection`, "Component
  page" in `docs/frontend-ui.md`) are the one place a component's intervals are edited.
  It has a grid row per interval (enabled or not, so one can be re-enabled in place):
  - the name, a status chip and a "Custom" tag;
  - the rule (`requirementRuleText`: thresholds joined with "or", the satisfiers'
    service types joined with "or", and "outdoor/indoor rides only" when `ride_filter`
    narrows counting);
  - a wear bar on the driving dimension with "196 / 200 km since Drip wax";
  - what's left (`formatDrivingRemaining`) and "Last done …".

  The edit button opens `EditServiceIntervalModal` for a **linked** row (overrides of
  the three thresholds and `ride_filter`, with "Reset to default"), or expands the
  inline `CustomRequirementEditor` for a **custom** one (name, thresholds,
  `ride_filter`, plus the shared `SatisfiersEditor`). The ⋯ menu holds:
  - **Log <service>** for each satisfier. Before opening `MaintenanceEventFormModal`,
    `confirmLogService` checks whether that service type also clears another of the
    component's requirements and, if so, confirms first ("This also clears: Fork
    50h"). With nothing else to name, it logs straight away.
  - Enable/Disable;
  - the category's notifications on/off;
  - Dismiss until next sync;
  - Delete.

  **The Edit … override modal** (linked rows; the override model itself is in
  "The override model for linked requirements" in `docs/data-model.md`). The
  form starts from the **effective** values, what's actually in force, so the
  Di2 battery's default opens as 1000 km and 6 months, not blank. On save,
  `buildOverridePayload(form, template)` (`forms/editOverrideModel.ts`) maps each
  dimension: blank where the template has it → `*_off: true`, value `null`; blank
  where it doesn't → `null`, flag off; same as the template → `null` (keeps
  inheriting, so later template edits still flow through); different → that
  value. The ride filter follows the same "same as template → `null`" rule. With
  no template (deleted), every blank is `null` with its flag off. Under each
  blanked field the template has, a dimmed "Off for this component (default:
  1,000 km)" (`offHints`) says what saving will do. "Reset to default" sends
  every override `null` and every flag `false`. The row's rule text reads the
  effective values, so a dimension that's off simply drops out, and a linked row
  with any override or flag shows an outline "Overridden" badge beside its name.

  The installation modal (`AssignmentDetailModal`) only *shows* a current
  installation's enabled intervals, read-only, and links to the component page.
- **`BatchServiceModal`** (see "Batch service logging" below): rows are one per
  service type across a component's requirements, not one per requirement — see
  that section for the full redesign.

**Known limitation**: sync is still manual (see "Strava integration" below) — until
a scheduler is deployed, a dismissed alert stays hidden only until the user next
presses "Sync now". Calendar-based requirements keep advancing regardless of sync
(calendar position is a plain date calculation), but a dismissal only lifts on a
completed sync or on escalation to a worse status.

**Settings → Service alerts** edits the global `NotificationSetting` (Save in
the page header). The warning threshold is a whole number from 0 to 100, with an
inline error rather than a save. Its example (`serviceAlertExample`) uses the
user's first distance-based template, in the app's category order then name, or
else the first calendar one in days (a month as 30). Its bar turns orange where
`RequirementStatus#compute_status` starts warning: once `pct`% of the interval is
left. The page lists the categories that override either field, each linking to
Component categories with that row open (`?open=<category>`).

**Service-type pickers** (`components/ServiceTypePicker.tsx`, the one picker
everywhere a service type is chosen) take an optional `category`. With one, types
tagged for it come first, then universal types — each alphabetical with a muted
label (the category, or "any") — and everything else sits behind "Show all types
(N hidden)" below a divider, labelled with its own tags; the selected value always
stays visible even when it's filtered out (an old event's type). Ordering lives in
`utils/serviceTypePicker.ts`'s `partitionServiceTypes`. Inline create reads "Create
new type (tagged <category>)", and `useServiceTypeIdResolver`'s
`resolveServiceTypeId(id, name, category)` sends `categories: [category]`. Category
context per site: `MaintenanceEventFormModal` — the form's currently selected
component (its "Other type" pill; `renderTarget` swaps the labelled input for a
custom trigger); `BatchServiceModal`'s "Other service" rows — each row's own chosen
component; `SatisfiersEditor`/`DraftSatisfierRow` — a template's own category
(Settings) or a custom requirement's component category (`CustomRequirementEditor`,
`AddCustomServiceIntervalModal`). The "Log service" split button lists a
requirement's satisfiers, not a general picker, and is unaffected.
**Settings → Service types** lists each type alphabetically with its tag chips
(`SettingsChips`, a dashed "All categories" pill when untagged) and its usage
("28 logged", "resets 1 requirement"), filtered client-side by a search and a
category (`filterServiceTypes`, which takes the pickers' own tagged-plus-universal
rule from `partitionServiceTypes`). A row opens
`ServiceTypeEditModal` (an `AppModal`) to edit or create: inline name validation,
`CategoryTagInput` (chips plus a portalled, flip-aware Mantine `Combobox` over
`useAllCategories()` — no "create category" option), the "Pickers show this type
on …" helper line, a usage box, and Delete only while unused. `['service_types']`
is in both the `history` and `intervals` invalidation groups, so event counts,
requirement counts, and auto-tags refresh after any event, session, requirement,
or satisfier change.

### Service chart

The component page's Service intervals show a chart under the rows: how far the
selected requirement got through each service cycle, over time.

- **Endpoint:** `GET /component_service_requirements/:id/history`
  (`Maintenance::RequirementHistory`). Enabled requirements only; a disabled one 404s,
  like another user's. Raw values: meters, seconds, days and dates.
  - `requirement`: `id`, `name`, `warning_threshold_percent` (the category's
    effective value, from `NotificationSetting.effective_for`), its active
    `dimensions` and `driving_dimension`.
  - `installations`: every assignment, oldest first, with its bike, `ride_context`
    and dates. `baseline_at`, `now` (server time) and `retired_on`.
  - `dimensions`, keyed `distance` / `moving_time` / `days`, each with:
    - `points: [{at, position, used}]`: the baseline, one per counted ride (numeric
      dimensions only), a before/after pair at each reset so the drop is vertical,
      and `now`. Calendar points sit only where the line bends;
    - `cycles: [{start_at, start_position, allowance, setting_event_id, end_at,
      peak_used, late}]`, where `setting_event_id` is null for the baseline;
    - `current: {used, allowance, remaining}`, with `remaining` negative when over.
  - `events`: every satisfying event, with `service_type_name` and, per dimension,
    `position`, `reset` and `since_previous` (null for the first). The Maintenance
    history link is built from these.
- **Why it can't drift from the status.** The rule lives in one place,
  `Maintenance::DuePoint`, and `RequirementStatus` uses it too:
  - the candidates (the synthetic baseline point plus each event with its own
    resolved allowance);
  - the max, with ties going to the later candidate;
  - `walk`, which marks each candidate that raises or ties the running due point as a
    reset.

  `walk`'s last reset is always `winner`'s, so every dimension's final point equals
  what the row shows. The request spec asserts that for every fixture.
  - Counted rides come from `Maintenance::CountedRidesSql`, the assignment window
    plus `RideContextSql` AND `RideFilterSql`, also used by `BatchedPositionQuery`.
  - The baseline is `Component#service_baseline_at`.
  - The driving dimension comes from running `RequirementStatus` over the history's
    own positions.
- **The reset rule.** On each dimension, a service starts a new cycle only when it
  moves the due point. A drip wax right after a hot wax doesn't: it's a hollow marker
  and the line carries on. Each dimension resets on its own. `used` is the position
  minus the setting candidate's position. The guide is that candidate's own allowance,
  so it steps between cycles: a 250 km drip-wax cycle, then a 500 km hot-wax one. The
  warning band runs from `allowance × (1 − warning_threshold_percent / 100)` up to the
  guide, where the status turns "Soon".
- **Queries:** a constant number, however many rides and events there are:
  - the satisfying events;
  - the assignments with their bikes;
  - one ride query with a running `SUM() OVER` window;
  - the notification settings.

  Each event's position is found in Ruby by binary search over the ride rows (rides at
  or before the event count, as in `BatchedPositionQuery`). Time off the bike adds
  nothing, so the line runs flat.
- **`now` is always the server time**, retired or not, matching `RequirementStatus`.
  A retired part's distance line is flat after retirement anyway; its calendar line
  keeps rising, as its status does.
- **Frontend** (`components/component/serviceChart/`):
  - `ServiceChartPanel` holds the header ("Chain lube · km since service"), the
    summary ("4 cycles · avg 200 km · 0 late", or "No service logged yet") and the
    controls:
    - Distance / Hours / Days when more than one dimension is active, starting on the
      driving one;
    - This installation | Lifetime (Lifetime only for a spare or retired part);
    - Hide chart.
  - `ServiceChart` is the lazy-loaded plot, 180px tall (160px on a phone). It's a
    Mantine `LineChart` drawing the used line (primary) and the stepped, dashed guide
    (due colour), with Recharts children for the rest:
    - the warning band per cycle (warning colour);
    - off-bike stretches (dimmed);
    - diamond markers on the axis: filled for a reset, hollow otherwise. Hover, tap
      or focus shows the service, its date, "200 km since the last reset", and
      "Didn't extend the due point" on a hollow one;
    - the current point, labelled "196 km · 4 km left" or "12 km over" in its
      status colour.
  - Lifetime adds a strip above the plot with a band per installation ("Libre ·
    indoor" for an indoor-only slot).
  - The pure maths is in `serviceChartModel.ts`: clipping to This installation (which
    starts at the value and allowance in force), the stepped guide, cycle stats
    (Lifetime counts every cycle, This installation only those started during it),
    markers, labels, and the dimension status (`compute_status`'s rule).
- **Shared state** (`serviceChartState.ts`): a reducer on `ComponentDetail`, provided
  through `ServiceChartContext` and never in React Query. It holds:
  - the picked requirement (the chart shows it while it's enabled, else the worst);
  - the chart's dimension (reset by a new selection);
  - Maintenance history's filter. `null` follows the selection: `select` sets it back to
    following, and a hand-picked `filter` changes only the list;
  - the hovered event, set from a marker (hover, tap, focus) or a list row (hover,
    focus).
- **Linked to Maintenance history** ("Component page" in `docs/frontend-ui.md`):
  - **The filter** matches the events in that requirement's own history payload
    (`matchingEventIds`), so satisfiers are never re-derived on the client.
  - **The gap line** is each event's `since_previous`, on the chart's dimension when the
    filter is the charted requirement, else that requirement's driving one
    (`gapDimension`, `gapText`). It's dimmed when `reset` is false.
  - **The hovered event** highlights its row and rings its marker. A marker reports its
    own position once active, so a hover from the list can place the tooltip; an event
    outside the chart's range has no marker, and nothing happens.
- **Fetching:** `useServiceRequirementHistory(id, enabled)` runs for the chart only while
  the chart shows (section unfolded, chart not hidden). Maintenance history also runs
  it for its requirement filter, whatever the chart is doing, on the same cache. That's
  one more GET when the filter isn't the charted requirement, and every event shows
  until it loads. Its key, `['service_requirement_history', id]`, is in the
  `serviceStatus`, `intervals`, `categorySettings` and `notificationSettings`
  invalidation groups.

## Batch service logging

Maintenance usually happens in a session — wax the chain, top up sealant, clean
the cassette, all on the same Saturday — but logging one service at a time
through a component page has no way to record that several were done together.
See the `MaintenanceEvent`/`ServiceSession` data model bullets above for the
event/session rules themselves; this section covers how "what's serviceable on
this bike" gets computed and how the batch logger itself works.

- **`Bikes::ServiceableComponents.call(bike, at: Time.current)`**
  (`app/services/bikes/serviceable_components.rb`) answers "what could a
  service session on this bike cover, as of `at`?" — not just "now." Returns a
  `Result` with two groups: `mounted` (an assignment on this bike with
  `started_at <= at` and `ended_at` either `nil` or after `at`) and `off_bike`
  (non-retired-as-of-`at` components with no active assignment *anywhere* at
  `at`, whose most recent assignment ending at-or-before `at` was on *this*
  bike — a component currently mounted on a *different* bike at `at` is
  excluded from both groups here, correctly: it's neither mounted on this bike
  nor off it, it's just elsewhere). Backdating to a date before a component
  swap returns what was actually mounted *then*, not today's lineup. One
  shared implementation, not two: the batch logger's own component picker
  (`GET /bikes/:id/serviceable_components`) and `ServiceSessionsController`'s
  create/update eligibility checks all go through this, so the picker and the
  validation can never disagree about what's offered vs. accepted.
- **`.off_bike_components_by_bike(user, at: Time.current)`** is the
  class-level, whole-user, grouped-by-bike version of the same off-bike
  computation — `Bikes::CardComponents` (Home's bike cards and the bike page) calls it at its default `at:`. A component retired on the same calendar
  day as `at` still excludes correctly (compares `retired_on` cast to a
  timestamp against `at`, not a bare date, specifically so a same-day
  retirement reads as "before" any later moment that day). Each candidate's
  bike comes from `ComponentAssignment.last_ended_by_component(user, at:)`
  — one `DISTINCT ON` query, the same lookup behind `GET /components`'
  `last_bike` — not a query per candidate
- **`GET /bikes/:id/timeline_services`** (the bike page's component timeline): see
  "Bike page" in `docs/frontend-ui.md` (Data).
- **`GET /bikes/:id/serviceable_components?at=<iso8601>`** (`BikesController`,
  same home as the existing `:rides` member action) returns `{ mounted: [...],
  off_bike: [...] }`, each component with its **enabled** service requirements
  (`Maintenance::RequirementStatus.for_user`, batched once per request — never
  per component) carrying `requirement_name`, its resolved `satisfiers`
  (service_type id+name+position+allowance — the whole list, not just position 1,
  so `BatchServiceModal` can group by service type across every component's
  requirements without a second request), `status`, `driving_dimension`,
  `distance_remaining_meters`/`moving_time_remaining_seconds`/`days_remaining`, and
  `setting_event`. That status is computed **as of now**, never as of `at` — it
  exists to help the user decide what to check, not to claim what the requirement
  looked like on a backdated date, and the UI copy says so.
- **`POST /bikes/:id/service_sessions`** (`ServiceSessionsController#create`)
  takes a flat `{ performed_at, notes?, events: [{ component_id,
  service_type_id, notes? }, ...] }` (same shape convention as
  `#component_setup`'s `{ installed_on, components: [...] }`, not nested under
  a `service_session:` key) and creates the session plus every event in one
  transaction. At least one event is required; a duplicate `(component_id,
  service_type_id)` pair within the same request, an ineligible
  `component_id` (checked against `Bikes::ServiceableComponents` at the
  session's own `performed_at`), or an unknown `service_type_id` all reject
  the *whole* request with `422 { row_errors: { "<index>": {...} } }` — same
  key name and per-index shape as `#component_setup`'s own. A `service_type_id`
  needs no requirement set up on that component (the "Add other" path on a
  service with nothing tracked yet). `GET`/`PATCH`/`DELETE
  /service_sessions/:id` round it out; `PATCH`ing `performed_at` re-checks
  every existing event's component against `Bikes::ServiceableComponents` at
  the *new* time first, naming whichever would stop qualifying instead of
  saving anything.
- **`BatchServiceModal`** (`components/forms/BatchServiceModal.tsx`; pieces and
  pure logic in `components/batchService/`, `batchServiceModel.ts`), "Log service
  session":
  - **Entry points**, each passing the bike to start on: the Maintenance page's Log
    service session (its most recently ridden active bike, `defaultSessionBike`),
    the Log service modal's "Log a service session" link (the same bike), the bike
    page header, Home's bike cards, and "Log service after this ride"
    (`LogServiceAfterRideButton` in `RideDetailModal`, which also passes the ride's
    `moved_at + elapsed_time` as `initialPerformedAt`).
  - **Header:** "LOG SERVICE SESSION" over the bike as a pill (`BatchServiceTitle`);
    its menu lists active bikes, most recently ridden first (`bikesByRecentRide`).
    **Switching bikes** with anything selected asks first ("Clear 3 selections?",
    `bikeSwitchConfirm`), then clears the checked rows, their notes, the Other
    service rows and any row errors, and `serviceable_components` refetches for the
    new bike. Selections can't carry over: component ids belong to one bike's
    lineup, and only an off-the-bike spare could match.
  - **Date and note:** Done on (260px) and "Session note · optional" on one row
    (stacked on a phone), then "Showing what was on the bike at this time · status
    is as of today" — the point-in-time rule: which components show is as of the
    chosen time, their statuses are as of now. A date change refetches; whatever's
    still eligible stays checked and the rest drop, counted in the same line
    ("2 selections dropped after the date changed").
  - **The list:** "What did you do?" with an orange "Select all due and soon · N"
    pill (`dueAndSoonKeys`: per non-ok requirement its position-1 satisfier, deduped;
    N is what it would add, hidden at 0). One bordered list with On the bike / Off
    the bike bands, the off-bike group at 60% opacity. Each component: the label
    bold, the category dimmed, and for a ready rotating spare "· drip wax Nov 20"
    (`readyLine`, from `GET /components`' `spareReadyLabel` inputs, joined by id).
    Rows are **one per (component, service type)** that satisfies at least one of
    its enabled requirements — not one per requirement — so a type clearing two
    requirements (a 200 h service that also clears a 50 h one) is one checkbox that
    logs one event and clears both. A row shows the **worst** requirement it clears
    (`rowStatus`): a Due / Soon / OK chip (red, orange, teal) and what's left on its
    driving dimension, right-aligned in the status colour ("8 km over", "6 days
    left"; dimmed when OK; wrapping under the type on a phone). A checked row gets
    the faint primary tint and its note input under it, indented to the type.
  - **Other service** rows ("+ Add other service", dashed): a tinted block with a
    checkbox that's ticked once the row has a component and a type (that's what
    makes it count, as before), the component (from the same eligible list), the
    shared `ServiceTypePicker` scoped to that component's category, and ×.
  - **422 row errors** show under their rows; other failures in an alert.
  - **Footer:** "4 selected · 3 components" (`batchFooterCounts`: checked rows plus
    complete Other service rows, over distinct components); Cancel and "Log N
    services", disabled at 0 with "Select at least one service".
  - **Empty state:** "No components were on this bike at that time", with a link to
    the bike.
  - Mutations (`useCreateServiceSession`/`useUpdateServiceSession`/
    `useDeleteServiceSession`) invalidate `history` and `serviceStatus`, same as a
    single service.
- **`ServiceSessionViewModal`** (`components/forms/`, pieces in
  `components/serviceSession/`, `sessionModel.ts`) shows one session. It opens from
  the Maintenance page's session headers, Activity's service rows, Home's Recent
  service, the bike page's service card, the component page's history marker, and
  the Log service modal's locked date (stacked on top; `onNavigate` closes that
  modal too when this one leaves the page).
  - **Header:** a 40px teal wrench, "SERVICE SESSION · <bike>" (the bike linked),
    and "Sat, Nov 14, 2026 · 4:10 pm" (`sessionDateTitle`).
  - **View:** the note as plain text; a row of stats (`sessionStats`, missing ones
    left out) — Bike km (the bike's odometer at `performed_at`), Last ride before
    ("Hill repeats · 62 km") and Logged (`created_at`); Edit date and note and Delete
    session (both outline; the confirm names the service count).
  - **Editing** replaces the view block in place: an inset panel with Done on
    (focused) and "Moves all N services. Each component must have been on <bike>
    (or off the bike) at the new time.", the note, Cancel / Save. A 422 (which
    names the components that wouldn't qualify) shows under the date and keeps the
    edits.
  - **Services** (both states, `SessionServicesList`): "N components" beside the
    heading; one bordered row per service — a 28px wrench, "Drip wax · Chain S1"
    with its "↺" reset chips and note, "at 1,160 km" over "200 km since last", a
    chevron — opening `/components/:id?event=<id>`. A footnote says one service's
    type or note is changed, or it's removed, from its component.
  - **Data:** `GET /service_sessions/:id` (and the create/update responses) adds
    `bike`, `bike_distance_at_meters`, `last_ride_before` (`{ name,
    distance_meters, moved_at }` or null) and enriched `events`
    (`Maintenance::EventLog`'s rows for the session, via its internal
    `service_session_id` filter: `service_type`, `component`,
    `component_distance_at_event_meters`, `since_last_same_type_meters`, `resets`).
    `WrenchIcon` and `ResetChips` are shared with the Maintenance page
    (`components/service/ServiceMarks.tsx`).
- **Showing a session**: on the component page, a session event's history row reads
  "Session with <other components>" and opens `ServiceSessionViewModal` (above).
  `MaintenanceEventFormModal`'s date field is `disabled` (with a lock) whenever the
  event being edited is session-bound, reading "Part of the <date> service session
  on <bike> · change the date there" with a link to `ServiceSessionViewModal` --
  matching the backend validation up front rather than only surfacing it as a 422.

