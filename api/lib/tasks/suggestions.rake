namespace :suggestions do
  desc "Offer each person the best suggestion for them, take back ones that no longer apply, and measure applied ones. Run weekly."
  task generate: :environment do
    result = Suggestions::Generator.run!
    puts "#{Time.current} suggestions (#{Suggestions.mode}): #{result[:offered]} offered, " \
      "#{result[:expired]} taken back, #{result[:measured]} measured"
  end
end
