# Warns at boot if SUGGESTIONS is set to a mode Suggestions doesn't know (see Suggestions.mode)
Rails.application.config.after_initialize do
  Suggestions.warn_if_unknown_mode
end
