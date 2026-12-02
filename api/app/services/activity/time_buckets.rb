module Activity
  # Calendar buckets (day, Monday-start week, or month) in a user's zone,
  # for grouping in SQL: the Activity list's week bands and the Activity
  # chart. Local boundaries come from Ruby's zone data (DST-aware) and go to
  # SQL as UTC instants through width_bucket -- never AT TIME ZONE, since
  # Postgres's tz database can disagree with Ruby's (CLAUDE.md).
  #
  # Covers every bucket from the one holding `first` to the one holding
  # `last` (both local dates). Bucket n (1-based, width_bucket's numbering)
  # is starts[n - 1]...starts[n].
  class TimeBuckets
    UNITS = %w[day week month].freeze

    # How many buckets first..last spans, without building them (the
    # chart's cap check).
    def self.count(unit, first, last)
      case unit.to_s
      when "day" then (last - first).to_i + 1
      when "week" then ((floor(:week, last) - floor(:week, first)).to_i / 7) + 1
      when "month" then (last.year * 12 + last.month) - (first.year * 12 + first.month) + 1
      else raise ArgumentError, "unknown unit #{unit}"
      end
    end

    def self.floor(unit, date)
      case unit.to_s
      when "day" then date
      when "week" then date.beginning_of_week(:monday)
      when "month" then date.beginning_of_month
      else raise ArgumentError, "unknown unit #{unit}"
      end
    end

    def self.step(unit, date)
      case unit.to_s
      when "day" then date + 1
      when "week" then date + 7
      when "month" then date.next_month
      end
    end

    attr_reader :unit, :zone

    def initialize(zone:, unit:, first:, last:)
      @zone = zone
      @unit = unit.to_s
      last_start = self.class.floor(@unit, last)
      @start_dates = []
      date = self.class.floor(@unit, first)
      while date <= last_start
        @start_dates << date
        date = self.class.step(@unit, date)
      end
      @end_date = date
    end

    # [[start_date, end_date (exclusive)], ...], one per bucket.
    def ranges
      (@start_dates + [ @end_date ]).each_cons(2).to_a
    end

    def start_dates
      @start_dates
    end

    def size
      @start_dates.size
    end

    # The 1-based bucket number for a bucket's start date.
    def index_of(start_date)
      i = @start_dates.index(start_date)
      i && i + 1
    end

    # Local midnights, as UTC instants: every bucket's start plus the closing
    # boundary.
    def boundaries
      (@start_dates + [ @end_date ]).map { |date| date.in_time_zone(zone).utc }
    end

    def span
      bounds = boundaries
      bounds.first...bounds.last
    end

    def sql(column)
      ActiveRecord::Base.sanitize_sql_array([ "width_bucket(#{column}, ARRAY[?]::timestamp[])", boundaries ])
    end
  end
end
