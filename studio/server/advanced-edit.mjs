import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {normalizeLayer} from '../shared/advanced-edit.mjs';
import path from 'node:path';
import {ROOT,INPUT_ROOT,CACHE_ROOT,changeAssets,load,readAssets,run,probe,python} from './core.mjs';

export async function resolveLayerFile(layer,ownerId,assets) {
  if(layer.input==='project'){
    const source=await load(layer.sourceId);
    if(source.ownerId!==ownerId||!source.source)throw Error('Fuente visual no disponible');
    return source.source;
  }
  const registry=assets??await readAssets();
  const asset=registry.find(item=>item.id===layer.sourceId&&item.kind==='broll'&&(!item.ownerId||item.ownerId===ownerId));
  if(!asset?.file)throw Error('Recurso visual no disponible');
  return asset.file;
}
const activeAnalyses=new Set();
export async function withLocalAnalysis(ownerId,action){
  if(activeAnalyses.has(ownerId)||activeAnalyses.size>=2)throw Error('Espera a que termine el análisis local en curso');
  activeAnalyses.add(ownerId);
  try{return await action();}finally{activeAnalyses.delete(ownerId);}
}

export function keyExpression(base,keys,property,clock='t') {
  if(!keys.length)return String(base);
  let result=String(keys.at(-1)[property]);
  for(let i=keys.length-2;i>=0;i--){
    const a=keys[i],b=keys[i+1],progress='(('+clock+'-'+a.at+')/'+(b.at-a.at)+')';
    const f=b.ease==='smooth'?'('+progress+'*'+progress+'*(3-2*'+progress+'))':progress;
    result='if(lt('+clock+','+b.at+'),'+a[property]+'+('+ (b[property]-a[property])+')*'+f+','+result+')';
  }
  return 'if(lt('+clock+','+keys[0].at+'),'+keys[0][property]+','+result+')';
}

export function layerFilter(layers,files,width,height,duration,args,inputIndex,video) {
  let graph='';
  for(const layer of layers){
    const remaining=duration-layer.at;
    if(remaining<=0)continue;
    const file=files.get(layer.id);
    if(!file)continue;
    if(layer.image)args.push('-loop','1','-framerate','30');
    else if(layer.offset)args.push('-ss',String(layer.offset));
    if(file.toLowerCase().endsWith('.webm')&&layer.alpha===true)args.push('-c:v','libvpx-vp9');
    args.push('-i',file);
    const i=inputIndex++;
    const length=Math.min(layer.duration,remaining);
    const opacity=keyExpression(layer.transform.opacity,layer.keys,'opacity','T');
    let alpha='alpha(X,Y)*('+opacity+')';
    const mask=layer.mask;
    if(mask){
      const x=keyExpression(mask.x,mask.track||[],'x','T'),y=keyExpression(mask.y,mask.track||[],'y','T');
      const shape=mask.shape==='ellipse'
        ? 'lte(pow((X/W-('+x+')-'+mask.w/2+')/'+(mask.w/2)+',2)+pow((Y/H-('+y+')-'+mask.h/2+')/'+(mask.h/2)+',2),1)'
        : 'between(X/W,'+x+',('+x+')+'+mask.w+')*between(Y/H,'+y+',('+y+')+'+mask.h+')';
      alpha+='*('+shape+')';
    }
    const scale=keyExpression(layer.transform.scale,layer.keys,'scale');
    const x=keyExpression(layer.transform.x,layer.keys,'x','(t-'+layer.at+')');
    const y=keyExpression(layer.transform.y,layer.keys,'y','(t-'+layer.at+')');
    const target='layer'+i;
    const transparency=mask||layer.keys.some(key=>key.opacity!==1)||layer.transform.opacity!==1
      ? ",geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='"+alpha+"'" : '';
    graph+='['+i+':v]trim=duration='+length+',setpts=PTS-STARTPTS,format=rgba'+(layer.chroma?',colorkey=0x'+layer.keyColor.slice(1)+':0.26:0.12':'')+transparency+
      ",scale=w='max(2,trunc("+width+"*("+scale+")/2)*2)':h='max(2,trunc("+height+"*("+scale+")/2)*2)':force_original_aspect_ratio=decrease:eval=frame,setsar=1,setpts=PTS+"+layer.at+'/TB['+target+'];'+
      '['+video+']['+target+"]overlay=x='W*("+x+")-w/2':y='H*("+y+")-h/2':enable='gte(t,"+layer.at+")*lt(t,"+(layer.at+length)+")':eof_action=pass:repeatlast=0[over"+i+'];';
    video='over'+i;
  }
  return {graph,video,inputIndex};
}

