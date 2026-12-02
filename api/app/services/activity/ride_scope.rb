module Activity
  # The one definition of "which of a user's rides match the Activity
  # filters": the list's ride rows, the summary tiles' ride_totals, the week
  # bands' ride totals, metric sorts and the chart (Activity::Chart) all
  # start here, so they can never disagree. Times are UTC instants: from
  # inclusive, to inclusive (the feed's end-of-day), before exclusive.
  module RideScope
    def self.call(user, bike_id: nil, component_id: nil, q: nil, from_time: nil, to_time: nil, before_time: nil)
      scope = user.strava_activities
      scope = scope.where(bike_id: bike_id) if bike_id.present?
      scope = scope.where("strava_activities.name ILIKE ?", "%#{q}%") if q.present?
      scope = scope.where(moved_at: from_time..to_time) if from_time || to_time
      scope = scope.where(moved_at: ...before_time) if before_time
      if component_id.present?
        scope = scope.where(
          "EXISTS (SELECT 1 FROM component_assignments ca WHERE ca.bike_id = strava_activities.bike_id " \
          "AND ca.component_id = ? AND strava_activities.moved_at >= ca.started_at " \
          "AND (ca.ended_at IS NULL OR strava_activities.moved_at < ca.ended_at) " \
          "AND #{Maintenance::RideContextSql.predicate(assignment_alias: 'ca', activity_alias: 'strava_activities')})",
          component_id.to_i,
        )
      end
      scope
    end
  end
end
