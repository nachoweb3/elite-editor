import {curveValue,transformAt} from '../../shared/advanced-edit.mjs';
import {GraphicLayer} from './GraphicLayer';
import {CAPTION_FONTS} from '../../shared/captions.mjs';
import {brandWordmark,type Brand} from '../../shared/authoring.mjs';
import {AbsoluteFill,Audio,Img,Sequence,Video,useCurrentFrame,useVideoConfig} from 'remotion';
import type {CSSProperties} from 'react';
import {CLIP_TRANSITIONS,type ClipTransitionType} from '../../shared/transitions.mjs';
import {ChromaMedia} from './Chroma';
import {Caption} from './Caption';
import type {CompositionAudio,CompositionClip,CompositionSpec,CompositionVisual} from './types';

const clamp=(value:number,min=0,max=1)=>Math.min(max,Math.max(min,value));

export function BrandTitle({title,brand}:{title:string;brand?:Brand|null}) {
 const {width,height}=useVideoConfig();
 const font=CAPTION_FONTS.find(font=>font.id===brand?.font);
 const metrics=brand ? brandWordmark(width,height) : {left:55,top:50,size:27,spacing:6};
 return <>
  <div style={{position:'absolute',top:metrics.top,left:metrics.left,fontSize:metrics.size,letterSpacing:metrics.spacing,color:brand?.text||'#D8DCE3',fontFamily:font?'caption-'+font.id:undefined,fontWeight:font?.weight}}>{brand?.name || 'NACHO / WEB3'}</div>
  {title?<div style={{position:'absolute',top:180,left:60,right:60,textAlign:'center',fontSize:52,fontWeight:800,textShadow:'0 3px 8px #000'}}>{title}</div>:null}
 </>;
}

function ClipLayer({clip,voiceMix}:{clip:CompositionClip;voiceMix:CompositionSpec['voiceMix']}){
 const frame=useCurrentFrame(),{fps}=useVideoConfig(),t=frame/fps,length=Math.max(1/fps,clip.duration),enter=clip.transition.in,leave=clip.transition.out;
 const enterProgress=enter?clamp(t/enter.duration):1;
 const leaveProgress=leave?clamp((t-(length-leave.duration))/leave.duration):0;
 const preset=enter?CLIP_TRANSITIONS[enter.type]:null;
 let motionScale=1,motionX=0,motionY=0;
 if(clip.motion==='dolly-in')motionScale=1+0.08*clamp(t/length);
 else if(clip.motion==='dolly-out')motionScale=1.08-0.08*clamp(t/length);
 else if(clip.motion==='zoom-crash')motionScale=1+0.18*clamp(t/length);
 else if(clip.motion==='pan-left'){motionScale=1.1;motionX=(1-clamp(t/length))*4;}
 else if(clip.motion==='pan-right'){motionScale=1.1;motionX=-((1-clamp(t/length))*4);}
 else if(clip.motion==='tilt-up'){motionScale=1.1;motionY=(1-clamp(t/length))*4;}
 else if(clip.motion==='ken-burns'){motionScale=1.07;motionX=(0.5-0.35*clamp(t/length))*4;}
 const {video}=clip;
 return <AbsoluteFill style={{background:'#000',overflow:'hidden'}}>
  <AbsoluteFill style={{background:'#08090D',...entranceStyle(enter?.type,enterProgress)}}>
   <AbsoluteFill style={{transform:`translateX(${motionX}%) translateY(${motionY}%) scale(${motionScale})`}}>
    {(clip.rates||[{start:clip.start,at:0,duration:clip.duration,rate:1}]).map((part,index)=>{
      const from=Math.round(part.at*fps);
      const count=Math.round((part.at+part.duration)*fps)-from;
      if(count<1)return null;
      const volume=(frame:number)=>curveValue(1,voiceMix?.automation||[],clip.from+part.at+frame/fps,'gain');
      return <Sequence key={index} from={from} durationInFrames={count} layout="none">
       <Video src={clip.src} trimBefore={Math.round(part.start*fps)} playbackRate={part.rate} muted={!!clip.cameraAudio}
        volume={volume} style={{width:'100%',height:'100%',objectFit:video.fit,objectPosition:(video.cropX*100)+'% '+(video.cropY*100)+'%',transform:'scale('+video.zoom+')',filter:'brightness('+(1+video.exposure)+') contrast('+video.contrast+') saturate('+video.saturation+')'}}/>
       {clip.cameraAudio&&<Audio src={clip.cameraAudio.src} trimBefore={Math.round((clip.cameraAudio.start+part.start-clip.start)*fps)} playbackRate={part.rate} volume={volume}/>}
      </Sequence>;
    })}
   </AbsoluteFill>
  </AbsoluteFill>
  {preset?.kind==='fade'&&enterProgress<1?<AbsoluteFill style={{background:preset.color,opacity:1-enterProgress}}/>:null}
  {leaveProgress>0?<AbsoluteFill style={{background:'#000',opacity:leaveProgress}}/>:null}
 </AbsoluteFill>;
}
function entranceStyle(type:ClipTransitionType|undefined,progress:number):CSSProperties {
 if(!type||progress>=1)return {};
 const preset=CLIP_TRANSITIONS[type],remaining=(1-progress)*100;
 if(preset.kind==='slide')return {transform:`translate${preset.axis.toUpperCase()}(${preset.direction*remaining}%)`};
 if(preset.kind==='wipe-right')return {clipPath:`inset(0 ${remaining}% 0 0)`};
 if(preset.kind==='wipe-diagonal'){
  const edge=progress*200;
  return {clipPath:edge<=100
   ?`polygon(0 0, ${edge}% 0, 0 ${edge}%)`
   :`polygon(0 0, 100% 0, 100% ${edge-100}%, ${edge-100}% 100%, 0 100%)`};
 }
 if(preset.kind==='open'){
  const half=remaining/2;
  return {clipPath:preset.axis==='x'?`inset(0 ${half}% 0 ${half}%)`:`inset(${half}% 0 ${half}% 0)`};
 }
 if(preset.kind==='iris')return {clipPath:`circle(${progress*50*Math.SQRT2}% at center)`};
 return {};
}

