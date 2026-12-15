namespace :reminders do
  desc "Send task reminders and overdue notices to everyone whose reminder hour has come. Run hourly."
  task send: :environment do
    # Push notifications go out before this process exits, rather than on a background thread
    ActiveJob::Base.queue_adapter = :inline
    sent = TaskReminder.send_due!
    ending = Pause.send_ending_notices!
    ShoppingItem.prune!
    puts "#{Time.current} reminders sent: #{sent}, pause ending notices: #{ending}"
  end
end

namespace :web_push do
  desc "Print a new VAPID key pair for push notifications (VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY)"
  task generate_keys: :environment do
    key = WebPush.generate_key
    puts "VAPID_PUBLIC_KEY=#{key.public_key}"
    puts "VAPID_PRIVATE_KEY=#{key.private_key}"
  end
end
