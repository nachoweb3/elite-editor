import {useCurrentFrame,useVideoConfig} from 'remotion';
import {graphicLook,type Brand,type Graphic} from '../../shared/authoring.mjs';

export function GraphicLayer({graphics,brand}:{graphics:Graphic[];brand:Brand|null}) {
  const frame=useCurrentFrame();
  const {width,height,fps}=useVideoConfig();
  const time=frame/fps;
  return graphics.filter(graphic=>time>=graphic.start&&time<graphic.end).map(graphic=>{
    const look=graphicLook(graphic,brand,width,height);
    const animation=Math.min(.24,(graphic.end-graphic.start)/3);
    const progress=Math.min(1,(time-graphic.start)/animation);
    const opacity=graphic.motion==='none'?1:Math.min(progress,(graphic.end-time)/animation);
    return <div key={graphic.id} style={{position:'absolute',pointerEvents:'none',boxSizing:'border-box',
      left:look.x,top:look.y,width:look.w,height:look.h,padding:look.pad,
      background:look.background,borderLeft:Math.max(2,Math.round(look.pad*.25))+'px solid '+look.accent,
      color:look.text,fontFamily:'caption-'+look.font.id,fontWeight:look.font.weight,opacity,
      transform:graphic.motion==='rise'?'translateY('+Math.round(look.pad*(1-progress))+'px)':undefined,
      display:'flex',flexDirection:'column',justifyContent:'center',overflow:'hidden',whiteSpace:'nowrap',
    }}>
      <div style={{fontSize:look.size,lineHeight:1.1}}>{graphic.title}</div>
      {graphic.detail&&<div style={{fontSize:look.detailSize,color:look.accent,lineHeight:1.2}}>{graphic.detail}</div>}
    </div>;
  });
}
