import {brandWordmark,formatCaptionFile,graphicLook} from '../shared/authoring.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {CAPTION_FONTS,activeCaptionWord, captionAppearance, captionCues, captionText} from '../shared/captions.mjs';

export function remapWords(segments, clips) {
  const words = [];
  let offset = 0;
  for (const clip of clips.filter(clip => clip.enabled)) {
    for (const segment of segments) {
      const tokens = segment.words?.length ? segment.words : [
        {start:segment.start, end:segment.end, word:segment.text, estimated:true},
      ];
      for (const word of tokens) {
        const start = Math.max(clip.start, word.start);
        const end = Math.min(clip.end, word.end);
        if (end > start + .005) words.push({...word, start:start - clip.start + offset, end:end - clip.start + offset});
      }
    }
    offset += clip.end - clip.start;
  }
  return words;
}

export function cues(words) {
  return captionCues(words).map(cue => cue.words);
}

function stamp(time, ass = false) {
  const units = Math.max(0, Math.round(time * (ass ? 100 : 1000)));
  const base = ass ? 100 : 1000;
  const seconds = Math.floor(units / base);
  return `${String(Math.floor(seconds / 3600)).padStart(ass ? 1 : 2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}${ass ? '.' : ','}${String(units % base).padStart(ass ? 2 : 3, '0')}`;
}

export function srt(words, track = captionCues(words)) {
  return formatCaptionFile(track);
}

export function escapeAss(text) {
  return String(text).replace(/\\/g, '＼').replace(/[{}]/g, '').replace(/[\r\n]+/g, ' ');
}

function assColor(hex) {
  const [, red, green, blue] = /^#([a-f0-9]{2})([a-f0-9]{2})([a-f0-9]{2})$/i.exec(hex) ||
    [null, 'ff', 'ff', 'ff'];
  return `&H${blue}${green}${red}&`;
}

function animatedWords(cue, appearance) {
  const text = word => captionText(word, appearance).split(/\r?\n/).map(escapeAss).join('\\N');
  if (appearance.mode !== 'word') return cue.words.map(text).join(' ');
  const time = seconds => Math.round(seconds * 100) * 10;
  const start = time(cue.start);
  const boundaries = [...new Set([cue.start, ...cue.words.flatMap(word => [word.start, word.end])])]
    .filter(value => time(value) < time(cue.end)).sort((a, b) => a - b);
  return cue.words.map((word, index) => {
    let active = false;
    let tags = '';
    for (const boundary of boundaries) {
      const next = activeCaptionWord(cue, boundary) === index;
      if (next === active) continue;
      const ms = Math.max(0, time(boundary) - start);
      const color = `\\1c${assColor(next ? appearance.accent : appearance.color)}`;
      tags += ms === 0 ? color : `\\t(${ms - 1},${ms},${color})`;
      active = next;
    }
    return `{\\1c${assColor(appearance.color)}${tags}}${text(word)}`;
  }).join(' ');
}

function captionSettings(settings) {
  const brand=settings.authoring?.brand;
  return brand?.applyCaptions ? {...settings,captionFont:brand.font,captionAccent:brand.accent} : settings;
}

export async function stageCaptionFont(directory, settings, graphics = []) {
  const fonts = path.join(directory,'fonts');
  await fs.mkdir(fonts,{recursive:true});
  const used = new Set();
  if (settings.subtitles) used.add(captionAppearance(captionSettings(settings),1920,1080).font.id);
  if (settings.authoring?.brand) used.add(settings.authoring.brand.font);
  if (graphics.length) used.add(graphicLook(graphics[0],settings.authoring?.brand,1920,1080).font.id);
  await Promise.all(CAPTION_FONTS.filter(font=>used.has(font.id)).map(font=>
    fs.copyFile(new URL('../resources/caption-fonts/'+font.id+'/font.ttf',import.meta.url),path.join(fonts,font.id+'.ttf'))));
}

