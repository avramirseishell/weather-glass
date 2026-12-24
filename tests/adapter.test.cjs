// Test the real settings adapter without a Home Assistant server.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../custom_components/weather_glass/www/weather-glass.js'),'utf8');
const end=source.indexOf('  customElements.define(TAG,WeatherGlass);');
const {integrationConfig,routeAllowed,WeatherGlass,classify,holidayDate}=vm.runInNewContext(source.slice(0,end)+'return {integrationConfig,routeAllowed,WeatherGlass,classify,holidayDate};})();',{customElements:{get:()=>false},HTMLElement:class{},Math,Date,Intl});
function hass(state='on',id='switch.renamed') {return {states:{[id]:{state,attributes:{weather_glass_config:{entity:'weather.example',quality:'low'}}},'sensor.other':{state:'on',attributes:{weather_glass_config:{entity:'weather.dummy'}}},'weather.example':{state:'snowy',attributes:{wind_speed:15,temperature:-5}}}};}
test('renamed switch and selected weather source',()=>{const c=integrationConfig(hass());assert.equal(c.entity,'weather.example');assert.equal(c.enabled_entity,'switch.renamed');assert.equal(c.enabled,true);assert.equal(c.quality,'low');});
test('off, unavailable, missing config fail closed',()=>{assert.equal(integrationConfig(hass('off')).enabled,false);assert.equal(integrationConfig(hass('unavailable')).enabled,false);assert.equal(integrationConfig({states:{}}),null);assert.equal(integrationConfig(null),null);});
test('arbitrary dashboard routes, opt-in and opt-out',()=>{assert.equal(routeAllowed('dashboard-friends',{}),true);assert.equal(routeAllowed('home',{included_paths:'home, dashboard-guest'}),true);assert.equal(routeAllowed('dashboard-guest',{included_paths:'home, dashboard-guest',excluded_paths:'dashboard-guest'}),false);assert.equal(routeAllowed('dashboard-not-selected',{included_paths:'home'}),false);assert.equal(routeAllowed('',{}),false);});
test('configurable blizzard threshold',()=>{const h=hass();assert.equal(classify(h,{entity:'weather.example',blizzard_wind:10}).blizzard,true);assert.equal(classify(h,{entity:'weather.example',blizzard_wind:20}).blizzard,false);});
test('respect reduced motion and static quality',()=>{const o=Object.create(WeatherGlass.prototype);o.motion={matches:true};o.quality='high';o.scene={sun:1,garland:1};assert.equal(o.reduced(),true);o.motion={matches:false};assert.equal(o.reduced(),false);o.quality='static';assert.equal(o.reduced(),true);});
test('date is evaluated in selected timezone, not one fixed locale',()=>{const now=new Date('2026-12-27T02:00:00Z');assert.equal(holidayDate('America/New_York',now),false);assert.equal(holidayDate('Europe/London',now),true);});
