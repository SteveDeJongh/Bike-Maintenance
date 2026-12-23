module Bikes
  # GET /bikes/:id/timeline_services: every service on a component while it
  # was installed on this bike -- an assignment on this bike covering
  # performed_at, half-open [started_at, ended_at) like attribution and
  # Maintenance::EventBikeSql. A service done while the part was off the
  # bike isn't here (it belongs on the component's page). One query; the
  # rows are tiny, so it isn't paginated.
  #
  # One component can't have two overlapping installations on one bike, so a
  # service matches at most one here; the LIMIT 1 (EventBikeSql's
  # latest-started pick) is a guard. A shared trainer cassette installed on
  # two bikes at once shows its services on both bikes' timelines.
  class TimelineServices
    def self.call(bike)
      new(bike).call
    end

    def initialize(bike)
      @bike = bike
    end

    def call
      ActiveRecord::Base.connection.select_all(sql).map do |row|
        {
          id: row["id"],
          component_id: row["component_id"],
          component_assignment_id: row["component_assignment_id"],
          performed_at: row["performed_at"].in_time_zone.iso8601(3),
          service_type_name: row["service_type_name"],
        }
      end
    end

    private

    def sql
      <<~SQL
        SELECT me.id, me.component_id, installation.id AS component_assignment_id,
               me.performed_at, st.name AS service_type_name
        FROM maintenance_events me
        JOIN service_types st ON st.id = me.service_type_id
        JOIN LATERAL (
          SELECT ca.id FROM component_assignments ca
          WHERE ca.bike_id = #{@bike.id.to_i}
            AND ca.component_id = me.component_id
            AND me.performed_at >= ca.started_at
            AND (ca.ended_at IS NULL OR me.performed_at < ca.ended_at)
          ORDER BY ca.started_at DESC LIMIT 1
        ) installation ON true
        ORDER BY me.performed_at, me.id
      SQL
    end
  end
end
