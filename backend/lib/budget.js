const { ApiError } = require('./errors');

// Daily cap on provider credits spent by this server. Geoapify's free plan allows 3,000 credits a day, and a per-IP
// rate limit alone cannot protect that: many visitors together can still burn through it. When the cap is reached we
// answer with a clear 503 instead of letting the provider start rejecting the key. Resets at UTC midnight.
// In memory, so it also resets when the process restarts (a limitation documented in the README).
function createBudget(dailyLimit, now = () => new Date()) {
  let day = now().toISOString().slice(0, 10);
  let spent = 0;

  return {
    spend(credits) {
      const today = now().toISOString().slice(0, 10);
      if (today !== day) {
        day = today;
        spent = 0;
      }
      if (spent + credits > dailyLimit) {
        throw new ApiError(503, "FoodFinder has reached today's search limit. Please try again tomorrow.");
      }
      spent += credits;
    },
    get spent() {
      return spent;
    },
  };
}

module.exports = { createBudget };
