import type {Guide} from '../../shared/authoring.mjs';

function waitFor(video:HTMLVideoElement,event:string,signal:AbortSignal,begin:()=>void) {
  return new Promise<void>((resolve,reject)=>{
    const finish=(error?:Error)=>{
      clearTimeout(timeout);
      video.removeEventListener(event,ready);
      video.removeEventListener('error',failed);
      signal.removeEventListener('abort',aborted);
      if(error)reject(error);else resolve();
    };
    const ready=()=>finish(),failed=()=>finish(new Error('No se pudo leer el vídeo de referencia'));
    const aborted=()=>finish(new Error('Análisis cancelado'));
    const timeout=setTimeout(()=>finish(new Error('El vídeo no respondió a tiempo')),6000);
    video.addEventListener(event,ready,{once:true});
    video.addEventListener('error',failed,{once:true});
    signal.addEventListener('abort',aborted,{once:true});
    if(signal.aborted)aborted();else begin();
  });
}

export async function readReferenceVideo(file:File,signal:AbortSignal,onProgress:(progress:number)=>void):Promise<Guide> {
  const video=document.createElement('video');
  const canvas=document.createElement('canvas');
  canvas.width=48;canvas.height=27;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw new Error('El navegador no permite analizar fotogramas');
  const url=URL.createObjectURL(file);
  try {
    video.muted=true;
    video.preload='auto';
    await waitFor(video,'loadeddata',signal,()=>{video.src=url;});
    const duration=video.duration;
    if(!Number.isFinite(duration)||duration<.1||duration>86400)throw new Error('Duración de referencia no válida');
    const beats:Guide['beats']=[];
    const interval=Math.max(.25,duration/320);
    let previous:Uint8ClampedArray|undefined;
    for(let at=0;at<duration-.07&&beats.length<120;at+=interval) {
      signal.throwIfAborted();
      if(at>0)await waitFor(video,'seeked',signal,()=>{video.currentTime=at;});
      ctx.drawImage(video,0,0,48,27);
      const pixels=ctx.getImageData(0,0,48,27).data;
      if(previous&&at-(beats.at(-1)?.at ?? 0)>.35) {
        let difference=0,changed=0;
        for(let p=0;p<pixels.length;p+=4) {
          const delta=(Math.abs(pixels[p]-previous[p])+Math.abs(pixels[p+1]-previous[p+1])+Math.abs(pixels[p+2]-previous[p+2]))/3;
          difference+=delta;
          if(delta>31)changed++;
        }
        if(difference/(48*27)>29&&changed/(48*27)>.29)beats.push({at:Math.round((at-interval/2)*1000)/1000,transition:'none'});
      }
      previous=pixels;
      onProgress(Math.floor(at/duration*100));
    }
    return {version:1,name:file.name.slice(0,150),duration,beats};
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