export function audioEffects(mix) {
  if(!mix)return [];
  const filters=[];
  if(mix.low)filters.push('bass=f=140:g='+mix.low);
  if(mix.mid)filters.push('equalizer=f=1100:t=q:w=0.9:g='+mix.mid);
  if(mix.high)filters.push('treble=f=4500:g='+mix.high);
  if(mix.ratio>1)filters.push('acompressor=threshold='+Math.pow(10,mix.threshold/20)+':ratio='+mix.ratio+':attack=15:release=150');
  if(mix.automation.length)filters.push("volume='"+keyExpression(1,mix.automation,'gain')+"':eval=frame");
  return filters;
}

async function decodeAudio(project){
  if(!project.source||!project.media.audio)throw Error('Las cámaras necesitan una pista de audio para sincronizar');
  const {out}=await run('ffmpeg',['-v','error','-i',project.source,'-t','60','-af','highpass=f=100,aresample=800,asetnsamples=n=16:p=0,astats=metadata=1:reset=1,ametadata=mode=print:key=lavfi.astats.Overall.RMS_level:file=-','-f','null','-'],{timeout:40000});
  return [...out.matchAll(/RMS_level=(-?\d+(?:\.\d+)?|-inf)/g)].map(match=>Math.max(-65,Number.isFinite(Number(match[1]))?Number(match[1]):-65));
}

export function correlateAudio(a,b,maxShift=750) {
  const candidates=[];
  for(let shift=-maxShift;shift<=maxShift;shift++){
    const from=Math.max(0,-shift),to=Math.min(a.length,b.length-shift);
    const count=to-from;
    if(count<125)continue;
    let s1=0,s2=0,q1=0,q2=0,cross=0;
    for(let i=from;i<to;i++){
      const x=a[i],y=b[i+shift];s1+=x;s2+=y;q1+=x*x;q2+=y*y;cross+=x*y;
    }
    const divisor=Math.sqrt((q1-s1*s1/count)*(q2-s2*s2/count));
    if(divisor>1)candidates.push({shift,score:(cross-s1*s2/count)/divisor});
  }
  candidates.sort((x,y)=>y.score-x.score);
  const best=candidates[0],runnerUp=candidates.find(candidate=>Math.abs(candidate.shift-(best?.shift||0))>=8);
  if(!best||best.score<.42||best.score-(runnerUp?.score??0)<.055)throw Error('No hay coincidencia de audio suficiente. Ajusta el desfase manualmente.');
  return {offset:best.shift*.02,confidence:best.score};
}

export async function alignCameras(first,second,ownerId){
  if(first===second)throw Error('Elige una cámara distinta');
  const pair=await Promise.all([load(first),load(second)]);
  if(pair.some(project=>project.ownerId!==ownerId))throw Error('Cámara no disponible');
  return correlateAudio(...await Promise.all(pair.map(decodeAudio)));
}

export async function layerMediaInfo(layer,ownerId) {
  const file=await resolveLayerFile(layer,ownerId);
  const image=/\.(png|jpe?g|webp)$/i.test(path.extname(file));
  return {file,image,...(!image&&{duration:(await probe(file)).duration})};
}

