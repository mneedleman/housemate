module Queries
  module TaskTemplateQueryType
    extend ActiveSupport::Concern

    included do
      authed_field :task_templates, [ Types::TaskTemplateType, null: false ], null: false,
        description: "Ready-made tasks for the things most households need to do, in the order to show them, grouped by category"
    end

    def task_templates
      TaskTemplates::ALL
    end
  end
end
