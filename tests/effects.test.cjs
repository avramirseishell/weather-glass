// Weather Glass: run with node --test tests/effects.test.cjs.
// Extract only the local rendering and classification implementation, without mounting HA.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../custom_components/weather_glass/www/weather-glass.js'),'utf8');
const end=source.indexOf('  customElements.define(TAG,WeatherGlass);');
assert.ok(end>0);
let seed=12345678;
const math=Object.create(Math);math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
class MockPath {constructor(){this.rounds=0;}moveTo(){}lineTo(){}quadraticCurveTo(){this.rounds++;}closePath(){}}
const {WeatherGlass,classify,presets,holidayDate}=vm.runInNewContext(source.slice(0,end)+'return {WeatherGlass,classify,presets,holidayDate};})();',{customElements:{get:()=>false},HTMLElement:class{},Math:math,Path2D:MockPath,Date,Intl});
function scene(state,attrs={},solar={},extra={},cfg={}){
  return classify({states:{'weather.test':{state,attributes:{temperature:10,temperature_unit:'°C',wind_speed:0,wind_speed_unit:'km/h',...attrs}},'sun.sun':{state:'above_horizon',attributes:{elevation:42,azimuth:180},...solar},...extra}},{entity:'weather.test',...cfg});
}
const modes={
  cloudy:{cloud:.85},partlycloudy:{cloud:.43,sun:.75},fog:{fog:.85},windy:{air:0},
  'windy-variant':{air:0,cloud:.85,windyCloud:false},rainy:{rain:.58},pouring:{rain:1},
  lightning:{storm:1,cloud:.85,rain:0},'lightning-rainy':{storm:1,cloud:.85,rain:1},
  snowy:{snow:.45,blizzard:false},'snowy-rainy':{snow:.42,rain:.42},hail:{hail:.82,rain:.25},
  sunny:{sun:.75},'clear-night':{sun:0,rain:0},exceptional:{rain:0,cloud:0},
  unknown:{sun:0,rain:0,heat:0},unavailable:{snow:0,cloud:0,frost:0}
};
for(const [state,expected] of Object.entries(modes))test('weather: '+state,()=>{const out=scene(state);for(const [k,v] of Object.entries(expected))assert.equal(out[k],v,k)});
test('temperature bounds and combinations',()=>{
  assert.equal(scene('cloudy',{temperature:0}).frost,0);
  assert.equal(scene('cloudy',{temperature:-10}).frost,.5);
  assert.equal(scene('snowy',{temperature:-30}).frost,1);
  assert.equal(scene('rainy',{temperature:18}).heat,0);
  assert.equal(scene('rainy',{temperature:26.5}).heat,.5);
  assert.equal(scene('pouring',{temperature:35}).heat,1);
  assert.equal(scene('lightning-rainy',{temperature:45}).heat,1);
  assert.equal(scene('pouring',{temperature:35}).rain,1);
  assert.equal(scene('rainy',{temperature:14,temperature_unit:'°F'}).frost,.5);
  assert.equal(scene('rainy',{temperature:263.15,temperature_unit:'K'}).frost,.5);
  assert.equal(scene('rainy',{}, {},{'sensor.temp':{state:'-10',attributes:{unit_of_measurement:'°C'}}},{temperature_entity:'sensor.temp'}).frost,.5);
});
test('blizzard threshold and wind direction/units',()=>{
  assert.equal(scene('snowy',{wind_speed:9.9}).blizzard,false);
  assert.equal(scene('snowy',{wind_speed:10}).blizzard,true);
  assert.equal(scene('snowy',{wind_speed:3,wind_speed_unit:'m/s'}).blizzard,true);
  assert.equal(scene('snowy-rainy',{wind_speed:50}).blizzard,false);
  assert.ok(scene('windy',{wind_bearing:90,wind_speed:20}).windX<-.99);
  assert.ok(scene('windy-variant',{wind_bearing:270,wind_speed:20}).windX>.99);
  assert.equal(scene('windy',{wind_speed:10,wind_speed_unit:'mph'}).windKmh,16.09344);
  assert.equal(scene('windy',{wind_speed:10,wind_speed_unit:'kn'}).windKmh,18.52);
});
test('sun day/night, altitude, mirrored dawn/dusk',()=>{
  assert.equal(scene('sunny',{}, {state:'below_horizon',attributes:{elevation:-10,azimuth:160}}).sun,0);
  assert.equal(scene('partlycloudy',{}, {state:'above_horizon',attributes:{elevation:0,azimuth:100}}).sun,0);
  const a=scene('sunny',{}, {state:'above_horizon',attributes:{elevation:8,azimuth:90}});
  const b=scene('sunny',{}, {state:'above_horizon',attributes:{elevation:8,azimuth:270}});
  assert.ok(a.sun>0&&a.sunX<.5&&b.sunX>.5);
  assert.ok(Math.abs(a.sunX+b.sunX-1)<1e-8);
  assert.equal(scene('sunny',{}, {}, {},{show_sun:false}).sun,0);
});
test('optional rain sensor units',()=>{
  const cfg={precipitation_entity:'sensor.rain'};
  assert.equal(scene('rainy',{}, {},{'sensor.rain':{state:'1',attributes:{unit_of_measurement:'mm/h'}}},cfg).rain,1/6);
  assert.equal(scene('rainy',{}, {},{'sensor.rain':{state:'1',attributes:{unit_of_measurement:'mm'}}},cfg).rain,.58);
});
test('holiday Moscow boundaries',()=>{
  for(const [stamp,expected] of [['2026-12-26T20:59:59Z',false],['2026-12-26T21:00:00Z',true],['2027-01-01T00:00:00Z',true],['2027-01-06T20:59:59Z',true],['2027-01-06T21:00:00Z',false]])
    assert.equal(holidayDate('Europe/Moscow',new Date(stamp)),expected,stamp);
});
test('rounded black-wire garland geometry',()=>{
  const o=Object.create(WeatherGlass.prototype);o.low=()=>false;
  const g=o.garlandLayout(1280,720);assert.equal(g.wire.rounds,4);assert.ok(g.bulbs.length>100);
  for(const b of g.bulbs)assert.ok(b.rate>=.30&&b.rate<=.444);
});
test('large rain drops, heavy rain denser and larger, drizzle preserved',()=>{
  const o=Object.create(WeatherGlass.prototype);o.w=1000;o.h=800;o.low=()=>false;
  const samples=Object.fromEntries([.28,.63,1].map(level=>{o.scene={rainLevel:level};return [level,Array.from({length:5000},()=>o.makeDrop(false).r)]}));
  assert.ok(Math.min(...samples[.28])<1);
  assert.ok(samples[.63].every(v=>v>=2.9&&v<=6));
  assert.ok(samples[1].every(v=>v>=3.5&&v<=8.2));
  assert.ok(samples[.63].filter(v=>v>=4.2).length/5000>.60);
  assert.ok(samples[1].filter(v=>v>=5).length/5000>.70);
  o.scene={...presets.rain,rainLevel:.63};o.reseed();const normalCount=o.drops.length;
  o.scene={...presets.downpour,rainLevel:1};o.reseed();assert.ok(o.drops.length>normalCount*2);
});

