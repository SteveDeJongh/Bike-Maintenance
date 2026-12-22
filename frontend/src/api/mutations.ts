import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiDelete, apiPatch, apiPost, apiPut, clearCsrfToken } from './client'
import { BIKE_CHANGE_GROUPS, invalidate, RIDE_DATA_GROUPS } from './invalidation'
import type {
  Bike,
  BikeComponentSlot,
  BikeType,
  CalendarUnit,
  CategoryServiceRequirement,
  Component,
  ComponentAssignment,
  ComponentCategorySetting,
  ComponentServiceRequirement,
  MaintenanceAlertScope,
  MaintenanceEvent,
  NotificationSetting,
  ServiceRequirementSatisfier,
  ServiceSession,
  ServiceType,
  TableViewPreferenceData,
  User,
} from '../types/models'
import { maintenanceAlertScopeParams } from './queries'

// Auth

// Every sign-in and sign-out resets the server session, and with it the CSRF
// token, so the cached one is dropped as soon as the request succeeds and the
// next write fetches a fresh one (docs/auth.md, "Authentication").
async function resettingSession<T>(request: Promise<T>): Promise<T> {
  const result = await request
  clearCsrfToken()
  return result
}

export interface RegisterPayload {
  name: string
  email: string
  password: string
}

export function useRegister() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: RegisterPayload) => resettingSession(apiPost<User>('/auth/register', { user: values })),
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  })
}

export interface LoginPayload {
  email: string
  password: string
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: LoginPayload) => resettingSession(apiPost<User>('/auth/login', values)),
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => resettingSession(apiDelete('/auth/logout')),
    onSuccess: () => queryClient.clear(),
  })
}

// Always resolves with a generic success, even when the email doesn't
// match an account -- the API deliberately never reveals that.
export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) => apiPost<void>('/auth/password/forgot', { email }),
  })
}

export interface ResetPasswordPayload {
  token: string
  password: string
}

export function useResetPassword() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: ResetPasswordPayload) => resettingSession(apiPost<User>('/auth/password/reset', values)),
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  })
}

export function useVerifyEmail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => resettingSession(apiPost<User>('/auth/email/verify', { token })),
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  })
}

export function useResendVerification() {
  return useMutation({
    mutationFn: () => apiPost<void>('/auth/email/resend', {}),
  })
}

export interface UpdateMePayload {
  name?: string
  email?: string
}

export function useUpdateMe() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: UpdateMePayload) => apiPatch<User>('/me', { user: values }),
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  })
}

export interface UpdateMyPasswordPayload {
  current_password?: string
  password: string
}

export function useUpdateMyPassword() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: UpdateMyPasswordPayload) => apiPut<User>('/me/password', values),
    onSuccess: (user) => queryClient.setQueryData(['me'], user),
  })
}

export function useDeleteAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (password?: string) => resettingSession(apiDelete('/me', password ? { password } : undefined)),
    onSuccess: () => queryClient.clear(),
  })
}

export function useUnlinkIdentity() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (provider: string) => apiDelete(`/me/identities/${provider}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  })
}

export type BikePayload = Omit<Bike, 'id' | 'created_at'>
export type BikeTypePayload = Omit<BikeType, 'id'>
// retired_on isn't part of the create/edit form: retiring goes through
// useRetireComponent (which also takes it off the bike), and clearing it
// through useUnretireComponent.
export type ComponentPayload = Omit<Component, 'id' | 'retired_on'>
export type ComponentAssignmentPayload = Omit<ComponentAssignment, 'id'>
// service_session_id is never sent here -- it's only ever set via the batch
// service logger's own POST /bikes/:id/service_sessions, never through this
// single-event create/update path.
export type MaintenanceEventPayload = Omit<MaintenanceEvent, 'id' | 'service_session_id'>
export type BikeComponentSlotPayload = Omit<BikeComponentSlot, 'id'>
// categories replaces the full tag set ([] = universal); omit it to leave
// the tags unchanged (e.g. a plain rename).
export type ServiceTypePayload = { name?: string; categories?: string[] }
export type NotificationSettingPayload = Omit<NotificationSetting, 'id'>

// Bike

export function useCreateBike() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: BikePayload) => apiPost<Bike>('/bikes', { bike: values }),
    onSuccess: () => invalidate(queryClient, ...BIKE_CHANGE_GROUPS),
  })
}

export function useUpdateBike(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<BikePayload>) => apiPatch<Bike>(`/bikes/${id}`, { bike: values }),
    onSuccess: () => invalidate(queryClient, ...BIKE_CHANGE_GROUPS),
  })
}

export function useDeleteBike() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/bikes/${id}`),
    onSuccess: () => invalidate(queryClient, ...BIKE_CHANGE_GROUPS),
  })
}