function graphicEvents(graphic, brand, width, height, duration) {
  const end=Math.min(graphic.end,duration);
  if (stamp(end,true) === stamp(graphic.start,true) || end <= graphic.start) return '';
  const look=graphicLook(graphic,brand,width,height);
  const fade=Math.min(240,Math.round((end-graphic.start)*1000/3));
  const base=`Dialogue: 2,${stamp(graphic.start,true)},${stamp(end,true)},Caption,,0,0,0,,`;
  const event=(x,y,tags,body)=>{
    const position=graphic.motion==='rise' ? `\\move(${x},${y+look.pad},${x},${y},0,${fade})` : `\\pos(${x},${y})`;
    return `${base}{\\an7\\q2\\bord0\\shad0${position}${graphic.motion==='none' ? '' : `\\fad(${fade},${fade})`}${tags}}${body}\n`;
  };
  const rect=(w,h)=>`m 0 0 l ${w} 0 ${w} ${h} 0 ${h}`;
  const textTags=`\\fn${look.font.assFamily}\\b${look.font.weight}`;
  const titleHeight=look.size*1.1,detailHeight=graphic.detail ? look.detailSize*1.2 : 0;
  const textY=Math.round(look.y+(look.h-titleHeight-detailHeight)/2);
  const left=look.x+look.pad;
  return event(look.x,look.y,`\\1c${assColor(look.background)}\\p1`,rect(look.w,look.h))+
    event(look.x,look.y,`\\1c${assColor(look.accent)}\\p1`,rect(Math.max(2,Math.round(look.pad*.25)),look.h))+
    event(left,textY,`${textTags}\\fs${look.size}\\1c${assColor(look.text)}`,escapeAss(graphic.title))+
    (graphic.detail ? event(left,Math.round(textY+titleHeight),`${textTags}\\fs${look.detailSize}\\1c${assColor(look.accent)}`,escapeAss(graphic.detail)) : '');
}

export function ass(words, settings, width, height, duration, {track = captionCues(words), graphics = [], brand = settings.authoring?.brand} = {}) {
  const look = captionAppearance(captionSettings(settings), width, height);
  const legacySize = Math.round(width * (width > height ? .035 : .055));
  const captionColor = `&H00${assColor(look.color).slice(2, -1)}`;
  const position = look.top ? 8 : 2;
  const wordmark = brand ? brandWordmark(width,height) : {left:Math.round(width*.06),top:Math.round(height*.035),size:Math.round(legacySize*.55),spacing:2};
  const brandFace = CAPTION_FONTS.find(font=>font.id===brand?.font);
  const brandColor = brand ? '&H00'+assColor(brand.text).slice(2,-1) : '&H00E3DCD8';
  let text = `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,${look.font.assFamily},${look.size},${captionColor},${captionColor},&H00100B08,&H78000000,0,0,0,0,100,100,0,0,1,${look.outline},${Math.max(1, Math.round(look.outline * .7))},${position},${look.side},${look.side},${look.margin},1
Style: Title,Arial,${legacySize},&H00F020A0,&H00FFFFFF,&H000D0908,&H800D0908,-1,0,0,0,100,100,0,0,1,${Math.max(1,Math.round(width/360))},1,8,${Math.round(width*.07)},${Math.round(width*.07)},${Math.round(height*(settings.subtitle==='Tutorial'?.04:.13))},1
Style: Brand,${brandFace?.assFamily || 'Arial'},${wordmark.size},${brandColor},${brandColor},&H000D0908,&H800D0908,-1,0,0,0,100,100,${wordmark.spacing},0,1,1,0,7,${wordmark.left},30,${wordmark.top},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
  if (settings.subtitles) {
    for (const cue of track) {
      if (stamp(cue.start,true) === stamp(cue.end,true)) continue;
      const fade = Math.min(85, Math.round((cue.end - cue.start) * 250));
      const animation = look.animation === 'pop' ? '\\fscx90\\fscy90\\t(0,120,\\fscx100\\fscy100)' :
        look.animation === 'fade' ? `\\fad(${fade},${fade})` : '';
      text += `Dialogue: 3,${stamp(cue.start,true)},${stamp(cue.end,true)},Caption,,0,0,0,,{\\b${look.font.weight}${animation}}${animatedWords(cue, look)}\n`;
    }
  }
  for (const graphic of graphics) text += graphicEvents(graphic,brand,width,height,duration);
  text += `Dialogue: 0,0:00:00.00,${stamp(duration,true)},Brand,,0,0,0,,${brandFace ? `{\\b${brandFace.weight}}` : ''}${escapeAss(brand?.name || 'NACHO / WEB3')}\n`;
  if (settings.title) text += `Dialogue: 4,0:00:00.00,${stamp(Math.min(3,duration),true)},Title,,0,0,0,,{\\fad(150,250)}${escapeAss(settings.title)}\n`;
  return text;
}
