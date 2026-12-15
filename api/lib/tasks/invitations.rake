namespace :invitations do
  desc "Delete invitations that were never accepted, 30 days after they expired or were canceled"
  task purge: :environment do
    puts "#{Time.current} invitations purged: #{Invitation.purge_stale!}"
  end
end
