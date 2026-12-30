/* Weather Glass — transparent Canvas 2D effects. Local-only; no external assets, no HA service calls. */
(() => {
  const TAG = 'weather-glass-preview';
  if (customElements.get(TAG)) return;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const rand = (a,b) => a + Math.random()*(b-a);
  const number = (v, fallback=NaN) => v == null || v === '' || !Number.isFinite(Number(v)) ? fallback : Number(v);
  const initial = {air:0,windyCloud:false,windKmh:0,windX:1,windY:0,blizzard:false,storm:0,garland:0,cloud:0,fog:0,rain:0,snow:0,hail:0,frost:0,heat:0,sun:0,sunX:.73,sunElev:42,wind:0,windDir:1};
  const presets = {
    clear:{}, windy:{air:.85,wind:.65,windKmh:27.3,windX:1,windY:0}, windyCloud:{air:.85,cloud:.85,wind:.65,windKmh:27.3,windX:1,windY:0,windyCloud:true}, cloudy:{cloud:.85,wind:.18}, partlycloudy:{cloud:.43,sun:.75,sunX:.75,sunElev:42,wind:.13}, fog:{fog:.85,wind:.08}, sunny:{sun:.75,sunX:.75,sunElev:42}, sunrise:{sun:.58,sunX:.08,sunElev:8}, sunset:{sun:.58,sunX:.92,sunElev:8}, sunmirror:{sun:.75,sunX:.25,sunElev:42}, drizzle:{rain:.28,wind:.06}, rain:{rain:.63,wind:.18},
    downpour:{rain:1,wind:.48}, thunder:{storm:1,cloud:.85,wind:.30}, thunderRain:{storm:1,cloud:.85,rain:1,wind:.48}, snow:{snow:.55,wind:.08},
    snowstorm:{snow:1,wind:.72,blizzard:true}, sleet:{snow:.42,rain:.45,wind:.25},
    hail:{hail:.75,rain:.23,wind:.35}, frost:{frost:.65},
    heat:{heat:.85}, winter:{snow:.66,frost:.65,wind:.24}
  };
  const labels = [['live','Реальная погода'],['clear','Без эффектов'],['cloudy','Облачно'],['partlycloudy','Переменная облачность'],['windy','Ветрено'],['windyCloud','Ветрено, облачно'],['fog','Туман'],['sunny','Ясно / солнце'],['sunrise','Ясно / рассвет'],['sunset','Ясно / закат'],['sunmirror','Ясно / зеркальное солнце'],['drizzle','Морось'],['rain','Дождь'],['downpour','Ливень'],['thunder','Гроза'],['thunderRain','Гроза с ливнем'],['snow','Снег'],['snowstorm','Метель'],['sleet','Мокрый снег'],['hail','Град'],['frost','Мороз / иней'],['heat','Жара'],['winter','Снег и мороз']];
  // Holiday period is inclusive and evaluated in the Home Assistant timezone.
  function holidayDate(zone,now=new Date()){
    let m,d;
    try{const p=new Intl.DateTimeFormat('en-US',{timeZone:zone||Intl.DateTimeFormat().resolvedOptions().timeZone,month:'numeric',day:'numeric'}).formatToParts(now);m=Number(p.find(x=>x.type==='month')?.value);d=Number(p.find(x=>x.type==='day')?.value);}
    catch{m=now.getMonth()+1;d=now.getDate();}
    return (m===12&&d>=27)||(m===1&&d<=6);
  }
  const english = {"Реальная погода":"Live weather","Без эффектов":"No effects","Облачно":"Cloudy","Переменная облачность":"Partly cloudy","Ветрено":"Windy","Ветрено, облачно":"Windy, cloudy","Туман":"Fog","Ясно / солнце":"Sunny","Ясно / рассвет":"Sunrise","Ясно / закат":"Sunset","Ясно / зеркальное солнце":"Mirrored sun","Морось":"Drizzle","Дождь":"Rain","Ливень":"Downpour","Гроза":"Thunderstorm","Гроза с ливнем":"Thunderstorm with rain","Снег":"Snow","Метель":"Blizzard","Мокрый снег":"Sleet","Град":"Hail","Мороз / иней":"Frost","Жара":"Heat","Снег и мороз":"Snow and frost","Погодное стекло · предпросмотр":"Weather Glass preview","Погодное стекло · невидимый слой":"Weather Glass hidden layer","Эффект":"Effect","Качество":"Quality","Автоматически":"Automatic","Полное":"Full","Облегчённое":"Light","Без движения":"Static","Интенсивность":"Intensity","Мягкая":"Soft","Обычная":"Normal","Выраженная":"Strong","Гирлянда":"Holiday lights","По календарю":"By calendar","Включена":"On","Выключена":"Off","Источник: ":"Source: ","Имитация, данные Home Assistant не изменяются":"Simulation; Home Assistant data is unchanged","облегчённый рендер":"light render","полный рендер":"full render"};
  function tr(s){const lang=document.querySelector('home-assistant')?.hass?.locale?.language||document.documentElement?.lang||navigator.language||'en';return lang.toLowerCase().startsWith('ru')?s:(english[s]||s);}
  function integrationConfig(hass){
    if(!hass?.states)return null;
    // Locate by attribute, not by entity ID: entity renames remain valid.
    for(const [id,state] of Object.entries(hass.states)){
      const cfg=state?.attributes?.weather_glass_config;
      if(id.startsWith('switch.')&&cfg&&typeof cfg.entity==='string'&&cfg.entity.startsWith('weather.'))
        return {...cfg,enabled_entity:id,enabled:state.state==='on'};
    }
    return null;
  }
  function routeAllowed(path,cfg){
    const paths=value=>String(value||'').split(',').map(p=>p.trim()).filter(Boolean);
    const include=paths(cfg.included_paths),exclude=paths(cfg.excluded_paths);
    return !!path&&!exclude.includes(path)&&(!include.length||include.includes(path));
  }
  // A fixed app canvas uses viewport coordinates, not the scrollable host's
  // bounding box. Keep the optional mobile toolbar inset independent of scroll.
  function layerBounds(viewportWidth,viewportHeight,documentWidth,appScope,mobileInset,rect){
    if(appScope){
      const width=Math.max(0,Math.min(viewportWidth,documentWidth>0?documentWidth:viewportWidth));
      const top=clamp(number(mobileInset,0),0,viewportHeight);
      return {left:0,top,w:width,h:Math.max(0,viewportHeight-top)};
    }
    const top=Math.max(0,rect.top),left=Math.max(0,rect.left);
    return {left,top,w:Math.max(0,Math.min(viewportWidth,rect.right)-left),h:Math.max(0,Math.min(viewportHeight,rect.bottom)-top)};
  }
  function parentAcross(node) {
    return node.parentElement || node.getRootNode()?.host || null;
  }
  function viewOf(node) {
    for(let n=node;n;n=parentAcross(n)) if(n.localName==='hui-view') return n;
    return null;
  }
  function classify(hass,cfg) {
    const s=hass?.states?.[cfg.entity], a=s?.attributes||{};
    const out={...initial};
    if (!s || ['unknown','unavailable'].includes(s.state)) return out;
    let t=number(a.temperature);
    if (a.temperature_unit==='°F') t=(t-32)*5/9;
    if (a.temperature_unit==='K') t-=273.15;
    const tempSensor=hass.states[cfg.temperature_entity];
    if(tempSensor && Number.isFinite(number(tempSensor.state))) {
      t=number(tempSensor.state);
      if(tempSensor.attributes.unit_of_measurement==='°F') t=(t-32)*5/9;
      if(tempSensor.attributes.unit_of_measurement==='K') t-=273.15;
    }
    const unit=a.wind_speed_unit, factor=unit==='m/s'?3.6:unit==='mph'?1.609344:unit==='kn'?1.852:1;
    const measuredWind=number(a.wind_speed)*factor;
    const hasWind=Number.isFinite(measuredWind)&&measuredWind>=0;
    const wind=hasWind?measuredWind:0;
    const windThreshold=clamp(number(cfg.wind_threshold,15),0,120);
    const measuredWindy=hasWind&&wind>0&&wind>=windThreshold;
    const nativeWindy=s.state==='windy'||s.state==='windy-variant';
    const gust=Math.max(wind,number(a.wind_gust_speed,wind/factor)*factor);
    out.windKmh=wind;out.wind=clamp(wind/42,0,1);
    const bearing=number(a.wind_bearing);
    if(Number.isFinite(bearing)){const rad=bearing*Math.PI/180,component=-Math.sin(rad);out.windX=component;out.windY=Math.cos(rad);out.windDir=Math.abs(component)<.18?(component<0?-.18:.18):component;}
    let rain=NaN;
    const rs=hass.states[cfg.precipitation_entity];
    if(rs && rs.attributes.unit_of_measurement==='mm/h') rain=number(rs.state);
    switch(s.state){
      case 'cloudy':out.cloud=.85;break;
      case 'partlycloudy':out.cloud=.43;break;
      case 'fog':out.fog=.85;break;
      case 'windy':break;
      case 'windy-variant':out.cloud=.85;break;
      case 'rainy': out.rain=Number.isFinite(rain)?clamp(rain/6,.14,.95):.58; break;
      case 'pouring':out.rain=1;break;
      case 'lightning':out.storm=1;out.cloud=.85;break;
      case 'lightning-rainy':out.storm=1;out.cloud=.85;out.rain=1;break;
      case 'snowy':out.blizzard=wind>=number(cfg.blizzard_wind,10);out.snow=out.blizzard?clamp(.83+out.wind*.17,.83,1):clamp(.45+out.wind*.52,.45,.82);break;
      case 'snowy-rainy':out.snow=.42;out.rain=.42;break;
      case 'hail':out.hail=.82;out.rain=.25;break;
    }
    // Measured wind takes priority over native windy labels. Fall back to
    // those labels only when no valid speed is supplied. Gusts boost intensity
    // but do not activate the layer. Blizzard has its own wind motion.
    if(!out.blizzard&&s.state!=='exceptional'&&(measuredWindy||(!hasWind&&nativeWindy))){
      if(nativeWindy)out.air=.85;
      if(measuredWindy){
        const strength=.60+clamp((wind-10)/40,0,1)*.35;
        const gustBoost=clamp((gust-wind)/100,0,.25);
        out.air=clamp(Math.max(out.air,strength)+gustBoost,0,1.2);
      }
      if(out.cloud>0)out.windyCloud=true;
    }
    if(Number.isFinite(t)){
      const cold=number(cfg.cold_start,0), hot=number(cfg.heat_start,18);
      if(t<cold)out.frost=clamp((cold-t)/20,0,1);
      if(t>hot)out.heat=clamp((t-hot)/Math.max(1,35-hot),0,1);
    }
    if((s.state==='sunny'||s.state==='partlycloudy') && cfg.show_sun!==false){
      const sun=hass.states[cfg.sun_entity??'sun.sun'];
      const elev=number(sun?.attributes?.elevation),az=number(sun?.attributes?.azimuth,180);
      if(sun?.state==='above_horizon'&&elev>0){out.sun=clamp(elev/32,.09,.75);out.sunX=clamp(.5+(.43+.05*(1-clamp(elev/22,0,1)))*Math.sin((az-180)*Math.PI/180),.04,.96);out.sunElev=elev;}
    }
    return out;
  }
  function rng(seed) { return () => {seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}; }
  // Coherent two-dimensional gradient noise. Coordinates move continuously in time;
  // no global oscillating intensity, no random flashing between frames.
  function perlin(x,y){
    const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
    const fade=t=>t*t*t*(t*(t*6-15)+10);
    const grad=(a,b,dx,dy)=>{
      let h=Math.imul(a,374761393)+Math.imul(b,668265263);
      h=Math.imul(h^(h>>>13),1274126177);h=(h^(h>>>16))&7;
      switch(h){case 0:return dx;case 1:return -dx;case 2:return dy;case 3:return -dy;
        case 4:return (dx+dy)*.7071;case 5:return (dx-dy)*.7071;
        case 6:return (-dx+dy)*.7071;default:return (-dx-dy)*.7071;}
    };
    const f=fade(u),g=fade(v);
    const a=grad(ix,iy,u,v)*(1-f)+grad(ix+1,iy,u-1,v)*f;
    const b=grad(ix,iy+1,u,v-1)*(1-f)+grad(ix+1,iy+1,u-1,v-1)*f;
    return a*(1-g)+b*g;
  }

  class WeatherGlass extends HTMLElement{
    constructor(){
      super(); this.attachShadow({mode:'open'});
      this.scene={...initial}; this.previewMode='live'; this.particles=[]; this.drops=[];
      this.resizeHandler=()=>this.measure(); this.visHandler=()=>this.visibility();
      this.motion=matchMedia('(prefers-reduced-motion: reduce)');
    }
    setConfig(config){
      this.useConfiguredSource=!!config?.preview&&!config.entity;
      if(!config?.preview&&!config?.entity)throw new Error('Weather Glass: a weather entity is required');
      this.config={entity:'weather.unconfigured',quality:'high', intensity:1.5, cold_start:0,heat_start:18,show_garland:true,sidebar:true,enabled_entity:null,sun_entity:'sun.sun',global_layer:true, ...config};
      if(this.config.preview)this.dataset.weatherGlassPreview='true';
      this.quality=this.config.quality; this.previewMode='live';this.previewGarland='auto';
      this.build(); this.update();
    }
    set hass(value){ this._hass=value; if(this.useConfiguredSource){const c=integrationConfig(value);if(c){for(const k of ['entity','sun_entity','temperature_entity','precipitation_entity','cold_start','heat_start','wind_threshold','blizzard_wind','show_sun','show_garland'])this.config[k]=c[k];}}this.update(); }
    getCardSize(){return this.config?.preview?3:0;}
    getGridOptions(){return this.config?.preview?{columns:12,rows:3,min_rows:3}:{columns:12,rows:1,min_rows:1};}
    static getStubConfig(){return {preview:true};}
    connectedCallback(){
      this.attachLayer();
      window.addEventListener('resize',this.resizeHandler,{passive:true});
      window.addEventListener('scroll',this.resizeHandler,{passive:true,capture:true});
      document.addEventListener('visibilitychange',this.visHandler);
      this.motion.addEventListener?.('change',this.visHandler);
      this.update();
    }
    disconnectedCallback(){
      this.stop(); clearTimeout(this.attachTimer); this.observer?.disconnect();
      this.removeSidebarMirror();
      window.removeEventListener('resize',this.resizeHandler);
      window.removeEventListener('scroll',this.resizeHandler,true);
      document.removeEventListener('visibilitychange',this.visHandler);
      this.motion.removeEventListener?.('change',this.visHandler);
      if(this.view && this.layer){
        this.layer.remove();
        if(this.ownsIsolation&&this.surface?.style.isolation==='isolate')this.surface.style.isolation=this.previousIsolation||'';this.ownsIsolation=false;
      }
      if(this.cardWrapper && this.cardWrapper.style.display==='none')this.cardWrapper.style.display=this.prevDisplay||'';
      this.layer=null;this.view=null;this.surface=null;
    }
    build(){
      if(!this.config)return;
      this.shadowRoot.textContent='';
      if(!this.config.preview){this.style.display='none';const placeholder=document.createElement('ha-card');placeholder.style.cssText='padding:14px;color:var(--secondary-text-color);font-size:13px';placeholder.textContent=tr('Погодное стекло · невидимый слой');this.shadowRoot.append(placeholder);return;}
      this.style.display='block';
      const style=document.createElement('style');style.textContent=':host{display:block}ha-card{padding:18px 20px;box-sizing:border-box}.head{font-size:17px;font-weight:650;margin-bottom:12px}.row{display:flex;flex-wrap:wrap;gap:12px}.field{flex:1;min-width:145px}label{display:block;color:var(--secondary-text-color);font-size:12px;margin-bottom:6px}select{width:100%;padding:10px 12px;color:var(--primary-text-color);background:var(--card-background-color,#25252c);border:1px solid var(--divider-color,#444);border-radius:8px;font:inherit}.status{font-size:12px;margin-top:12px;color:var(--secondary-text-color)}';
      this.shadowRoot.append(style);
      const card=document.createElement('ha-card'), head=document.createElement('div');head.className='head';head.textContent=tr('Погодное стекло · предпросмотр');card.append(head);
      const row=document.createElement('div');row.className='row';
      const createSelect=(text,opts,selected,change)=>{
        const field=document.createElement('div');field.className='field';
        const label=document.createElement('label');label.textContent=tr(text);
        const el=document.createElement('select');el.setAttribute('aria-label',tr(text));
        for(const [v,t] of opts){const op=document.createElement('option');op.value=v;op.textContent=tr(t);el.append(op)}
        el.value=selected;el.addEventListener('change',()=>change(el.value));field.append(label,el);row.append(field);
      };
      createSelect('Эффект',labels,this.previewMode,v=>{this.previewMode=v;this.update(true)});
      createSelect('Качество',[['auto','Автоматически'],['high','Полное'],['low','Облегчённое'],['static','Без движения']],this.quality,v=>{this.quality=v;this.measure(true);this.update(true)});
      createSelect('Интенсивность',[['0.5','Мягкая'],['1','Обычная'],['1.5','Выраженная']],String(this.config.intensity),v=>{this.config.intensity=Number(v);this.update(true)});
      createSelect('Гирлянда',[['auto','По календарю'],['on','Включена'],['off','Выключена']],this.previewGarland,v=>{this.previewGarland=v;this.update(true)});
      card.append(row);this.status=document.createElement('div');this.status.className='status';card.append(this.status);this.shadowRoot.append(card);
    }
    attachLayer(){
      if(!this.isConnected || this.layer)return;
      const view=viewOf(this);
      if(!view){this.attachTimer=setTimeout(()=>this.attachLayer(),150);return;}
      // A single canvas sits after the drawer in the main stacking context,
      // above the existing negative-z wallpaper and below the sidebar/cards.
      let appSurface=view;
      if(this.config.global_layer){for(let n=view;n;n=parentAcross(n)){if(n.localName==='home-assistant-main'&&n.shadowRoot){appSurface=n;break;}}}
      this.appSurface=appSurface;
      const surface=appSurface;
      const root=surface===view?view:surface.shadowRoot;
      if([...root.children].some(e=>e.matches('canvas[data-weather-glass]'))){this.attachTimer=setTimeout(()=>this.attachLayer(),150);return;}
      this.view=view;this.surface=surface;this.previousIsolation=surface.style.isolation;
      const layer=document.createElement('canvas');
      layer.dataset.weatherGlass='true';layer.dataset.scope=surface===view?'view':'app';layer.setAttribute('aria-hidden','true');
      Object.assign(layer.style,{position:'fixed',zIndex:'-1',pointerEvents:'none',background:'transparent',opacity:'1',margin:'0',padding:'0',display:'block'});
      if(surface===view)view.prepend(layer);else root.append(layer);
      this.layer=layer; this.ctx=layer.getContext('2d',{alpha:true});
      if(!this.ctx){this.layer.remove();this.layer=null;return;}
      if(surface!==view)this.attachSidebarMirror(surface);
      if(!this.config?.preview){
        let cardHost=null,cell=null;this.editing=false;
        for(let n=parentAcross(this);n && n!==view;n=parentAcross(n)){
          if(n.localName==='hui-card')cardHost=n;
          if(n.localName==='hui-card-edit-mode')this.editing=true;
          if(n.localName==='div'&&n.classList.contains('card')&&n.parentElement?.classList.contains('container')){cell=n;if(n.parentElement.classList.contains('edit-mode'))this.editing=true;break;}
        }
        // Hide the grid cell itself, not just its child. Leave an editable placeholder in edit mode.
        if(this.editing){this.style.display='block';}
        else {this.cardWrapper=cell||cardHost;if(this.cardWrapper){this.prevDisplay=this.cardWrapper.style.display;this.cardWrapper.style.display='none';}this.style.display='none';}
      }
      if(window.ResizeObserver){this.observer=new ResizeObserver(()=>this.measure());this.observer.observe(view);if(appSurface!==view)this.observer.observe(appSurface);if(this.sidebarShell)this.observer.observe(this.sidebarShell);}
      this.measure(true);
    }
    mobileLayout(){return matchMedia('(max-width: 870px)').matches;}
    removeSidebarMirror(){
      if(this.sidebarShell){this.observer?.unobserve(this.sidebarShell);this.sidebarShell.removeEventListener('transitionend',this.resizeHandler);}
      this.sidebarMirror?.remove();this.sidebarShade?.remove();
      this.sidebarShell=null;this.sidebarMirror=null;this.sidebarShade=null;this.sidebarCtx=null;
    }
    attachSidebarMirror(surface){
      // The desktop drawer has its own wallpaper. Mirror the same frame
      // beneath a soft glass layer, never over the navigation controls.
      if(this.mobileLayout()||this.sidebarMirror||this.config.sidebar===false)return;
      const drawer=surface.shadowRoot?.querySelector('ha-drawer');
      const shell=drawer?.shadowRoot?.querySelector('.sidebar-shell');
      if(!shell||getComputedStyle(shell).backgroundImage==='none')return;
      const sidebar=drawer.querySelector('ha-sidebar');
      const inside=!!sidebar?.shadowRoot&&getComputedStyle(sidebar).isolation==='isolate';
      const target=inside?sidebar:shell;
      const mirror=document.createElement('canvas');
      mirror.dataset.weatherGlassSidebar='true';mirror.setAttribute('aria-hidden','true');
      Object.assign(mirror.style,{position:'absolute',inset:'0',width:'100%',height:'100%',zIndex:inside?'-1':'0',pointerEvents:'none',background:'transparent',filter:inside?'blur(7px) brightness(.82)':'none',display:'none'});
      if(inside)sidebar.shadowRoot.append(mirror);else shell.prepend(mirror);
      const ctx=mirror.getContext('2d',{alpha:true});if(!ctx){mirror.remove();return;}
      const shade=document.createElement('div');shade.dataset.weatherGlassSidebarShade='true';shade.setAttribute('aria-hidden','true');
      Object.assign(shade.style,{position:'absolute',inset:'0',zIndex:inside?'-1':'0',pointerEvents:'none',background:'rgba(0,0,0,.12)',display:'none'});
      mirror.after(shade);
      this.sidebarShell=target;this.sidebarMirror=mirror;this.sidebarShade=shade;this.sidebarCtx=ctx;
      this.observer?.observe(target);target.addEventListener('transitionend',this.resizeHandler);
    }
    copySidebar(){
      const mirror=this.sidebarMirror,ctx=this.sidebarCtx,shell=this.sidebarShell,layer=this.layer;
      if(!mirror||!ctx||!shell||!layer)return;
      const shade=this.sidebarShade;const hide=()=>{mirror.style.display='none';if(shade)shade.style.display='none';};
      if(this.mobileLayout()||!this.hasEffect()||layer.style.display==='none'){hide();return;}
      const b=shell.getBoundingClientRect(),l=layer.getBoundingClientRect(),scale=this.scale||1;
      if(b.width<2||b.height<2||l.width<2||l.height<2){hide();return;}
      const left=Math.max(b.left,l.left),top=Math.max(b.top,l.top),right=Math.min(b.right,l.right),bottom=Math.min(b.bottom,l.bottom);
      if(right<=left||bottom<=top){hide();return;}
      const bw=Math.max(1,Math.round(b.width*scale)),bh=Math.max(1,Math.round(b.height*scale));
      if(mirror.width!==bw)mirror.width=bw;if(mirror.height!==bh)mirror.height=bh;
      const sx=layer.width/l.width,sy=layer.height/l.height,dx=bw/b.width,dy=bh/b.height;
      ctx.clearRect(0,0,bw,bh);
      ctx.drawImage(layer,(left-l.left)*sx,(top-l.top)*sy,(right-left)*sx,(bottom-top)*sy,(left-b.left)*dx,(top-b.top)*dy,(right-left)*dx,(bottom-top)*dy);
      mirror.style.display='block';if(shade)shade.style.display='block';
      mirror.dataset.crop=[left,top,right-left,bottom-top].map(Math.round).join(',');
    }
    reduced(){return this.quality==='static'||this.motion.matches;}
    low(){return this.quality==='low'||(this.quality==='auto'&&((navigator.hardwareConcurrency||8)<=4||(navigator.deviceMemory||8)<=4));}
    measure(force=false){
      if(!this.layer||!this.view)return;
      // Keep the layer behind the entire interface on both sizes.
      // On narrow screens the menu keeps its original theme and the upper
      // weather edge sits just inside the toolbar instead of behind its top.
      const mobile=this.mobileLayout();
      const wanted=this.appSurface||this.view;
      if(wanted!==this.surface){
        this.removeSidebarMirror();
        if(this.ownsIsolation&&this.surface.style.isolation==='isolate')this.surface.style.isolation=this.previousIsolation||'';
        this.ownsIsolation=false;this.surface=wanted;this.previousIsolation=wanted.style.isolation;
        this.layer.dataset.scope=wanted===this.view?'view':'app';
        if(wanted===this.view)wanted.prepend(this.layer);else wanted.shadowRoot.append(this.layer);
        force=true;
      }
      if(mobile&&this.sidebarMirror)this.removeSidebarMirror();
      if(!mobile&&wanted!==this.view&&!this.sidebarMirror)this.attachSidebarMirror(wanted);
      const r=wanted.getBoundingClientRect(),appScope=wanted!==this.view;
      let inset=0;
      if(mobile&&appScope){
        const viewportKey=innerWidth+'x'+innerHeight;
        if(this.mobileInsetKey!==viewportKey){
          const gap=this.view.getBoundingClientRect().top-r.top;
          // A route may be restored partway through an inner scroll. Preserve
          // the last valid toolbar inset rather than measuring off-screen content.
          this.mobileInset=gap>=0&&gap<=138?clamp(gap-18,0,120):number(this.mobileInset,38);
          this.mobileInsetKey=viewportKey;
        }
        inset=this.mobileInset;
      }else this.mobileInsetKey=null;
      const {top,left,w,h}=layerBounds(innerWidth,innerHeight,document.documentElement.clientWidth,appScope,inset,r);
      this.layer.dataset.anchor=appScope?'viewport':'view';
      if(w<2||h<2){this.layer.style.display='none';this.stop();return;}
      this.applyLayer();
      Object.assign(this.layer.style,{left:left+'px',top:top+'px',width:w+'px',height:h+'px'});
      if(!force&&Math.abs(w-this.w)<2&&Math.abs(h-this.h)<2){this.copySidebar();return;}
      this.w=w;this.h=h;
      const limit=this.low()?420000:1150000;
      this.scale=Math.min(this.low()?.7:1.15, devicePixelRatio||1, Math.sqrt(limit/(w*h)));
      this.layer.width=Math.max(1,Math.round(w*this.scale));this.layer.height=Math.max(1,Math.round(h*this.scale));
      this.ctx.setTransform(this.scale,0,0,this.scale,0,0);
      this.frostKey='';this.reseed();this.draw(0,performance.now());
      this.start();
    }
    update(force=false){
      if(!this.config)return;
      if(this.isConnected&&!this.layer)this.attachLayer();
      const manual=this.config.preview&&this.previewMode!=='live';
      const disabled=!this.config.preview&&(this.editing||(this.config.enabled_entity&&this._hass?.states?.[this.config.enabled_entity]?.state!=='on'));
      const testPreset=!this.config.preview&&this.config.test_effect&&presets[this.config.test_effect];
      const p=disabled?{...initial}:manual?{...initial,...presets[this.previewMode]}:testPreset?{...initial,...testPreset}:classify(this._hass,this.config);
      p.garland=disabled?0:(this.config.preview&&this.previewGarland!=='auto'?(this.previewGarland==='on'?1:0):(this.config.show_garland!==false&&holidayDate(this._hass?.config?.time_zone)?1:0));
      p.rainLevel=p.rain; // separate actual precipitation severity from chosen visual intensity
      const intensity=clamp(number(this.config.intensity,1.5),.2,1.8);
      for(const k of ['rain','snow','hail','sun','cloud','fog','storm','air'])p[k]=clamp(p[k]*intensity,0,1.35);
      for(const k of ['frost','heat'])p[k]=clamp(p[k]*(manual?intensity:1.35),0,1.35);
      const key=JSON.stringify(p);
      if(this.status){
        const s=this._hass?.states?.[this.config.entity],u=s?.attributes?.temperature_unit||'°C';
        this.status.textContent=(this.previewMode==='live'?tr('Источник: ')+(s?.attributes?.friendly_name||this.config.entity)+' · '+(s?.attributes?.temperature??'—')+' '+u:tr('Имитация, данные Home Assistant не изменяются'))+' · '+tr(this.low()?'облегчённый рендер':this.quality==='static'?'Без движения':'полный рендер');
      }
      if(!force&&key===this.key)return;
      this.key=key;this.scene=p;this.frostKey='';this.reseed();this.applyLayer();this.draw(0,performance.now());this.start();
    }
    visibility(){this.stop();if(!document.hidden){this.draw(0,performance.now());this.start();}}
    hasEffect(){return ['rain','snow','hail','frost','heat','sun','cloud','fog','garland','storm','air'].some(k=>this.scene[k]>.001);}
    applyLayer(){if(!this.view||!this.layer)return;const on=this.hasEffect();this.layer.style.display=on?'block':'none';if(!on){if(this.sidebarMirror)this.sidebarMirror.style.display='none';if(this.sidebarShade)this.sidebarShade.style.display='none';}if(on&&!this.ownsIsolation){this.previousIsolation=this.surface.style.isolation;this.surface.style.isolation='isolate';this.ownsIsolation=true;}else if(!on&&this.ownsIsolation){if(this.surface.style.isolation==='isolate')this.surface.style.isolation=this.previousIsolation||'';this.ownsIsolation=false;}}
    active(){return ['rain','snow','hail','heat','sun','cloud','fog','garland','storm','air'].some(k=>this.scene[k]>.001);}
    stop(){if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;this.last=0;this.drawn=0;}
    start(){
      this.stop();if(!this.layer||document.hidden||this.reduced()||!this.active())return;
      const loop=ts=>{
        if(!this.isConnected||document.hidden||!this.layer){this.stop();return;}
        const step=this.low()?1000/15:1000/28;
        if(!this.drawn||ts-this.drawn>=step){
          const dt=this.drawn?Math.min(.075,(ts-this.drawn)/1000):0.016;
          this.drawn=ts; this.draw(dt,ts);
        }
        this.raf=requestAnimationFrame(loop);
      };
      this.raf=requestAnimationFrame(loop);
    }
    reseed(){
      this.particles=[];this.drops=[];if(!this.w||!this.h)return;
      const area=this.w*this.h/850000, low=this.low()?.55:1, s=this.scene;
      for(const [kind,f,n] of [['rain',s.rain,145],['snow',s.snow,112],['hail',s.hail,62]]){
        let count=Math.min(kind==='rain'?260:180,Math.round(n*f*clamp(area,.35,1.7)*low));
        for(let i=0;i<count;i++)this.particles.push(this.makeParticle(kind,true));
      }
      const glassCount=(s.rainLevel>=.85?90:37)*s.rain*clamp(area,.5,1.5)*low;
      for(let i=0;i<Math.min(145,Math.round(glassCount));i++)this.drops.push(this.makeDrop(true));
    }
    makeParticle(kind,any){
      let z=rand(.24,1),x=rand(-40,this.w+40),y=any?rand(0,this.h):rand(-100,-10);
      return {kind,z,x,y,phase:rand(0,Math.PI*2),speed:kind==='rain'?rand(280,580)*z:kind==='hail'?rand(180,320)*z:rand(30,75)*z};
    }
    makeDrop(any){
      const heavy=this.scene.rainLevel>=.85,rain=this.scene.rainLevel>=.35,q=Math.random();
      // Rain beads favour medium and large lenses; drizzle retains fine beads.
      const r=heavy?(q<.25?rand(3.5,5):rand(5,8.2)):rain?(q<.35?rand(2.9,4.2):rand(4.2,6)):((q<.06?rand(4.5,5.7):q<.65?rand(.75,2.7):rand(2.5,4.6))*.90);
      const x=rand(0,this.w),y=any?rand(0,this.h):rand(-60,-3);
      // Beads stick to the glass; only a subset moves and fewer still develop long wet rivulets.
      const moving=Math.random()<(heavy?.78:rain?.60:.30);
      const trail=moving&&Math.random()<(heavy?.67:rain?.43:.12)?rand(heavy?48:13,heavy?164:67)*(.75+r*.05):0;
      const phase=rand(0,6.28),slope=rand(heavy?-.15:-.065,heavy?.15:.065),seed=rand(0,100);
      const path=[];
      if(trail&&any){
        let px=x;const step=Math.max(3,trail/28);
        for(let d=step;d<trail;d+=step){
          px-=step*(slope+.23*perlin((y-d)/21+seed,phase));
          path.unshift({x:px,y:y-d});
        }
      }
      path.push({x,y});
      return {x,y,r,phase,trail,path,moving,slope,seed,sprite:Math.floor(rand(0,12)),
        aspect:rand(.8,1.30),tilt:rand(-.28,.28),speed:moving?rand(heavy?12:5,heavy?26:13)*r:0};
    }
    dropSprite(index){
      this.dropSprites=this.dropSprites||[];
      if(this.dropSprites[index])return this.dropSprites[index];
      const R=rng(1447+index*337),cv=document.createElement('canvas');
      cv.width=72;cv.height=72;const q=cv.getContext('2d',{alpha:true});q.translate(36,36);q.scale(26,26);
      const k=(R()-.5)*.24,l=(R()-.5)*.24,p=(R()-.5)*.3;
      // Rounded asymmetric contour, no perfect circle or pointed tail.
      function outline(){
        q.beginPath();q.moveTo(k,-.91);
        q.bezierCurveTo(.47+p,-1.02,.92,-.65,.91,-.14+k);
        q.bezierCurveTo(1.02,.32+l,.65,.90,.09+p,.94);
        q.bezierCurveTo(-.53+k,1.02,-.94,.65,-.92,.1+l);
        q.bezierCurveTo(-1.04,-.47,-.55+p,-.96,k,-.91);q.closePath();
      }
      // A transparent "lens": darker upper refraction, bright lower reflected highlight.
      outline();const body=q.createLinearGradient(-.26,-1,.19,1);
      body.addColorStop(0,'rgba(9,17,27,.56)');body.addColorStop(.21,'rgba(28,38,53,.28)');
      body.addColorStop(.49,'rgba(160,194,215,.025)');body.addColorStop(.69,'rgba(191,225,249,.12)');
      body.addColorStop(.88,'rgba(228,245,255,.46)');body.addColorStop(1,'rgba(245,253,255,.66)');
      q.fillStyle=body;q.fill();q.strokeStyle='rgba(6,14,24,.34)';q.lineWidth=.024;q.stroke();
      q.save();outline();q.clip();
      const reflection=q.createLinearGradient(-.15,.25,-.08,.96);
      reflection.addColorStop(0,'rgba(255,255,255,0)');reflection.addColorStop(.68,'rgba(221,241,255,.25)');reflection.addColorStop(1,'rgba(250,254,255,.65)');
      q.fillStyle=reflection;q.beginPath();q.moveTo(-.74,.35);
      q.bezierCurveTo(-.37,.64,.27,.68,.76+p,.29);
      q.bezierCurveTo(.73,.85,.39,.98,.04,.99);q.bezierCurveTo(-.39,1.02,-.69,.76,-.74,.35);q.fill();
      q.strokeStyle='rgba(251,254,255,.52)';q.lineWidth=.042;q.lineCap='round';
      q.beginPath();q.moveTo(-.48,.69);q.quadraticCurveTo(-.03,.96,.46,.70);q.stroke();
      // Tiny off-axis glint, not an all-around luminous outline.
      q.fillStyle='rgba(244,251,255,.32)';q.beginPath();q.ellipse(-.40+p,-.36,.055,.12,-.32,0,6.283);q.fill();
      q.restore();this.dropSprites[index]=cv;return cv;
    }
    draw(dt,time){
      if(!this.ctx||!this.w||!this.h)return;
      const c=this.ctx,s=this.scene,w=this.w,h=this.h,T=time/1000;
      c.clearRect(0,0,w,h);
      // Frost is behind the holiday wiring; all other weather effects overlay it.
      if(s.frost>0)this.frost(c,w,h,s.frost);
      this.layer.dataset.garland=String(s.garland);
      if(s.garland>0)this.drawGarland(c,w,h,T);
      this.layer.dataset.mode=this.config.preview?this.previewMode:(this.config.test_effect||'live');
      this.layer.dataset.particles=String(this.particles.length);this.layer.dataset.droplets=String(this.drops.length);
      this.layer.dataset.cloud=String(s.cloud);this.layer.dataset.fog=String(s.fog);
      const cloudCover=s.cloud>0?this.clouds(c,w,h,T,s):0;
      const sunTransmission=1-.86*cloudCover;
      this.layer.dataset.sunTransmission=sunTransmission.toFixed(3);
      if(s.fog>0)this.fog(c,w,h,T,s);
      this.layer.dataset.air=String(s.air);
      if(s.air>0)this.windGusts(c,w,h,T,s);
      this.layer.dataset.blizzard=String(s.blizzard);
      this.layer.dataset.storm=String(s.storm);
      if(s.storm>0)this.lightning(c,w,h,T,s.storm);else {this.stormState=null;this.layer.dataset.lightning='0';}
      this.layer.dataset.frost=String(s.frost);this.layer.dataset.heat=String(s.heat);this.layer.dataset.sun=String(s.sun);
      this.layer.dataset.trails=String(this.drops.filter(d=>d.trail>0).length);
      this.layer.dataset.maxdrop=String(this.drops.reduce((m,d)=>Math.max(m,d.r),0).toFixed(2));
      if(s.sun>0){
        if(!this.sunPose||this.sunPoseMode!==this.previewMode){this.sunPose={x:s.sunX,elev:s.sunElev};this.sunPoseMode=this.previewMode;}
        else if(dt>0){const ease=1-Math.exp(-dt/1.5);this.sunPose.x+=(s.sunX-this.sunPose.x)*ease;this.sunPose.elev+=(s.sunElev-this.sunPose.elev)*ease;}
        this.sunlight(c,w,h,T,{...s,sun:s.sun*sunTransmission,sunX:this.sunPose.x,sunElev:this.sunPose.elev});
      }else this.sunPose=null;
      if(this.config.preview&&(!this.frameStamp||time-this.frameStamp>=250)){
        this.frameStamp=time;this.layer.dataset.frames=String((this.frameCount=(this.frameCount||0)+1));
      }
      if(s.heat>0)this.heat(c,w,h,T,s.heat);
      c.lineCap='round';
      for(let i=0;i<this.particles.length;i++){
        let p=this.particles[i],wind=(s.wind*.75+.06)*(s.windDir||1),blizzard=s.blizzard;
        const rainBoost=s.rainLevel>=.85?1.58:1;
        p.y+=p.speed*dt*(p.kind==='snow'?(1+s.wind*(blizzard?2.1:.6)):p.kind==='rain'?rainBoost:1.26);
        p.x+=dt*(p.kind==='rain'?p.speed*wind*rainBoost:p.kind==='hail'?p.speed*wind*.69:wind*(blizzard?340:120)*p.z+Math.sin(T*(blizzard?2.6:1.1)+p.phase)*(blizzard?38:18));
        if(p.y>h+65||p.x>w+70||p.x< -70){p=this.makeParticle(p.kind,false);if(s.wind>.38&&Math.random()<.45){p.x=wind<0?w+35:-35;p.y=rand(0,h)}this.particles[i]=p;}
        if(p.kind==='rain'){
          const len=8+p.z*23*(.6+s.rain*.65), dx=len*wind;
          const g=c.createLinearGradient(p.x-dx,p.y-len,p.x,p.y);
          g.addColorStop(0,'rgba(215,232,248,0)');
          g.addColorStop(.7,'rgba(208,227,244,'+(.085+p.z*.22)+')');
          g.addColorStop(1,'rgba(244,251,255,'+(.13+p.z*.27)+')');
          c.strokeStyle=g;c.lineWidth=.55+p.z*.78;c.beginPath();c.moveTo(p.x-dx,p.y-len);c.lineTo(p.x,p.y);c.stroke();
        }else if(p.kind==='snow'){
          const r=.55+p.z*p.z*3.1, a=.17+p.z*.52;
          if(p.z>.78){
            const g=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r*1.8);g.addColorStop(0,'rgba(246,250,255,'+a+')');g.addColorStop(.43,'rgba(245,248,255,'+(a*.65)+')');g.addColorStop(1,'rgba(235,247,255,0)');c.fillStyle=g;
            c.beginPath();c.arc(p.x,p.y,r*1.8,0,6.283);c.fill();
          }else{c.fillStyle='rgba(243,248,255,'+a+')';c.beginPath();c.arc(p.x,p.y,r,0,6.283);c.fill();}
        }else{
          const r=.8+p.z*2; c.fillStyle='rgba(219,232,244,'+(.26+p.z*.39)+')';c.beginPath();c.ellipse(p.x,p.y,r,r*1.15,.22,0,6.283);c.fill();
          c.fillStyle='rgba(255,255,255,.55)';c.beginPath();c.arc(p.x-r*.3,p.y-r*.35,r*.26,0,6.283);c.fill();
        }
      }
      for(let i=0;i<this.drops.length;i++){
        let p=this.drops[i];
        if(dt&&p.moving){
          const dy=p.speed*(.19+.81*Math.pow(Math.sin(T*.85+p.phase),6))*dt;
          p.y+=dy;
          // Actual sideways displacement follows a coherent crooked route as gravity pulls down.
          p.x+=dy*(p.slope+.28*perlin(p.y/22+p.seed,p.phase)+.08*perlin(p.y/9+p.seed*2,p.phase+11));
          if(p.trail){
            const last=p.path[p.path.length-1];
            if(p.y-last.y>Math.max(3,p.trail/30))p.path.push({x:p.x,y:p.y});
            while(p.path.length>1&&(p.y-p.path[0].y>p.trail||p.path.length>35))p.path.shift();
          }
        }
        if(p.y>h+p.trail+20||p.x< -40||p.x>w+40){p=this.makeDrop(false);this.drops[i]=p;}
        const y=p.y,x=p.x,r=p.r;
        if(p.trail&&p.path.length>1){
          const path=p.path.concat([{x,y}]),oldest=path[0];
          const distance=Math.max(1,y-oldest.y);
          // Irregular wet ribbons: wide variable meniscus, dark refraction and intermittent edge sheen.
          const wet=path.map((pt,j)=>{
            const f=clamp((pt.y-oldest.y)/distance,0,1);
            const n=perlin(pt.y/12+p.seed, p.phase+1);
            // Near the bead the wet track meets almost its full width, not its center.
            const half=r*p.aspect*(.35+.48*f);
            const variation=(.74+.54*clamp(n+.5,0,1))*(1-f)+f;
            const rad=Math.max(.35,half*variation);
            return {x:pt.x,y:pt.y,rad,f};
          });
          const fill=c.createLinearGradient(x,oldest.y,x,y+1);
          fill.addColorStop(0,'rgba(16,26,38,0)');fill.addColorStop(.20,'rgba(17,29,44,.075)');
          fill.addColorStop(.76,'rgba(19,31,45,.20)');fill.addColorStop(1,'rgba(28,40,52,.22)');
          c.fillStyle=fill;c.beginPath();c.moveTo(wet[0].x-wet[0].rad,wet[0].y);
          for(const pt of wet)c.lineTo(pt.x-pt.rad,pt.y);
          for(let j=wet.length-1;j>=0;j--)c.lineTo(wet[j].x+wet[j].rad,wet[j].y);
          c.closePath();c.fill();
          for(let j=1;j<wet.length;j++){
            const a0=wet[j-1],b0=wet[j], n=perlin(b0.y/11+p.seed*1.3, p.phase+7);
            if(n<-.16)continue;
            c.strokeStyle='rgba(220,241,255,'+(.055+.16*clamp(n+.5,0,1))*Math.min(1,b0.f*5)+')';
            c.lineWidth=clamp(r*.10,.42,1.12);c.beginPath();
            const side=p.slope<0?-1:1;
            c.moveTo(a0.x+side*a0.rad*.83,a0.y);c.lineTo(b0.x+side*b0.rad*.83,b0.y);c.stroke();
          }
        }
        if(y>h+r)continue;
        // Refract light through several seeded, asymmetric sprites; smaller drops stay understated.
        const sprite=this.dropSprite(p.sprite);
        c.save();c.translate(x,y);c.rotate(p.tilt+(p.moving?p.slope*.8:0));
        c.globalAlpha=clamp(.65+r*.07,.7,1);
        c.drawImage(sprite,-r*1.38*p.aspect,-r*1.38,r*2.76*p.aspect,r*2.76);
        c.restore();
      }
      this.copySidebar();
    }
    frost(c,w,h,a){
      const key=w+'x'+h+'/'+a.toFixed(2)+'/'+this.scale;
      if(key!==this.frostKey){
        this.frostKey=key;const can=document.createElement('canvas');can.width=this.layer.width;can.height=this.layer.height;
        const f=can.getContext('2d');f.scale(this.scale,this.scale);
        const R=rng(774129), edge=Math.min(76,Math.min(w,h)*.10)*(0.4+a*.65);
        // Very thin condensation fading into the clear glass.
        for(const [x0,y0,x1,y1] of [[0,0,edge,0],[w,0,w-edge,0],[0,0,0,edge],[0,h,0,h-edge]]){
          const g=f.createLinearGradient(x0,y0,x1,y1);
          for(let i=0;i<=32;i++){
            const q=i/32,smooth=q*q*(3-2*q),fade=Math.pow(1-smooth,1.8);
            g.addColorStop(q,'rgba('+Math.round(191+31*q)+','+Math.round(224+15*q)+','+Math.round(246+7*q)+','+((.07+a*.15)*fade).toFixed(5)+')');
          }
          f.fillStyle=g;if(x0===0&&x1>0)f.fillRect(0,0,edge,h);else if(x0===w)f.fillRect(w-edge,0,edge,h);else if(y0===h)f.fillRect(0,h-edge,w,edge);else f.fillRect(0,0,w,edge);
        }
        function twig(x,y,angle,len,depth,alpha){
          const ex=x+Math.cos(angle)*len,ey=y+Math.sin(angle)*len;
          f.strokeStyle='rgba(224,243,255,'+alpha+')';f.lineWidth=depth===2?.8:.45;f.beginPath();f.moveTo(x,y);f.lineTo(ex,ey);f.stroke();
          if(depth>0){for(let i=1;i<=3;i++){const q=i/4;const bx=x+(ex-x)*q,by=y+(ey-y)*q;const l=len*(.14+R()*.22);twig(bx,by,angle+.68+R()*.22,l,depth-1,alpha*.67);twig(bx,by,angle-.68-R()*.22,l,depth-1,alpha*.67);}}
        }
        const count=Math.floor((w+h)/18*a);
        for(let i=0;i<count;i++){
          const side=Math.floor(R()*4), offset=R()*.8*edge, len=(.16+R()*.78)*edge;
          let x,y,ang;if(side===0){x=offset*.24;y=R()*h;ang=0}else if(side===1){x=w-offset*.24;y=R()*h;ang=Math.PI}else if(side===2){x=R()*w;y=offset*.24;ang=Math.PI/2}else{x=R()*w;y=h-offset*.24;ang=-Math.PI/2}
          twig(x,y,ang+(R()-.5)*1.3,len,2,(.15+R()*.23)*a);
        }
        for(let i=0;i<Math.floor((w+h)*2*a);i++){
          const d=Math.pow(R(),2.3)*edge, side=Math.floor(R()*4);let x,y;
          if(side===0){x=d;y=R()*h}else if(side===1){x=w-d;y=R()*h}else if(side===2){x=R()*w;y=d}else{x=R()*w;y=h-d}
          f.fillStyle='rgba(238,250,255,'+((1-d/edge)*(.04+R()*.27)*a)+')';f.beginPath();f.arc(x,y,.23+R()*1,0,6.283);f.fill();
        }
        this.frostCanvas=can;
      }
      if(this.frostCanvas)c.drawImage(this.frostCanvas,0,0,w,h);
    }
    sunBeam(warm=false){
      this.sunBeamCanvases=this.sunBeamCanvases||{};
      if(this.sunBeamCanvases[warm])return this.sunBeamCanvases[warm];
      const b=document.createElement('canvas');b.width=64;b.height=192;
      const c=b.getContext('2d',{alpha:true}),img=c.createImageData(b.width,b.height);
      for(let j=0;j<b.height;j++)for(let i=0;i<b.width;i++){
        const f=j/(b.height-1),side=(i-(b.width-1)/2)/(b.width/2);
        // A ray widens gradually away from its source, fades smoothly in both axes.
        const spread=.12+.80*f;
        const across=Math.exp(-3.9*(side/spread)**2);
        const first=clamp(f/.075,0,1),long=first*first*(3-2*first)*Math.pow(1-f,1.35);
        const k=(j*b.width+i)*4;
        img.data[k]=255;img.data[k+1]=warm?142:241;img.data[k+2]=warm?78:201;img.data[k+3]=Math.round(255*across*long);
      }
      c.putImageData(img,0,0);this.sunBeamCanvases[warm]=b;return b;
    }
    sunlight(c,w,h,t,s){
      const strength=clamp(s.sun,0,1.35),elev=clamp(s.sunElev/65,0,1);
      const duskT=clamp(s.sunElev/22,0,1),dusk=1-duskT*duskT*(3-2*duskT);
      const x=w*clamp(s.sunX,.04,.96),y=-h*(.06+.13*elev)*(1-.72*dusk);
      const r=Math.min(w,h)*(.59+.21*(1-elev)),gold=(1-elev);
      this.layer.dataset.sunX=(x/w).toFixed(3);this.layer.dataset.sunY=(y/h).toFixed(3);
      // The visible illuminated area is broader horizontally; the base wallpaper is unchanged.
      c.save();c.translate(x,y);c.scale(1.23,1);
      const halo=c.createRadialGradient(0,0,0,0,0,r);
      halo.addColorStop(0,'rgba(255,'+Math.round(244-76*dusk)+','+Math.round(211-112*dusk)+','+Math.min(.36,.29*strength)+')');
      halo.addColorStop(.24,'rgba(255,'+Math.round(226-83*dusk)+','+Math.round(164-95*dusk)+','+(.16*strength)+')');
      halo.addColorStop(.57,'rgba(255,'+Math.round(220-gold*28-56*dusk)+','+Math.round(144-77*dusk)+','+(.055*strength)+')');
      halo.addColorStop(1,'rgba(255,234,184,0)');
      c.fillStyle=halo;c.fillRect(-r,-r,r*2,r*2);c.restore();
      // Project the relative azimuth and altitude onto the dashboard plane. Low sun gives
      // oblique rays, high sun straighter rays; changes across the center are continuous.
      const elevationRadians=clamp(s.sunElev,1,89)*Math.PI/180;
      const horizontal=clamp((.5-s.sunX)/.43,-1,1);
      const axis=clamp(Math.atan2(horizontal,Math.max(.15,Math.tan(elevationRadians))),-1.19,1.19);
      this.layer.dataset.sunAngle=String(Math.round(axis*180/Math.PI));this.layer.dataset.sunDusk=dusk.toFixed(2);
      const beam=this.sunBeam(false),warmBeam=dusk>0?this.sunBeam(true):null,n=7;
      const mirror=axis>0?clamp((22-s.sunElev)/10,0,1):0,blend=mirror*mirror*(3-2*mirror);
      for(let i=0;i<n;i++){
        const k=i-(n-1)/2,offset=k*Math.min(17,w*.016),j=i+(n-1-2*i)*blend;
        const rayAngle=axis+k*.108+(1-2*blend)*(.05*perlin(j*3+.4,t*.30)+.045*Math.sin(t*.45+j*.8));
        const cycle=.5+.5*Math.sin(t*(.46+j*.026)+j*1.17);
        const base=(h*(.40+.049*j)+w*.07);
        // Length breathes from its original baseline to +42% and back; no permanent extension.
        const length=base*(1+.42*cycle);
        const width=(42+j*16)*(1+.13*Math.sin(t*.32+j*1.41));
        const sparkle=perlin(j*3.13+83,t*.35)+.38*perlin(j*5.2+14,t*.53+11);
        const localAlpha=clamp(.105+.075*Math.sin(t*(.32+j*.022)+j*2.15)+.055*sparkle,.03,.19);
        c.save();c.translate(x+offset,y+Math.abs(k)*2);c.rotate(-rayAngle);
        const alpha=clamp(localAlpha*strength,0,.23);
        if(i===0&&this.config?.preview){this.layer.dataset.rayLength=length.toFixed(1);this.layer.dataset.rayAlpha=alpha.toFixed(3);}
        c.globalAlpha=alpha*(1-dusk);c.drawImage(beam,-width/2,0,width,length);
        if(warmBeam){c.globalAlpha=alpha*dusk;c.drawImage(warmBeam,-width/2,0,width,length);}c.restore();
      }
    }
    windGusts(c,w,h,t,s){
      const vx=number(s.windX,1),vy=number(s.windY,0),angle=Math.atan2(vy,vx);
      const n=Math.max(5,Math.round((this.low()?10:20)*clamp(s.air,.25,1.35))),r=rng(591978);
      const spaceX=w+390,spaceY=h+390,base=clamp(s.windKmh*7,0,700);
      const travel=this.airTravel ||= {x:0,y:0,t};const dt=clamp(t-travel.t,0,.15);travel.x+=base*vx*dt;travel.y+=base*vy*dt;travel.t=t;
      this.layer.dataset.windSpeed=base.toFixed(1);
      c.save();c.lineCap='round';
      for(let i=0;i<n;i++){
        const speedFactor=.65+r()*.7,offsetX=r()*spaceX,offsetY=r()*spaceY,len=randFor(r,82,186),phase=r()*6.28;
        const x=((offsetX+travel.x*speedFactor)%spaceX+spaceX)%spaceX-195;
        const y=((offsetY+travel.y*speedFactor)%spaceY+spaceY)%spaceY-195;
        const a=(.064+.132*(.5+.5*Math.sin(t*.6+phase)))*clamp(s.air,0,1.35);
        const bend=2.5+(i%4)*.60;
        c.save();c.translate(x,y);c.rotate(angle);
        const g=c.createLinearGradient(-len,0,0,0);g.addColorStop(0,'rgba(215,237,251,0)');g.addColorStop(.52,'rgba(215,237,251,'+a+')');g.addColorStop(1,'rgba(215,237,251,0)');
        c.strokeStyle=g;c.lineWidth=1.05+(i%3)*.23;c.beginPath();c.moveTo(-len,0);
        for(let j=1;j<=16;j++){const q=j/16,yy=-bend*Math.sin(q*2*Math.PI-t*2+phase)*Math.sin(Math.PI*q);c.lineTo(-len+q*len,yy);}
        c.stroke();c.restore();
      }
      c.restore();this.layer.dataset.windVector=vx.toFixed(2)+','+vy.toFixed(2);
      function randFor(r,a,b){return a+r()*(b-a);}
    }
    lightning(c,w,h,t,a){
      this.layer.dataset.lightning='0';
      // A faint stepped leader followed by a much brighter return stroke.
      // An occasional weaker repeat follows the same channel, never a full-screen flash.
      if(this.quality==='static'||this.motion.matches){this.stormState=null;return;}
      let st=this.stormState;
      if(!st||st.w!==w||st.h!==h||t>st.next+45){
        st=this.stormState={w,h,next:t+(this.config.preview ? .65 : rand(2.5,6)),strike:null};
      }
      if(t>=st.next){
        const x=rand(.24,.76)*w,y=rand(.025,.10)*h,len=h*rand(.66,.84),dir=Math.random()<.5?-1:1;
        const endX=clamp(x+dir*Math.min(w*.40,len*rand(.22,.62)),w*.05,w*.95);
        const point=(x,y)=>({x:clamp(x,w*.015,w*.985),y:clamp(y,0,h*.99)});
        // Recursive midpoint displacement adds coarse bends and fine electrical
        // zig-zags. Branches subdivide independently and diminish at their tips.
        const jagged=(a0,b0,amp,depth)=>{
          if(depth<=0)return [a0,b0];
          const dx=b0.x-a0.x,dy=b0.y-a0.y,d=Math.max(.001,Math.hypot(dx,dy)),q=rand(.40,.60),k=rand(-1,1)*amp;
          const mid=point(a0.x+dx*q-dy/d*k,a0.y+dy*q+dx/d*k);
          const l=jagged(a0,mid,amp*.53,depth-1),r=jagged(mid,b0,amp*.53,depth-1);
          return l.slice(0,-1).concat(r);
        };
        const points=jagged(point(x,y),point(endX,y+len),Math.min(w*.135,len*.13),6);
        const branches=[];
        const fork=(origin,length,side,root,depth)=>{
          const dx=side*length*rand(.50,.96),dy=length*rand(.25,.78),end=point(origin.x+dx,origin.y+dy);
          const pts=jagged(origin,end,length*.23,depth===0?3:4);
          branches.push({points:pts,root,width:depth===0?rand(.24,.45):rand(.42,.85),alpha:depth===0?rand(.16,.27):rand(.28,.50)});
          if(depth>0){
            for(let j=0;j<(Math.random()<.5?1:2);j++){
              const tip=pts[Math.floor(rand(.28,.75)*(pts.length-1))];
              fork(tip,length*rand(.27,.53),Math.random()<.25?-side:side,root,depth-1);
            }
          }
        };
        for(let i=0;i<13;i++){
          const root=Math.floor(clamp((i+.75+rand(-.35,.35))/15,.035,.94)*(points.length-1));
          const branchLen=Math.min(w*.16,len*rand(.075,.22))*(1-root/points.length*.37);
          fork(points[root],branchLen,i%2?1:-1,root,1);
        }
        st.strike={x,y,points,branches,start:t,duration:rand(.36,.43),repeat:Math.random()<.75?rand(.14,.20):99,repeatStrength:rand(.32,.54)};
        st.next=t+(this.config.preview?rand(4.5,7.5):rand(9,18));
      }
      if(!st.strike)return;
      const b=st.strike,age=t-b.start;
      if(age<0||age>=b.duration)return;
      const leaderProgress=clamp(age/.052,0,1);
      const pulse=v=>v<0?0:v<.018?v/.018:Math.exp(-(v-.018)/.048);
      const bright=Math.max(pulse(age-.046),b.repeatStrength*pulse(age-b.repeat));
      const strength=clamp(a,0,1.35)*Math.max(.09*(1-leaderProgress),bright);
      this.layer.dataset.lightning=strength.toFixed(3);
      this.layer.dataset.lightningBranches=String(b.branches.length);
      this.layer.dataset.lightningPoints=String(b.points.length);
      c.save();
      const radius=Math.min(w,h)*.32,g=c.createRadialGradient(b.x,b.y,1,b.x,b.y,radius);
      g.addColorStop(0,'rgba(174,199,255,'+(.065*strength)+')');
      g.addColorStop(.4,'rgba(143,171,234,'+(.022*strength)+')');
      g.addColorStop(1,'rgba(143,171,234,0)');
      c.fillStyle=g;c.fillRect(b.x-radius,b.y-radius,radius*2,radius*2);
      c.lineCap='round';c.lineJoin='round';
      const stroke=(pts,color,width)=>{if(pts.length<2)return;c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(pts[0].x,pts[0].y);for(let i=1;i<pts.length;i++)c.lineTo(pts[i].x,pts[i].y);c.stroke();};
      const count=Math.max(2,Math.ceil(leaderProgress*b.points.length)),main=b.points.slice(0,count);
      // The many faint secondary channels fade along their length. Draw them
      // before the main channel so the bright core remains visually dominant.
      c.shadowColor='rgba(134,177,255,.40)';c.shadowBlur=3;
      for(const br of b.branches){
        if(br.root>=count)continue;
        const p=br.points[0],q=br.points[br.points.length-1],fade=c.createLinearGradient(p.x,p.y,q.x+(p.x===q.x&&p.y===q.y?.001:0),q.y);
        fade.addColorStop(0,'rgba(192,218,255,'+(strength*br.alpha)+')');
        fade.addColorStop(.55,'rgba(157,188,240,'+(strength*br.alpha*.50)+')');
        fade.addColorStop(1,'rgba(143,171,234,0)');
        stroke(br.points,fade,br.width);
      }
      c.shadowColor='rgba(134,169,255,.74)';c.shadowBlur=9;
      stroke(main,'rgba(109,151,255,'+(.19*strength)+')',6.5);
      c.shadowBlur=4;stroke(main,'rgba(173,205,255,'+(.38*strength)+')',3.3);
      c.shadowBlur=1.5;stroke(main,'rgba(245,250,255,'+(.68*strength)+')',1.45);
      c.restore();
    }
    garlandSprite(i){
      this.garlandSprites ||= [];
      if(this.garlandSprites[i])return this.garlandSprites[i];
      const colors=[[255,78,111],[255,193,48],[99,239,126],[64,209,255],[142,122,255],[255,119,229]];
      const [r,g,b]=colors[i];
      const cv=document.createElement('canvas');cv.width=52;cv.height=52;
      const c=cv.getContext('2d'),x=26,y=26;
      const halo=c.createRadialGradient(x,y,1,x,y,23);
      halo.addColorStop(0,'rgba('+r+','+g+','+b+',0.72)');halo.addColorStop(.21,'rgba('+r+','+g+','+b+',0.48)');halo.addColorStop(.49,'rgba('+r+','+g+','+b+',0.16)');halo.addColorStop(1,'rgba('+r+','+g+','+b+',0)');
      c.fillStyle=halo;c.fillRect(0,0,52,52);
      const glass=c.createRadialGradient(x-1.6,y-2,0,x,y,6);
      glass.addColorStop(0,'rgb('+Math.round(.55*r+115)+','+Math.round(.55*g+115)+','+Math.round(.55*b+115)+')');glass.addColorStop(.48,'rgb('+Math.round(.86*r+35)+','+Math.round(.86*g+35)+','+Math.round(.86*b+35)+')');glass.addColorStop(1,'rgb('+r+','+g+','+b+')');
      c.fillStyle=glass;c.beginPath();c.ellipse(x,y,5.3,6.1,0,0,Math.PI*2);c.fill();
      c.fillStyle='rgba(255,255,255,.66)';c.beginPath();c.ellipse(x-1.5,y-2.1,.95,1.5,0,0,Math.PI*2);c.fill();
      this.garlandSprites[i]=cv;return cv;
    }
    garlandLayout(w,h){
      const key=w+'x'+h+'-'+this.low();
      if(this.garlandKey===key&&this.garlandGeometry)return this.garlandGeometry;
      const pad=Math.min(8,w*.07,h*.07),ww=w-2*pad,hh=h-2*pad,rad=Math.min(9,ww*.18,hh*.18);
      const wire=new Path2D(),bulbs=[];
      const sides=[{len:ww-2*rad,x:pad+rad,y:pad,tx:1,ty:0,nx:0,ny:1,cx:w-pad,cy:pad},{len:hh-2*rad,x:w-pad,y:pad+rad,tx:0,ty:1,nx:-1,ny:0,cx:w-pad,cy:h-pad},{len:ww-2*rad,x:w-pad-rad,y:h-pad,tx:-1,ty:0,nx:0,ny:-1,cx:pad,cy:h-pad},{len:hh-2*rad,x:pad,y:h-pad-rad,tx:0,ty:-1,nx:1,ny:0,cx:pad,cy:pad}];
      const seed=rng(11371);
      for(const [j,side] of sides.entries()){
        const {len,x,y,tx,ty,nx,ny}=side;
        const point=q=>{const d=(2.0+2.35*Math.sin(q*len/42+j*1.6)+1.2*Math.sin(q*len/11+j))*Math.sin(Math.PI*q);return {x:x+tx*q*len+nx*d,y:y+ty*q*len+ny*d};};
        const steps=Math.max(2,Math.ceil(len/5));
        for(let i=0;i<=steps;i++){const p=point(i/steps);if(j===0&&i===0)wire.moveTo(p.x,p.y);else wire.lineTo(p.x,p.y);}
        const next=sides[(j+1)%4];wire.quadraticCurveTo(side.cx,side.cy,next.x,next.y);
        const count=Math.max(1,Math.round(len/(this.low()?45:34)));
        for(let i=0;i<count;i++){
          const q=clamp((i+.5+(seed()-.5)*.24)/count,.015,.985),p=point(q);
          const outward=seed()<.20,tilt=(seed()-.5)*.65;
          const angle=Math.atan2(nx,ny)+(outward?Math.PI:0)+tilt;
          bulbs.push({x:p.x,y:p.y,angle,scale:.82+.28*seed(),phase:seed()*6,rate:.30+.144*seed(),glow:seed()*6.28});
        }
      }
      wire.closePath();
      this.garlandKey=key;return this.garlandGeometry={wire,bulbs};
    }
    drawGarland(c,w,h,t){
      if(w<32||h<32)return;
      const {wire,bulbs}=this.garlandLayout(w,h);
      c.save();c.lineJoin='round';c.lineCap='round';
      c.strokeStyle='rgba(0,0,0,.98)';c.lineWidth=2.15;c.stroke(wire);
      c.strokeStyle='rgba(37,37,37,.62)';c.lineWidth=.65;c.stroke(wire);
      for(let i=0;i<bulbs.length;i++){
        const p=bulbs[i],colorCycle=t*p.rate+p.phase,idx=Math.floor(colorCycle)%6;
        const fract=colorCycle-Math.floor(colorCycle),mix=fract*fract*(3-2*fract);
        const brightness=.82+.18*Math.sin(t*.43+p.glow);
        c.save();c.translate(p.x,p.y);c.rotate(-p.angle);c.scale(p.scale,p.scale);
        // Dark small socket and connector remain visible independently of color.
        c.fillStyle='rgba(0,0,0,.98)';c.fillRect(-2.2,-1,4.4,6);
        c.fillStyle='rgba(43,43,43,.85)';c.fillRect(-2.3,0,4.6,1.4);
        c.globalAlpha=brightness*(1-mix);c.drawImage(this.garlandSprite(idx),-26,-18,52,52);
        c.globalAlpha=brightness*mix;c.drawImage(this.garlandSprite((idx+1)%6),-26,-18,52,52);
        c.restore();
        if(i===0){this.layer.dataset.garlandColor=String(idx);this.layer.dataset.garlandBlend=mix.toFixed(3);}
      }
      c.restore();this.layer.dataset.garlandBulbs=String(bulbs.length);
    }
    cloudSprite(i){
      this.cloudSprites ||= [];
      if(this.cloudSprites[i])return this.cloudSprites[i];
      const b=document.createElement('canvas');b.width=320;b.height=144;
      const c=b.getContext('2d'),im=c.createImageData(b.width,b.height),r=rng(7691+i*397);
      const lobes=Array.from({length:7},(_,j)=>({x:.14+j*.125+(r()-.5)*.054,y:.47+(r()-.5)*.262,rx:.128+r()*.12,ry:.228+r()*.16}));
      for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++){
        const u=x/(b.width-1),v=y/(b.height-1);
        let mass=0;for(const p of lobes){const z=((u-p.x)/p.rx)**2+((v-p.y)/p.ry)**2;mass=Math.max(mass,Math.exp(-z*1.8));}
        const n=.69*perlin(u*7.25+i*13,v*4.95+31)+.2385*perlin(u*16.45+45,v*11.85+i*9)+.0715*perlin(u*47,v*34);
        const rim=clamp(Math.min(u*10.55,(1-u)*10.55,v*8.25,(1-v)*8.25),0,1),edge=.65*rim+.35*rim*rim*(3-2*rim);
        const density=clamp((mass+n*.603-.1195)*1.395,0,1),a=(.65*density+.35*density*density*(3-2*density))*edge;
        const shade=clamp(.6535+.2485*(1-v)+n*.4285,0,1),k=4*(y*b.width+x);
        im.data[k]=Math.round(125+shade*117);im.data[k+1]=Math.round(139+shade*115);im.data[k+2]=Math.round(157+shade*98);
        im.data[k+3]=Math.round(a*180);
      }
      c.putImageData(im,0,0);this.cloudSprites[i]=b;return b;
    }
    clouds(c,w,h,t,s){
      const density=clamp(s.cloud,0,1.35),dir=s.windDir<0?-1:1;
      const count=density>.85?5:3;
      let uncovered=1;
      const overcast=density>.85,span=w*1.76;
      const windySpeed=clamp(s.windKmh*1.5,0,180)*s.windX;
      const signedSpeed=s.windyCloud?windySpeed:(5.8+Math.abs(s.wind)*3)*dir;
      const drift=this.cloudDrift ||= {t,pos:0,partial:[]};
      const dt=clamp(t-drift.t,0,.15);drift.pos+=signedSpeed*dt;drift.t=t;
      c.save();
      for(let i=0;i<count;i++){
        const width=w*(.515+.1125*(i%3)),height=Math.min(h*.316,width*.3955)*.95;
        const travel=w+width*2,speed=4.5+(i%3)*1.6+Math.abs(s.wind)*3;
        // Overcast has coherently spaced masses: they may overlap but cannot
        // all randomly drift off-screen together. Partly cloudy keeps gaps.
        const partialSpeed=s.windyCloud?windySpeed:speed*dir;
        drift.partial[i]=(drift.partial[i]??(t*speed*dir))+partialSpeed*dt;
        if(i===0)this.layer.dataset.cloudSpeed=(overcast?signedSpeed:partialSpeed).toFixed(2);
        const center=((drift.pos+(i+.3)*span/count)%span+span)%span-w*.38;
        const x=overcast?center-width/2+Math.sin(t*.035+i)*w*.024:((drift.partial[i]+(i+.3)*travel/count)%travel+travel)%travel-width;
        const y=-height*(.145+(i%3)*.08775)+Math.sin(t*.042+i)*height*.048;
        c.globalAlpha=clamp(density*(.313+.0415*(i%3)),0,.552);
        c.drawImage(this.cloudSprite(i%4),x,y,width,height);
        // Soft projected cloud coverage at the sun's horizontal position. It is
        // smooth at both edges and evolves with the actual moving cloud groups.
        const u=(w*s.sunX-x)/width;
        if(u>0&&u<1){const shape=Math.pow(Math.sin(Math.PI*u),1.7);uncovered*=1-.94*clamp(density/.645,0,1)*shape;}
        if(i===0){this.layer.dataset.cloudX=x.toFixed(1);this.layer.dataset.cloudWidth=width.toFixed(1);this.layer.dataset.cloudHeight=height.toFixed(1);}
      }
      c.restore();return 1-uncovered;
    }
    fogSprite(i){
      this.fogSprites ||= [];
      if(this.fogSprites[i])return this.fogSprites[i];
      const b=document.createElement('canvas');b.width=480;b.height=96;
      const c=b.getContext('2d'),im=c.createImageData(b.width,b.height);
      for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++){
        const u=x/(b.width-1),v=y/(b.height-1),smooth=u*u*(3-2*u);
        const noise=(freq,fy,seed)=>{const a=perlin(u*freq+seed,v*fy+i*12),z=perlin((u-1)*freq+seed,v*fy+i*12);return a*(1-smooth)+z*smooth;};
        const n=.68*noise(4,3,7)+.25*noise(9,4,43)+.07*noise(18,9,92);
        const boundary=clamp(v*(1.55+n*.85),0,1),fade=boundary*boundary*(3-2*boundary);
        const a=clamp(.42+n*.84,0.12,.8)*fade,k=4*(y*b.width+x);
        im.data[k]=194;im.data[k+1]=213;im.data[k+2]=226;im.data[k+3]=Math.round(200*a);
      }
      c.putImageData(im,0,0);this.fogSprites[i]=b;return b;
    }
    fog(c,w,h,t,s){
      const a=clamp(s.fog,0,1.35),dir=s.windDir<0?-1:1;
      // The same soft fog bank hugs both edges. Mirror vertically, with
      // independent horizontal phases so the two layers do not look identical.
      for(const top of [false,true]){
        c.save();
        if(top){c.translate(0,h);c.scale(1,-1);}
        for(let i=0;i<3;i++){
          const width=w*(1.1+i*.24),height=h*(.24+i*.055);
          const x=-((t*(3.2+i*2.7)*dir+i*width*.31+(top?width*.43:0))%width+width)%width;
          c.globalAlpha=clamp(a*(.36-i*.045),0,.55);
          for(let dx=x;dx<w;dx+=width)c.drawImage(this.fogSprite(i),dx,h-height,width,height);
          if(i===0)this.layer.dataset[top?'fogTopX':'fogX']=x.toFixed(1);
        }
        c.restore();
      }
    }
    heat(c,w,h,t,a){
      // Rasterize the transparent border at reduced resolution, then smoothly enlarge.
      // Its brightness and reach vary locally along all four edges with moving Perlin noise.
      const base=.6375*Math.min(105,Math.min(w,h)*.15)*(0.72+a*.28);
      const tw=Math.max(40,Math.min(this.low()?112:180,Math.round(w/6)));
      const th=Math.max(32,Math.round(tw*h/w));
      const key=tw+'x'+th;
      if(this.heatKey!==key){
        this.heatKey=key;this.heatCanvas=document.createElement('canvas');
        this.heatCanvas.width=tw;this.heatCanvas.height=th;
        this.heatCtx=this.heatCanvas.getContext('2d',{alpha:true});
        this.heatPixels=this.heatCtx.createImageData(tw,th);
      }
      const pixels=this.heatPixels.data,maxReach=base*1.35;
      const radius=.6375*Math.min(48,Math.min(w,h)*.085);
      for(let j=0;j<th;j++)for(let i=0;i<tw;i++){
        const idx=(j*tw+i)*4, x=(i+.5)*w/tw,y=(j+.5)*h/th;
        // Signed distance to a rounded rectangle: the frame turns continuously around each corner.
        const qx=Math.abs(x-w*.5)-(w*.5-radius),qy=Math.abs(y-h*.5)-(h*.5-radius);
        const sd=Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-radius;
        // Fill the square outer corners completely; only the inner fade follows the rounded contour.
        const d=Math.max(0,-sd);
        if(d>maxReach){pixels[idx+3]=0;continue;}
        const n=perlin(x/135+t*.18,y/135-t*.12)+.42*perlin(x/62-t*.22+21,y/62+t*.15);
        const flicker=perlin(x/180-t*.13+17,y/180+t*.19+8);
        const reach=base*clamp(.91+n*.55,.56,1.35);
        if(d>=reach){pixels[idx+3]=0;continue;}
        const q=clamp(d/reach,0,1), fade=1-q*q*(3-2*q), local=clamp(.87+n*.54+flicker*.23,.47,1.22);
        pixels[idx]=255;pixels[idx+1]=Math.round(110+39*clamp((1-d/reach)+n*.12,0,1));pixels[idx+2]=Math.round(24+30*fade);
        const k=clamp(d/(base*.30),0,1),core=1-k*k*(3-2*k);
        // Stable denser rim; localized noise affects the dissolving interior, not the whole border.
        pixels[idx+3]=Math.round(255*Math.min(.52,a*(.30*core+.24*local*fade*(1-.5*core))));
      }
      this.heatCtx.putImageData(this.heatPixels,0,0);
      c.drawImage(this.heatCanvas,0,0,w,h);

    }
  }
  customElements.define(TAG,WeatherGlass);
  // Mount one non-interactive layer on supported native dashboard views.
  // Never create a dashboard or card grid cell; preserve native favourites.
  let nativeHost=null, configKey='';
  function findDeep(root,selector){
    if(!root)return null;
    const match=root.querySelector(selector);if(match)return match;
    for(const node of root.querySelectorAll('*')){if(node.shadowRoot){const found=findDeep(node.shadowRoot,selector);if(found)return found;}}
    return null;
  }
  function unmount(){nativeHost?.remove();nativeHost=null;configKey='';}
  function mountNative(){
    if(document.hidden)return;
    const path=location.pathname.split('/')[1];
    const app=document.querySelector('home-assistant'),hass=app?.hass;
    const cfg=integrationConfig(hass);
    if(!cfg?.enabled||!routeAllowed(path,cfg)){unmount();return;}
    const panel=findDeep(app.shadowRoot,path==='home'?'ha-panel-home':'ha-panel-lovelace');
    const view=panel&&findDeep(panel.shadowRoot,'hui-view');
    if(!view||view.getBoundingClientRect().width<2||view.getBoundingClientRect().height<2){unmount();return;}
    // An explicitly added preview card temporarily owns the canvas on its view.
    if(findDeep(view,TAG+'[data-weather-glass-preview]')){unmount();return;}
    const key=JSON.stringify(cfg);
    if(nativeHost?.parentElement!==view||!nativeHost?.isConnected||configKey!==key){
      unmount();
      // Leave existing legacy or preview layers alone; do not stack canvases.
      const surface=findDeep(app.shadowRoot,'home-assistant-main');
      if(view.querySelector(':scope > canvas[data-weather-glass]')||surface?.shadowRoot?.querySelector(':scope > canvas[data-weather-glass]'))return;
      nativeHost=document.createElement(TAG);
      nativeHost.dataset.weatherGlassNative=path;
      nativeHost.setConfig({...cfg,quality:cfg.quality||'high',preview:false,global_layer:true});
      nativeHost.hass=hass;
      view.append(nativeHost);
      configKey=key;
    }else nativeHost.hass=hass;
  }
  window.addEventListener('location-changed',()=>setTimeout(mountNative,100));
  window.addEventListener('popstate',()=>setTimeout(mountNative,100));
  document.addEventListener('visibilitychange',mountNative);
  setInterval(mountNative,1500);
  setTimeout(mountNative,400);
  window.customCards=window.customCards||[];
  window.customCards.push({type:TAG,name:'Weather Glass preview',description:'Optional simulation of local weather effects. No changes to Home Assistant states.',preview:true});
})();
