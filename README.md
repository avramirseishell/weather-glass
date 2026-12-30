# Weather Glass

[Русский README](README.ru.md) · [Changelog](CHANGELOG.md)

[![Open in Home Assistant Marketplace](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=avramirseishell&repository=weather-glass&category=integration)

Bring the weather to life on your Home Assistant dashboards. Weather Glass adds animated atmospheric effects behind your cards and navigation without replacing your wallpaper. Rendering happens locally in the browser using Canvas 2D and follows the weather at your home.

![Animated thunderstorm on a Home Assistant dashboard](docs/screenshots/thunder.webp)

| Cloudy | Sunny |
| --- | --- |
| ![Clouds](docs/screenshots/cloudy.png) | ![Sun rays](docs/screenshots/sun.png) |
| **Frost** | **Sunny and hot** |
| ![Frost](docs/screenshots/frost.png) | ![Sun rays and heat frame](docs/screenshots/heat.png) |

![Snow, frost and holiday lights](docs/screenshots/garland.png)

*Home Assistant dashboard examples with simulated weather and illustrative forecast values.*

## Features

- Rain beads and winding wet trails, drizzle, downpour, snow, blizzard, sleet and hail.
- Wind streaks from 10 km/h combine with the existing weather scene; gusts increase their intensity.
- Moving clouds, soft fog along the top and bottom, wind gusts and branching lightning.
- Animated sunlight follows the sun's position, with warm sunrise and sunset colors and softer rays through clouds.
- Frost and heat appear as a subtle animated perimeter effect, with configurable temperature thresholds.
- Optional colorful holiday lights from December 27 through January 6.
- Compatible with native Home Assistant dashboards, configurable per dashboard; effects sit behind the interface.
- Four quality modes, adjustable intensity, optional desktop sidebar effects and a global on/off switch.
- Local rendering with no external weather calls, analytics, images or additional dependencies.

## Installation

Requires Home Assistant **2026.11 or later** with a configured weather entity. Verified with Home Assistant 2026.12.3.

### Marketplace

1. Open **Settings → Marketplace** and search for **Weather Glass**.
2. Install an available release. Restart Home Assistant if requested.
3. Go to **Settings → Devices & services → Add integration**, search for **Weather Glass**, and follow the setup dialog.
4. Refresh the browser or Companion App after setup to load the frontend module.

If Weather Glass has not appeared in your Marketplace search yet, choose **Add from link**, enter `https://github.com/avramirseishell/weather-glass` and select **Integration**. Connect GitHub if prompted, then continue with step 2.

### Manual installation

1. Download the integration from [Releases](https://github.com/avramirseishell/weather-glass/releases) or clone the repository.
2. Copy the `custom_components/weather_glass` directory into `<config>/custom_components/` on your Home Assistant installation.
3. Restart Home Assistant and add **Weather Glass** in Devices & services.
4. Refresh the frontend.

No YAML configuration, additional Lovelace resource or dashboard card is required for automatic effects.

## Configuration

Open Weather Glass in **Devices & services → Configure** to change its options.

| Setting | Description |
| --- | --- |
| Weather entity | Required; select an existing `weather.*` entity. |
| Outdoor temperature | Optional sensor. Otherwise the weather entity's temperature is used. Supports °C, °F and K. |
| Precipitation rate | Optional instantaneous rain-rate sensor in `mm/h`, for finer distinction between drizzle and rain. |
| Sun entity | Optional solar entity (typically `sun.sun`), used for direction and angle of sunlight. |
| Quality | Full (default), auto, light or static. |
| Intensity | Soft (0.5), normal (1) or strong (1.5, default). |
| Frost threshold | Below 0 °C by default. |
| Heat threshold | Above +18 °C by default. |
| Wind streak threshold | Measured wind from 15 km/h by default (0–120 km/h; 0 means any nonzero measured wind). Independent of the blizzard threshold. |
| Blizzard threshold | Snowfall with wind from 10 km/h by default. |
| Sun rays | Enable or disable animated sunlight. |
| Holiday lights | Enable calendar-based lights, December 27–January 6 inclusive in the HA timezone. |
| Desktop sidebar | Enable a softened mirror of the effects behind the desktop menu. |
| Include dashboards | Comma-separated dashboard paths. Leave empty for all supported dashboards. |
| Exclude dashboards | Comma-separated dashboard paths to exclude. Exclusions take precedence. |

For a dashboard URL such as `/dashboard-example/living-room`, enter `dashboard-example`, not the tab name or full URL.

The integration creates a **Weather Glass effects** switch. Add it to a dashboard or use it in automations to toggle all effects. Its state is retained between restarts.

### Weather behavior

| Weather | Appearance |
| --- | --- |
| Clear / partly cloudy | Solar rays during daylight; animated cloud shadows in partly cloudy conditions. |
| Cloudy | Slowly moving, overlapping clouds. |
| Windy / measured wind ≥ configured threshold (default 15 km/h) | Flowing wind streaks, with stronger gusts increasing intensity. Clouds accelerate in the direction of wind; the other weather effects remain. Blizzard uses its own wind motion without duplicate streaks. |
| Fog | Soft moving mist along the upper and lower edges, drifting independently. |
| Rain / drizzle / pouring | Rain streaks, glass droplets and water trails with different density and size. |
| Thunderstorm | Brief branching lightning; heavy rain added for thunderstorms with precipitation. |
| Snow / sleet / hail | Depth-varied snow or ice particles; blizzard dynamics above the configured wind threshold. |
| Cold / hot | A smooth temperature-dependent frost or heat frame, independent of other weather. |
| Holiday period | Color-changing lights layered above frost and below other weather effects. |

Measured wind speed takes priority over a provider's windy condition; if speed is missing, native windy and windy-variant conditions remain supported. Gusts alone do not enable streaks. Changes to the threshold apply without restarting Home Assistant.

If the weather source becomes unavailable, weather effects are cleared; enabled holiday lights can still follow the calendar.

### Preview

To try an effect without changing actual weather, add this optional manual card to any supported dashboard:

```yaml
type: custom:weather-glass-preview
preview: true
```

Choose a scene, quality, intensity and holiday lights in the card. The preview temporarily replaces the automatic weather layer on that view and never changes Home Assistant entity states.

## Performance and compatibility

Rendering runs on the device displaying Home Assistant, not the HA server. Full quality targets up to 28 fps; light mode reduces resolution and particle count, while static mode avoids animation. Auto quality chooses lighter settings on constrained devices when supported. Animation pauses in hidden tabs and respects the operating system's reduced-motion preference. Lightning is disabled in static/reduced-motion modes.

Weather Glass supports the native Overview and Lovelace views. System pages, external panels and unsupported custom views are not targeted. Opaque themes, card backgrounds or frontend layout changes can conceal the effects. If that happens, try a theme with translucent cards or temporarily disable the integration.

## Updates and removal

Install updates through Marketplace or replace the manual integration directory with the new version. Restart HA when prompted and refresh the browser. The integration stores its settings in Home Assistant; updates do not require recreating dashboards.

To uninstall, remove any preview cards you manually added, delete the Weather Glass integration in Devices & services, uninstall the package from Marketplace (or remove its manual integration directory) and restart HA.

## Support

If you find a problem, open an [issue](https://github.com/avramirseishell/weather-glass/issues) with the Home Assistant and Weather Glass versions, browser/device, theme and steps to reproduce. Remove personal data from logs and screenshots.

[Technical architecture](docs/ARCHITECTURE.md) · [MIT License](LICENSE)
