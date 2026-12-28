// Las órdenes y los informes son independientes. El navegador nunca decide la histéresis.
(()=>{
const defaults={low:1080,returnFan:1100,returnLight:1100,high:1270,fan:60,light:50};
const modes={stop:'Parado',auto:'Automático',web:'Manual · Panel',pots:'Manual · Potenciómetros'};
const sliders=[$('fan-level'),$('foco-level')];
const manual=r=>r && ['pots','web'].includes(r.mode);
const text=(id,value)=>$(id).textContent=value;
const sessionDefault='https://hermes-scada.gmarquina292.workers.dev';
let host='',secret='',session=0,timer,remote=null,received=0,connected=false,busy=false,dirty=false,edit=false,waiting=false;
let history=[],cursor=0,version=0,loading=false,epoch=0,lastRev=-1;
$('api-url').value=sessionDefault;
try{localStorage.removeItem('ctl-key');}catch{}
const fresh=()=>connected && remote?.rep && remote.age+Date.now()-received<10000 ? remote.rep:null;
const msg=s=>text('params-msg',s);
const interval=()=>Number($('refresh-rate').value);
let expires=0, pairing=false, baseline=null;
const note=v=>text('pair-feedback',v);
function hideCommand(){
  expires=0; $('pair-text').value=''; $('pair-box').hidden=true; $('copy-pair').hidden=true;
  text('new-pair','Generar comando');
}
function pairStatus(){
  const r=fresh(),available=connected&&remote?.version==='2.1';
  const recent=!!(available&&remote.rep&&remote.age+Date.now()-received<15000);
  if(expires&&available&&remote.paired!==baseline){
    hideCommand();note('Código aceptado. Esperando el primer reporte.');
  }
  if(expires){
    const left=Math.ceil((expires-Date.now())/1000);
    if(left<=0){hideCommand();note('Comando vencido. Genera otro para continuar.');}
    else text('pair-expiry',Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' restantes');
  }
  $('new-pair').disabled=pairing||!available||recent;
  $('copy-pair').disabled=!available||!expires;
  const label=!secret?'SIN SESIÓN':!connected?'SIN CONEXIÓN':!available?'ACTUALIZA WORKER':
    r?'VINCULADO':expires?'EN ESPERA':remote.paired?'SIN REPORTE':'POR VINCULAR';
  text('bind-state',label);
  $('bind-state').className='pill '+(r&&available?'online':'warning');
  if(!secret)note('Conecta el panel para empezar.');
  else if(connected&&!available)note('Despliega primero el archivo worker.js de HERMES 2.1 en Cloudflare.');
  else if(available&&r){
    hideCommand();
    note(r.sensor?'ESP32 en línea · '+r.voltaje.toFixed(1)+' V. Ya puedes abrir Inicio o SCADA.':
      'ESP32 conectado. Revisa la lectura del PZEM.');
  }else if(available&&!expires&&!pairing&&$('pair-feedback').dataset.error!=='1'){
    note(recent?'Esperando un nuevo reporte…':remote.paired?'Vínculo guardado. Revisa el WiFi de la placa antes de volver a vincular.':'Listo para generar el comando de la placa.');
  }
}
$('new-pair').onclick=async()=>{
  if(pairing||!connected||!secret||fresh())return;
  if(remote?.paired && !confirm('Al usar el nuevo comando, la placa anterior perderá acceso. ¿Continuar?'))return;
  const id=session;
  baseline=remote.paired;
  hideCommand();pairing=true;pairStatus();note('Generando comando…');
  try{
    const resp=await request('/api/codigo',{confirmar:true});
    if(id!==session)return;
    if(!/^[a-f0-9]{32}$/.test(resp.codigo)||resp.segundos!==300)throw Error('Actualiza el Worker a la versión 2.1.');
    $('pair-text').value='VINCULAR '+resp.codigo;
    expires=Date.now()+resp.segundos*1000;
    $('pair-box').hidden=false;$('copy-pair').hidden=false;
    text('new-pair','Generar otro');
    $('pair-feedback').dataset.error='';
    note('Usa el comando solo en el monitor serie. Otro comando anula el anterior.');
  }catch(e){
    if(id===session){$('pair-feedback').dataset.error='1';note(e.message);}
  }finally{if(id===session){pairing=false;pairStatus();}}
};
$('copy-pair').onclick=async()=>{
  const id=session, value=$('pair-text').value;
  if(!value||Date.now()>=expires)return;
  try{
    await navigator.clipboard.writeText(value);
    if(id===session&&expires)note('Copiado. Pégalo en el monitor serie y pulsa Enter.');
  }catch{
    if(id===session&&expires){$('pair-text').select();note('Comando seleccionado. Copia con Ctrl+C.');}
  }
};
$('pair-text').onclick=()=>$('pair-text').select();
setInterval(pairStatus,1000);

function populate(cfg){
  for(const k of Object.keys(defaults))$(k).value=cfg[k]/(['fan','light'].includes(k)?1:10);
  dirty=false;
}
function config(){
  const cfg={};
  for(const k of Object.keys(defaults))cfg[k]=Math.round($(k).valueAsNumber*(['fan','light'].includes(k)?1:10));
  if(!$('limits').reportValidity()||!(cfg.low<cfg.returnFan && cfg.returnFan<=cfg.returnLight && cfg.returnLight<cfg.high))
    throw Error('Se requiere encendido bajo < retorno del ventilador ≤ retorno del foco < encendido alto.');
  return cfg;
}
async function request(path,data){
  const prior=session;
  const headers={'x-control-key':secret};
  if(data)headers['Content-Type']='application/json';
  const r=await fetch(host+path,{method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,headers,
    cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(8000)});
  const result=await r.json().catch(()=>({error:'Revisa la URL del Worker HERMES 2'}));
  if(prior!==session)throw Error('Sesión finalizada');
  if(!r.ok||result.error)throw Error(result.error||'HTTP '+r.status);
  return result;
}
function draw(){
  const r=fresh(), c=remote?.cmd, same=!!(r&&c&&c.boot===r.boot);
  waiting=!!(same && r.rev<c.rev && (c.mode==='stop'||remote.elapsed+Date.now()-received<15000));
  const locked=!r||!r.sensor||r.fault||waiting||busy;
  text('actual',r?modes[r.mode]:'Sin enlace');
  text('clock',shortStamp(Date.now()));
  text('scada-v',r?.sensor?r.voltaje.toFixed(2)+' V':'—');
  text('scada-event',!r?'Sin informe':r.fault?'Bloqueo local':!r.sensor?'Error de PZEM':r.mode==='stop'?'En reposo':
    r.event===-1?'Subtensión':r.event===1?'Sobretensión':'Dentro de banda');
  $('scada-event').className='pill '+(r?.sensor&&!r.fault&&!r.event?'online':'warning');
  text('ack',busy?'Enviando…':!r?'Sin confirmación':waiting?'Orden '+c.rev+' pendiente':
    same&&r.rev<c.rev?'Orden vencida':same&&r.rev===c.rev&&c.mode!==r.mode?'Modo anterior finalizado o rechazado':
    'ESP32 · revisión '+r.rev+' confirmada');
  document.querySelectorAll('[data-mode]').forEach(b=>{
    b.disabled=locked; b.classList.toggle('selected',r?.mode===b.dataset.mode);
    b.setAttribute('aria-pressed',String(r?.mode===b.dataset.mode));
  });
  $('stop').disabled=!remote?.rep || !secret || busy;
  $('save').disabled=locked;
  $('apply').disabled=locked||r?.mode!=='web';
  $('web-box').hidden=r?.mode!=='web';
  text('mode-banner',!secret?'Abre Configuración e inicia sesión con tu clave de operador.':
    !r?'Sin reporte reciente. Revisa el WiFi y el vínculo de la placa en Configuración.':
    r.fault?'Bloqueo local. Revisa la placa antes de reiniciar.':!r.sensor?'PZEM sin lectura válida. Salidas en cero. Selecciona el modo tras recuperar la lectura.':
    r.mode==='stop'?'Selecciona un modo. Para probar los umbrales sin carga, deja deshabilitadas las salidas físicas.':
    r.mode==='auto'?'Potenciómetros ignorados. Ante una caída se solicita '+r.cfg.fan+' % y ante una subida '+r.cfg.light+' %.':
    (r.mode==='pots'?'Lleva cada mando a cero y después gíralo.':'Ajusta los deslizadores y pulsa Enviar niveles.')+
    ' Al pasar a Auto se copia el ventilador, incluso al 0 %. Prueba restante ≈ '+r.seconds+' s.');
  for(const [id,k,i] of [['fan','fan',0],['foco','light',1]]){
    const s=sliders[i],p=r?.[k],pin=r?.[k+'Pin'],pot=i?r?.potLight:r?.potFan,ready=i?r?.readyLight:r?.readyFan;
    s.disabled=locked||r?.mode!=='web';
    if(!edit||r?.mode!=='web')s.value=p??0;
    s.style.setProperty('--p',s.value+'%');
    text(id+'-pct',r?p+' %':'—');
    $('dev-'+id).classList.toggle('on',pin>0);
    const io=!r?'Sin informe':!r[k+'OK']?'Salida deshabilitada o no disponible':i&&!r.zc?'Sin sincronismo ZC':p>0&&!pin?'Bloqueado por límite de la salida':'Señal de mando · '+pin+' %';
    text(id+'-label',io);
    text(id+'-io',r?'Consigna '+p+' %  ·  Potenciómetro '+pot+' %  ·  '+(r.mode==='pots'?ready?'Habilitado':'Gira a cero':'Ignorado'):'Esperando al ESP32');
  }
  $('dev-fan').style.setProperty('--speed',70/Math.max(1,r?.fanPin||0)+'s');
  text('draft','A enviar · ventilador '+sliders[0].value+' % · foco '+sliders[1].value+' %');
  window.hermes.diagram(r);
}
function dashboard(){
  const r=fresh(),d=r?.sensor?normalize({...r,fecha_hora:remote.seen}):null;
  setMetrics(d);window.hermes.update(d,'real');
  text('esp-status',!r?'Sin datos recientes':r.sensor?'Con datos':'Error de PZEM');
  $('esp-status').className=d?'green':'state-demo';
  text('api-status',connected?'Conectada':'Sin enlace');
  text('connection-pill',!secret?'SIN SESIÓN':!connected?'SIN CONEXIÓN':!r?'ESP32 AUSENTE':r.sensor?'● EN LÍNEA':'FALLO PZEM');
  $('connection-pill').className='pill '+(d?'online':'warning');
  text('footer-mode',connected?'HERMES 2.1 · Cloudflare D1':'Sin enlace');
  draw();pairStatus();
}
function resetHistory(){
  version++;history=[];cursor=0;loading=false;refreshCharts([]);text('hist-count','Sin lecturas');
}
async function updateHistory(){
  if(!connected||loading||!remote?.seen)return;
  const v=version, end=remote.seen, span=({'5m':5,'10m':10,'30m':30,'1h':60,'24h':1440})[state.range]*60000;
  const start=end-span;
  if(cursor===end)return;
  loading=true;
  try{
    let to=end, from=Math.max(start,cursor+1);
    const all=[];
    for(let page=0;page<12 && to>=from;page++){
      const qs=new URLSearchParams({desde:new Date(from).toISOString(),hasta:new Date(to).toISOString()});
      const rows=(await request('/api/mediciones?'+qs)).mediciones;
      if(v!==version)return;
      all.push(...rows);if(rows.length<4000)break;
      to=Date.parse(rows.at(-1).fecha_hora)-1;
      if(page===11)throw Error('Rango muy denso. Reduce la ventana.');
    }
    if(v!==version)return;
    const valid=all.filter(r=>Number.isFinite(r.voltaje)&&Number.isFinite(r.corriente));
    history=history.filter(r=>Date.parse(r.timestamp)>=start).concat(valid.reverse().map(normalize));
    cursor=end;refreshCharts(history);
    text('hist-count',history.length+' registros · hasta '+stamp(end));
  }catch(e){if(v===version)text('hist-count','Histórico sin actualizar · '+e.message);}
  finally{if(v===version)loading=false;}
}
async function poll(){
  clearTimeout(timer);
  if(!secret||document.hidden)return;
  const id=session,n=++epoch;
  try{
    const st=await request('/api/estado');
    if(session!==id||epoch!==n)return;
    if(!Number.isInteger(st.rev)||!('rep' in st))throw Error('Esta API no corresponde a HERMES 2.');
    const changed=remote?.rep?.boot!==st.rep?.boot;
    remote=st;received=Date.now();connected=true;
    const r=fresh();
    if(r&&(changed||lastRev!==r.rev)){
      if(!dirty)populate(r.cfg);
      edit=false;lastRev=r.rev;
      if(!dirty)msg('Ajustes leídos de la placa · revisión '+r.rev);
    }
    $('notice').hidden=true;
    text('settings-result','Worker conectado. '+(r?'Reporte del ESP32 recibido.':'A la espera del ESP32.'));
    dashboard();updateHistory();
  }catch(e){
    if(id!==session||n!==epoch)return;
    connected=false;dashboard();
    $('notice').hidden=false;text('notice','No se pudo consultar el equipo. '+e.message);
    text('settings-result',e.message);
  }finally{if(id===session&&n===epoch)timer=setTimeout(poll,interval());}
}
async function send(mode,kind){
  const r=mode==='stop'?remote?.rep:fresh(),id=session;
  if(!r||busy)return;
  try{
    if(kind==='save'&&r.mode==='web'&&edit)throw Error('Pulsa Descartar niveles antes de guardar umbrales.');
    if(kind!=='save'&&mode!=='stop'&&dirty)throw Error('Guarda los umbrales antes de cambiar de modo.');
    if(mode==='auto'&&manual(r)&&edit)throw Error('Envía primero los niveles manuales y espera la confirmación.');
    if(mode==='auto'&&manual(r)&&r.fan===0&&!confirm('Se guardará 0 % para el ventilador y no arrancará en automático. ¿Continuar?'))return;
    const cfg=kind==='save'?config():r.cfg;
    const b={mode,cfg,base:remote.rev,boot:r.boot,fan:0,light:0};
    if(mode==='web'&&r.mode==='web'){
      b.fan=kind==='levels'?+sliders[0].value:r.fan;
      b.light=kind==='levels'?+sliders[1].value:r.light;
    }
    busy=true;draw();
    const answer=await request('/api/orden',b);
    if(id!==session)return;
    if(kind==='save')dirty=false;
    edit=false;remote.cmd={...b,rev:answer.rev};remote.rev=answer.rev;remote.elapsed=0;
    msg('Orden '+answer.rev+' registrada. Esperando confirmación de la placa.');
    epoch++;clearTimeout(timer);timer=setTimeout(poll,900);
  }catch(e){if(id===session)msg(e.message);}
  finally{if(id===session){busy=false;draw();}}
}
function closeSession(){
  hideCommand();pairing=false;baseline=null;$('pair-feedback').dataset.error='';
  session++;epoch++;secret='';remote=null;connected=busy=edit=dirty=waiting=false;lastRev=-1;
  clearTimeout(timer);$('key').value='';populate(defaults);resetHistory();window.hermes.clear();dashboard();
  $('notice').hidden=false;text('notice','Abre Configuración para iniciar sesión.');
  text('settings-result','Sesión cerrada. Cerrar sesión no detiene el control automático.');
}
$('connect').onsubmit=e=>{
  e.preventDefault();
  try{
    const url=new URL($('api-url').value.trim()),pass=$('key').value.trim();
    if(url.origin!==sessionDefault||url.protocol!=='https:'||url.pathname!=='/'||url.username||url.password||url.search||url.hash||pass.length<32)throw Error('Revisa la dirección HTTPS sin ruta y la clave.');
    closeSession();secret=pass;host=url.origin;

    text('settings-result','Verificando enlace…');poll();
  }catch(e){text('settings-result',e.message);}
};
$('logout').onclick=closeSession;
$('refresh-rate').onchange=poll;
$('limits').oninput=()=>{dirty=true;msg('Cambios sin guardar');};
$('reset').onclick=()=>{populate(defaults);dirty=true;msg('Valores iniciales cargados. Pulsa Guardar para aplicarlos.');};
$('limits').onsubmit=e=>{e.preventDefault();if(fresh())send(fresh().mode,'save');};
$('discard').onclick=()=>{edit=false;draw();};
$('apply').onclick=()=>send('web','levels');
$('stop').onclick=()=>send('stop');
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>send(b.dataset.mode);
for(const s of sliders)s.oninput=()=>{edit=true;draw();};
document.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>{
  state.range=b.dataset.range;
  document.querySelectorAll('[data-range]').forEach(t=>t.classList.toggle('selected',t===b));
  resetHistory();updateHistory();
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){dashboard();poll();}});
setInterval(()=>{text('clock',shortStamp(Date.now()));if(!fresh()&&$('actual').textContent!=='Sin enlace')dashboard();},1000);
dashboard();
})();
