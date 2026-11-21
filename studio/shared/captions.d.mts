export type CaptionSettings = {
  subtitle?: string;
  subtitlePosition?: string;
  captionFont?: string;
  captionMode?: string;
  captionAccent?: string;
  captionScale?: number;
};
export type CaptionFont = {id:string; family:string; weight:number; assFamily:string};
export type CaptionPreset = {
  id:string; label:string; font:string; color:string; accent:string; mode:string;
  upper:boolean; animation:string; outline:number;
};
export type CaptionAppearance = Omit<CaptionPreset,'font'> & {
  font:CaptionFont; size:number; top:boolean; margin:number; side:number;
};
export type CaptionWord = {word:string; start:number; end:number; estimated?:boolean};
export type CaptionCue = {start:number; end:number; words:CaptionWord[]};
export const CAPTION_FONTS: CaptionFont[];
export const CAPTION_PRESETS: CaptionPreset[];
export function captionAppearance(settings:CaptionSettings, width:number, height:number):CaptionAppearance;
export function captionCues(words:CaptionWord[]):CaptionCue[];
export function activeCaptionWord(cue:CaptionCue,time:number):number;
export function captionText(word:CaptionWord,appearance:CaptionAppearance):string;
