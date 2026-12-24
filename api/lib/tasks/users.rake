namespace :users do
  desc "Delete accounts never confirmed, 30 days after they were made, if they have no households, tasks or anything else"
  task purge_unconfirmed: :environment do
    puts "#{Time.current} unconfirmed accounts purged: #{User.purge_abandoned_unconfirmed!}"
  end
end