test('fog: equally soft mirrored top and bottom banks, independently drifting',()=>{
  const o=Object.create(WeatherGlass.prototype);o.layer={dataset:{}};o.fogSprite=i=>i;
  const calls=[],stack=[];let yOffset=0,yScale=1;
  const ctx={globalAlpha:1,save(){stack.push([yOffset,yScale,this.globalAlpha])},
    restore(){[yOffset,yScale,this.globalAlpha]=stack.pop()},
    translate(x,y){yOffset+=yScale*y},scale(x,y){yScale*=y},
    drawImage(i,x,y,w,h){calls.push({i,x,y:yOffset+y*yScale,h:h*yScale,w,alpha:this.globalAlpha})}};
  o.fog(ctx,1000,800,7,{fog:.85,windDir:1});
  const bottom=calls.filter(d=>d.h>0),top=calls.filter(d=>d.h<0);
  assert.ok(bottom.length>=3&&top.length>=3);
  for(let i=0;i<3;i++){
    const b=bottom.find(d=>d.i===i),a=top.find(d=>d.i===i);
    assert.ok(b&&a);assert.equal(b.y+b.h,800);assert.equal(a.y+a.h,0);
    assert.equal(a.h,-b.h);assert.equal(a.alpha,b.alpha);assert.notEqual(a.x,b.x);
    assert.ok(b.y>400&&a.y<400);
  }
  const oldBottom=o.layer.dataset.fogX,oldTop=o.layer.dataset.fogTopX;
  o.fog(ctx,1000,800,9,{fog:.85,windDir:1});
  assert.notEqual(o.layer.dataset.fogX,oldBottom);assert.notEqual(o.layer.dataset.fogTopX,oldTop);
  assert.equal(stack.length,0);assert.equal(yScale,1);
});

