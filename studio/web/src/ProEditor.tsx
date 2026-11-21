import {useState} from 'react';
import {BASE_MIX,normalizeLayer,normalizeMix,type Layer,type Mix,type Speed,type Transform} from '../../shared/advanced-edit.mjs';
import type {AudioTrack,Clip,Project} from './types';
import {DialogHeader,Modal} from './Modal';
import './pro-editor.css';

type Api=<T>(route:string,data?:unknown)=>Promise<T>;
export type ProSection='layers'|'speed'|'audio'|'cameras';
const sections={layers:'Capas y máscaras',speed:'Velocidad',audio:'Mezclador',cameras:'Multicámara'};
type Props={initial:ProSection;layers:Layer[];layerId?:string;time:number;duration:number;clip?:Clip&{sourceId:string};sources:Project[];
 tracks:AudioTrack[];voiceMix?:Mix;api:Api;projectId:string;
 onClose:()=>void;onLayers:(layers:Layer[])=>void;onSeek:(time:number)=>void;onAddLayer:()=>void;onPosition:(id:string)=>void;onDrawMask:(id:string)=>void;
 onSpeed:(value:Speed)=>void;onMix:(id:string,value:Mix)=>void;onCamera:(source:Project,offset:number)=>void};

function NumberControl({label,value,min,max,step=.01,onChange}:{label:string;value:number;min:number;max:number;step?:number;onChange:(v:number)=>void}){
 return <label>{label}<input type="number" value={Number(value.toFixed(3))} min={min} max={max} step={step} onChange={e=>{
  if(e.target.value&&Number.isFinite(e.target.valueAsNumber))onChange(Math.max(min,Math.min(max,e.target.valueAsNumber)));
 }}/></label>;
}

export function ProEditor(props:Props){
 const [section,setSection]=useState(props.initial);
 return <Modal titleId="advanced-title" onClose={props.onClose} wide>
  <section className="pro-editor">
   <DialogHeader titleId="advanced-title" title={sections[section]} kicker="LÍNEA DE TIEMPO" onClose={props.onClose}/>
   <nav aria-label="Edición avanzada">{Object.entries(sections).map(([key,label])=>
    <button key={key} type="button" aria-pressed={key===section} onClick={()=>setSection(key as ProSection)}>{label}</button>)}</nav>
   {section==='layers'&&<LayerControls {...props}/>}
   {section==='speed'&&<SpeedControls key={props.clip?.id} {...props}/>}
   {section==='audio'&&<Mixer {...props}/>}
   {section==='cameras'&&<CameraControls key={props.clip?.id} {...props}/>}
  </section>
 </Modal>;
}
const getKeyTime=(time:number)=>Math.round(time*1000)/1000;

