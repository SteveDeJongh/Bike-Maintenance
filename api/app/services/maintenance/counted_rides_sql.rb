module Maintenance
  # Which rides count toward a service requirement on a component: the
  # ride falls inside one of the component's assignment windows
  # ([started_at, ended_at), half-open), the assignment's ride_context
  # admits it (RideContextSql), and the requirement's ride_filter admits it
  # (RideFilterSql) -- an AND, so the filter only ever narrows.
  #
  # The join condition from component_assignments to strava_activities,
  # shared by BatchedPositionQuery (positions at checkpoints) and
  # RequirementHistory (a running position per ride) so the two always
  # count the same rides. requirement_alias must expose a ride_filter
  # column.
  module CountedRidesSql
    def self.condition(assignment_alias:, activity_alias:, requirement_alias:)
      <<~SQL.strip
        #{activity_alias}.bike_id = #{assignment_alias}.bike_id
          AND #{activity_alias}.moved_at >= #{assignment_alias}.started_at
          AND (#{assignment_alias}.ended_at IS NULL OR #{activity_alias}.moved_at < #{assignment_alias}.ended_at)
          AND #{RideContextSql.predicate(assignment_alias: assignment_alias, activity_alias: activity_alias)}
          AND #{RideFilterSql.predicate(requirement_alias: requirement_alias, activity_alias: activity_alias)}
      SQL
    end
  end
end
