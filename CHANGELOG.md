# Changelog

## 0.1.3

- Added a configurable wind streak threshold (0–120 km/h), defaulting to 15 km/h, independent of the existing 10 km/h blizzard default.
- Measured wind takes priority over native windy labels; native labels remain a fallback when speed is missing. Gusts only amplify active wind effects.
- The threshold updates live, including the preview's live weather mode, with no reset of existing settings.

## 0.1.2

- Wind streaks now activate from a measured speed of 10 km/h, regardless of the weather condition, and gusts increase their intensity.
- Cloudy and partly cloudy scenes accelerate clouds along the actual wind direction without replacing sunlight, fog or precipitation.
- Blizzard keeps its own wind motion without a duplicate streak layer; explicit windy conditions remain supported.
- Marketplace installation now starts with search, with the repository link as a fallback.

## 0.1.1

- Fog now drifts along both the top and bottom edges, with matching softness and independent motion.
- Clarified the Russian name of the effects switch without changing its entity ID.
- Added regression coverage for the mirrored fog layers.

## 0.1.0

- Initial Weather Glass integration for Home Assistant.
- Automatic weather effects on supported dashboards; configurable dashboard inclusion and exclusion.
- Rain, drizzle, downpour, snow, blizzard, sleet, hail, frost, heat, sun, clouds, wind, fog and thunderstorms.
- Calendar-based holiday lights, desktop sidebar reflection and an optional preview card.
- UI configuration in English and Russian, selectable weather sources, temperature and wind thresholds.
- Four quality modes, adjustable intensity, reduced-motion support and global on/off switch.
- Local Canvas 2D rendering without external assets or analytics.
- Viewport-anchored effects remain full-height while scrolling the dashboard.