function LayerControls({layers,time,duration,layerId,onLayers,onAddLayer,onPosition,onDrawMask,onSeek,api}:Props){
 const [selected,setSelected]=useState(layerId||layers.at(-1)?.id);
 const [point,setPoint]=useState<number|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const layer=layers.find(item=>item.id===selected);
 function update(layer:Layer){try{onLayers(layers.map(item=>item.id===layer.id?normalizeLayer(layer):item));setError('');}catch(e){setError((e as Error).message);}}
 function reorder(id:string,to:number){const next=layers.slice(),from=next.findIndex(item=>item.id===id);const [item]=next.splice(from,1);next.splice(to,0,item);onLayers(next);}
 async function detect(action:'track'|'background'|'foreground'){
  if(!layer)return;
  setBusy(true);setError('');
  try {
   if(action==='track'&&layer.mask){
    const {track}=await api<{track:{at:number;x:number;y:number}[]}>('/editing/track',layer);
    update({...layer,mask:{...layer.mask,track}});
   }else if(action==='foreground'){
    const result=await api<{id:string;image:boolean;duration:number;name:string}>('/editing/foreground',layer);
    update({...layer,sourceId:result.id,input:'asset',image:result.image,duration:result.duration,offset:0,mask:null,chroma:false,alpha:!result.image});
   }else{
    const {color}=await api<{color:string}>('/editing/background',layer);
    update({...layer,chroma:true,keyColor:color});
   }
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <>
  <button type="button" onClick={onAddLayer}>Añadir capa desde la galería</button>
  <div className="pro-columns">
   <div className="pro-list">{[...layers].reverse().map(item=><button type="button" key={item.id} aria-pressed={selected===item.id} onClick={()=>{setSelected(item.id);setPoint(null);onSeek(item.at);}}>{item.name}</button>)}</div>
   {layer&&<fieldset disabled={busy}>
    <div className="pro-actions">
     <button type="button" disabled={layer.id===layers.at(-1)?.id} onClick={()=>reorder(layer.id,layers.findIndex(item=>item.id===layer.id)+1)}>Subir capa</button>
     <button type="button" disabled={layer.id===layers[0]?.id} onClick={()=>reorder(layer.id,layers.findIndex(item=>item.id===layer.id)-1)}>Bajar capa</button>
     <button type="button" onClick={()=>onPosition(layer.id)}>Colocar en el monitor</button>
     <button type="button" onClick={()=>{onLayers(layers.filter(item=>item.id!==layer.id));setSelected(undefined);}}>Quitar capa</button>
    </div>
    <div className="pro-grid">
     <NumberControl label="Entrada (s)" value={layer.at} min={0} max={Math.max(0,duration-.04)} onChange={at=>update({...layer,at})}/>
     <NumberControl label="Duración (s)" value={layer.duration} min={.04} max={Math.max(.04,duration-layer.at)} onChange={duration=>update({...layer,duration})}/>
     {!layer.image&&<NumberControl label="Entrada del vídeo (s)" value={layer.offset} min={0} max={86400} onChange={offset=>update({...layer,offset})}/>}
    </div>
    <div className="pro-actions">
     <button type="button" onClick={()=>{const at=getKeyTime(Math.max(0,Math.min(layer.duration,time-layer.at)));const pose=layer.keys.find(key=>key.at===at);if(!pose)update({...layer,keys:[...layer.keys,{...layer.transform,at,ease:'smooth'}]});setPoint(at);}}>◆ Añadir fotograma clave</button>
     <button type="button" aria-pressed={point===null} onClick={()=>setPoint(null)}>Transformación base</button>
     {point!==null&&<button type="button" onClick={()=>{update({...layer,keys:layer.keys.filter(item=>item.at!==point)});setPoint(null);}}>Quitar ◆</button>}
    </div>
    <div className="pro-actions">{layer.keys.map(k=><button type="button" key={k.at} aria-pressed={point===k.at} onClick={()=>{setPoint(k.at);onSeek(layer.at+k.at);}}>◆ {k.at.toFixed(2)} s</button>)}</div>
    <div className="pro-grid">{([['x','X',0,1],['y','Y',0,1],['scale','Escala',.05,2],['opacity','Opacidad',0,1]] as const).map(([key,label,min,max])=>
     <NumberControl key={key} label={label} value={(layer.keys.find(item=>item.at===point)??layer.transform)[key]} min={min} max={max} onChange={value=>update(point===null?{...layer,transform:{...layer.transform,[key]:value}}:{...layer,keys:layer.keys.map(item=>item.at===point?{...item,[key]:value}:item)})}/>)}</div>
    {point!==null&&<label>Interpolación<select value={layer.keys.find(item=>item.at===point)?.ease||'smooth'} onChange={e=>update({...layer,keys:layer.keys.map(item=>item.at===point?{...item,ease:e.target.value==='smooth'?'smooth':'linear'}:item)})}><option value="smooth">Suave</option><option value="linear">Lineal</option></select></label>}
    <details><summary>Máscara y fondo</summary>
     <button type="button" onClick={()=>onDrawMask(layer.id)}>Dibujar máscara en el monitor</button>
     <label>Forma de máscara<select value={layer.mask?.shape||''} onChange={e=>update({...layer,mask:e.target.value?{x:.2,y:.2,w:.6,h:.6,shape:e.target.value==='ellipse'?'ellipse':'rectangle'}:null})}><option value="">Sin máscara</option><option value="rectangle">Rectángulo</option><option value="ellipse">Elipse</option></select></label>
     {layer.mask&&<div className="pro-grid">{(['x','y','w','h'] as const).map((key,i)=>{
      const mask=layer.mask!;
      const max=key==='x'?1-mask.w:key==='y'?1-mask.h:key==='w'?1-mask.x:1-mask.y;
      return <NumberControl key={key} label={['Máscara X','Máscara Y','Ancho','Alto'][i]} value={mask[key]} min={i<2?0:.02} max={max}
       onChange={value=>update({...layer,mask:{...mask,[key]:value,track:[]}})}/>;
     })}</div>}
     {!layer.image&&layer.mask&&<button type="button" onClick={()=>void detect('track')}>Seguir máscara en el vídeo</button>}
     {!!layer.mask?.track?.length&&<p>{layer.mask.track.length} posiciones calculadas</p>}
     <label><input type="checkbox" checked={layer.chroma} onChange={e=>update({...layer,chroma:e.target.checked})}/> Quitar fondo por color</label>
     {layer.chroma&&<label>Color de fondo<input type="color" value={layer.keyColor||'#00ff00'} onChange={e=>update({...layer,keyColor:e.target.value})}/></label>}
     <button type="button" onClick={()=>void detect('background')}>Detectar y quitar fondo uniforme</button>
     <button type="button" onClick={()=>void detect('foreground')}>Separar sujeto{layer.image?'':' · hasta 8 s'}</button>
    </details>
   </fieldset>}
  </div>
  {busy&&<p role="status">Analizando el recurso…</p>}
  {error&&<p role="alert">{error}</p>}
 </>;
}

function SpeedControls({clip,onSpeed}:Props){
 const [value,setValue]=useState(clip?.speed??{first:1,last:1});
 return clip?<><div className="pro-grid">
   <NumberControl label="Velocidad inicial ×" value={value.first} min={.25} max={4} onChange={first=>setValue({...value,first})}/>
   <NumberControl label="Velocidad final ×" value={value.last} min={.25} max={4} onChange={last=>setValue({...value,last})}/>
  </div><button type="button" onClick={()=>onSpeed(value)}>Aplicar velocidad</button>
  <p>Usa el mismo valor en ambos extremos para velocidad fija.</p></>:<p>Selecciona un clip principal.</p>;
}

function Mixer({tracks,voiceMix,time,onMix,projectId,api}:Props){
 const [id,setId]=useState('voice');
 const [error,setError]=useState(''),[meter,setMeter]=useState<{mean:number;peak:number}|null>(null),[busy,setBusy]=useState(false);
 const track=tracks.find(track=>track.id===id);
 const mix=(id==='voice'?voiceMix:track?.mix)??BASE_MIX;
 const pos=getKeyTime(Math.max(0,time-(track?.at??0)));
 function change(value:Mix){onMix(id,normalizeMix(value));}
 async function measure(){
  setBusy(true);setError('');setMeter(null);
  try{setMeter(await api<{mean:number;peak:number}>('/editing/levels',{projectId,trackId:id}));}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <>
   <label>Pista<select value={id} onChange={e=>{setId(e.target.value);setMeter(null);}}><option value="voice">Voz de los clips</option>{tracks.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
   <div className="pro-grid">{([['low','Graves (dB)',-18,18],['mid','Medios (dB)',-18,18],['high','Agudos (dB)',-18,18],['threshold','Umbral (dB)',-40,0],['ratio','Compresión',1,12]] as const).map(([key,label,min,max])=>
    <NumberControl key={key} label={label} value={mix[key]} min={min} max={max} step={1} onChange={value=>change({...mix,[key]:value})}/>)}</div>
   <div className="pro-actions"><button type="button" onClick={()=>change({...mix,automation:[...mix.automation.filter(item=>item.at!==pos),{at:pos,gain:1}]})}>◆ Añadir punto de volumen</button>
   <button type="button" onClick={()=>void measure()} disabled={busy}>Medir nivel de la fuente</button></div>
   <div className="pro-list">{mix.automation.map(point=><div className="pro-actions" key={point.at}>
    <NumberControl label={point.at.toFixed(2)+' s · ganancia'} value={point.gain} min={0} max={2} onChange={gain=>change({...mix,automation:mix.automation.map(item=>item.at===point.at?{...item,gain}:item)})}/>
    <button type="button" onClick={()=>change({...mix,automation:mix.automation.filter(item=>item.at!==point.at)})}>Quitar ◆</button>
   </div>)}</div>
   {meter&&<p role="status">Nivel de la fuente · medio {meter.mean} dBFS · pico {meter.peak} dBFS</p>}
   {error&&<p role="alert">{error}</p>}
   <p>Escucha la ecualización y la compresión en la vista en calidad final.</p>
 </>;
}

function CameraControls({clip,sources,onCamera,api}:Props){
 const [id,setId]=useState(''),[offset,setOffset]=useState(0),[error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const source=sources.find(item=>item.id===id);
 const primary=clip?.audio?.sourceId||clip?.sourceId;
 async function detect(){
  if(!source||!primary)return;
  setError('');setStatus('');setBusy(true);
  try{const result=await api<{offset:number;confidence:number}>('/editing/align',{first:primary,second:source.id});setOffset(result.offset);setStatus('Audio sincronizado · coincidencia '+Math.round(result.confidence*100)+' %');}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return clip?<><label>Cámara alternativa<select value={id} onChange={e=>{setId(e.target.value);setStatus('');setOffset(0);}}><option value="">Elige una grabación de la galería</option>{sources.filter(item=>!item.blank&&item.id!==clip.sourceId).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
  <NumberControl label="Desfase de la cámara (s)" value={offset} min={-86400} max={86400} onChange={setOffset}/>
  <div className="pro-actions"><button type="button" disabled={!source||busy||!(source.media.audio&&sources.find(item=>item.id===primary)?.media.audio)} onClick={()=>void detect()}>Sincronizar por audio</button>
   <button type="button" disabled={!source||busy} onClick={()=>{try{onCamera(source!,offset);}catch(e){setError((e as Error).message);}}}>Cambiar de cámara en el cabezal</button></div>
  {status&&<p role="status">{status}</p>}{error&&<p role="alert">{error}</p>}
 </>:<p>Selecciona el clip cuya pista de audio se conservará.</p>;
}
