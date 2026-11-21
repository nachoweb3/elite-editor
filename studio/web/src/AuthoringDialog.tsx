import {useState} from 'react';
import {type Authoring,type Cue,type Guide,type ReviewNote} from '../../shared/authoring.mjs';
import {DialogHeader,Modal} from './Modal';
import {CueEditor} from './CueEditor';
import {GraphicEditor,BrandEditor} from './GraphicBrandEditor';
import {ReferenceEditor} from './ReferenceEditor';
import {clock} from './timeline';
import {saveTextFile} from './save-text-file';
import './authoring.css';

const SECTIONS={captions:'Pista de subtítulos',graphics:'Gráficos',brand:'Kit de marca',reference:'Vídeo de referencia',notes:'Notas de revisión'};
export type AuthoringSection=keyof typeof SECTIONS;
export type NoteAnchor=Pick<ReviewNote,'at'|'x'|'y'|'x2'|'y2'|'revision'>;

export function AuthoringDialog({initial,selected,anchor,accountId,authoring,cues,time,duration,revision,onChange,onSeek,onClose,onApplyGuide,onMark}:{
  accountId:string; initial:AuthoringSection;selected?:string;anchor?:NoteAnchor;authoring:Authoring;cues:Cue[];time:number;duration:number;revision:number;
  onChange:(patch:Partial<Authoring>)=>void;onSeek:(time:number)=>void;onClose:()=>void;onApplyGuide:(guide:Guide)=>void;onMark:()=>void;
}) {
  const [active,setActive]=useState(initial);
  return <Modal titleId="authoring-title" onClose={onClose} wide>
    <section className="studio-authoring">
      <DialogHeader titleId="authoring-title" kicker="EDICIÓN" title={SECTIONS[active]} onClose={onClose}/>
      <nav aria-label="Herramientas del montaje">{Object.entries(SECTIONS).map(([id,label])=>
        <button key={id} type="button" aria-pressed={id===active} onClick={()=>setActive(id as AuthoringSection)}>{label}</button>)}</nav>
      {active==='captions'&&<CueEditor cues={authoring.captions ?? cues} selected={selected} time={time} duration={duration}
        custom={authoring.captions!==null} onChange={captions=>onChange({captions})} onSeek={onSeek} onReset={()=>onChange({captions:null})}/>}
      {active==='graphics'&&<GraphicEditor brand={authoring.brand} items={authoring.graphics} selected={selected} time={time} duration={duration}
        onChange={graphics=>onChange({graphics})} onSeek={onSeek}/>}
      {active==='brand'&&<BrandEditor accountId={accountId} brand={authoring.brand} onChange={brand=>onChange({brand})}/>}
      {active==='reference'&&<ReferenceEditor reference={authoring.reference} duration={duration}
        onChange={reference=>onChange({reference})} onApply={onApplyGuide}/>}
      {active==='notes'&&<ReviewNotes notes={authoring.notes} anchor={anchor} time={time} revision={revision}
        onChange={notes=>onChange({notes})} onSeek={onSeek} onMark={onMark}/>}
    </section>
  </Modal>;
}

function ReviewNotes({notes,anchor,time,revision,onChange,onSeek,onMark}:{
  notes:ReviewNote[];anchor?:NoteAnchor;time:number;revision:number;onChange:(notes:ReviewNote[])=>void;onSeek:(time:number)=>void;onMark:()=>void;
}) {
  const [text,setText]=useState('');
  const [notice,setNotice]=useState('');
  const [draftAnchor,setDraftAnchor]=useState(anchor);
  const at=draftAnchor?.at??time;
  function add() {
    if(!text.trim()||notes.length>=500)return;
    onChange([...notes,{id:crypto.randomUUID(),...draftAnchor??{at,x:.5,y:.5,revision},text:text.trim(),resolved:false}]);
    setText('');setDraftAnchor(undefined);
  }
  async function copyPending() {
    const notesText=notes.filter(note=>!note.resolved).map(note=>{
      const point=Math.round(note.x*100)+'%, '+Math.round(note.y*100)+'%';
      const rectangle=note.x2!==undefined&&note.y2!==undefined ? ' a '+Math.round(note.x2*100)+'%, '+Math.round(note.y2*100)+'%' : '';
      return '- '+clock(note.at)+' (revisión '+note.revision+', zona '+point+rectangle+') · '+note.text;
    }).join('\n');
    try {
      await navigator.clipboard.writeText(notesText);
      setNotice('Notas pendientes copiadas');
    } catch {
      saveTextFile('notas-de-revision.txt',notesText);
      setNotice('Notas pendientes descargadas');
    }
  }
  return <div className="author-notes">
    <div className="author-actions"><button type="button" onClick={onMark}>Marcar en el monitor</button>
      <button type="button" disabled={notes.every(note=>note.resolved)} onClick={()=>void copyPending()}>Copiar notas pendientes</button>
    </div>
    {notice&&<p role="status">{notice}</p>}
    <label>Nota en {clock(at)}<textarea value={text} maxLength={1000} onChange={e=>setText(e.target.value)}/></label>
    <button type="button" disabled={!text.trim()||notes.length>=500} onClick={add}>Guardar nota</button>
    <ul className="author-list" aria-label="Notas de revisión">{notes.map(note=><li key={note.id}>
      <button type="button" onClick={()=>onSeek(note.at)}>{clock(note.at)} · Ir al fotograma</button>
      <p>{note.text}</p><small>Revisión {note.revision} · {note.resolved?'Resuelta':'Pendiente'}</small>
      <div className="author-actions">
        <button type="button" onClick={()=>onChange(notes.map(item=>item.id===note.id?{...item,resolved:!item.resolved}:item))}>{note.resolved?'Reabrir':'Resolver'}</button>
        <button type="button" onClick={()=>onChange(notes.filter(item=>item.id!==note.id))}>Eliminar nota</button>
      </div>
    </li>)}</ul>
  </div>;
}