function Visual({visual}:{visual:CompositionVisual}){
 const placement=visual.placement;
 if(!placement)return null;
 const style={position:'absolute' as const,left:`${placement.x*100}%`,top:`${placement.y*100}%`,width:`${placement.w*100}%`,height:`${placement.h*100}%`,objectFit:'contain' as const,objectPosition:'bottom center' as const};
 if(visual.chroma.enabled!==false)return <ChromaMedia src={visual.src} image={visual.image} chroma={visual.chroma} style={style}/>;
 if(visual.image)return <Img src={visual.src} style={style}/>;
 return <Video src={visual.src} muted playsInline style={style}/>;
}

function LayerVisual({layer}:{layer:CompositionSpec['layers'][number]}) {
 const {fps}=useVideoConfig(),time=useCurrentFrame()/fps;
 const look=transformAt(layer,time);
 const mask=layer.mask;
 const maskX=mask?curveValue(mask.x,mask.track||[],time,'x'):0,maskY=mask?curveValue(mask.y,mask.track||[],time,'y'):0;
 const clipPath=mask ? mask.shape==='ellipse'
    ? 'ellipse('+(mask.w*50)+'% '+(mask.h*50)+'% at '+((maskX+mask.w/2)*100)+'% '+((maskY+mask.h/2)*100)+'%)'
    : 'inset('+(maskY*100)+'% '+((1-maskX-mask.w)*100)+'% '+((1-maskY-mask.h)*100)+'% '+(maskX*100)+'%)'
    : undefined;
 const style:CSSProperties={display:'block',maxWidth:'100%',maxHeight:'100%',width:'auto',height:'auto',clipPath};
 return <div data-pro-layer={layer.id} style={{position:'absolute',left:(look.x*100)+'%',top:(look.y*100)+'%',width:(look.scale*100)+'%',height:(look.scale*100)+'%',transform:'translate(-50%,-50%)',opacity:look.opacity,display:'grid',placeItems:'center'}}>
  {layer.chroma?<ChromaMedia src={layer.src+(layer.offset?'#t='+layer.offset:'')} image={layer.image} chroma={{enabled:true,color:layer.keyColor||'#00ff00',similarity:.26,blend:.12}} style={style}/>:layer.image?<Img src={layer.src} style={style}/>:<Video src={layer.src} muted trimBefore={Math.round(layer.offset*fps)} style={style}/>}
 </div>;
}

function AudioEvent({event}:{event:CompositionAudio}){
 const frame=useCurrentFrame(),{fps}=useVideoConfig(),t=frame/fps,length=Math.max(1/fps,event.duration);
 const fadeIn=Math.min(event.fadeIn||0,length/2),fadeOut=Math.min(event.fadeOut||0,length/2);
 const gain=event.volume*curveValue(1,event.mix?.automation||[],t,'gain')*Math.min(1,fadeIn?clamp(t/fadeIn):1,fadeOut?clamp((length-t)/fadeOut):1);
 return <Audio src={event.src} trimBefore={Math.round((event.sourceIn||0)*fps)} durationInFrames={Math.max(1,Math.round(length*fps))} volume={gain} loop={event.loop===true} useWebAudioApi crossOrigin="anonymous"/>;
}

function AudioPlan({events}:{events:CompositionAudio[]}){
 const {fps}=useVideoConfig();
 return <>{events.filter(event=>event.volume>0&&event.duration>0).map(event=><Sequence key={event.id} from={Math.round(event.at*fps)} durationInFrames={Math.max(1,Math.round(event.duration*fps))} premountFor={15}><AudioEvent event={event}/></Sequence>)}</>;
}

export function CompositionRenderer({composition}:{composition:CompositionSpec|null}){
 const frame=useCurrentFrame(),{fps}=useVideoConfig();
 if(!composition)return null;
 return <AbsoluteFill style={{background:'#08090D',color:'#D8DCE3',fontFamily:'Arial',overflow:'hidden'}}>
  {composition.timeline.map(clip=><Sequence key={clip.id} from={clip.fromFrames} durationInFrames={clip.frames} premountFor={20}><ClipLayer clip={clip} voiceMix={composition.voiceMix}/></Sequence>)}
  {composition.visuals.map(visual=><Sequence key={visual.id} from={Math.round(visual.at*fps)} durationInFrames={Math.max(1,Math.round(visual.duration*fps))} premountFor={20}><Visual visual={visual}/></Sequence>)}
  {composition.layers.filter(layer=>layer.at<composition.duration).map(layer=><Sequence key={layer.id} from={Math.round(layer.at*fps)} durationInFrames={Math.max(1,Math.round(Math.min(layer.duration,composition.duration-layer.at)*fps))}><LayerVisual layer={layer}/></Sequence>)}
  <AudioPlan events={composition.audio}/>
  <BrandTitle title={frame<fps*3?composition.captions.title:''} brand={composition.brand}/>
  <GraphicLayer graphics={composition.graphics} brand={composition.brand}/>
  {composition.captions.enabled?<Caption cues={composition.captionTrack} settings={{...composition.captions,subtitle:composition.captions.template,subtitlePosition:composition.captions.position}}/>:null}
 </AbsoluteFill>;
}
