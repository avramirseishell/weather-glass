// Test the real settings adapter without a Home Assistant server.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../custom_components/weather_glass/www/weather-glass.js'),'utf8');
const end=source.indexOf('  customElements.define(TAG,WeatherGlass);');
const {integrationConfig,routeAllowed,WeatherGlass,classify,holidayDate,layerBounds}=vm.runInNewContext(source.slice(0,end)+'return {integrationConfig,routeAllowed,WeatherGlass,classify,holidayDate,layerBounds};})();',{customElements:{get:()=>false},HTMLElement:class{},Math,Date,Intl});
function hass(state='on',id='switch.renamed') {return {states:{[id]:{state,attributes:{weather_glass_config:{entity:'weather.example',quality:'low'}}},'sensor.other':{state:'on',attributes:{weather_glass_config:{entity:'weather.dummy'}}},'weather.example':{state:'snowy',attributes:{wind_speed:15,temperature:-5}}}};}
test('renamed switch and selected weather source',()=>{const c=integrationConfig(hass());assert.equal(c.entity,'weather.example');assert.equal(c.enabled_entity,'switch.renamed');assert.equal(c.enabled,true);assert.equal(c.quality,'low');});
test('off, unavailable, missing config fail closed',()=>{assert.equal(integrationConfig(hass('off')).enabled,false);assert.equal(integrationConfig(hass('unavailable')).enabled,false);assert.equal(integrationConfig({states:{}}),null);assert.equal(integrationConfig(null),null);});
test('arbitrary dashboard routes, opt-in and opt-out',()=>{assert.equal(routeAllowed('dashboard-friends',{}),true);assert.equal(routeAllowed('home',{included_paths:'home, dashboard-guest'}),true);assert.equal(routeAllowed('dashboard-guest',{included_paths:'home, dashboard-guest',excluded_paths:'dashboard-guest'}),false);assert.equal(routeAllowed('dashboard-not-selected',{included_paths:'home'}),false);assert.equal(routeAllowed('',{}),false);});
test('configurable blizzard threshold',()=>{const h=hass();assert.equal(classify(h,{entity:'weather.example',blizzard_wind:10}).blizzard,true);assert.equal(classify(h,{entity:'weather.example',blizzard_wind:20}).blizzard,false);});
test('live preview copies and updates wind threshold from integration',()=>{const h=hass();const cfg=h.states['switch.renamed'].attributes.weather_glass_config;const o=Object.create(WeatherGlass.prototype);o.useConfiguredSource=true;o.config={};o.update=()=>{};h.states['weather.example'].state='cloudy';cfg.wind_threshold=20;o.hass=h;assert.equal(o.config.wind_threshold,20);assert.equal(classify(h,o.config).air,0);cfg.wind_threshold=12;o.hass=h;assert.equal(o.config.wind_threshold,12);assert.ok(classify(h,o.config).air>0);delete cfg.wind_threshold;o.hass=h;assert.ok(classify(h,o.config).air>0);});
test('respect reduced motion and static quality',()=>{const o=Object.create(WeatherGlass.prototype);o.motion={matches:true};o.quality='high';o.scene={sun:1,garland:1};assert.equal(o.reduced(),true);o.motion={matches:false};assert.equal(o.reduced(),false);o.quality='static';assert.equal(o.reduced(),true);});
test('date is evaluated in selected timezone, not one fixed locale',()=>{const now=new Date('2026-12-27T02:00:00Z');assert.equal(holidayDate('America/New_York',now),false);assert.equal(holidayDate('Europe/London',now),true);});
test('fixed app canvas fills viewport before, during and after document scroll',()=>{
 const rect=(scroll)=>({left:0,top:-scroll,right:1270,bottom:720-scroll});
 for(const offset of [0,87,350,720,1600]){
  const b=layerBounds(1280,720,1270,true,0,rect(offset));
  assert.deepEqual([b.left,b.top,b.w,b.h],[0,0,1270,720]);
 }
});
test('mobile toolbar inset stays viewport-relative even when host is off-screen',()=>{
 for(const offset of [0,200,844,1800]){
  const b=layerBounds(390,844,380,true,38,{left:0,top:-offset,right:380,bottom:844-offset});
  assert.deepEqual([b.left,b.top,b.w,b.h],[0,38,380,806]);
 }
});
test('viewport resize and horizontal scrollbar respect visible width',()=>{
 const b=layerBounds(1920,1080,1903,true,0,{left:0,top:-500,right:1903,bottom:580});
 assert.deepEqual([b.left,b.top,b.w,b.h],[0,0,1903,1080]);
 const fallback=layerBounds(1280,720,0,true,0,{left:0,top:-720,right:1280,bottom:0});
 assert.deepEqual([fallback.w,fallback.h],[1280,720]);
});
test('view-only fallback remains clipped to visible view',()=>{
 const b=layerBounds(1280,720,1270,false,0,{left:55,top:56,right:1270,bottom:700});
 assert.deepEqual([b.left,b.top,b.w,b.h],[55,56,1215,644]);
});
