module Mutations
  module TaskTemplateMutationType
    extend ActiveSupport::Concern

    included do
      authed_field :add_task_templates, [ Types::TimelineItemType, null: false ], null: false,
        description: "Adds tasks from templates (taskTemplates) to your current household, all at once: shared, " \
          "unassigned and not yet scheduled (each is due one repeat after it's first done). Any your " \
          "household already has a task with the same title for are left out, so only the tasks " \
          "added are returned." do
        argument :template_ids, [ GraphQL::Types::ID ]
      end
    end

    MAX_TEMPLATES_AT_ONCE = 50

    def add_task_templates(template_ids:)
      household = current_user.household
      raise GraphQL::ExecutionError, "Switch to a household first" unless household
      raise GraphQL::ExecutionError, "Choose at least one task" if template_ids.empty?
      raise GraphQL::ExecutionError, "That's too many at once" if template_ids.size > MAX_TEMPLATES_AT_ONCE

      templates = template_ids.uniq.map { |id| TaskTemplates.find(id) }
      # Locked while it looks, so adding the same ones twice at once can't add them twice
      household.with_lock do
        existing = TimelineItem.where(household:).visible_to(current_user).open
          .pluck(Arel.sql("lower(title)")).to_set

        templates.reject { |template| existing.include?(template.title.downcase) }.map do |template|
          TimelineItem.create!(**template.item_attributes, user: current_user, household:,
            time_zone: current_user.time_zone)
        end
      end
    rescue TaskTemplates::UnknownTemplate => e
      raise GraphQL::ExecutionError, e.message
    end
  end
end
