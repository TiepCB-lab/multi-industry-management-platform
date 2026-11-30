-- FNB is the old restaurant code; preserve its meaning when reading the current enum.
UPDATE tenants SET industry_type = 'FNB_RESTAURANT' WHERE industry_type = 'FNB';
