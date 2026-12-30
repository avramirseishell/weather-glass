"""Weather Glass defaults shared by setup, options and frontend."""
DOMAIN = "weather_glass"
VERSION = "0.1.3"
STATIC_URL = "/weather_glass_static"
SCRIPT_URL = f"{STATIC_URL}/weather-glass.js?v={VERSION}"
CONFIG_ATTRIBUTE = "weather_glass_config"
DEFAULTS = {
    "entity": "",
    "temperature_entity": "",
    "precipitation_entity": "",
    "sun_entity": "",
    "quality": "high",
    "intensity": "1.5",
    "cold_start": 0.0,
    "heat_start": 18.0,
    "wind_threshold": 15.0,
    "blizzard_wind": 10.0,
    "show_sun": True,
    "show_garland": True,
    "sidebar": True,
    "included_paths": "",
    "excluded_paths": "",
}


def settings_for(entry):
    """Return only supported values, not the config entry or private metadata."""
    combined = {**entry.data, **entry.options}
    return {key: combined.get(key, default) for key, default in DEFAULTS.items()}
