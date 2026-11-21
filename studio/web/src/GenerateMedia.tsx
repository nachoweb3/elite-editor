import {useEffect,useState} from 'react';
import {DialogHeader,Modal} from './Modal';
import './generate-media.css';

type Kind='image'|'video';
type Job={id:string;model:string;kind:Kind;prompt:string;status:string;progress?:number;error?:string;createdAt:string;provider?:string;fileName?:string};
type Model={id:string;name:string;kind:Kind;capabilities:{ratios:string[];defaultRatio:string}};
type LocalModel={id:string;name:string;kind:Kind;ratios:string[];installed:boolean};
type Local={engine:{installed:boolean};models:LocalModel[];jobs:Job[];busy:boolean};
type Settings={configured:boolean;models:Model[]};
type Api=<T>(route:string,data?:unknown)=>Promise<T>;
const LABELS:Record<string,string>={pending:'Pendiente',submitting:'Enviando',running:'Generando',completed:'Disponible',succeeded:'Disponible',done:'Disponible',failed:'Falló',cancelled:'Cancelada',cancelling:'Cancelando',unknown:'Revisar proveedor'};

function ready(job:Job) {return ['done','completed','succeeded'].includes(job.status);}
function mediaUrl(job:Job) {return '/api/generative/'+(job.provider==='local'?'local/':'')+'file?id='+encodeURIComponent(job.id);}

async function downloadResult(job:Job) {
  const response=await fetch(mediaUrl(job));
  if(!response.ok||!response.body)throw Error('No se pudo recuperar el recurso generado');
  const maxBytes=128*1024*1024;
  const reader=response.body.getReader(),chunks:Uint8Array<ArrayBuffer>[]=[];
  let received=0;
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      received+=value.byteLength;
      if(received>maxBytes)throw Error('El recurso supera el límite de importación de 128 MB');
      chunks.push(new Uint8Array(value));
    }
  } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
  const blob=new Blob(chunks);
  const signature=new Uint8Array(await blob.slice(0,16).arrayBuffer());
  const ascii=(from:number,to:number)=>String.fromCharCode(...signature.slice(from,to));
  const ext=job.kind==='video'
    ? ascii(4,8)==='ftyp'?'mp4':signature[0]===0x1a&&signature[1]===0x45?'webm':''
    : signature[0]===0x89&&ascii(1,4)==='PNG'?'png':signature[0]===0xff&&signature[1]===0xd8?'jpg':ascii(8,12)==='WEBP'?'webp':'';
  if(!ext)throw Error('El proveedor devolvió un formato que Studio no puede importar');
  return new File([blob],'IA - '+job.prompt.trim().slice(0,65).replace(/[^\p{L}\p{N} -]/gu,' ').trim()+'.'+ext);
}

