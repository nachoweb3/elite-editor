export const BASE_TRANSFORM={x:.5,y:.5,scale:.5,opacity:1};
export const BASE_MIX={low:0,mid:0,high:0,threshold:0,ratio:1,automation:[]};

function bound(value,min,max,label) {
  if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw Error('Valor fuera de rango: '+label);
  return value;
}

export function normalizeTransform(value={}) {
  return {x:bound(value.x??.5,0,1,'X'),y:bound(value.y??.5,0,1,'Y'),
    scale:bound(value.scale??.5,.05,2,'Escala'),opacity:bound(value.opacity??1,0,1,'Opacidad')};
}

function ordered(values,limit,parse) {
  if(!Array.isArray(values)||values.length>limit)throw Error('Demasiados puntos de animación');
  const result=values.map(parse).sort((a,b)=>a.at-b.at);
  if(result.some((point,i)=>i&&point.at-result[i-1].at<.001))throw Error('Hay dos puntos en el mismo instante');
  return result;
}

export function normalizeLayer(value) {
  if(typeof value.id!=='string'||!value.id||value.id.length>90||!['asset','project'].includes(value.input)||
    !/^[a-f0-9-]{36}$/i.test(value.sourceId)||typeof value.name!=='string'||value.name.length>300)throw Error('Capa visual no válida');
  const duration=bound(value.duration,.04,86400,'Duración');
  const mask=value.mask?{
    x:bound(value.mask.x,0,.98,'Máscara X'),y:bound(value.mask.y,0,.98,'Máscara Y'),
    w:bound(value.mask.w,.02,1-value.mask.x+.00001,'Ancho de máscara'),
    h:bound(value.mask.h,.02,1-value.mask.y+.00001,'Alto de máscara'),
    shape:value.mask.shape==='ellipse'?'ellipse':'rectangle',
    track:ordered(value.mask.track??[],96,p=>({at:bound(p.at,0,86400,'Tiempo de máscara'),
      x:bound(p.x,0,1-value.mask.w+.00001,'Seguimiento X'),y:bound(p.y,0,1-value.mask.h+.00001,'Seguimiento Y')})),
  }:null;
  return {id:value.id,input:value.input,sourceId:value.sourceId,name:value.name,image:value.image===true,
    at:bound(value.at,0,86400,'Entrada'),duration,offset:bound(value.offset??0,0,86400,'Entrada del recurso'),
    transform:normalizeTransform(value.transform),mask,
    chroma:value.chroma===true,alpha:value.alpha===true,
    keyColor:/^#[0-9a-f]{6}$/i.test(value.keyColor||'')?value.keyColor:'#00ff00',
    keys:ordered(value.keys??[],48,p=>({at:bound(p.at,0,86400,'Fotograma clave'),...normalizeTransform(p),ease:p.ease==='smooth'?'smooth':'linear'}))};
}

export function normalizeLayers(values=[]) {
  if(!Array.isArray(values)||values.length>64)throw Error('Máximo 64 capas visuales');
  const result=values.map(normalizeLayer);
  if(new Set(result.map(layer=>layer.id)).size!==result.length)throw Error('Identificador de capa repetido');
  return result;
}

export function curveValue(base,keys,time,property) {
  const previous=keys.findLast(point=>point.at<=time);
  const next=keys.find(point=>point.at>time);
  if(!previous)return next?next[property]:base;
  if(!next)return previous[property];
  const progress=(time-previous.at)/(next.at-previous.at);
  const eased=next.ease==='smooth'?progress*progress*(3-2*progress):progress;
  return previous[property]+(next[property]-previous[property])*eased;
}

export function transformAt(layer,time) {
  return Object.fromEntries(Object.keys(BASE_TRANSFORM).map(key=>[key,curveValue(layer.transform[key],layer.keys,time,key)]));
}

export function normalizeSpeed(value) {
  if(!value)return undefined;
  return {first:bound(value.first,.25,4,'Velocidad inicial'),last:bound(value.last,.25,4,'Velocidad final')};
}

// Ramps are represented by short, constant-rate sections, shared by preview and render.
export function speedSegments(clip) {
  const first=clip.speed?.first??1,last=clip.speed?.last??first;
  const duration=clip.end-clip.start;
  const pieces=first===last?1:Math.min(12,Math.max(2,Math.floor(duration/.18)));
  let at=0;
  return Array.from({length:pieces},(_,index)=>{
    const start=clip.start+duration*index/pieces,end=clip.start+duration*(index+1)/pieces;
    const rate=pieces===1?first:first+(last-first)*index/(pieces-1);
    const segment={start,end,rate,at,duration:(end-start)/rate};
    at+=segment.duration;
    return segment;
  });
}

export function editDuration(clip) {
  return clip?.speed?speedSegments(clip).reduce((sum,segment)=>sum+segment.duration,0):clip.end-clip.start;
}

export function timeToSource(clip,time) {
  if(!clip.speed)return clip.start+time;
  const segments=speedSegments(clip);
  const segment=segments.find(section=>time<section.at+section.duration)??segments.at(-1);
  return segment.start+Math.max(0,Math.min(segment.duration,time-segment.at))*segment.rate;
}

export function sourceToTime(clip,source) {
  if(!clip.speed)return source-clip.start;
  const segments=speedSegments(clip);
  const segment=segments.find(section=>source<section.end)??segments.at(-1);
  return segment.at+(source-segment.start)/segment.rate;
}

export function normalizeMix(value={}) {
  return {low:bound(value.low??0,-18,18,'Graves'),mid:bound(value.mid??0,-18,18,'Medios'),
    high:bound(value.high??0,-18,18,'Agudos'),threshold:bound(value.threshold??0,-40,0,'Umbral'),
    ratio:bound(value.ratio??1,1,12,'Ratio'),
    automation:ordered(value.automation??[],64,p=>({at:bound(p.at,0,86400,'Tiempo de volumen'),gain:bound(p.gain,0,2,'Ganancia')}))};
}
