"""Offline package and backend contract tests. No Home Assistant installation needed."""
import ast
import asyncio
import importlib.util
import json
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import AsyncMock, Mock

ROOT = Path(__file__).resolve().parents[1]
COMP = ROOT / "custom_components" / "weather_glass"


def load(name, file):
    spec = importlib.util.spec_from_file_location(name, COMP / file)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def module(name, **attrs):
    obj = types.ModuleType(name)
    obj.__dict__.update(attrs)
    sys.modules[name] = obj
    return obj


class SwitchEntity:
    async def async_added_to_hass(self):
        pass


class RestoreEntity:
    async def async_get_last_state(self):
        return getattr(self, "last_state", None)


module("custom_components")
module("custom_components.weather_glass", __path__=[str(COMP)])
module("homeassistant")
module("homeassistant.components")
add_url, remove_url = Mock(), Mock()
module("homeassistant.components.frontend", add_extra_js_url=add_url, remove_extra_js_url=remove_url)
module("homeassistant.components.http", StaticPathConfig=lambda *args: args)
module("homeassistant.components.switch", SwitchEntity=SwitchEntity)
module("homeassistant.config_entries", ConfigEntry=object, ConfigFlow=object, OptionsFlow=object)
module("homeassistant.const", Platform=types.SimpleNamespace(SWITCH="switch"), STATE_OFF="off")
module("homeassistant.core", HomeAssistant=object)
module("homeassistant.helpers", config_validation=types.SimpleNamespace(config_entry_only_config_schema=lambda x: x))
module("homeassistant.helpers.typing", ConfigType=dict)
module("homeassistant.helpers.entity_platform", AddEntitiesCallback=object)
module("homeassistant.helpers.restore_state", RestoreEntity=RestoreEntity)
const = load("custom_components.weather_glass.const", "const.py")
backend = load("custom_components.weather_glass.backend", "__init__.py")
switch = load("custom_components.weather_glass.switch", "switch.py")


