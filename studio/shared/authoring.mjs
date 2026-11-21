import {CAPTION_FONTS,captionCues} from './captions.mjs';
import {isClipTransition} from './transitions.mjs';

export const GRAPHIC_TYPES = {lower:'Rótulo',title:'Capítulo',badge:'Dato destacado',callout:'Tarjeta'};
export const GRAPHIC_MOTIONS = {fade:'Fundido',rise:'Entrada vertical',none:'Fijo'};
export const DEFAULT_BRAND = {name:'',font:'barlowcondensed',accent:'#ffd45e',text:'#ffffff',background:'#171c2b',applyCaptions:false};
export const EMPTY_AUTHORING = Object.freeze({captions:null,graphics:[],notes:[],brand:null,reference:null});
const MAX_TIME = 86400;

function list(value, limit, clean, message) {
  if (!Array.isArray(value) || value.length > limit) throw new Error(message);
  return value.map(clean);
}

function number(value,min,max) {
  if (!Number.isFinite(value) || value < min || value > max) throw new Error('Revisa los tiempos o la posición');
  return value;
}

function text(value,max,required=false) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Error('Revisa el texto');
  return value;
}

function color(value) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error('Color de marca inválido');
  return value;
}

function timed(item) {
  const start = number(item.start,0,MAX_TIME);
  return {start,end:number(item.end,start+.009,MAX_TIME)};
}

export function normalizeBrand(value) {
  if (!value || !CAPTION_FONTS.some(font => font.id === value.font)) throw new Error('Fuente de marca inválida');
  return {name:text(value.name,60),font:value.font,accent:color(value.accent),text:color(value.text),
    background:color(value.background),applyCaptions:value.applyCaptions===true};
}

export function normalizeReference(value) {
  if (!value || value.version !== 1) throw new Error('Versión de guía incompatible');
  const duration = number(value.duration,.1,MAX_TIME);
  let previous = 0;
  const beats = list(value.beats,120,beat => {
    const at = number(beat.at,previous+.06,duration-.06);
    previous = at;
    if (beat.transition !== 'none' && !isClipTransition(beat.transition)) throw new Error('Transición de referencia inválida');
    return {at,transition:beat.transition};
  },'La guía admite hasta 120 cortes');
  return {version:1,name:text(value.name,150,true),duration,beats};
}

export function normalizeAuthoring(value = EMPTY_AUTHORING) {
  const ids = new Set();
  const id = value => {
    const key = text(value,80,true);
    if (ids.has(key)) throw new Error('Identificador repetido en pistas o notas');
    ids.add(key);
    return key;
  };
  const captions = value.captions == null ? null : list(value.captions,15000,cue => {
    const range = timed(cue);
    return {id:id(cue.id),...range,text:text(cue.text,5000,true),words:list(cue.words || [],80,word => {
      const token = timed(word);
      if (token.start < range.start-.001 || token.end > range.end+.001) throw new Error('Una palabra queda fuera de su bloque');
      return {...token,word:text(word.word,5000,true),...(word.estimated===true && {estimated:true})};
    },'Hay demasiadas palabras en un bloque')};
  },'La pista admite hasta 15.000 bloques').sort((a,b)=>a.start-b.start);
  if (captions?.some((cue,index)=>index && cue.start < captions[index-1].end-.001)) throw new Error('Los bloques de subtítulos se solapan');

  return {
    captions,
    graphics:list(value.graphics ?? [],250,item => {
      if (!Object.hasOwn(GRAPHIC_TYPES,item.kind) || !Object.hasOwn(GRAPHIC_MOTIONS,item.motion)) throw new Error('Plantilla gráfica inválida');
      return {id:id(item.id),...timed(item),kind:item.kind,motion:item.motion,title:text(item.title,80,true),detail:text(item.detail,140)};
    },'El proyecto admite hasta 250 gráficos'),
    notes:list(value.notes ?? [],500,note => ({
      id:id(note.id),at:number(note.at,0,MAX_TIME),x:number(note.x,0,1),y:number(note.y,0,1),
      ...(note.x2!==undefined && note.y2!==undefined && {x2:number(note.x2,note.x,1),y2:number(note.y2,note.y,1)}),
      revision:number(note.revision,0,Number.MAX_SAFE_INTEGER),text:text(note.text,1000,true),resolved:note.resolved===true,
    }),'El proyecto admite hasta 500 notas'),
    brand:value.brand ? normalizeBrand(value.brand) : null,
    reference:value.reference ? normalizeReference(value.reference) : null,
  };
}

export function resolveCaptionTrack(words,auth,duration) {
  const track=auth?.captions ?? captionCues(words).map((cue,index)=>({...cue,id:'speech-'+index,text:cue.words.map(w=>w.word).join(' ')}));
  return track.flatMap(cue => {
    const end=Math.min(cue.end,duration);
    if (Math.round(end*100) <= Math.round(cue.start*100)) return [];
    const tokens=cue.words.flatMap(word=>{
      const start=Math.max(word.start,cue.start),finish=Math.min(word.end,end);
      return finish-start>=.009 ? [{...word,start,end:finish}] : [];
    });
    return [{...cue,end,words:tokens.length ? tokens : [{word:cue.text,start:cue.start,end,estimated:true}]}];
  });
}

