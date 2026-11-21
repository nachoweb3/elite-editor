import {useState} from 'react';
import {CAPTION_FONTS} from '../../shared/captions.mjs';
import {DEFAULT_BRAND,GRAPHIC_MOTIONS,GRAPHIC_TYPES,normalizeBrand,type Brand,type Graphic,type GraphicKind,type GraphicMotion} from '../../shared/authoring.mjs';
import {clock} from './timeline';

const GRAPHIC_TEXT:Record<GraphicKind,string>={lower:'Nombre y cargo',title:'Siguiente capítulo',badge:'Dato destacado',callout:'La idea clave'};

export function GraphicEditor({brand,items,selected,time,duration,onChange,onSeek}:{
  brand:Brand|null;items:Graphic[];selected?:string;time:number;duration:number;onChange:(value:Graphic[])=>void;onSeek:(time:number)=>void;
}) {
  const [draft,setDraft]=useState<Graphic|null>(()=>items.find(item=>item.id===selected)??null);
  const [error,setError]=useState('');
  function create(kind:GraphicKind) {
    const start=Math.min(time,Math.max(0,duration-.15));
    setDraft({id:crypto.randomUUID(),start,end:Math.min(duration,start+3),kind,motion:'rise',title:GRAPHIC_TEXT[kind],detail:''});
    setError('');
  }
  function save() {
    if(!draft||!draft.title.trim()||draft.start<0||draft.end-draft.start<.01||draft.end>duration+.001){setError('Revisa el título y los tiempos del gráfico');return;}
    try {
      onChange(items.some(item=>item.id===draft.id)?items.map(item=>item.id===draft.id?draft:item):[...items,draft]);
      onSeek(draft.start);
      setError('');
    } catch(e) {setError((e as Error).message);}
  }
  const palette=brand??DEFAULT_BRAND;
  return <>
    <div className="author-template-grid">{Object.entries(GRAPHIC_TYPES).map(([kind,label])=>
      <button key={kind} type="button" disabled={duration<.1} onClick={()=>create(kind as GraphicKind)} className="author-template"><span aria-hidden="true" data-kind={kind} style={{background:palette.background,color:palette.text,borderColor:palette.accent,fontFamily:'caption-'+palette.font}}>Aa</span><span>＋ {label}</span></button>)}</div>
    <div className="author-columns">
      <div className="author-list" aria-label="Gráficos del montaje">
        {items.map(item=><button key={item.id} aria-pressed={draft?.id===item.id} type="button" onClick={()=>{setDraft(item);onSeek(item.start);}}>
          {clock(item.start)} · {item.title}
        </button>)}
      </div>
      {draft&&<div>
        <label>Título<input value={draft.title} maxLength={80} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
        <label>Segunda línea<input value={draft.detail} maxLength={140} onChange={e=>setDraft({...draft,detail:e.target.value})}/></label>
        <label>Animación<select value={draft.motion} onChange={e=>setDraft({...draft,motion:e.target.value as GraphicMotion})}>
          {Object.entries(GRAPHIC_MOTIONS).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
        <div className="author-times">
          <label>Inicio (s)<input type="number" min="0" step=".01" value={Number(draft.start.toFixed(3))} onChange={e=>setDraft({...draft,start:Number(e.target.value)})}/></label>
          <label>Fin (s)<input type="number" min="0" step=".01" value={Number(draft.end.toFixed(3))} onChange={e=>setDraft({...draft,end:Number(e.target.value)})}/></label>
        </div>
        <div className="author-actions">
          <button type="button" onClick={save}>Guardar gráfico</button>
          {items.some(item=>item.id===draft.id)&&<button type="button" onClick={()=>{onChange(items.filter(item=>item.id!==draft.id));setDraft(null);}}>Eliminar gráfico</button>}
        </div>
      </div>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </>;
}

function readKits(storageKey:string):Brand[] {
  try {return (JSON.parse(localStorage.getItem(storageKey)||'[]') as unknown[]).map(normalizeBrand);} catch{return [];}
}

export function BrandEditor({accountId,brand,onChange}:{accountId:string;brand:Brand|null;onChange:(value:Brand|null)=>void}) {
  const [value,setValue]=useState(brand??DEFAULT_BRAND);
  const storageKey='elite:brand-kits:'+accountId;
  const [kits,setKits]=useState(()=>readKits(storageKey));
  const [status,setStatus]=useState('');
  function store() {
    if(!value.name.trim()){setStatus('Escribe un nombre para el kit');return;}
    try {
      const kit=normalizeBrand(value);
      const next=[kit,...kits.filter(item=>item.name!==kit.name)].slice(0,30);
      localStorage.setItem(storageKey,JSON.stringify(next));
      setKits(next);setStatus('Kit guardado para otros proyectos de este navegador');
    } catch(e) {setStatus((e as Error).message);}
  }
  function apply(value:Brand) {
    onChange(normalizeBrand(value));setStatus('Kit aplicado al proyecto');
  }
  return <div className="author-columns">
    <div>
      <label>Nombre de la marca<input value={value.name} maxLength={60} onChange={e=>setValue({...value,name:e.target.value})}/></label>
      <label>Fuente<select value={value.font} onChange={e=>setValue({...value,font:e.target.value})}>
        {CAPTION_FONTS.map(font=><option value={font.id} key={font.id}>{font.family}</option>)}
      </select></label>
      {(['accent','text','background'] as const).map((key,i)=><label key={key}>{['Acento','Texto','Fondo'][i]}
        <input type="color" value={value[key]} onChange={e=>setValue({...value,[key]:e.target.value})}/>
      </label>)}
      <label><input type="checkbox" checked={value.applyCaptions} onChange={e=>setValue({...value,applyCaptions:e.target.checked})}/> Usar fuente y acento también en subtítulos</label>
      <div className="author-actions">
        <button type="button" onClick={()=>apply(value)}>Aplicar al proyecto</button>
        <button type="button" onClick={store}>Guardar como kit reutilizable</button>
        {brand&&<button type="button" onClick={()=>{onChange(null);setStatus('Kit retirado del proyecto');}}>Quitar kit</button>}
      </div>
      {status&&<p role="status">{status}</p>}
    </div>
    <div>
      <div className="author-swatch" style={{color:value.text,background:value.background,borderColor:value.accent,fontFamily:'caption-'+value.font}}>
        {value.name||'Nombre de la marca'}<br/><small style={{color:value.accent}}>Tipografía, color y acento</small>
      </div>
      {kits.length>0&&<div className="author-list" aria-label="Kits de marca guardados">
        {kits.map(kit=><button key={kit.name} type="button" onClick={()=>{setValue(kit);apply(kit);}}>{kit.name}</button>)}
      </div>}
    </div>
  </div>;
}