class PackageTests(unittest.TestCase):
    def test_manifest_and_versions(self):
        manifest = json.loads((COMP / "manifest.json").read_text())
        metadata = json.loads((ROOT / "hacs.json").read_text())
        self.assertEqual(manifest["domain"], COMP.name)
        self.assertEqual(manifest["version"], const.VERSION)
        self.assertIn(f"v={const.VERSION}", const.SCRIPT_URL)
        self.assertEqual(metadata["name"], manifest["name"])
        self.assertTrue(manifest["config_flow"])
        self.assertTrue(manifest["single_config_entry"])
        self.assertEqual(set(manifest["dependencies"]), {"frontend", "http"})
        self.assertTrue((COMP / "www" / "weather-glass.js").is_file())
        self.assertTrue((COMP / "brand" / "icon.png").is_file())

    def test_ast_and_translations(self):
        for file in COMP.glob("*.py"):
            ast.parse(file.read_text(encoding="utf-8"), filename=str(file))
        en, ru = (json.loads((COMP / "translations" / f"{lang}.json").read_text(encoding="utf-8")) for lang in ("en", "ru"))
        for lang in (en, ru):
            self.assertEqual(set(lang["config"]["step"]["user"]["data"]), set(const.DEFAULTS))
            self.assertEqual(set(lang["options"]["step"]["init"]["data"]), set(const.DEFAULTS))
            self.assertIn("effects", lang["entity"]["switch"])
        self.assertEqual(set(en["config"]["error"]), set(ru["config"]["error"]))

    def test_settings_isolated(self):
        entry = types.SimpleNamespace(data={"entity": "weather.example", "secret": "ignored"}, options={"quality": "low", "other": "ignored"})
        cfg = const.settings_for(entry)
        self.assertEqual(cfg["quality"], "low")
        self.assertEqual(cfg["wind_threshold"], 15.0)
        self.assertEqual(cfg["blizzard_wind"], 10.0)
        entry.options["wind_threshold"] = 25.0
        self.assertEqual(const.settings_for(entry)["wind_threshold"], 25.0)
        self.assertEqual(const.settings_for(entry)["blizzard_wind"], 10.0)
        self.assertEqual(cfg["entity"], "weather.example")
        self.assertEqual(set(cfg), set(const.DEFAULTS))

    def test_config_validation(self):
        # Load the actual pure validation function without requiring HA's UI modules.
        import re
        tree = ast.parse((COMP / "config_flow.py").read_text(encoding="utf-8"))
        func = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == "_validate")
        ns = {"DEFAULTS": const.DEFAULTS, "ROUTE": re.compile(r"^[A-Za-z0-9_-]+$")}
        exec(compile(ast.Module(body=[func], type_ignores=[]), "<config-validation>", "exec"), ns)
        validate = ns["_validate"]
        hass = types.SimpleNamespace(states={"weather.example": object(), "sensor.temp": object(), "sun.sun": object()})
        cfg, errors = validate(hass, {"entity": "weather.example", "temperature_entity": "sensor.temp", "sun_entity": "sun.sun", "included_paths": "home, /dashboard-demo/,home"})
        self.assertEqual(errors, {})
        self.assertEqual(cfg["included_paths"], "home,dashboard-demo")
        cfg, errors = validate(hass, {"entity": "weather.example"})
        self.assertEqual(errors, {})
        self.assertEqual(cfg["temperature_entity"], "")
        self.assertEqual(cfg["sun_entity"], "")
        self.assertEqual(cfg["wind_threshold"], 15.0)
        for threshold in (0, 15, 120):
            cfg, errors = validate(hass, {"entity": "weather.example", "wind_threshold": threshold})
            self.assertEqual(errors, {})
            self.assertEqual(cfg["wind_threshold"], threshold)
        for threshold in (-1, 120.01, float("nan")):
            _, errors = validate(hass, {"entity": "weather.example", "wind_threshold": threshold})
            self.assertEqual(errors, {"wind_threshold": "wind_threshold_range"})
        _, errors = validate(hass, {"entity": "weather.missing", "temperature_entity": "weather.example", "cold_start": 20, "heat_start": 18, "excluded_paths": "https://example.com/home"})
        self.assertEqual(set(errors), {"entity", "temperature_entity", "heat_start", "excluded_paths"})

    def test_lifecycle_and_switch(self):
        async def run():
            add_url.reset_mock()
            remove_url.reset_mock()
            hass = types.SimpleNamespace(
                http=types.SimpleNamespace(async_register_static_paths=AsyncMock()),
                config_entries=types.SimpleNamespace(async_forward_entry_setups=AsyncMock(), async_unload_platforms=AsyncMock(return_value=True)),
            )
            entry = types.SimpleNamespace(entry_id="fake", data={"entity": "weather.example"}, options={}, add_update_listener=Mock(return_value=lambda: None))
            self.assertTrue(await backend.async_setup(hass, {}))
            self.assertTrue(await backend.async_setup_entry(hass, entry))
            add_url.assert_called_once_with(hass, const.SCRIPT_URL)
            entity = switch.WeatherGlassSwitch(entry)
            entity.async_on_remove = Mock()
            entity.async_write_ha_state = Mock()
            entity.last_state = types.SimpleNamespace(state="off")
            await entity.async_added_to_hass()
            self.assertFalse(entity._attr_is_on)
            await entity.async_turn_on()
            self.assertTrue(entity._attr_is_on)
            await entity.async_turn_off()
            self.assertFalse(entity._attr_is_on)
            entry.options = {"quality": "low", "wind_threshold": 25.0}
            await entity._async_options_updated(hass, entry)
            self.assertEqual(entity.extra_state_attributes[const.CONFIG_ATTRIBUTE]["quality"], "low")
            self.assertEqual(entity.extra_state_attributes[const.CONFIG_ATTRIBUTE]["wind_threshold"], 25.0)
            self.assertEqual(entity.extra_state_attributes[const.CONFIG_ATTRIBUTE]["blizzard_wind"], 10.0)
            hass.config_entries.async_unload_platforms.return_value = False
            self.assertFalse(await backend.async_unload_entry(hass, entry))
            remove_url.assert_not_called()
            hass.config_entries.async_unload_platforms.return_value = True
            self.assertTrue(await backend.async_unload_entry(hass, entry))
            remove_url.assert_called_once_with(hass, const.SCRIPT_URL)
        asyncio.run(run())


if __name__ == "__main__":
    unittest.main()
