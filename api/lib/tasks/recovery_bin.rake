namespace :recovery_bin do
  desc "Delete for good the tasks and leftovers that have been in the recovery bin over 30 days"
  task purge: :environment do
    counts = RecoveryBin.purge_expired!
    puts "#{Time.current} recovery bin purged: " +
      counts.map { |model, count| "#{count} #{model.underscore.humanize(capitalize: false).pluralize(count)}" }.join(", ")
  end
end
