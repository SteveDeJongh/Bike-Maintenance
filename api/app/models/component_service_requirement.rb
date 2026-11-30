class ComponentServiceRequirement < ApplicationRecord
  belongs_to :component
  belongs_to :category_service_requirement, optional: true # nil = custom, not linked to a template
  # delete_all, not destroy -- see CategoryServiceRequirement's own
  # association for why (a custom row's lone satisfier must not block the
  # row itself from being destroyed).
  has_many :satisfiers, as: :owner, class_name: "ServiceRequirementSatisfier", dependent: :delete_all
  has_many :service_alert_dismissals, dependent: :destroy

  validates :ride_filter, inclusion: { in: CategoryServiceRequirement::RIDE_FILTERS }, allow_nil: true
  validates :calendar_unit, inclusion: { in: CategoryServiceRequirement::CALENDAR_UNITS }, allow_nil: true
  validate :name_matches_linked_state
  validate :at_least_one_threshold_set_or_linked
  validate :calendar_amount_and_unit_together
  validate :off_flags_only_on_linked_rows
  validate :off_flag_and_value_not_both_set
  validate :linked_row_keeps_an_effective_dimension
  validate :component_and_category_service_requirement_have_same_owner

  def linked?
    category_service_requirement_id.present?
  end

  def effective_name
    linked? ? category_service_requirement.name : name
  end

  # On a linked row each dimension resolves in order: its *_off flag
  # (turned off for this component -- nil whatever the template says), then
  # its own override, then the template. nil on an override column means
  # "inherit", never "off". Custom rows never set the flags.
  def effective_distance_meters
    return nil if distance_off?

    distance_meters || (linked? ? category_service_requirement.distance_meters : nil)
  end

  def effective_moving_time_seconds
    return nil if moving_time_off?

    moving_time_seconds || (linked? ? category_service_requirement.moving_time_seconds : nil)
  end

  def effective_calendar_amount
    return nil if calendar_off?

    calendar_amount || (linked? ? category_service_requirement.calendar_amount : nil)
  end

  def effective_calendar_unit
    return nil if calendar_off?

    calendar_unit || (linked? ? category_service_requirement.calendar_unit : nil)
  end

  def effective_ride_filter
    ride_filter || (linked? ? category_service_requirement.ride_filter : "all")
  end

  # A linked row that differs from its template here: an override value or
  # a dimension turned off. Always false for a custom row.
  def overridden?
    return false unless linked?

    distance_off? || moving_time_off? || calendar_off? ||
      [ distance_meters, moving_time_seconds, calendar_amount, calendar_unit, ride_filter ].any?(&:present?)
  end

  # The owner whose satisfiers actually apply -- a linked row's satisfiers
  # always live on its template, never on itself.
  def satisfier_owner
    linked? ? category_service_requirement : self
  end

  # Each allowance already resolved (nil -> this requirement's own
  # effective threshold for that dimension) -- callers never chase
  # template inheritance or allowance fallback themselves. A dimension
  # turned off here has no allowance either, even when the template's
  # satisfier sets one explicitly.
  def effective_satisfiers
    distance = effective_distance_meters
    moving_time = effective_moving_time_seconds
    calendar_amount = effective_calendar_amount
    calendar_unit = effective_calendar_unit

    satisfier_owner.satisfiers.order(:position).map do |satisfier|
      {
        id: satisfier.id,
        service_type_id: satisfier.service_type_id,
        service_type_name: satisfier.service_type.name,
        position: satisfier.position,
        allowance_distance_meters: distance && (satisfier.allowance_distance_meters || distance),
        allowance_moving_time_seconds: moving_time && (satisfier.allowance_moving_time_seconds || moving_time),
        allowance_calendar_amount: calendar_amount && (satisfier.allowance_calendar_amount || calendar_amount),
        allowance_calendar_unit: calendar_unit && (satisfier.allowance_calendar_unit || calendar_unit),
      }
    end
  end

  # The one effective-values method -- every caller (status computation,
  # serializers) goes through this instead of resolving inheritance itself.
  def effective
    {
      name: effective_name,
      distance_meters: effective_distance_meters,
      moving_time_seconds: effective_moving_time_seconds,
      calendar_amount: effective_calendar_amount,
      calendar_unit: effective_calendar_unit,
      ride_filter: effective_ride_filter,
      satisfiers: effective_satisfiers,
    }
  end

  private

  def name_matches_linked_state
    if linked?
      errors.add(:name, "can't be set on a linked requirement -- it always uses the template's name") if name.present?
    else
      errors.add(:name, "can't be blank") if name.blank?
    end
  end

  def at_least_one_threshold_set_or_linked
    return if linked?
    return if distance_meters.present? || moving_time_seconds.present? || calendar_amount.present?

    errors.add(:base, "Must set a distance, moving time, or calendar threshold")
  end

  def calendar_amount_and_unit_together
    return if calendar_amount.present? == calendar_unit.present?

    errors.add(:base, "Calendar amount and unit must be set together")
  end

  OFF_FLAGS = {
    distance_off: %i[ distance_meters ],
    moving_time_off: %i[ moving_time_seconds ],
    calendar_off: %i[ calendar_amount calendar_unit ],
  }.freeze

  # Blanking a custom row's field already removes that dimension -- there's
  # nothing to inherit, so the flags would only be a second way to say it.
  def off_flags_only_on_linked_rows
    return if linked?

    OFF_FLAGS.each_key do |flag|
      errors.add(flag, "can only be set on a requirement linked to a category default") if self[flag]
    end
  end

  def off_flag_and_value_not_both_set
    OFF_FLAGS.each do |flag, columns|
      next unless self[flag]
      next if columns.all? { |column| self[column].nil? }

      errors.add(flag, "can't be set together with a value for the same dimension")
    end
  end

  # Measured on the effective values, so the template's own dimensions count.
  def linked_row_keeps_an_effective_dimension
    return unless linked? && category_service_requirement
    return if effective_distance_meters.present? || effective_moving_time_seconds.present? || effective_calendar_amount.present?

    errors.add(:base, "Can't turn off every dimension -- disable the interval instead")
  end

  def component_and_category_service_requirement_have_same_owner
    return if component.blank? || category_service_requirement.blank?

    if component.user_id != category_service_requirement.user_id
      errors.add(:base, "Component and category service requirement must belong to the same user")
    end
  end
end
