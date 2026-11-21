import {useCurrentFrame,useVideoConfig} from 'remotion';
import {activeCaptionWord,captionAppearance,captionText,type CaptionSettings,type CaptionCue} from '../../shared/captions.mjs';
import './captions.css';

export function Caption({cues,settings}:{cues:CaptionCue[];settings:CaptionSettings}) {
  const frame = useCurrentFrame();
  const {fps,width,height} = useVideoConfig();
  const time = frame / fps;
  const look = captionAppearance(settings,width,height);

  let low = 0, high = cues.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (cues[middle].end <= time) low = middle + 1;
    else high = middle;
  }

  const cue = cues[low];
  if (!cue || time < cue.start) return null;
  const active = look.mode === 'word' ? activeCaptionWord(cue,time) : -1;
  const elapsed = time - cue.start;
  const fade = Math.min(.085,(cue.end - cue.start) / 4);
  const opacity = look.animation === 'fade' ? Math.min(1,elapsed / fade,(cue.end - time) / fade) : 1;
  const scale = look.animation === 'pop' ? .9 + .1 * Math.min(1,elapsed / .12) : 1;
  return (
    <div data-caption-cue style={{
      position:'absolute',left:look.side,right:look.side,
      [look.top ? 'top' : 'bottom']:look.margin,
      fontFamily:'caption-' + look.font.id + ', Arial, sans-serif',fontWeight:look.font.weight,
      fontSize:look.size,textAlign:'center',lineHeight:1.15,overflowWrap:'anywhere',whiteSpace:'pre-line',
      paintOrder:'stroke fill',WebkitTextStroke:look.outline * 2 + 'px #080b10',
      textShadow:'0 ' + look.outline + 'px ' + look.outline * 2 + 'px #000c',
      transform:'scale(' + scale + ')',transformOrigin:look.top ? 'center top' : 'center bottom',opacity,
      pointerEvents:'none',
    }}>
      {cue.words.map((word,index) => <span key={index} style={{color:index === active ? look.accent : look.color}}>
        {index ? ' ' : ''}{captionText(word,look)}
      </span>)}
    </div>
  );
}
