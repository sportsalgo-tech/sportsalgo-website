// GET /api/public?route=pricing (and /api/pricing) — active package rates & partner discount.
const { handler, db } = require('./_lib/core');
const { getActivePricing, buildServicesMap } = require('./_lib/pricing');

module.exports = handler('GET', async () => {
  const pricing = await getActivePricing(db());
  return {
    ok: true,
    pricing: {
      ...pricing,
      services: buildServicesMap(pricing),
    },
  };
});
