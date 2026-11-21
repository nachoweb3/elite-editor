// One catalogue and cue clock for the monitor, sidecars, and the FFmpeg render.
export const CAPTION_FONTS = [
  ['anton', 'Anton', 400], ['archivoblack', 'Archivo Black', 400],
  ['bebasneue', 'Bebas Neue', 400], ['barlowcondensed', 'Barlow Condensed', 800, 'Barlow Condensed ExtraBold'],
  ['alfaslabone', 'Alfa Slab One', 400], ['dmserifdisplay', 'DM Serif Display', 400],
  ['instrumentserif', 'Instrument Serif', 400], ['kanit', 'Kanit', 700],
  ['poppins', 'Poppins', 800, 'Poppins ExtraBold'], ['lexend', 'Lexend', 400],
  ['spacegrotesk', 'Space Grotesk', 300, 'Space Grotesk Light'], ['ibmplexmono', 'IBM Plex Mono', 700],
  ['rakkas', 'Rakkas', 400], ['chivo', 'Chivo', 500, 'Chivo Medium'],
  ['passionone', 'Passion One', 700], ['righteous', 'Righteous', 400],
  ['syne', 'Syne', 400], ['youngserif', 'Young Serif', 400],
].map(([id, family, weight, assFamily]) => ({id, family, weight, assFamily:assFamily || family}));

export const CAPTION_PRESETS = [
  {id:'Tutorial', label:'YouTube limpio', font:'lexend', color:'#ffffff', accent:'#ffe251', mode:'phrase', upper:false, animation:'none', outline:.055},
  {id:'Viral', label:'Reel pop', font:'anton', color:'#ffffff', accent:'#ffe251', mode:'word', upper:true, animation:'pop', outline:.065},
  {id:'Cinematic', label:'Editorial', font:'dmserifdisplay', color:'#fff0db', accent:'#ffd8a1', mode:'phrase', upper:false, animation:'fade', outline:.035},
  {id:'Dark Future', label:'Neón', font:'righteous', color:'#f3f2ff', accent:'#5dfff2', mode:'word', upper:true, animation:'fade', outline:.07},
  {id:'Punch', label:'Impacto', font:'archivoblack', color:'#ffffff', accent:'#ff82b8', mode:'word', upper:true, animation:'pop', outline:.075},
  {id:'Mono', label:'Terminal', font:'ibmplexmono', color:'#e7ffe9', accent:'#9ff189', mode:'word', upper:false, animation:'none', outline:.06},
  {id:'Magazine', label:'Revista', font:'youngserif', color:'#ffefd1', accent:'#ffc09f', mode:'word', upper:false, animation:'fade', outline:.045},
  {id:'Minimal', label:'Documental', font:'chivo', color:'#ffffff', accent:'#a4d5ff', mode:'phrase', upper:false, animation:'fade', outline:.055},
];

export function captionAppearance(settings, width, height) {
  const preset = CAPTION_PRESETS.find(item => item.id === settings.subtitle) || CAPTION_PRESETS[0];
  const font = CAPTION_FONTS.find(item => item.id === settings.captionFont) ||
    CAPTION_FONTS.find(item => item.id === preset.font);
  const portrait = height > width;
  const size = Math.round(Math.min(width, height) * (portrait ? .062 : .049) * (settings.captionScale ?? 1));
  const top = settings.subtitlePosition === 'top';
  return {
    ...preset, font,
    accent: settings.captionAccent || preset.accent,
    mode: settings.captionMode || preset.mode,
    outline: Math.max(1, Math.round(size * preset.outline)),
    size, top, margin: Math.round(height * (top ? .09 : portrait ? .22 : .10)),
    side: Math.round(width * (portrait ? .105 : .08)),
  };
}

export function captionCues(words) {
  const cues = [];
  let group = [];
  let length = 0;
  const flush = () => {
    if (!group.length) return;
    cues.push({start:group[0].start, end:Math.max(...group.map(word => word.end)), words:group});
    group = [];
    length = 0;
  };
  for (const word of words) {
    const text = word.word?.trim();
    if (!text || !Number.isFinite(word.start) || !Number.isFinite(word.end) || word.end <= word.start) continue;
    const previous = group.at(-1);
    if (previous && (group.length >= 6 || length + text.length + 1 > 42 ||
      word.start - previous.end > .55 || /[.!?…][”"»)]?$/u.test(previous.word))) flush();
    group.push({...word, word:text});
    length += text.length + 1;
  }
  flush();
  return cues.map((cue, index) => ({...cue, end:Math.min(cue.end, cues[index + 1]?.start ?? Infinity)}))
    .filter(cue => cue.end > cue.start);
}

export function activeCaptionWord(cue, time) {
  for (let index = cue.words.length - 1; index >= 0; index--) {
    const word = cue.words[index];
    if (!word.estimated && time >= word.start && time < word.end) return index;
  }
  return -1;
}

export function captionText(word, appearance) {
  return appearance.upper ? word.word.toLocaleUpperCase() : word.word;
}