export interface ComponentSetupRow {
  category: string
  // Drives both the new BikeComponentSlot's and ComponentAssignment's
  // ride_context -- lets a category that allows_multiple_assignments be
  // set up as two rows (one outdoor_only, one indoor_only) in the same batch.
  ride_context: 'both' | 'outdoor_only' | 'indoor_only'
  label: string
  brand: string | null
  model: string | null
  notes: string | null
}

export interface ComponentSetupPayload {
  installed_on: string
  components: ComponentSetupRow[]
}

// The batched "set up all components for a bike at once" step -- creates a
// BikeComponentSlot + Component + ComponentAssignment per row, all or
// nothing (see BikesController#component_setup).
export function useComponentSetup(bikeId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ComponentSetupPayload) => apiPost<Bike>(`/bikes/${bikeId}/component_setup`, payload),
    onSuccess: () => invalidate(queryClient, 'setup', 'serviceStatus', 'history', 'categorySettings'),
  })
}

// BikeType

export function useCreateBikeType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: BikeTypePayload) => apiPost<BikeType>('/bike_types', { bike_type: values }),
    onSuccess: () => invalidate(queryClient, 'bikeTypes'),
  })
}

export function useUpdateBikeType(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<BikeTypePayload>) => apiPatch<BikeType>(`/bike_types/${id}`, { bike_type: values }),
    onSuccess: () => invalidate(queryClient, 'bikeTypes'),
  })
}

export function useDeleteBikeType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/bike_types/${id}`),
    // A deleted bike type nullifies bike_type_id on bikes using it, so the
    // Bikes list's Type column needs refreshing too.
    onSuccess: () => invalidate(queryClient, 'bikeTypes', 'serviceStatus'),
  })
}

// BikeComponentSlot
// Slots are embedded in GET /bikes/:id ('serviceStatus' covers ['bikes']).

export function useCreateBikeComponentSlot() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: BikeComponentSlotPayload) =>
      apiPost<BikeComponentSlot>('/bike_component_slots', { bike_component_slot: values }),
    onSuccess: () => invalidate(queryClient, 'serviceStatus'),
  })
}

export function useDeleteBikeComponentSlot() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/bike_component_slots/${id}`),
    onSuccess: () => invalidate(queryClient, 'serviceStatus'),
  })
}

// Component

export function useCreateComponent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: ComponentPayload) => apiPost<Component>('/components', { component: values }),
    onSuccess: () => invalidate(queryClient, 'serviceStatus', 'categorySettings'),
  })
}

export function useUpdateComponent(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<ComponentPayload>) =>
      apiPatch<Component>(`/components/${id}`, { component: values }),
    onSuccess: () => invalidate(queryClient, 'serviceStatus', 'history', 'categorySettings'),
  })
}

export interface RetireComponentPayload {
  componentId: number
  at: string
  replacement_component_id?: number
  tz: string
}

export interface RetireComponentResult {
  component: Component
  ended_assignments: ComponentAssignment[]
  new_assignment: ComponentAssignment | null
}

// POST /components/:id/retire -- ends the component's active
// assignment(s) at `at`, optionally swapping a replacement in at that
// instant, and sets retired_on to at's local date in tz. Same groups as a
// swap; serviceStatus already covers ['components'] and ['dashboard'].
export function useRetireComponent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ componentId, ...body }: RetireComponentPayload) =>
      apiPost<RetireComponentResult>(`/components/${componentId}/retire`, body),
    onSuccess: () => invalidate(queryClient, 'setup', 'serviceStatus', 'history'),
  })
}