test('measured wind is additive at the default 15 km/h, independent of provider labels',()=>{
  const below=scene('cloudy',{wind_speed:14.99,wind_gust_speed:45});
  assert.equal(below.air,0);assert.equal(below.windyCloud,false);
  const edge=scene('cloudy',{wind_speed:15});
  assert.ok(edge.air>0);assert.equal(edge.windyCloud,true);assert.equal(edge.cloud,.85);
  const real=scene('cloudy',{wind_speed:19.44,wind_gust_speed:40.68,wind_bearing:164});
  assert.equal(real.windKmh,19.44);assert.equal(real.windyCloud,true);assert.ok(real.air>scene('cloudy',{wind_speed:19.44}).air);
  assert.ok(real.air<=1.2);assert.ok(real.windX<0&&real.windY<0);
  for(const [unit,speed] of [['m/s',4.2],['mph',9.4],['kn',8.2]]){
    assert.ok(scene('cloudy',{wind_speed:speed,wind_speed_unit:unit}).air>0,unit);
  }
  assert.equal(scene('cloudy',{wind_speed:4.1,wind_speed_unit:'m/s'}).air,0);
  assert.ok(Math.abs(scene('cloudy',{wind_speed:5.4,wind_speed_unit:'m/s',wind_gust_speed:11.3}).air-real.air)<1e-10);
  assert.equal(scene('cloudy',{wind_speed:null,wind_gust_speed:90}).air,0);
  assert.equal(scene('cloudy',{wind_speed:-5,wind_gust_speed:90}).air,0);
  assert.equal(scene('exceptional',{wind_speed:50}).air,0);
  assert.equal(scene('unavailable',{wind_speed:50}).air,0);
  assert.equal(scene('windy',{wind_speed:0}).air,0);
  assert.equal(scene('windy-variant',{wind_speed:5}).windyCloud,false);
  assert.equal(scene('windy',{wind_speed:null}).air,.85);
  assert.equal(scene('windy-variant',{wind_speed:undefined}).windyCloud,true);
  assert.ok(scene('windy',{wind_speed:15}).air>0);
  assert.equal(scene('windy-variant',{wind_speed:15}).windyCloud,true);
});
test('wind threshold independent of blizzard, valid range and zero',()=>{
  const at=(state,speed,threshold,extra={})=>scene(state,{wind_speed:speed,...extra},{},{},{wind_threshold:threshold});
  assert.equal(at('cloudy',24.99,25,{wind_gust_speed:100}).air,0);
  assert.ok(at('cloudy',25,25).air>0);
  assert.equal(at('windy',19.99,20).air,0);
  assert.ok(at('windy-variant',20,20).windyCloud);
  assert.equal(at('cloudy',0,0).air,0);
  assert.equal(at('cloudy',null,0).air,0);
  assert.ok(at('cloudy',.1,0).air>0);
  assert.equal(at('cloudy',119.99,120).air,0);
  assert.ok(at('cloudy',120,120).air>0);
  assert.equal(at('cloudy',14.99,undefined).air,0);
  assert.ok(at('cloudy',15,undefined).air>0);
  const snow=at('snowy',12,25);assert.equal(snow.blizzard,true);assert.equal(snow.air,0);
  assert.ok(scene('snowy',{wind_speed:12},{},{},{wind_threshold:10,blizzard_wind:20}).air>0);
});
test('wind combines with sun, clouds, fog, rain, thunder, hail and sleet',()=>{
  for(const [state,parts] of Object.entries({
    partlycloudy:['cloud','sun'],sunny:['sun'],'clear-night':[],
    fog:['fog'],rainy:['rain'],pouring:['rain'],lightning:['storm','cloud'],
    'lightning-rainy':['storm','cloud','rain'],hail:['hail','rain'],'snowy-rainy':['snow','rain']
  })){
    const cold=scene(state,{wind_speed:22,temperature:-5});
    assert.ok(cold.air>0,state);assert.ok(cold.frost>0,state);
    for(const k of parts)assert.ok(cold[k]>0,state+' '+k);
    assert.equal(cold.windyCloud,parts.includes('cloud'),state);
  }
  const blizzard=scene('snowy',{wind_speed:10,wind_gust_speed:50});
  assert.equal(blizzard.blizzard,true);assert.ok(blizzard.snow>0);assert.equal(blizzard.air,0);
  const custom=scene('snowy',{wind_speed:15},{},{},{blizzard_wind:20});
  assert.equal(custom.blizzard,false);assert.ok(custom.air>0);
});
test('actual cloud motion follows wind for both overcast and partly cloudy',()=>{
  for(const cloud of [1.275,.645]){
    for(const windX of [-1,1]){
      const o=Object.create(WeatherGlass.prototype);o.layer={dataset:{}};o.cloudSprite=i=>i;
      const ctx={globalAlpha:1,save(){},restore(){},drawImage(){}};
      const s={cloud,wind:.46,windDir:windX,windX,windKmh:20,windyCloud:true,sunX:.5};
      o.clouds(ctx,1000,800,0,s);const before=Number(o.layer.dataset.cloudX);
      o.clouds(ctx,1000,800,.1,s);const after=Number(o.layer.dataset.cloudX);
      assert.equal(Number(o.layer.dataset.cloudSpeed),windX*30);
      assert.ok((after-before)*windX>0,cloud+' '+windX);
      const old=Number(o.layer.dataset.cloudX);
      o.clouds(ctx,1000,800,.2,{...s,windyCloud:false});
      assert.ok(Math.abs(Number(o.layer.dataset.cloudX)-old)<10);
    }
  }
});
