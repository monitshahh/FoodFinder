const config = require('./config');
const { createApp } = require('./app');

createApp().listen(config.port, () => {
  console.log(`FoodFinder API listening on http://localhost:${config.port}`);
  if (!config.geoapifyKey) console.warn('GEOAPIFY_API_KEY is not set: searches will return 503.');
});
