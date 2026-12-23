# Plans and system admins, by hand until there's billing. Who's who is given as HOUSEHOLD=<id>, or
# EMAIL=<email> or USER_ID=<id> for a person (not USER: that's the shell's own login name). Run on
# the server with deploy/prod.sh (see deploy/README.md).
namespace :plans do
  desc <<~DESC.squish
    Give a household or a person a product (Plans::PRODUCTS, default plus): HOUSEHOLD=<id> or EMAIL=<email> or USER_ID=<id>,
    optional PRODUCT, UNTIL (a date; open-ended if not given) and NOTE.
    Example: rails plans:grant HOUSEHOLD=12 UNTIL=2027-06-30 NOTE="Beta tester"
  DESC
  task grant: :environment do
    owner = PlanTasks.owner!
    product = ENV.fetch("PRODUCT", "plus")
    ends_at = ENV["UNTIL"].presence && Time.zone.parse(ENV["UNTIL"]).end_of_day
    entitlement = owner.entitlements.create!(product:, ends_at:, note: ENV["NOTE"], source: "manual")
    puts "#{PlanTasks.describe(owner)} now has #{product}#{ends_at ? " until #{ends_at.to_date}" : ''} (entitlement #{entitlement.id})"
  rescue ActiveRecord::RecordInvalid => e
    abort e.message
  end

  desc <<~DESC.squish
    End a household's or person's product now, and cancel any due to start later (a record is kept of one that's
    started): HOUSEHOLD=<id> or EMAIL=<email> or USER_ID=<id>, optional PRODUCT (default plus)
  DESC
  task revoke: :environment do
    owner = PlanTasks.owner!
    product = ENV.fetch("PRODUCT", "plus")
    ended = owner.entitlements.not_ended.where(product:).each(&:end!)
    abort "#{PlanTasks.describe(owner)} doesn't have #{product}, now or later" if ended.empty?
    puts "#{PlanTasks.describe(owner)} no longer has #{product}"
  end

  desc "List what a household or person has, active or not: HOUSEHOLD=<id> or EMAIL=<email> or USER_ID=<id>"
  task show: :environment do
    owner = PlanTasks.owner!
    puts PlanTasks.describe(owner)
    entitlements = owner.entitlements.order(:starts_at)
    puts "  nothing: the free plan" if entitlements.empty?
    entitlements.each do |e|
      span = "#{e.starts_at.to_date} to #{e.ends_at&.to_date || 'open-ended'}"
      puts "  #{e.product} (#{e.source}) #{span}#{' [active]' if e.active?}#{" - #{e.note}" if e.note.present?}"
    end
  end
end

namespace :admins do
  desc "Make someone a system admin (they can flip feature flags): EMAIL=<email> or USER_ID=<id>"
  task grant: :environment do
    user = PlanTasks.user!
    user.update!(system_admin: true)
    puts "#{PlanTasks.describe(user)} is now a system admin"
  end

  desc "Stop someone being a system admin: EMAIL=<email> or USER_ID=<id>"
  task revoke: :environment do
    user = PlanTasks.user!
    user.update!(system_admin: false)
    puts "#{PlanTasks.describe(user)} is no longer a system admin"
  end

  desc "List the system admins"
  task list: :environment do
    admins = User.where(system_admin: true).order(:id)
    puts admins.any? ? admins.map { |user| PlanTasks.describe(user) } : "No system admins"
  end
end

module PlanTasks
  module_function

  def owner!
    if ENV["HOUSEHOLD"].present? then Household.find_by(id: ENV["HOUSEHOLD"]) or abort "No household #{ENV['HOUSEHOLD']}"
    elsif ENV["EMAIL"].present? || ENV["USER_ID"].present? then user!
    else abort "Set HOUSEHOLD=<id> or EMAIL=<email> or USER_ID=<id>"
    end
  end

  def user!
    user =
      if ENV["EMAIL"].present? then User.find_by(email: ENV["EMAIL"].strip.downcase)
      elsif ENV["USER_ID"].present? then User.find_by(id: ENV["USER_ID"])
      else abort "Set EMAIL=<email> or USER_ID=<id>"
      end
    abort "No user #{ENV['EMAIL'].presence || ENV['USER_ID']}" unless user
    abort "#{describe(user)} is a kid: kids don't have accounts" if user.child?
    user
  end

  def describe(owner)
    owner.is_a?(Household) ? "Household #{owner.id} (#{owner.name})" : "User #{owner.id} (#{owner.email.presence || owner.name})"
  end
end
