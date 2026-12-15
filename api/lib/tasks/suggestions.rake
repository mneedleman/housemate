namespace :suggestions do
  desc "Offer each person the best suggestion for them (holding some back for comparison), take back ones that no longer apply, and measure applied ones. Run weekly."
  task generate: :environment do
    result = Suggestions::Generator.run!
    puts "#{Time.current} suggestions (#{Suggestions.mode}): #{result[:offered]} offered, " \
      "#{result[:held_back]} held back, #{result[:expired]} taken back, #{result[:measured]} measured"
  end
end
