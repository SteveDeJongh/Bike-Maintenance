module Activity
  # GET /activity/chart: the Activity page's rides per day, week or month,
  # split by bike or by indoor/outdoor (docs/rides-and-activity.md,
  # "Activity chart"). The rides are exactly the summary tiles' --
  # Activity::RideScope under the same bike/component/q/date filters -- so
  # over the same range the chart's totals equal meta.ride_totals.
  #
  # One grouped query (bucket x series) plus one bike lookup; folding into
  # "Other bikes", ordering, zero-filling and the totals happen in Ruby over
  # at most MAX_BUCKETS x 7 rows.
  class Chart
    class InvalidParams < StandardError; end

    MAX_BUCKETS = 400
    SPLITS = %w[bike indoor].freeze
    # More bikes than this and the smallest fold into "Other bikes",
    # keeping KEPT_BIKES of them.
    MAX_BIKE_SERIES = 6
    KEPT_BIKES = 5
    # The auto bucket: days up to a month, weeks up to 26 weeks.
    AUTO_DAY_MAX_DAYS = 31
    AUTO_WEEK_MAX_DAYS = 26 * 7
    DEFAULT_MONTHS = 12

    MEASURES = %i[distance_meters moving_time_seconds elevation_gain_meters ride_count].freeze

    def self.call(user, **kwargs)
      new(user, **kwargs).call
    end

    def self.auto_bucket(from_date, to_date)
      days = (to_date - from_date).to_i + 1
      if days <= AUTO_DAY_MAX_DAYS then "day"
      elsif days <= AUTO_WEEK_MAX_DAYS then "week"
      else "month"
      end
    end

    def initialize(user, bike_id: nil, component_id: nil, q: nil, from: nil, to: nil, tz: nil, bucket: nil, split: nil)
      @user = user
      @bike_id = bike_id.presence
      @component_id = component_id.presence
      @q = q.presence
      @split = split.presence || "bike"
      raise InvalidParams, "split must be one of: #{SPLITS.join(', ')}" unless SPLITS.include?(@split)

      begin
        @range = DateRange.parse(from: from, to: to, tz: tz)
      rescue Date::Error
        raise InvalidParams, "from and to must be dates (YYYY-MM-DD)"
      end
      resolve_range!

      @auto_bucket = self.class.auto_bucket(@from_date, @to_date)
      @bucket = bucket.presence || @auto_bucket
      raise InvalidParams, "bucket must be one of: #{TimeBuckets::UNITS.join(', ')}" unless TimeBuckets::UNITS.include?(@bucket)

      count = TimeBuckets.count(@bucket, @from_date, @to_date)
      if count > MAX_BUCKETS
        raise InvalidParams, "That range would make #{count} #{@bucket} buckets (max #{MAX_BUCKETS}). Choose a longer bucket."
      end
    end

    def call
      buckets = TimeBuckets.new(zone: @range.zone, unit: @bucket, first: @from_date, last: @to_date)
      rows = grouped_rows(buckets)
      series, key_for = build_series(rows)

      values_by_bucket = Hash.new { |h, k| h[k] = Hash.new { |hh, kk| hh[kk] = empty_values } }
      totals = empty_values
      rows.each do |row|
        values = values_by_bucket[row[:bucket]][key_for.call(row[:series])]
        MEASURES.each do |measure|
          values[measure] += row[measure]
          totals[measure] += row[measure]
        end
      end

      {
        bucket: @bucket,
        auto_bucket: @auto_bucket,
        split: @split,
        from: @from_date.iso8601,
        to: @to_date.iso8601,
        range_source: @range_source,
        series: series,
        buckets: buckets.ranges.each_with_index.map { |(start_date, end_date), i|
          {
            start: start_date.iso8601,
            end: end_date.iso8601,
            partial: start_date < @from_date || end_date - 1 > @to_date,
            values: values_by_bucket.fetch(i + 1, {}).transform_values { |v| round_values(v) },
          }
        },
        totals: round_values(totals),
      }
    end

    private

    attr_reader :user

    # The range the chart covers, as local dates. An explicit from/to is
    # used as given; an open end defaults to today, and a missing from to
    # the DEFAULT_MONTHS calendar months ending with to's month.
    def resolve_range!
      today = @range.today
      from = @range.from_date
      to = @range.to_date
      @range_source =
        if from && to then "explicit"
        elsif from then "open_from"
        elsif to then "open_to"
        else "all_time"
        end
      @to_date = to || [ today, from ].compact.max
      @from_date = from || (@to_date.beginning_of_month << (DEFAULT_MONTHS - 1))
      raise InvalidParams, "from must be on or before to" if @from_date > @to_date
    end

    def scope
      RideScope.call(
        user,
        bike_id: @bike_id,
        component_id: @component_id,
        q: @q,
        from_time: @from_date.in_time_zone(@range.zone).beginning_of_day.utc,
        to_time: @to_date.in_time_zone(@range.zone).end_of_day.utc,
      )
    end

    def series_sql
      if @split == "indoor"
        "CASE WHEN #{Maintenance::RideContextSql.indoor_predicate(activity_alias: 'strava_activities')} " \
          "THEN 'indoor' ELSE 'outdoor' END"
      else
        "strava_activities.bike_id"
      end
    end

    def grouped_rows(buckets)
      bucket = buckets.sql("strava_activities.moved_at")
      series = series_sql
      scope.group(Arel.sql(bucket), Arel.sql(series)).pluck(
        Arel.sql(bucket), Arel.sql(series), Arel.sql("COUNT(*)"),
        Arel.sql("COALESCE(SUM(strava_activities.distance_meters), 0)"),
        Arel.sql("COALESCE(SUM(strava_activities.moving_time), 0)"),
        Arel.sql("COALESCE(SUM(strava_activities.total_elevation_gain), 0)"),
      ).map do |b, s, count, distance, moving_time, elevation|
        { bucket: b.to_i, series: s, ride_count: count.to_i, distance_meters: distance.to_i,
          moving_time_seconds: moving_time.to_i, elevation_gain_meters: elevation.to_f }
      end
    end

    # The series list and a lambda mapping a row's raw series value (a
    # bike_id, nil, or "indoor"/"outdoor") to its series key.
    def build_series(rows)
      return indoor_series if @split == "indoor"

      distance_by_bike = Hash.new(0)
      rows.each { |row| distance_by_bike[row[:series]] += row[:distance_meters] }
      bike_ids = distance_by_bike.keys.compact.sort_by { |id| [ -distance_by_bike[id], id ] }

      kept = bike_ids.size > MAX_BIKE_SERIES ? bike_ids.first(KEPT_BIKES) : bike_ids
      folded = bike_ids - kept
      bikes = bike_ids.any? ? user.bikes.where(id: kept).pluck(:id, :name, :retired_on).to_h { |id, name, retired_on| [ id, [ name, retired_on.present? ] ] } : {}

      series = kept.map { |id|
        name, retired = bikes.fetch(id, [ "Bike", false ])
        { key: "bike:#{id}", label: name, bike_id: id, retired: retired }
      }
      series << { key: "other_bikes", label: "Other bikes (#{folded.size})", bike_id: nil, retired: false } if folded.any?
      series << { key: "no_bike", label: "No bike", bike_id: nil, retired: false } if distance_by_bike.key?(nil)

      kept_set = kept.to_set
      key_for = ->(bike_id) {
        if bike_id.nil? then "no_bike"
        elsif kept_set.include?(bike_id) then "bike:#{bike_id}"
        else "other_bikes"
        end
      }
      [ series, key_for ]
    end

    def indoor_series
      series = [
        { key: "outdoor", label: "Outdoor", bike_id: nil, retired: false },
        { key: "indoor", label: "Indoor", bike_id: nil, retired: false },
      ]
      [ series, ->(value) { value } ]
    end

    def empty_values
      { distance_meters: 0, moving_time_seconds: 0, elevation_gain_meters: 0.0, ride_count: 0 }
    end

    def round_values(values)
      values.merge(elevation_gain_meters: values[:elevation_gain_meters].round(1))
    end
  end
end
