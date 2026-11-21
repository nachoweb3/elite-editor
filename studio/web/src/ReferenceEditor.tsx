import {useEffect,useRef,useState} from 'react';
import {normalizeReference,type Guide} from '../../shared/authoring.mjs';
import {CLIP_TRANSITIONS} from '../../shared/transitions.mjs';
import {readReferenceVideo} from './reference-video';
import {clock} from './timeline';
import {saveTextFile} from './save-text-file';

function downloadGuide(guide:Guide) {
  const fence=String.fromCharCode(96).repeat(3);
  const rows=guide.beats.map(beat=>'| '+beat.at.toFixed(2)+' | '+beat.transition+' |');
  const markdown=['# '+guide.name.replace(/[\r\n]+/g,' '),'','Duración: '+guide.duration.toFixed(2)+' s','','| Segundo | Transición |','| ---: | --- |',...rows,'',fence+'json',JSON.stringify(guide,null,2),fence,''].join('\n');
  saveTextFile('guia-de-montaje.md',markdown,'text/markdown;charset=utf-8');
}

export function ReferenceEditor({reference,duration,onChange,onApply}:{
  reference:Guide|null;duration:number;onChange:(value:Guide|null)=>void;onApply:(value:Guide)=>void;
}) {
  const [guide,setGuide]=useState(reference);
  const [progress,setProgress]=useState<number|null>(null);
  const [status,setStatus]=useState('');
  const [beat,setBeat]=useState('');
  const running=useRef<AbortController|null>(null);
  useEffect(()=>()=>running.current?.abort(),[]);
  async function analyze(file:File) {
    const controller=new AbortController();
    running.current=controller;setProgress(0);setStatus('');
    try {
      const next=normalizeReference(await readReferenceVideo(file,controller.signal,setProgress));
      if(controller.signal.aborted)return;
      setGuide(next);
      setStatus(next.beats.length ? 'Revisa los cortes detectados antes de aplicarlos.' : 'Puedes añadir cortes manualmente a esta guía.');
    } catch(e) {if(!controller.signal.aborted)setStatus((e as Error).message);}
    finally {if(running.current===controller){running.current=null;if(!controller.signal.aborted)setProgress(null);}}
  }
  async function importGuide(file:File) {
    try {
      if(file.size>500_000)throw new Error('La guía debe ocupar menos de 500 KB');
      const raw=await file.text();
      const embedded=/```json\s*([\s\S]+?)```/i.exec(raw)?.[1];
      setGuide(normalizeReference(JSON.parse(embedded||raw)));
      setStatus('Guía abierta');
    } catch(e) {setStatus((e as Error).message);}
  }
  function useGuide(action:(value:Guide)=>void,message:string) {
    try {action(normalizeReference(guide));setStatus(message);}catch(e){setStatus((e as Error).message);}
  }
  return <>
    <div className="author-columns">
      <label>Analizar cortes de un vídeo local
        <input type="file" accept="video/*,.mp4,.webm" disabled={progress!==null} onChange={e=>{
          const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void analyze(file);
        }}/>
      </label>
      <label>Importar guía de Elite (Markdown o JSON)
        <input type="file" accept=".json,.md" disabled={progress!==null} onChange={e=>{
          const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importGuide(file);
        }}/>
      </label>
    </div>
    {progress!==null&&<div className="author-actions"><progress aria-label="Analizando vídeo" max={100} value={progress}/><button type="button" onClick={()=>{running.current?.abort();setProgress(null);setStatus('Análisis cancelado');}}>Cancelar</button></div>}
    {guide&&<>
      <label>Nombre de la guía<input maxLength={150} value={guide.name} onChange={e=>setGuide({...guide,name:e.target.value})}/></label>
      <div className="author-list" aria-label="Cortes de referencia">
        {guide.beats.map((item,index)=><div key={index} className="author-times">
          <label>Corte {index+1} (s)<input type="number" min="0" step=".01" value={item.at} onChange={e=>setGuide({...guide,beats:guide.beats.map((entry,i)=>i===index?{...entry,at:Number(e.target.value)}:entry)})}/></label>
          <label>Transición<select value={item.transition} onChange={e=>setGuide({...guide,beats:guide.beats.map((entry,i)=>i===index?{...entry,transition:e.target.value}:entry)})}>
            <option value="none">Corte directo</option>
            {Object.entries(CLIP_TRANSITIONS).map(([key,transition])=><option key={key} value={key}>{transition.label}</option>)}
          </select></label>
        </div>)}
      </div>
      <div className="author-actions">
        <label>Nuevo corte (s, dentro de {clock(guide.duration)})
          <input inputMode="decimal" type="number" min="0" step=".01" value={beat} onChange={e=>setBeat(e.target.value)}/>
        </label>
        <button type="button" disabled={!beat} onClick={()=>useGuide(()=>{
          setGuide(normalizeReference({...guide,beats:[...guide.beats,{at:Number(beat),transition:'none'}].sort((a,b)=>a.at-b.at)}));
          setBeat('');
        },'Corte añadido')}>Añadir corte</button>
        <button type="button" disabled={!guide.beats.length} onClick={()=>setGuide({...guide,beats:guide.beats.slice(0,-1)})}>Quitar último corte</button>
      </div>
      <div className="author-actions">
        <button type="button" onClick={()=>useGuide(onChange,'Guía guardada en el proyecto')}>Guardar guía</button>
        <button type="button" onClick={()=>useGuide(downloadGuide,'Guía descargada')}>Descargar guía</button>
        <button type="button" disabled={!duration||!guide.beats.length||progress!==null} onClick={()=>useGuide(onApply,'Patrón de cortes aplicado al montaje')}>Aplicar ritmo al montaje</button>
      </div>
      <p>Los tiempos se ajustan a la duración del montaje. Se conserva todo el metraje.</p>
    </>}
    {status&&<p role="status">{status}</p>}
  </>;
}
