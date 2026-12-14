# Deleted tasks and leftovers wait here (soft deleted, see acts_as_paranoid on each model)
# until someone restores them, deletes them for good, or they've been here KEEP_FOR and
# purge_expired! clears them out. A daily cron job runs that (deploy/purge-recovery-bin.sh).
module RecoveryBin
  KEEP_FOR = 30.days

  def self.models = [ TimelineItem, Leftover ]

  # Deletes for good whatever was deleted more than KEEP_FOR ago. One at a time, so a task's
  # history goes with it and each household hears its bin changed. Returns how many of each
  # it cleared, e.g. { "TimelineItem" => 2, "Leftover" => 0 }.
  def self.purge_expired!(now: Time.current)
    models.to_h do |model|
      expired = model.only_deleted.where(deleted_at: ...(now - KEEP_FOR))
      [ model.name, expired.find_each.count(&:really_destroy!) ]
    end
  end
end
