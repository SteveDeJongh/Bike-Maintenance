# Per-dimension "off for this component" on a linked requirement. nil on an
# override column means "inherit the template", so it can't also mean "no
# distance here" -- these flags do. Custom rows never set them.
class AddOffFlagsToComponentServiceRequirements < ActiveRecord::Migration[7.1]
  def change
    add_column :component_service_requirements, :distance_off, :boolean, default: false, null: false
    add_column :component_service_requirements, :moving_time_off, :boolean, default: false, null: false
    add_column :component_service_requirements, :calendar_off, :boolean, default: false, null: false
  end
end
