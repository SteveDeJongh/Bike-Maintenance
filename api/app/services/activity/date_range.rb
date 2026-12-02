module Activity
  # Activity's from/to (local YYYY-MM-DD dates) and tz, parsed once for the
  # feed and the chart: the zone (an unknown tz falls back to Time.zone),
  # the dates, and the UTC instants the queries use -- from at the start of
  # its local day, to at the end of its local day (inclusive). Unparseable
  # dates raise Date::Error, as the feed always has.
  module DateRange
    Result = Struct.new(:zone, :from_date, :to_date, keyword_init: true) do
      def from_time
        from_date&.in_time_zone(zone)&.beginning_of_day&.utc
      end

      def to_time
        to_date&.in_time_zone(zone)&.end_of_day&.utc
      end

      def today
        Time.current.in_time_zone(zone).to_date
      end
    end

    def self.parse(from:, to:, tz:)
      zone = (tz.present? && ActiveSupport::TimeZone[tz]) || Time.zone
      Result.new(
        zone: zone,
        from_date: from.present? ? Date.parse(from.to_s) : nil,
        to_date: to.present? ? Date.parse(to.to_s) : nil,
      )
    end
  end
end
