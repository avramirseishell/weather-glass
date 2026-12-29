# Architecture / Архитектура

## Backend

- `manifest.json`: one singleton integration entry; depends on frontend and http. No external packages or APIs.
- `config_flow.py`: UI entity selectors and bounded thresholds, source existence checks, optional dashboard selection/exclusion. Options overwrite defaults from the original config entry. Routes are just first path segments.
- `const.py`: version, static URL and whitelisted settings.
- `__init__.py`: registers the static JS-only directory once at domain setup. Config entry setup adds the switch platform and registers a versioned extra frontend module with Home Assistant. Unload removes the switch and URL. Existing browser sessions see the switch disappear and remove their layer; reload after install/update to retrieve the latest module.
- `switch.py`: RestoreEntity retains the global on/off state. The switch's `weather_glass_config` attribute carries the chosen settings for already-authenticated HA frontend clients. A config-entry listener publishes changed options without restarting or reloading. The frontend locates this switch by its attribute, not its name. No secret/token is needed, no publicly exposed configuration API is created.

## Frontend

`www/weather-glass.js` is a dependency-free IIFE loaded as an extra module. Canvas 2D, not WebGL. It reads the existing `hass.states` for the selected weather/source entities and never calls actions/services or sends data externally. It checks active dashboard routes and native view layout, attaches one invisible custom element and one canvas instead of adding a card to any Lovelace grid. It removes its canvas, mirror, observers and owned styles during route change, switch off or unload. Settings changes recreate one layer; weather changes update scene state.

The app-scoped canvas is anchored to the viewport, with usable browser width and a stable mobile toolbar inset; scrolling the host does not alter the canvas dimensions. At desktop width, the same raster is cropped into the isolated sidebar only if the existing drawer has its own background. It uses blur and modest darkening, not a second simulation. Below 870 CSS pixels it does not mirror the drawer and shifts the upper edge towards the toolbar. UI interactions use the underlying original controls because the canvas has `pointer-events:none`.

The optional preview card claims the canvas for that view, including when a native layer was present; the ordinary layer returns when the preview disappears. Its synthetic effect choice is client-local. It does not persist test weather or modify HA entities.

## Weather classification and rendering

The weather entity state maps into numeric scene components (rain, snow, hail, cloud, fog, storm, air). Temperature is converted to Celsius; frost strength is proportional to distance below threshold and capped after 20 °C difference, heat scales to +35 °C. Wind units km/h, m/s, mph and kn are normalized. The directional vector is the direction *towards* which the air travels, opposite the meteorological bearing. Measured wind at or above 10 km/h independently enables the air-streak layer, including for providers that never emit windy states; native windy conditions are still supported. Gust speed in the same unit increases streak opacity/density with a bounded boost, without changing the mean wind velocity. During pure snowfall the configured wind threshold selects blizzard density; its own wind motion takes precedence over separate streaks. No blizzard override during mixed sleet.

Raindrops use procedural cached asymmetric lens sprites, irregular trails and particle drift. Heavy rain contains more large droplets and longer wet paths. Clouds and fog are rasterized from smooth gradient noise; overcast groups are spaced across the viewport so they cannot all leave it simultaneously. Heat uses a locally varying smooth perimeter gradient and frost uses a cached crystal texture plus gradual falloff. Sun beams have individual length/brightness motion, projected cloud attenuation and warm low-angle tint. Windy overcast and partly cloudy cloud velocity follows the horizontal projection of actual wind; air streaks follow both components. Partial clouds accumulate drift while retaining gaps and sunlight attenuation. Lightning uses a random branching path and a short return flash with occasional weaker repeat; no fullscreen strobe, audio or external textures.

Drawing order: frost → garland → clouds/fog/air/lightning/sun/heat/precipitation (see draw method for exact order) → existing UI. Calendar lights start 27 December and end after 6 January in HA timezone; fallback browser timezone only if unavailable. The lights are drawn from cached color sprites along a black rounded wire; individual colors crossfade. Temperature frames can coexist with any weather.

The high preset targets up to 28fps and 1.15 megapixels; low up to 15fps and 420k pixels. Auto chooses low on limited device memory/CPU where reported. Static and OS reduced-motion pause animation (rare redraws on state/resize changes); lightning is never shown with either. Hidden tabs stop the animation loop. There is only client CPU/GPU canvas compositing; no simulation runs on the HA server.

## Compatibility and testing

Weather Glass targets Home Assistant 2026.11 and later. The frontend necessarily uses internal native layout selectors (`home-assistant-main`, `ha-panel-home`, `ha-panel-lovelace`, `hui-view`, drawer shadow DOM). It fails by not mounting on unsupported views rather than injecting a broken card. Some themes may obscure the layer. The integration has been verified on Home Assistant 2026.12.3. Compatibility depends on the theme, device and Home Assistant frontend version.

Local checks use Node VM for classification, holiday calendar boundaries, wind, settings, large rain drops, reduced motion and preview behavior; Python unittest tests the package metadata, configuration validation and backend contract with stubbed HA APIs; the standalone HTML fixture exercises the actual Canvas implementation and simulated native shadow DOM with a Chromium browser. These are not a substitute for live HA compatibility tests.

Reference: [official integration packaging](https://contributors.home-assistant.io/marketplace/guides/integrations/), [Marketplace validation](https://contributors.home-assistant.io/marketplace/reference/validation/), [options flow](https://contributors.home-assistant.io/core/integrations/options-flow/).