export async function measureSourceLevels(projectId,trackId,ownerId){
  const project=await load(projectId);
  if(project.ownerId!==ownerId)throw Error('Proyecto no disponible');
  const selected=trackId==='voice'?null:project.audioTracks?.find(track=>track.id===trackId);
  if(trackId!=='voice'&&!selected)throw Error('Pista no disponible. Guarda el proyecto antes de medir.');
  const asset=selected&&(await readAssets()).find(item=>item.id===selected.assetId&&(!item.ownerId||item.ownerId===ownerId));
  const voice=project.clips.find(clip=>clip.enabled!==false);
  const master=voice?.audio?.sourceId||voice?.sourceId||projectId;
  const source=selected?null:master===projectId?project:await load(master);
  if(source&&source.ownerId!==ownerId)throw Error('Fuente no disponible');
  const file=selected?asset?.file:source?.source;
  if(!file||(source&&!source.media.audio))throw Error('La fuente no tiene audio');
  const start=selected?.sourceIn??voice?.audio?.start??voice?.start??0;
  const duration=Math.min(15,selected?.duration??(voice?voice.end-voice.start:15));
  const {err}=await run('ffmpeg',['-hide_banner','-nostdin','-ss',String(start),'-i',file,'-t',String(duration),'-vn',
    '-af','volumedetect','-f','null','-'],{timeout:20000});
  const mean=Number(/mean_volume:\s*([-.\d]+) dB/.exec(err)?.[1]),peak=Number(/max_volume:\s*([-.\d]+) dB/.exec(err)?.[1]);
  if(!Number.isFinite(mean)||!Number.isFinite(peak))throw Error('No se pudo medir el nivel de esta pista');
  return {mean,peak};
}

const SAMPLE_WIDTH=80,SAMPLE_HEIGHT=48,TRACK_RATE=4;
async function readFrames(file,offset,count,gray){
  const target=path.join(CACHE_ROOT,randomUUID()+'.raw');
  await fs.mkdir(CACHE_ROOT,{recursive:true});
  try{
    const filter='scale='+SAMPLE_WIDTH+':'+SAMPLE_HEIGHT+(count>1?',fps='+TRACK_RATE:'');
    await run('ffmpeg',['-v','error','-nostdin','-ss',String(offset),'-i',file,'-vf',filter,'-frames:v',String(count),
      '-pix_fmt',gray?'gray':'rgb24','-threads','1','-f','rawvideo',target],{timeout:25000});
    return await fs.readFile(target);
  }finally{await fs.unlink(target).catch(()=>{});}
}

export async function trackLayerMask(input,ownerId){
  const layer=normalizeLayer(input);
  if(!layer.mask||layer.image)throw Error('Dibuja una máscara en un clip de vídeo antes de seguirla');
  const {file}=await layerMediaInfo(layer,ownerId);
  const bytes=await readFrames(file,layer.offset,Math.min(96,Math.ceil(layer.duration*TRACK_RATE)),true);
  const W=SAMPLE_WIDTH,H=SAMPLE_HEIGHT,size=W*H,count=Math.floor(bytes.length/size);
  if(count<2)throw Error('El tramo es demasiado corto para seguir la máscara');
  const m=layer.mask,w=Math.max(2,Math.floor(m.w*W)),h=Math.max(2,Math.floor(m.h*H));
  let x=Math.min(W-w,Math.round(m.x*W)),y=Math.min(H-h,Math.round(m.y*H));
  const origin={x,y},track=[{at:0,x:m.x,y:m.y}];
  for(let i=1;i<count;i++){
    let best=Infinity,nextX=x,nextY=y;
    for(let dy=Math.max(0,y-5);dy<=Math.min(H-h,y+5);dy++)for(let dx=Math.max(0,x-5);dx<=Math.min(W-w,x+5);dx++){
      let cost=(Math.abs(dx-x)+Math.abs(dy-y))*2;
      for(let row=0;row<h;row+=2)for(let col=0;col<w;col+=2){
        cost+=Math.abs(bytes[(origin.y+row)*W+origin.x+col]-bytes[i*size+(dy+row)*W+dx+col]);
      }
      if(cost<best){best=cost;nextX=dx;nextY=dy;}
    }
    x=nextX;y=nextY;
    track.push({at:i/TRACK_RATE,x:Math.min(1-m.w,x/W),y:Math.min(1-m.h,y/H)});
  }
  return {track};
}