// Clears retired_on only -- never re-mounts anything.
export function useUnretireComponent(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiPatch<Component>(`/components/${id}`, { component: { retired_on: null } }),
    onSuccess: () => invalidate(queryClient, 'serviceStatus', 'history'),
  })
}

export function useDeleteComponent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/components/${id}`),
    onSuccess: () => invalidate(queryClient, 'serviceStatus', 'history', 'setup', 'intervals'),
  })
}

// ComponentAssignment
// Moving a component on/off a bike changes which rides accrue to it, so
// service status (alerts, dashboard, picker) moves too, not just the views.


// track_slot: also start tracking the component's category on the bike, in
// the same request (Install on bike's "Track <Category> on <bike>").
export function useCreateComponentAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ track_slot, ...values }: ComponentAssignmentPayload & { track_slot?: boolean }) =>
      apiPost<ComponentAssignment>('/component_assignments', { component_assignment: values, ...(track_slot ? { track_slot: true } : {}) }),
    onSuccess: () => invalidate(queryClient, 'setup', 'serviceStatus', 'history'),
  })
}

export function useUpdateComponentAssignment(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<ComponentAssignmentPayload>) =>
      apiPatch<ComponentAssignment>(`/component_assignments/${id}`, { component_assignment: values }),
    onSuccess: () => invalidate(queryClient, 'setup', 'serviceStatus', 'history'),
  })
}

export function useDeleteComponentAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/component_assignments/${id}`),
    onSuccess: () => invalidate(queryClient, 'setup', 'serviceStatus', 'history'),
  })
}

export interface SwapComponentAssignmentPayload {
  assignmentId: number
  component_id: number
  swapped_at: string
}

export interface SwapComponentAssignmentResult {
  assignment: ComponentAssignment
  ended_assignment: ComponentAssignment
}

// The one-step chain-swap action: ends assignmentId at swapped_at and
// installs component_id in its place, same bike and slot. Invalidates the
// same groups Remove/Install already do (setup, serviceStatus, history) --
// serviceStatus's own group already covers ['dashboard'], so a separate
// dashboard entry isn't needed.
export function useSwapComponentAssignment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ assignmentId, ...body }: SwapComponentAssignmentPayload) =>
      apiPost<SwapComponentAssignmentResult>(`/component_assignments/${assignmentId}/swap`, body),
    onSuccess: () => invalidate(queryClient, 'setup', 'serviceStatus', 'history'),
  })
}

// ServiceType

export function useCreateServiceType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: ServiceTypePayload) => apiPost<ServiceType>('/service_types', { service_type: values }),
    onSuccess: () => invalidate(queryClient, 'serviceTypes'),
  })
}

export function useUpdateServiceType(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<ServiceTypePayload>) =>
      apiPatch<ServiceType>(`/service_types/${id}`, { service_type: values }),
    onSuccess: () => invalidate(queryClient, 'serviceTypes', 'serviceStatus', 'history', 'intervals'),
  })
}

export function useDeleteServiceType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/service_types/${id}`),
    onSuccess: () => invalidate(queryClient, 'serviceTypes'),
  })
}

// MaintenanceEvent
// Logging (or deleting) an event is what moves a service interval's
// baseline, so every mutation here refreshes service status too -- not just
// the event list itself.


export function useCreateMaintenanceEvent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: MaintenanceEventPayload) =>
      apiPost<MaintenanceEvent>('/maintenance_events', { maintenance_event: values }),
    onSuccess: () => invalidate(queryClient, 'history', 'serviceStatus'),
  })
}

export function useUpdateMaintenanceEvent(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<MaintenanceEventPayload>) =>
      apiPatch<MaintenanceEvent>(`/maintenance_events/${id}`, { maintenance_event: values }),
    onSuccess: () => invalidate(queryClient, 'history', 'serviceStatus'),
  })
}

export function useDeleteMaintenanceEvent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/maintenance_events/${id}`),
    onSuccess: () => invalidate(queryClient, 'history', 'serviceStatus'),
  })
}

