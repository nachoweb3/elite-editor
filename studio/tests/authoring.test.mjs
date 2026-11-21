import test from 'node:test';
import assert from 'node:assert/strict';
import {buildComposition} from '../shared/composition.mjs';
import {graphicLook,normalizeAuthoring,normalizeReference,parseCaptionFile,referenceCuts,resolveCaptionTrack,DEFAULT_BRAND} from '../shared/authoring.mjs';
import {ass,srt} from '../server/subtitles.mjs';
import {validateSettings} from '../server/core.mjs';

test('imports SRT/VTT with multline text and treats manual cues as untimed words',()=>{
  const authored=parseCaptionFile('WEBVTT\n\nNOTE a --> b\nComment\n\n00:01.100 --> 00:02.300 align:start\n<i>Tu voz</i>\nAquí\n');
  const track=resolveCaptionTrack([{word:'Otra',start:0,end:.9}],{captions:authored},2);
  assert.equal(track.length,1);
  assert.equal(track[0].text,'Tu voz\nAquí');
  assert.equal(track[0].end,2);
  assert(track[0].words[0].estimated);
  assert.equal(srt([],track),'1\n00:00:01,100 --> 00:00:02,000\nTu voz\nAquí\n');
  assert.match(ass([],{subtitles:true},1920,1080,2,{track}),/Tu voz\\NAquí/);
  assert.deepEqual(resolveCaptionTrack([{word:'Otra',start:0,end:.9}],{captions:[]},2),[]);
});

test('validates disjoint blocks and safe branding/annotations on server settings',()=>{
  const a={id:'a',start:1,end:2,text:'Primero',words:[]};
  assert.throws(()=>normalizeAuthoring({captions:[a,{...a,id:'b',start:1.5}]}),/solapan/);
  assert.throws(()=>normalizeAuthoring({captions:[a,a]}),/repetido/);
  assert.throws(()=>validateSettings({authoring:{brand:{...DEFAULT_BRAND,font:'x,\\N'}}}),/Fuente/);
  assert.throws(()=>normalizeAuthoring({notes:[{id:'n',at:1,x:.5,y:0,x2:.1,y2:.4,revision:3,text:'A'}]}),/posición/);
});

test('the same authoring data drives monitor and FFmpeg while notes stay out of rendering',()=>{
  const authoring=normalizeAuthoring({
    captions:[{id:'c',start:.4,end:1.5,text:'Introducción corregida',words:[]}],
    graphics:[{id:'g',start:.3,end:2,kind:'lower',motion:'rise',title:'Escena uno',detail:'Nombre y cargo'}],
    notes:[{id:'n',at:1,x:.2,y:.3,x2:.5,y2:.6,revision:3,text:'Revisar esta zona',resolved:false}],
    brand:{...DEFAULT_BRAND,name:'Estudio de ejemplo',font:'bebasneue',applyCaptions:true},
  });
  const settings=validateSettings({subtitles:true,subtitle:'Viral',authoring});
  const composition=buildComposition({id:'project',media:{width:640,height:360,duration:5},clips:[{id:'clip',start:0,end:5}],settings});
  assert.equal(composition.captionTrack[0].text,'Introducción corregida');
  assert.equal(composition.captions.captionFont,'bebasneue');
  assert.equal(composition.brand.name,'Estudio de ejemplo');
  assert(!Object.hasOwn(composition,'notes'));
  const portrait=graphicLook(composition.graphics[0],composition.brand,1080,1920);
  assert(portrait.y + portrait.h < 1920 * .70,'el rótulo debe quedar sobre la zona de subtítulos verticales');
  const output=ass([],settings,640,360,5,{track:composition.captionTrack,graphics:composition.graphics});
  assert.match(output,/Style: Caption,Bebas Neue/);
  assert.match(output,/INTRODUCCIÓN CORREGIDA/);
  assert.match(output,/Escena uno/);
  assert.match(output,/\\move\(/);
  assert.match(output,/Estudio de ejemplo/);
  assert.doesNotMatch(output,/Revisar esta zona/);
});

test('a reference applies relative cut timing and transitions without dropping any source frames',()=>{
  const reference=normalizeReference({version:1,name:'Guía',duration:4,beats:[{at:1,transition:'none'},{at:2.5,transition:'fadeblack'}]});
  const source=[{id:'a',start:4,end:8},{id:'b',start:10,end:14}];
  let n=1;
  const result=referenceCuts(reference,source,()=>String(n++));
  assert.deepEqual(result.map(c=>[c.start,c.end,c.transitionIn]),[[4,6,undefined],[6,8,'none'],[10,11,undefined],[11,14,'fadeblack']]);
  assert.equal(new Set(result.map(c=>c.id)).size,4);
  assert.equal(result.reduce((total,c)=>total+c.end-c.start,0),8);
});
