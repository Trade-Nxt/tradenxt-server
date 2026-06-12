const CityTAT = require('../models/CityTAT');

exports.getTATDays = async (vendorId, originCity, destinationCity) => {
  const vendorTAT = await CityTAT.findOne({
    vendorId,
    originCity,
    destinationCity,
    isActive: true
  });
  if (vendorTAT) return vendorTAT.tatDays;

  const defaultTAT = await CityTAT.findOne({
    vendorId: null,
    originCity,
    destinationCity,
    isActive: true
  });
  if (defaultTAT) return defaultTAT.tatDays;

  return null;
};