export function GenerateMedia({api,token,owner,initialRatio,onClose,onSaved,onOpenGallery}:{api:Api;token:string;owner:boolean;initialRatio:string;onClose:()=>void;onSaved:()=>Promise<void>;onOpenGallery:()=>void}) {
  const [provider,setProvider]=useState<'local'|'cloud'>('local');
  const [kind,setKind]=useState<Kind>('image');
  const [modelId,setModelId]=useState(''),[ratio,setRatio]=useState(initialRatio),[prompt,setPrompt]=useState(''),[key,setKey]=useState('');
  const [local,setLocal]=useState<Local|null>(null),[cloud,setCloud]=useState<Settings|null>(null),[jobs,setJobs]=useState<Job[]>([]);
  const [selected,setSelected]=useState<Job|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
  async function refresh(){
    const results=await Promise.allSettled([api<Local>('/generative/local/status'),api<Settings>('/generative/settings'),api<Job[]>('/generative/jobs')]);
    const [localResult,settingsResult,jobsResult]=results;
    if(localResult.status==='fulfilled')setLocal(localResult.value);
    if(settingsResult.status==='fulfilled')setCloud(settingsResult.value);
    if(jobsResult.status==='fulfilled')setJobs(jobsResult.value);
    if(results.every(result=>result.status==='rejected'))throw Error('No se pudo conectar con los motores de generación');
  }
  useEffect(()=>{void refresh().catch(e=>setError(e.message));},[api]);
  const localActive=local?.busy;
  useEffect(()=>{
    if(!localActive)return;
    const timer=setInterval(()=>void api<Local>('/generative/local/status').then(setLocal).catch(()=>{}),2500);
    return()=>clearInterval(timer);
  },[api,localActive]);
  const models=(provider==='local'?(local?.models||[]).filter(item=>item.installed&&local?.engine.installed).map(item=>({...item,ratios:item.ratios})):(cloud?.models||[]).map(item=>({...item,ratios:item.capabilities.ratios}))).filter(item=>item.kind===kind);
  const model=models.find(item=>item.id===modelId)||models[0];
  const activeRatio=model?.ratios.includes(ratio)?ratio:model?.ratios[0];
  const available=(provider==='local'?!!local&&!local.busy:cloud?.configured) && !!model && !!activeRatio;
  const history=[...(local?.jobs||[]).map(job=>({...job,provider:'local'})),...jobs].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const current=history.find(job=>job.id===selected?.id) || selected;
  async function perform(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');setStatus('');try{await fn();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  async function generate(){
    if(!model||!activeRatio)return;
    const job=provider==='local'?await api<Job>('/generative/local/generate',{modelId:model.id,prompt,ratio:activeRatio}):await api<Job>('/generative/jobs',{model:model.id,prompt,ratio:activeRatio});
    setSelected(provider==='local'?{...job,provider:'local'}:job);
    await refresh();
  }
  async function adopt(job:Job) {
    const file=await downloadResult(job);
    const query=new URLSearchParams({name:file.name,kind:job.kind==='image'?'broll':'video',license:'Generación IA'});
    const response=await fetch('/api/upload?'+query,{method:'POST',headers:{'X-Studio-Token':token},body:file});
    if(!response.ok)throw Error((await response.json()).error||'No se pudo guardar en la galería');
    setStatus('Guardado en la galería multimedia');
    await onSaved();
  }
  return <Modal titleId="generate-media-title" wide busy={busy} onClose={onClose}>
    <section className="generate-media">
      <DialogHeader titleId="generate-media-title" kicker="MULTIMEDIA" title="Crear con IA" onClose={onClose}/>
      <div className="generate-layout">
        <form onSubmit={event=>{event.preventDefault();void perform(generate);}}>
          <fieldset disabled={busy}>
            <div className="generate-selects">
              <label>Motor<select value={provider} onChange={e=>setProvider(e.target.value as 'local'|'cloud')}><option value="local">En este equipo</option><option value="cloud">MuAPI</option></select></label>
              <label>Recurso<select value={kind} onChange={e=>setKind(e.target.value as Kind)}><option value="image">Imagen</option><option value="video">Vídeo</option></select></label>
            </div>
            <label>Modelo<select value={model?.id||''} onChange={e=>setModelId(e.target.value)} disabled={!models.length}>
              {!models.length&&<option value="">Sin modelos disponibles</option>}
              {models.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
            <label>Formato<select value={activeRatio||''} onChange={e=>setRatio(e.target.value)} disabled={!model}>
              {model?.ratios.map(value=><option key={value}>{value}</option>)}
            </select></label>
            <label>Descripción<textarea rows={5} maxLength={provider==='local'?1200:3000} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Describe el plano, el estilo y lo que debe aparecer"/></label>
            <button type="submit" className="nle-primary" disabled={!available||prompt.trim().length<2}>Generar {kind==='image'?'imagen':'vídeo'}</button>
            {provider==='local'&&local&&!models.length&&<p>Este equipo necesita el motor y un modelo local instalado para generar {kind==='image'?'imágenes':'vídeos'}.</p>}
            {provider==='cloud'&&cloud?.configured&&<p>MuAPI procesa esta descripción y puede consumir créditos de tu cuenta.</p>}
          </fieldset>
        </form>
        <div className="generate-results">
          <div className="generate-actions"><h3>Generaciones</h3><button type="button" disabled={busy} onClick={()=>void perform(refresh)}>Actualizar</button></div>
          {current&&<article className="generate-preview">
            <p>{LABELS[current.status]||current.status}{current.status==='running'&&current.progress!==undefined?' · '+Math.round(current.progress*100)+'%':''}</p>
            {current.error&&<p role="alert">{current.error}</p>}
            {ready(current)&&(current.kind==='image'?<img src={mediaUrl(current)} alt={current.prompt}/>:<video src={mediaUrl(current)} controls playsInline preload="metadata"/>)}
            <p>{current.prompt}</p>
            <div className="generate-actions">
              {ready(current)&&<button type="button" disabled={busy} onClick={()=>void perform(()=>adopt(current))}>Guardar en galería</button>}
              {current.status==='pending'&&current.provider!=='local'&&<button type="button" disabled={busy} onClick={()=>void perform(async()=>{setSelected(await api<Job>('/generative/refresh',{id:current.id}));await refresh();})}>Consultar resultado</button>}
            </div>
          </article>}
          <div className="generate-history" aria-label="Historial de generación">{history.slice(0,30).map(job=><button type="button" key={job.id} aria-pressed={current?.id===job.id} onClick={()=>setSelected(job)}><span>{job.prompt}</span><small>{LABELS[job.status]||job.status}</small></button>)}</div>
        </div>
      </div>
      {provider==='cloud'&&owner&&<details>
        <summary>Configurar proveedor MuAPI</summary>
        <div className="generate-actions"><label>Clave MuAPI<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)}/></label><button type="button" disabled={busy||!key.trim()} onClick={()=>void perform(async()=>{setCloud(await api<Settings>('/generative/settings',{key:key.trim()}));setKey('');setStatus('Proveedor configurado');})}>Guardar clave</button></div>
      </details>}
      {error&&<p role="alert">{error}</p>}
      {status&&<p role="status">{status}</p>}
      {status==='Guardado en la galería multimedia'&&<button type="button" onClick={onOpenGallery}>Abrir galería</button>}
    </section>
  </Modal>;
}
