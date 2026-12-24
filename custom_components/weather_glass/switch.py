"""One restored switch, with local settings available through HA state."""
from homeassistant.components.switch import SwitchEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_OFF
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.restore_state import RestoreEntity

from .const import CONFIG_ATTRIBUTE, settings_for


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    async_add_entities([WeatherGlassSwitch(entry)])


class WeatherGlassSwitch(SwitchEntity, RestoreEntity):
    """A global, automation-compatible on/off switch."""

    _attr_has_entity_name = True
    _attr_translation_key = "effects"
    _attr_should_poll = False
    _attr_icon = "mdi:weather-partly-snowy-rainy"
    _attr_is_on = True

    def __init__(self, entry: ConfigEntry) -> None:
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_effects"

    @property
    def extra_state_attributes(self):
        return {CONFIG_ATTRIBUTE: settings_for(self._entry)}

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        last = await self.async_get_last_state()
        if last is not None:
            self._attr_is_on = last.state != STATE_OFF
        self.async_on_remove(self._entry.add_update_listener(self._async_options_updated))

    async def _async_options_updated(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        """Publish updated options without reloading the integration or switch."""
        self._entry = entry
        self.async_write_ha_state()

    async def async_turn_on(self, **kwargs) -> None:
        self._attr_is_on = True
        self.async_write_ha_state()

    async def async_turn_off(self, **kwargs) -> None:
        self._attr_is_on = False
        self.async_write_ha_state()
