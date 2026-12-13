module Suggestions
  # A pattern in one task at a time, among the person's own (Context#my_items)
  class TaskRule < Rule
    def self.call(context)
      context.my_items.filter_map { |item| check(context, item, context.stats(item)) }
    end

    def self.check(_context, _item, _stats) = raise(NotImplementedError)
  end
end