export function parseCaptionFile(value) {
  const parseTime = time => {
    const fields=time.replace(',','.').split(':').map(Number);
    return fields.reduce((seconds,field)=>seconds*60+field,0);
  };
  const blocks=value.replace(/^\uFEFF/,'').replace(/\r/g,'').split(/\n[ \t]*\n/);
  const result=[];
  for (const block of blocks) {
    const lines=block.split('\n');
    if (/^(?:NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(lines[0])) continue;
    const at=lines.findIndex(line=>line.includes('-->'));
    if (at<0) continue;
    const match=/^\s*((?:\d+:)?\d{2}:\d{2}[,.]\d{3})\s+-->\s+((?:\d+:)?\d{2}:\d{2}[,.]\d{3})(?:\s|$)/.exec(lines[at]);
    if (!match) throw new Error('Hay un tiempo SRT/VTT inválido');
    const content=lines.slice(at+1).join('\n').replace(/<\/?(?:b|i|u|c(?:\.[^>]*)?|v(?: [^>]*)?)>/gi,'').trim();
    if (!content) continue;
    result.push({id:'import-'+result.length,start:parseTime(match[1]),end:parseTime(match[2]),text:content,words:[]});
  }
  if (!result.length) throw new Error('El archivo no contiene bloques SRT/VTT');
  return normalizeAuthoring({...EMPTY_AUTHORING,captions:result}).captions;
}

export function formatCaptionFile(track,format='srt') {
  const web=format==='vtt';
  const timestamp=value=>{
    const milliseconds=Math.max(0,Math.round(value*1000));
    const seconds=Math.floor(milliseconds/1000);
    const pad=(number,length=2)=>String(number).padStart(length,'0');
    return pad(Math.floor(seconds/3600))+':'+pad(Math.floor(seconds/60)%60)+':'+pad(seconds%60)+(web?'.':',')+pad(milliseconds%1000,3);
  };
  const body=track.map((cue,index)=>{
    const content=(cue.text || cue.words.map(word=>word.word).join(' ')).replace(/\n\s*\n/g,'\n');
    return (web?'':(index+1)+'\n')+timestamp(cue.start)+' --> '+timestamp(cue.end)+'\n'+content+'\n';
  }).join('\n');
  return (web?'WEBVTT\n\n':'')+body;
}

export function graphicLook(graphic,brand,width,height) {
  const portrait=height>width;
  const unit=Math.min(width,height)/1080;
  const visualBrand=brand || DEFAULT_BRAND;
  const font=CAPTION_FONTS.find(font=>font.id===visualBrand.font) || CAPTION_FONTS[0];
  const sizes=portrait
    ? {lower:[.07,.53,.62,.145,60],title:[.10,.34,.80,.20,74],badge:[.07,.21,.53,.14,65],callout:[.12,.47,.76,.20,60]}
    : {lower:[.07,.65,.62,.16,60],title:[.10,.39,.80,.22,74],badge:[.07,.20,.53,.15,65],callout:[.12,.51,.76,.21,60]};
  const [left,top,wide,tall,size]=sizes[graphic.kind] || sizes.callout;
  const w=Math.round((portrait ? Math.min(wide+.11,.84) : wide)*width);
  const pad=Math.round(unit*29);
  const headlineSize=Math.max(1,Math.floor(Math.min(unit*size*(portrait ? 1 : .88),(w-2*pad)/Math.max(1,Array.from(graphic.title).length*.7))));
  const detailSize=Math.max(1,Math.floor(Math.min(unit*34,(w-2*pad)/Math.max(1,Array.from(graphic.detail).length*.62))));
  return {
    x:Math.round(left*width),y:Math.round(top*height),w,
    h:Math.round(tall*height),pad,font,size:headlineSize, detailSize,
    accent:visualBrand.accent,text:visualBrand.text,background:visualBrand.background,wordmark:visualBrand.name,
  };
}

export function brandWordmark(width,height) {
  const size=Math.round(Math.min(width,height)*.034);
  return {left:Math.round(width*.06),top:Math.round(height*.035),size,spacing:Math.max(1,Math.round(size*.12))};
}

export function referenceCuts(guide, clips, makeId, fps = 30) {
  const total=clips.reduce((sum,clip)=>sum+clip.end-clip.start,0);
  const targets=guide.beats.map(beat=>({...beat,at:beat.at/guide.duration*total}));
  let offset=0,index=0;
  return clips.flatMap(clip=>{
    const length=clip.end-clip.start;
    const pieces=[];
    let start=clip.start,transition=clip.transitionIn;
    while(index<targets.length && targets[index].at<offset+length) {
      const target=targets[index++];
      const point=clip.start+Math.round((target.at-offset)*fps)/fps;
      if(point-start<.12 || clip.end-point<.12) continue;
      pieces.push({...clip,id:pieces.length ? makeId() : clip.id,start,end:point,transitionIn:transition});
      start=point;
      transition=target.transition;
    }
    offset+=length;
    return [...pieces,{...clip,id:pieces.length ? makeId() : clip.id,start,transitionIn:transition}];
  });
}
