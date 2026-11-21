import {useState} from 'react';
import {formatCaptionFile,normalizeAuthoring,parseCaptionFile,type Cue} from '../../shared/authoring.mjs';
import {clock} from './timeline';
import {saveTextFile} from './save-text-file';

const newId=()=>crypto.randomUUID();

function editableCue(cue:Cue) {
  return {...cue,words:cue.words.filter(word=>!word.estimated)};
}

export function CueEditor({cues,selected,duration,time,custom,onChange,onSeek,onReset}:{
  cues:Cue[];selected?:string;duration:number;time:number;custom:boolean;
  onChange:(cues:Cue[])=>void;onSeek:(time:number)=>void;onReset:()=>void;
}) {
  const [edit,setEdit]=useState<Cue|null>(()=>cues.find(cue=>cue.id===selected) ?? null);
  const [error,setError]=useState('');
  const [isNew,setIsNew]=useState(false);
  function commit(next:Cue[]) {
    try {
      const normalized=normalizeAuthoring({captions:next.map(editableCue)}).captions!;
      onChange(normalized);setError('');return true;
    } catch(e) {setError((e as Error).message);return false;}
  }
  function select(cue:Cue) {setEdit(cue);setIsNew(false);setError('');onSeek(cue.start);}
  function add() {
    let start=Math.max(0,time);
    for(const cue of cues) if(cue.start<=start+.04&&cue.end>start)start=cue.end;
    const end=Math.min(duration,start+2,cues.find(cue=>cue.start>start)?.start??duration);
    if(end-start<.06){setError('Mueve el cabezal a un hueco en la pista');return;}
    setEdit({id:newId(),start,end,text:'',words:[]});setIsNew(true);setError('');
  }
  function save() {
    if(!edit)return;
    const original=cues.find(cue=>cue.id===edit.id);
    const text=edit.text.trim();
    const tokens=text.split(/\s+/);
    const keepTiming=original && (original.text===text || (!text.includes('\n')&&tokens.length===edit.words.length));
    const scale=original ? (edit.end-edit.start)/(original.end-original.start) : 1;
    const words=keepTiming?edit.words.map((word,index)=>({
      ...word,word:original.text===text?word.word:tokens[index],
      start:edit.start+(word.start-original.start)*scale,
      end:edit.start+(word.end-original.start)*scale,
    })):[];
    const changed={...edit,text,words:words.every(word=>word.end-word.start>=.01)?words:[]};
    if(edit.end>duration+.001){setError('El bloque debe terminar dentro del montaje');return;}
    const next=isNew?[...cues,changed]:cues.map(cue=>cue.id===edit.id?changed:cue);
    if(commit(next)){setEdit(changed);setIsNew(false);}
  }
  function split() {
    const cue=cues.find(cue=>cue.id===edit?.id);
    if(!cue)return;
    const cursor=Math.round(time*1000)/1000;
    if(cursor-cue.start<.08||cue.end-cursor<.08){setError('Sitúa el cabezal dentro del bloque antes de abrirlo');return;}
    const words=cue.words.filter(word=>!word.estimated);
    const splitAt=words.findIndex(word=>word.start>=cursor);
    const tokens=cue.text.split(/\s+/);
    const midpoint=Math.max(1,Math.min(tokens.length-1,Math.round(tokens.length*(cursor-cue.start)/(cue.end-cue.start))));
    if(tokens.length<2){setError('El bloque necesita al menos dos palabras');return;}
    const left=splitAt>0?words.slice(0,splitAt).map(word=>({...word,end:Math.min(word.end,cursor)})).filter(word=>word.end-word.start>=.01):[];
    const right=splitAt>0?words.slice(splitAt):[];
    const a={...cue,end:cursor,text:left.length?left.map(word=>word.word).join(' '):tokens.slice(0,midpoint).join(' '),words:left};
    const b={...cue,id:newId(),start:cursor,text:right.length?right.map(word=>word.word).join(' '):tokens.slice(midpoint).join(' '),words:right};
    if(commit(cues.flatMap(item=>item.id===cue.id?[a,b]:[item])))setEdit(b);
  }
  return <>
    <div className="author-actions">
      <button type="button" onClick={add} disabled={!duration}>Añadir bloque</button>
      <label>Importar y reemplazar pista (SRT/VTT)
        <input type="file" accept=".srt,.vtt" onChange={async event=>{
          const file=event.currentTarget.files?.[0];event.currentTarget.value='';
          if(!file)return;
          try {
            if(file.size>2_000_000)throw new Error('El archivo debe ocupar menos de 2 MB');
            const imported=parseCaptionFile(await file.text());
            if(commit(imported)){setEdit(null);setIsNew(false);}
          } catch(e) {setError((e as Error).message);}
        }}/>
      </label>
      {(['srt','vtt'] as const).map(format=><button key={format} type="button" disabled={!cues.length} onClick={()=>saveTextFile('subtitulos.'+format,formatCaptionFile(cues.filter(cue=>cue.start<duration).map(cue=>({...cue,end:Math.min(duration,cue.end)})),format),format==='vtt'?'text/vtt':'text/plain;charset=utf-8')}>Descargar {format.toUpperCase()}</button>)}
      {custom&&<button type="button" onClick={()=>{onReset();setEdit(null);setError('');}}>Usar transcripción automática</button>}
    </div>
    <div className="author-columns">
      <div className="author-list" aria-label="Bloques de subtítulos">
        {cues.map(cue=><button key={cue.id} type="button" aria-pressed={cue.id===edit?.id} onClick={()=>select(cue)}>
          {clock(cue.start)} · {cue.text}
        </button>)}
        {!cues.length&&<p>Genera subtítulos desde la voz, importa un archivo o añade un bloque.</p>}
      </div>
      {edit&&<div>
        <label>Texto del bloque<textarea maxLength={5000} value={edit.text} onChange={e=>setEdit({...edit,text:e.target.value})}/></label>
        <div className="author-times">
          <label>Inicio (s)<input type="number" step=".01" min="0" value={Number(edit.start.toFixed(3))} onChange={e=>setEdit({...edit,start:Number(e.target.value)})}/></label>
          <label>Fin (s)<input type="number" step=".01" min="0" value={Number(edit.end.toFixed(3))} onChange={e=>setEdit({...edit,end:Number(e.target.value)})}/></label>
        </div>
        <div className="author-actions">
          <button type="button" onClick={save}>Guardar bloque</button>
          {!isNew&&<><button type="button" onClick={split}>Dividir en el cabezal</button>
            <button type="button" onClick={()=>{if(commit(cues.filter(cue=>cue.id!==edit.id)))setEdit(null);}}>Eliminar bloque</button></>}
        </div>
      </div>}
    </div>
    {error&&<p role="alert">{error}</p>}
  </>;
}
