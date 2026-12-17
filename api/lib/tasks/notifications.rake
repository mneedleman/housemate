namespace :notifications do
  desc <<~DESC.squish
    Send everyone with an account a one-time notification (Notification.announce!). KEY names it:
    anyone who already has it is skipped, so running it again reaches only people who joined since.
    MESSAGE is the text. Optional: TITLE (the push notification's title, default "No Butler"), URL
    (the page a push opens, default /dashboard), PUSH=false (only in the app, not pushed), DRY_RUN=1
    (count who'd get it, send nothing).
    Example: rails notifications:announce KEY=new-logo-2026-12 TITLE="New look" MESSAGE="No Butler has a new logo."
  DESC
  task announce: :environment do
    key, message = ENV["KEY"], ENV["MESSAGE"]
    abort "Set KEY and MESSAGE, e.g. KEY=new-logo-2026-12 MESSAGE=\"No Butler has a new logo.\"" if key.blank? || message.blank?

    dry_run = ENV["DRY_RUN"].present? && ENV["DRY_RUN"] != "0"
    push = ENV["PUSH"] != "false"
    count = Notification.announce!(key:, message:, title: ENV["TITLE"], url: ENV["URL"], push:, dry_run:)
    if dry_run
      puts "#{Time.current} announcement #{key}: would go to #{count} #{'person'.pluralize(count)} (dry run, nothing sent)"
    else
      puts "#{Time.current} announcement #{key}: sent to #{count} #{'person'.pluralize(count)}#{' (in the app only)' unless push}"
    end
  rescue ArgumentError => e
    abort e.message
  end
end
