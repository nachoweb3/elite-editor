import {editDuration,sourceToTime} from '../../shared/advanced-edit.mjs';
import {clock,searchText,type SourceClip} from './timeline.ts';
import type {Segment} from './types';

export type TranscriptHit={id:string;time:number;text:string;searchable:string};
export type Chapter={time:number;title:string};

export function indexMontageTranscript(clips:SourceClip[],sources:ReadonlyMap<string,Segment[]>,projectId:string):TranscriptHit[]{
 const index:TranscriptHit[]=[];
 const prepared=new Map<string,{segments:Segment[];ends:number[]}>();
 let offset=0;
 for(const clip of clips){
  if(!clip.enabled)continue;
  const sourceId=clip.audio?.sourceId||clip.sourceId||projectId;
  const shift=clip.audio?clip.audio.start-clip.start:0;
  const sourceStart=clip.start+shift,sourceEnd=clip.end+shift;
  let transcript=prepared.get(sourceId);
  if(!transcript){
   const segments=[...(sources.get(sourceId)||[])].sort((a,b)=>a.start-b.start);
   let latest=0;
   const ends=segments.map(segment=>latest=Math.max(latest,segment.end));
   transcript={segments,ends};
   prepared.set(sourceId,transcript);
  }
  const {segments,ends}=transcript;
  let low=0,high=segments.length;
  while(low<high){
   const mid=Math.floor((low+high)/2);
   if(ends[mid]<=sourceStart)low=mid+1;
   else high=mid;
  }
  for(let i=low;i<segments.length&&segments[i].start<sourceEnd;i++){
   const segment=segments[i];
   if(segment.end<=sourceStart)continue;
   const partial=segment.start<sourceStart||segment.end>sourceEnd;
   const words=partial?segment.words?.filter(word=>word.start<sourceEnd&&word.end>sourceStart):null;
   const text=(words?.length?words.map(word=>word.word).join(' '):partial&&segment.words?.length?'':segment.text).trim();
   if(!text)continue;
   const start=Math.max(sourceStart,words?.[0]?.start??segment.start);
   index.push({id:`${clip.id}:${i}`,time:offset+sourceToTime(clip,start-shift),text,searchable:searchText(text)});
  }
  offset+=editDuration(clip);
 }
 return index.sort((a,b)=>a.time-b.time);
}

export function montageChapters(index:TranscriptHit[],duration:number):Chapter[]{
 if(!index.length)return [];
 const title=(line:string)=>line.split(/\s+/).slice(0,10).join(' ').slice(0,64).trimEnd().replace(/[,.;:]$/,'')||'Inicio';
 const chapters:Chapter[]=[{time:0,title:index[0].time<10?title(index[0].text):'Inicio'}];
 for(const line of index){
  if(chapters.length===40||line.time>duration-10)break;
  if(line.time-chapters.at(-1)!.time>=75)chapters.push({time:line.time,title:title(line.text)});
 }
 return chapters;
}

export function chapterText(chapters:Chapter[]){
 return chapters.map(({time,title})=>{
  const hours=Math.floor(time/3600);
  const minutes=clock(time%3600).padStart(5,'0');
  return `${hours?`${hours}:`:''}${minutes} ${title}`;
 }).join('\n');
}
