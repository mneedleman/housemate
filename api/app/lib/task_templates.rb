# Ready-made tasks for the things most households need to do, each with a sensible repeat already
# filled in (a Schedule: the HVAC filter and smoke detector checks fall on the 1st, so they're easy
# to remember). People pick one to start a new task from, or add several at once to a household that
# has none yet (addTaskTemplates). They're fixed: change this list to change them.
#
# Ids are stable: clients send them back, so rename a title freely but never reuse or change an id.
module TaskTemplates
  Template = Data.define(:id, :category, :title, :schedule, :body, :checklist) do
    def item_attributes
      { title:, schedule:, body:, checklist: }
    end
  end

  # In the order they're shown, grouped by category
  ALL = [
    # Around the house
    [ "vacuum", "Around the house", "Vacuum", { "every" => 1, "unit" => "weeks" }, nil ],
    [ "mop_floors", "Around the house", "Mop the floors", { "every" => 2, "unit" => "weeks" }, nil ],
    [ "dust", "Around the house", "Dust", { "every" => 2, "unit" => "weeks" }, "Shelves, surfaces, ceiling fans and baseboards." ],
    [ "take_out_trash", "Around the house", "Take out the trash", { "every" => 1, "unit" => "weeks" }, nil ],
    [ "take_out_recycling", "Around the house", "Take out the recycling", { "every" => 1, "unit" => "weeks" }, nil ],
    [ "water_plants", "Around the house", "Water the plants", { "every" => 1, "unit" => "weeks" }, nil ],

    # Bathroom
    [ "clean_bathroom", "Bathroom", "Clean the bathroom", { "every" => 1, "unit" => "weeks" }, "Toilet, sink, shower or tub, mirror and floor." ],
    [ "replace_shower_curtain_liner", "Bathroom", "Wash or replace the shower curtain liner", { "every" => 3, "unit" => "months" }, nil ],

    # Kitchen
    [ "clean_fridge", "Kitchen", "Clean out the fridge", { "every" => 1, "unit" => "months" }, "Toss anything expired and wipe down the shelves." ],
    [ "clean_microwave", "Kitchen", "Clean the microwave", { "every" => 2, "unit" => "weeks" }, nil ],
    [ "clean_dishwasher_filter", "Kitchen", "Clean the dishwasher filter", { "every" => 1, "unit" => "months" }, nil ],
    [ "clean_oven", "Kitchen", "Clean the oven", { "every" => 3, "unit" => "months" }, nil ],
    [ "clean_range_hood_filter", "Kitchen", "Clean the range hood filter", { "every" => 3, "unit" => "months" }, "Soak it in hot water with dish soap, or run it through the dishwasher." ],

    # Laundry and bedding
    [ "change_sheets", "Laundry and bedding", "Change the bed sheets", { "every" => 1, "unit" => "weeks" }, nil ],
    [ "wash_towels", "Laundry and bedding", "Wash the towels", { "every" => 1, "unit" => "weeks" }, nil ],
    [ "wash_pillows_comforter", "Laundry and bedding", "Wash the pillows and comforter", { "every" => 6, "unit" => "months" }, "Check the care labels first." ],
    [ "clean_dryer_vent", "Laundry and bedding", "Clean the dryer vent", { "every" => 1, "unit" => "years" },
      "Empty the lint trap every load; clean out the vent duct once a year. Lint buildup is a fire risk." ],

    # Filters and safety
    [ "replace_hvac_filter", "Filters and safety", "Replace the HVAC filter", { "every" => 3, "unit" => "months", "days" => [ 1 ] },
      "Every 1 to 3 months; more often with pets or allergies. Note the filter size here." ],
    [ "replace_water_filter", "Filters and safety", "Replace the water filter", { "every" => 6, "unit" => "months" },
      "Fridge filters usually last about 6 months; pitcher filters about 2. Note the model here." ],
    [ "test_smoke_detectors", "Filters and safety", "Test the smoke and CO detectors", { "every" => 1, "unit" => "months", "days" => [ 1 ] },
      "Press the test button on each one." ],
    [ "replace_smoke_detector_batteries", "Filters and safety", "Replace the smoke and CO detector batteries", { "every" => 1, "unit" => "years" }, nil ],
    [ "check_fire_extinguisher", "Filters and safety", "Check the fire extinguisher", { "every" => 1, "unit" => "years" }, "Make sure the gauge needle is in the green." ],
    [ "flush_water_heater", "Filters and safety", "Flush the water heater", { "every" => 1, "unit" => "years" }, nil ],

    # Outdoors
    [ "mow_lawn", "Outdoors", "Mow the lawn", { "every" => 1, "unit" => "weeks" }, nil ],
    [ "clean_gutters", "Outdoors", "Clean the gutters", { "every" => 6, "unit" => "months" }, "Spring and fall." ],

    # Kids: routines are checklists, ticked off a step at a time
    [ "morning_routine", "Kids", "Morning routine", { "every" => 1, "unit" => "days" }, nil,
      [ "Make your bed", "Get dressed", "Eat breakfast", "Brush your teeth", "Pack your school bag" ] ],
    [ "bedtime_routine", "Kids", "Bedtime routine", { "every" => 1, "unit" => "days" }, nil,
      [ "Tidy up your toys", "Bath or shower", "Pajamas on", "Brush your teeth", "Pick out tomorrow's clothes" ] ],
    [ "tidy_room", "Kids", "Tidy your room", { "every" => 1, "unit" => "weeks" }, nil,
      [ "Put clothes in the hamper", "Put toys away", "Clear the floor", "Make your bed" ] ],
    [ "set_table", "Kids", "Set the table", { "every" => 1, "unit" => "days" }, nil, [] ],
    [ "homework", "Kids", "Homework", { "every" => 1, "unit" => "days" }, nil, [] ]
  ].map do |id, category, title, schedule, body, checklist|
    Template.new(id:, category:, title:, schedule: Schedule.from(schedule), body:, checklist: checklist || [])
  end.freeze

  BY_ID = ALL.index_by(&:id).freeze

  class UnknownTemplate < StandardError; end

  def self.find(id)
    BY_ID.fetch(id.to_s) { raise UnknownTemplate, "There's no task template with id #{id}" }
  end
end