// ServiceSession (the batch service logger)

export interface ServiceSessionEventPayload {
  component_id: number
  service_type_id: number
  notes?: string | null
}

export interface CreateServiceSessionPayload {
  bikeId: number
  performed_at: string
  notes?: string | null
  events: ServiceSessionEventPayload[]
}

export function useCreateServiceSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ bikeId, ...payload }: CreateServiceSessionPayload) =>
      apiPost<ServiceSession>(`/bikes/${bikeId}/service_sessions`, payload),
    onSuccess: () => invalidate(queryClient, 'history', 'serviceStatus'),
  })
}

export function useUpdateServiceSession(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: { performed_at?: string; notes?: string | null }) =>
      apiPatch<ServiceSession>(`/service_sessions/${id}`, values),
    onSuccess: () => invalidate(queryClient, 'history', 'serviceStatus'),
  })
}

export function useDeleteServiceSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/service_sessions/${id}`),
    onSuccess: () => invalidate(queryClient, 'history', 'serviceStatus'),
  })
}

// Strava

// full: true triggers a full refresh (re-reads the user's entire Strava
// history and reconciles rides gone from Strava) instead of an incremental
// sync -- see useStravaSyncRunner for the completion-polling that now
// covers both pages/both modes with one shared mechanism.
export type AutoSyncResponse =
  | { started: true }
  | { started: false; reason: 'recent' | 'in_progress' | 'failed_recently' | 'auth_failed' | 'not_connected' }

export function useSyncStrava() {
  const queryClient = useQueryClient()
  return useMutation({
    // auto: true is useAutoSync's request: the server may skip it, answering
    // { started: false, reason } (200) instead of starting a sync (202).
    mutationFn: (payload?: { full?: boolean; auto?: boolean }) => apiPost<AutoSyncResponse | void>('/strava/sync', payload ?? {}),
    // Only enqueued -- nothing ride-related has changed yet. Refetching
    // /strava/status (in the gear group) is what lets useSyncCompletionWatcher
    // see sync_in_progress and start polling; IT invalidates the ride data
    // once the job actually completes.
    onSuccess: () => invalidate(queryClient, 'gear'),
  })
}

export function useRefreshGear() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiPost<void>('/strava/refresh_gear', {}),
    onSuccess: () => invalidate(queryClient, 'gear'),
  })
}

export function useReassignGear() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ gearId, bikeId }: { gearId: string; bikeId: number | null }) =>
      apiPatch<void>(`/strava/mapped_gear/${gearId}`, { bike_id: bikeId }),
    onSuccess: () => invalidate(queryClient, ...RIDE_DATA_GROUPS),
  })
}

export function useIgnoreGear() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (gearId: string) => apiPost<void>('/strava/ignore_gear', { gear_id: gearId }),
    onSuccess: () => invalidate(queryClient, ...RIDE_DATA_GROUPS),
  })
}

export function useUnignoreGear() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (gearId: string) => apiPost<void>('/strava/unignore_gear', { gear_id: gearId }),
    onSuccess: () => invalidate(queryClient, ...RIDE_DATA_GROUPS),
  })
}

// Strava Rides tab -- ride-level ignore/un-ignore.

export function useIgnoreRides() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { activity_ids: number[] } | { all_matching: true; status: string }) =>
      apiPost<{ ignored_count: number }>('/strava/rides/ignore', payload),
    onSuccess: () => invalidate(queryClient, ...RIDE_DATA_GROUPS),
  })
}

export function useUnignoreRides() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { activity_ids: number[] }) =>
      apiPost<{ unignored_count: number }>('/strava/rides/unignore', payload),
    onSuccess: () => invalidate(queryClient, ...RIDE_DATA_GROUPS),
  })
}

// Re-fetches one ride from Strava (one API call, not a full paginated
// history refresh) and re-applies attribution -- can change bike_id/
// distance.
export function useResyncRide() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rideId: number) => apiPost<{ deleted: boolean }>(`/strava/rides/${rideId}/resync`, {}),
    onSuccess: () => invalidate(queryClient, ...RIDE_DATA_GROUPS),
  })
}

// Bulk companion to useResyncRide, backing the Rides tab selection
// toolbar's "Resync selected" -- unlike useIgnoreRides, there's no
// all_matching variant here (see POST /strava/rides/resync's own comment:
// each row is its own live Strava call, so it's only ever offered for
// whatever's explicitly checked, not an unbounded "all N matching").
export interface ResyncRidesResult {
  resynced_count: number
  deleted_count: number
  failed_count: number
  // Only present when a rate limit stopped the batch early (a 200, not an
  // error -- the rows before it still committed).
  not_attempted_count?: number
  retry_at?: string
}

export function useResyncRides() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { activity_ids: number[] }) =>
      apiPost<ResyncRidesResult>('/strava/rides/resync', payload),
    onSuccess: () => invalidate(queryClient, ...RIDE_DATA_GROUPS),
  })
}

// ComponentCategorySetting

// Fires one PATCH per dirty category (the per-category upsert endpoint
// already creates a row for a category that's never been saved before --
// "adding" a new category is just upserting a previously-unused name), then
// invalidates once -- backs the Settings page's single page-level Save,
// which commits every pending row at once rather than auto-saving per click.
export function useSaveComponentCategorySettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rows: { category: string; changes: Partial<Omit<ComponentCategorySetting, 'category'>> }[]) =>
      Promise.all(
        rows.map(({ category, changes }) =>
          apiPatch<ComponentCategorySetting>(`/component_category_settings/${category}`, {
            component_category_setting: changes,
          }),
        ),
      ),
    // serviceStatus too: rotates reshapes the dashboard's bike cards, and
    // the notification overrides feed its alert flags.
    onSuccess: () => invalidate(queryClient, 'categorySettings', 'serviceStatus'),
  })
}

// TableViewPreference
// A PATCH replaces the whole data JSONB value (no deep merge server-side),
// so the caller must always send the complete object.

export function useUpdateTableViewPreference(tableKey: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: TableViewPreferenceData) =>
      apiPatch<{ data: TableViewPreferenceData }>(`/table_view_preferences/${tableKey}`, {
        table_view_preference: { data },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['table_view_preferences', tableKey] }),
  })
}

// Service requirements / satisfiers
// Both affect components' live status, so every mutation here also
// refreshes service status. Satisfiers are created inline with their
// owner on #create (one transaction, so "at least one satisfier" is never
// left with a gap), and managed afterward through the dedicated satisfier
// hooks below.

export type CategoryServiceRequirementPayload = Omit<CategoryServiceRequirement, 'id' | 'user_id' | 'satisfiers'>
type OffFlag = 'distance_off' | 'moving_time_off' | 'calendar_off'
export type ComponentServiceRequirementPayload = Omit<ComponentServiceRequirement, 'id' | 'satisfiers' | 'effective' | OffFlag> &
  Partial<Pick<ComponentServiceRequirement, OffFlag>>

export interface SatisfierInput {
  service_type_id: number
  allowance_distance_meters?: number | null
  allowance_moving_time_seconds?: number | null
  allowance_calendar_amount?: number | null
  allowance_calendar_unit?: CalendarUnit | null
}

export function useCreateCategoryServiceRequirement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ values, satisfiers }: { values: CategoryServiceRequirementPayload; satisfiers: SatisfierInput[] }) =>
      apiPost<CategoryServiceRequirement>('/category_service_requirements', {
        category_service_requirement: values,
        satisfiers,
      }),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

export function useUpdateCategoryServiceRequirement(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<CategoryServiceRequirementPayload>) =>
      apiPatch<CategoryServiceRequirement>(`/category_service_requirements/${id}`, { category_service_requirement: values }),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

export function useDeleteCategoryServiceRequirement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/category_service_requirements/${id}`),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

