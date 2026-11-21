import {useState,type CSSProperties,type PointerEvent} from 'react';
import './panel-resize.css';

type Zone='library'|'inspector'|'timeline';
const defaults={library:270,inspector:260,timeline:275};
const key='elite:panel-sizes';
const limits={library:[200,440],inspector:[210,450],timeline:[180,515]};
function saved() {
 try {
  const value=JSON.parse(localStorage.getItem(key)||'{}');
  return Object.fromEntries(Object.entries(defaults).map(([key,size])=>[key,Number.isFinite(value[key])?value[key]:size])) as typeof defaults;
 } catch{return defaults;}
}
export function usePanelSizes() {
 const [sizes,setSizes]=useState(saved);
 const change=(zone:Zone,value:number)=>{
  const [min,max]=limits[zone];
  setSizes(current=>{
   const next={...current,[zone]:Math.round(Math.min(max,Math.max(min,value)))};
   localStorage.setItem(key,JSON.stringify(next));
   return next;
  });
 };
 const style={'--editor-library':sizes.library+'px','--editor-inspector':sizes.inspector+'px','--editor-timeline':sizes.timeline+'px'} as CSSProperties;
 return {sizes,change,style};
}

export function PanelResize({zone,size,onChange}:{zone:Zone;size:number;onChange:(value:number)=>void}) {
 const label={library:'Ancho de la biblioteca',inspector:'Ancho de propiedades',timeline:'Altura de la línea de tiempo'}[zone];
 const sign=zone==='library'?1:-1;
 const [min,max]=limits[zone];
 const coordinate=(event:PointerEvent<HTMLDivElement>)=>zone==='timeline'?event.clientY:event.clientX;
 return <div className={'panel-resize panel-resize-'+zone} role="separator" tabIndex={0}
  aria-label={label} aria-orientation={zone==='timeline'?'horizontal':'vertical'} aria-valuemin={min} aria-valuemax={max} aria-valuenow={size}
  onDoubleClick={()=>onChange(defaults[zone])} onPointerDown={event=>{
   if(event.button!==0)return;
   event.currentTarget.setPointerCapture(event.pointerId);
   event.currentTarget.dataset.origin=String(coordinate(event));
   event.currentTarget.dataset.size=String(size);
  }}
  onPointerMove={event=>{
   if(!event.currentTarget.hasPointerCapture(event.pointerId))return;
   const {origin,size}=event.currentTarget.dataset;
   onChange(Number(size)+(coordinate(event)-Number(origin))*sign);
  }}
  onKeyDown={event=>{
   const direction=zone==='timeline'?(event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0):(event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0);
   if(!direction&&event.key!=='Home')return;
   event.preventDefault();
   onChange(event.key==='Home'?defaults[zone]:size+direction*sign*(event.shiftKey?30:10));
  }}/>;
}