export async function detectLayerBackground(input,ownerId){
  const layer=normalizeLayer(input);
  const {file}=await layerMediaInfo(layer,ownerId);
  const frame=await readFrames(file,layer.offset,1,false);
  const histogram=new Map();
  let count=0;
  for(let y=0;y<SAMPLE_HEIGHT;y++)for(let x=0;x<SAMPLE_WIDTH;x++){
    if(x>2&&x<SAMPLE_WIDTH-3&&y>2&&y<SAMPLE_HEIGHT-3)continue;
    const at=(y*SAMPLE_WIDTH+x)*3;
    if(at+2>=frame.length)continue;
    const rgb=[frame[at],frame[at+1],frame[at+2]];
    const key=rgb.map(value=>Math.round(value/32)).join(',');
    const group=histogram.get(key)||{count:0,sum:[0,0,0]};
    group.count++;rgb.forEach((value,i)=>group.sum[i]+=value);histogram.set(key,group);count++;
  }
  const group=[...histogram.values()].sort((a,b)=>b.count-a.count)[0];
  if(!group||group.count/count<.6)throw Error('No se detectó un fondo uniforme. Elige el color manualmente o usa una máscara.');
  return {color:'#'+group.sum.map(total=>Math.round(total/group.count).toString(16).padStart(2,'0')).join('')};
}
export async function cutOutForeground(input,ownerId){
  const layer=normalizeLayer(input);
  const {file,image,duration:sourceDuration}=await layerMediaInfo(layer,ownerId);
  const duration=image?layer.duration:Math.min(8,layer.duration,sourceDuration-layer.offset);
  if(duration<.12&&!image)throw Error('El tramo es demasiado corto');
  const id=randomUUID(),fps=12,ext=image?'.png':'.webm';
  const destination=path.join(INPUT_ROOT,'assets',id+ext);
  await fs.mkdir(path.dirname(destination),{recursive:true});
  await fs.mkdir(CACHE_ROOT,{recursive:true});
  const temp=await fs.mkdtemp(path.join(CACHE_ROOT,'foreground-'));
  let committed=false;
  try{
    const request=path.join(temp,'request.json');
    await fs.writeFile(request,JSON.stringify({source:file,output:temp,image,offset:layer.offset,duration,fps,mask:layer.mask||{x:.08,y:.08,w:.84,h:.84}}));
    await run(python,['-X','utf8',path.join(ROOT,'workers','foreground_cutout.py'),request],{timeout:120000});
    if(image)await fs.copyFile(path.join(temp,'0000.png'),destination);
    else await run('ffmpeg',['-v','error','-nostdin','-framerate',String(fps),'-i',path.join(temp,'%04d.png'),
      '-c:v','libvpx-vp9','-pix_fmt','yuva420p','-auto-alt-ref','0','-an',destination],{timeout:60000});
    const measured=image?duration:(await probe(destination)).duration;
    const name='Recorte · '+layer.name.slice(0,150);
    await changeAssets(assets=>[...assets,{id,name,kind:'broll',duration:measured,ownerId,file:destination,tags:['recorte'],license:'Derivado de un recurso del proyecto'}]);
    committed=true;
    return {id,image,duration:measured,name};
  }finally{
    if(!committed)await fs.unlink(destination).catch(()=>{});
    for(const entry of await fs.readdir(temp).catch(()=>[]))await fs.unlink(path.join(temp,entry)).catch(()=>{});
    await fs.rmdir(temp).catch(()=>{});
  }
}