// Applies a category template to the given, not-yet-linked components.
export function useApplyCategoryServiceRequirement(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (componentIds: number[]) =>
      apiPost<void>(`/category_service_requirements/${id}/apply`, { component_ids: componentIds }),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

// satisfiers is omitted entirely for a linked create (category_service_requirement_id
// set) -- sending it (even []) is rejected, since a linked row has no
// satisfiers of its own.
export function useCreateComponentServiceRequirement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ values, satisfiers }: { values: ComponentServiceRequirementPayload; satisfiers?: SatisfierInput[] }) =>
      apiPost<ComponentServiceRequirement>('/component_service_requirements', {
        component_service_requirement: values,
        ...(satisfiers ? { satisfiers } : {}),
      }),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

export function useUpdateComponentServiceRequirement(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<ComponentServiceRequirementPayload>) =>
      apiPatch<ComponentServiceRequirement>(`/component_service_requirements/${id}`, { component_service_requirement: values }),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

export function useDeleteComponentServiceRequirement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/component_service_requirements/${id}`),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

// "+ Add from category defaults" on the component page.
export function useApplyDefaultComponentServiceRequirements() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ componentId, categoryServiceRequirementIds }: { componentId: number; categoryServiceRequirementIds: number[] }) =>
      apiPost<ComponentServiceRequirement[]>('/component_service_requirements/apply_defaults', {
        component_id: componentId,
        category_service_requirement_ids: categoryServiceRequirementIds,
      }),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

// Satisfiers are nested under whichever owner they belong to -- a category
// template, or a custom (unlinked) component requirement. A linked
// component requirement has no satisfiers of its own (see
// ServiceRequirementSatisfier#owner_is_a_template_or_unlinked_component_requirement)
// -- never construct a SatisfierOwner for one.
export type SatisfierOwner = { type: 'category'; id: number } | { type: 'component'; id: number }

function satisfierOwnerPath(owner: SatisfierOwner): string {
  return owner.type === 'category'
    ? `/category_service_requirements/${owner.id}/satisfiers`
    : `/component_service_requirements/${owner.id}/satisfiers`
}

export function useCreateServiceRequirementSatisfier(owner: SatisfierOwner) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: SatisfierInput) => apiPost<ServiceRequirementSatisfier>(satisfierOwnerPath(owner), values),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

export function useUpdateServiceRequirementSatisfier(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<SatisfierInput>) =>
      apiPatch<ServiceRequirementSatisfier>(`/service_requirement_satisfiers/${id}`, values),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

export function useDeleteServiceRequirementSatisfier() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => apiDelete(`/service_requirement_satisfiers/${id}`),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

// satisfierIds is the complete, reordered id list -- must be exactly the
// owner's current satisfier ids or the backend rejects the whole request.
export function useReorderServiceRequirementSatisfiers(owner: SatisfierOwner) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (satisfierIds: number[]) =>
      apiPatch<ServiceRequirementSatisfier[]>(`${satisfierOwnerPath(owner)}/reorder`, { satisfier_ids: satisfierIds }),
    onSuccess: () => invalidate(queryClient, 'intervals', 'serviceStatus'),
  })
}

// NotificationSetting
// A singleton per user, upserted the same way as TableViewPreference.

export function useUpdateNotificationSetting() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (values: Partial<NotificationSettingPayload>) =>
      apiPatch<NotificationSetting>('/notification_settings', { notification_setting: values }),
    onSuccess: () => invalidate(queryClient, 'notificationSettings', 'alertVisibility'),
  })
}

// ServiceAlertDismissal
// A dismissal only ever affects alert visibility (the banners, and the
// dashboard's "dismissed" flag), not any interval's computed status.

export function useDismissServiceAlert() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (componentServiceRequirementId: number) =>
      apiPost<void>('/service_alert_dismissals', { component_service_requirement_id: componentServiceRequirementId }),
    onSuccess: () => invalidate(queryClient, 'alertVisibility'),
  })
}

// Dismisses every alert of one status within one scope (backs each
// banner's own "dismiss all" -- it must not also clear the other banner's
// alerts, or another bike/component's).
export function useDismissAllServiceAlerts(scope: MaintenanceAlertScope) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (status: 'warning' | 'due') =>
      apiPost<void>('/service_alert_dismissals/dismiss_all', { status, ...maintenanceAlertScopeParams(scope) }),
    onSuccess: () => invalidate(queryClient, 'alertVisibility'),
  })
}
