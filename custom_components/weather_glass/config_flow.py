"""Configure the weather source and appearance from the Home Assistant UI."""
import re

import probatio as vol
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import DEFAULTS, DOMAIN, settings_for

ROUTE = re.compile(r"^[A-Za-z0-9_-]+$")


def _schema(values):
    def entity_field(key, domain):
        # Optional entity selector: absence means use the primary weather entity
        # (or disable sun if no solar entity is selected).
        marker = vol.Optional(key)
        return marker, selector.EntitySelector(selector.EntitySelectorConfig(domain=domain))

    schema = {
        vol.Required("entity", default=values["entity"]) if values["entity"] else vol.Required("entity"):
            selector.EntitySelector(selector.EntitySelectorConfig(domain="weather")),
        **dict([entity_field("temperature_entity", "sensor"),
                entity_field("precipitation_entity", "sensor"),
                entity_field("sun_entity", "sun")]),
        vol.Required("quality", default=values["quality"]): vol.In(["high", "auto", "low", "static"]),
        vol.Required("intensity", default=values["intensity"]): vol.In(["0.5", "1", "1.5"]),
        vol.Required("cold_start", default=values["cold_start"]): vol.All(vol.Coerce(float), vol.Range(min=-30, max=15)),
        vol.Required("heat_start", default=values["heat_start"]): vol.All(vol.Coerce(float), vol.Range(min=10, max=34)),
        vol.Required("wind_threshold", default=values["wind_threshold"]): vol.All(vol.Coerce(float), vol.Range(min=0, max=120)),
        vol.Required("blizzard_wind", default=values["blizzard_wind"]): vol.All(vol.Coerce(float), vol.Range(min=0, max=120)),
        vol.Required("show_sun", default=values["show_sun"]): bool,
        vol.Required("show_garland", default=values["show_garland"]): bool,
        vol.Required("sidebar", default=values["sidebar"]): bool,
        vol.Optional("included_paths", default=values["included_paths"]): str,
        vol.Optional("excluded_paths", default=values["excluded_paths"]): str,
    }
    return vol.Schema(schema)


def _validate(hass, user_input):
    values = {**DEFAULTS, **user_input}
    errors = {}
    if not values["entity"].startswith("weather.") or not hass.states.get(values["entity"]):
        errors["entity"] = "weather_required"
    for key, domain in (("temperature_entity", "sensor"), ("precipitation_entity", "sensor"), ("sun_entity", "sun")):
        entity_id = values[key] or ""
        if entity_id and (not entity_id.startswith(f"{domain}.") or not hass.states.get(entity_id)):
            errors[key] = "entity_missing"
        values[key] = entity_id
    if not 0 <= values["wind_threshold"] <= 120:
        errors["wind_threshold"] = "wind_threshold_range"
    if values["cold_start"] >= values["heat_start"]:
        errors["heat_start"] = "temperature_order"
    for key in ("included_paths", "excluded_paths"):
        paths = [value.strip().strip("/") for value in values[key].split(",") if value.strip()]
        if any(not ROUTE.fullmatch(path) for path in paths):
            errors[key] = "invalid_paths"
        values[key] = ",".join(dict.fromkeys(paths))
    return values, errors


class WeatherGlassConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        values = {**DEFAULTS}
        if self.hass.states.get("sun.sun"):
            values["sun_entity"] = "sun.sun"
        if user_input is not None:
            values, errors = _validate(self.hass, user_input)
            if not errors:
                return self.async_create_entry(title="Weather Glass", data=values)
        else:
            errors = {}
        return self.async_show_form(step_id="user", data_schema=self.add_suggested_values_to_schema(_schema(values), {key: value for key, value in values.items() if value != ""}), errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return WeatherGlassOptionsFlow()


class WeatherGlassOptionsFlow(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        values = settings_for(self.config_entry)
        if user_input is not None:
            values, errors = _validate(self.hass, user_input)
            if not errors:
                return self.async_create_entry(title="", data=values)
        else:
            errors = {}
        return self.async_show_form(step_id="init", data_schema=self.add_suggested_values_to_schema(_schema(values), {key: value for key, value in values.items() if value != ""}), errors=errors)
