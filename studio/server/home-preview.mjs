import fs from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {CACHE_ROOT,load,run} from './core.mjs';

const MAX_POSTERS=96,MAX_PENDING=24,MAX_WORKERS=2;
const formats=new Set(['.mp4','.mov','.mkv','.webm']);
const posters=new Map(),pending=new Map(),waiting=[];
let active=0;

async function video(file,start=0,end=0){
  if(typeof file!=='string'||!path.isAbsolute(file)||!formats.has(path.extname(file).toLowerCase()))return null;
  const info=await fs.stat(file).catch(()=>null);
  if(!info?.isFile()||info.size===0)return null;
  const sample=start+Math.min(1.2,Math.max(0,end-start)*.25);
  const key=JSON.stringify([file,info.size,info.mtimeMs,info.ctimeMs,sample]);
  return {file,start,sample,key};
}

export async function homePreviewMedia(project,canReadSource){
  for(const kind of ['export','preview']){
    const artifact=project.artifacts?.[kind];
    if(!artifact||(artifact.revision!=null&&artifact.revision!==project.revision))continue;
    const duration=Number(artifact.duration);
    const media=await video(artifact.file,0,Number.isFinite(duration)?duration:0);
    if(media)return media;
  }

  const sources=new Map([[project.id,project]]);
  for(const clip of project.clips||[]){
    if(clip.enabled===false||!Number.isFinite(clip.start)||!Number.isFinite(clip.end)||clip.start<0||clip.end<=clip.start)continue;
    const id=clip.sourceId||project.id;
    if(!sources.has(id))sources.set(id,await load(id).catch(()=>null));
    const source=sources.get(id);
    if(!source||!canReadSource(source))continue;
    const media=await video(source.source,clip.start,clip.end);
    if(media)return media;
  }
  return null;
}

async function makePoster({file,start,sample}){
  const directory=path.join(CACHE_ROOT,'home-previews');
  const target=path.join(directory,randomUUID()+'.jpg');
  await fs.mkdir(directory,{recursive:true});
  async function capture(time){
    await run('ffmpeg',[
      '-v','error','-nostdin','-y','-protocol_whitelist','file','-format_whitelist','mov,matroska,webm',
      '-ss',String(time),'-threads','1','-i',file,
      '-map','0:V:0','-frames:v','1','-filter_threads','1',
      '-vf',"scale='min(512,iw)':'min(384,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      '-threads','1','-q:v','4','-update','1',target,
    ],{timeout:5000});
    const jpeg=await fs.readFile(target);
    return jpeg.length?jpeg:null;
  }
  try{
    return await capture(sample).catch(()=>sample!==start?capture(start):null);
  }finally{
    await fs.unlink(target).catch(()=>{});
  }
}

function nextPoster(){
  if(active>=MAX_WORKERS||!waiting.length)return;
  const {media,resolve}=waiting.shift();
  active++;
  void makePoster(media).catch(()=>null).then(jpeg=>{
    if(jpeg){
      posters.set(media.key,jpeg);
      if(posters.size>MAX_POSTERS)posters.delete(posters.keys().next().value);
    }
    pending.delete(media.key);
    active--;
    resolve(jpeg);
    nextPoster();
  });
}

export function homePreviewPoster(media){
  if(posters.has(media.key)){
    const jpeg=posters.get(media.key);
    posters.delete(media.key);
    posters.set(media.key,jpeg);
    return jpeg;
  }
  if(pending.has(media.key))return pending.get(media.key);
  if(pending.size>=MAX_PENDING)return null;
  const task=new Promise(resolve=>waiting.push({media,resolve}));
  pending.set(media.key,task);
  nextPoster();
  return task;
}
