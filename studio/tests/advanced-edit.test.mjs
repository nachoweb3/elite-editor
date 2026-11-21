import test from 'node:test';
import assert from 'node:assert/strict';
import {buildComposition} from '../shared/composition.mjs';
import {editDuration,normalizeLayer,sourceToTime,timeToSource,transformAt} from '../shared/advanced-edit.mjs';
import {audioEffects,correlateAudio,keyExpression} from '../server/advanced-edit.mjs';

test('speed ramps preserve source-to-timeline mapping and keep captions on recorded words',()=>{
 const clip={id:'take',sourceId:'camera',start:2,end:8,speed:{first:1,last:2}};
 const duration=editDuration(clip);
 assert(duration>3&&duration<6);
 for(const t of [2,2.5,3,5.75,7.9,8])assert(Math.abs(timeToSource(clip,sourceToTime(clip,t))-t)<1e-8);
 const project={id:'camera',media:{width:640,height:360,duration:10},settings:{subtitles:true},clips:[clip],
  transcript:[{words:[{word:'Prueba',start:5,end:5.5}]}]};
 const composition=buildComposition(project);
 assert.equal(composition.duration,duration);
 assert.equal(composition.words[0].start,sourceToTime(clip,5));
});

test('a camera change takes caption times from the retained master audio',()=>{
 const camera={id:'main',media:{width:640,height:360,duration:8,audio:true},transcript:[{words:[{word:'Master',start:2.5,end:3}]}]};
 const project={...camera,settings:{subtitles:true},clips:[{id:'switch',sourceId:'other',start:4,end:6,audio:{sourceId:'main',start:2}}]};
 const output=buildComposition(project,{sources:[{id:'other',media:project.media,transcript:[]}]});
 assert.equal(output.timeline[0].cameraAudio.start,2);
 assert.equal(output.words[0].start,.5);
 assert.equal(output.words[0].word,'Master');
});

test('layer transforms interpolate continuously and mask points are normalized',()=>{
 const layer=normalizeLayer({id:'one',input:'asset',sourceId:'9d2964ba-13ba-4be7-93f9-846bb9647338',at:1,duration:5,name:'Recorte',
  keys:[{at:0,x:0},{at:4,x:1,ease:'smooth'}],mask:{x:0,y:.2,w:.4,h:.5,shape:'ellipse',track:[{at:0,x:0,y:.2},{at:.25,x:.1,y:.2}]}});
 assert.equal(transformAt(layer,1).x,.15625);
 assert.equal(transformAt(layer,2).x,.5);
 assert.match(keyExpression(.5,layer.keys,'x'),/if\(lt/);
 assert.equal(layer.mask.track.length,2);
});

test('audio synchronization finds the correct offset and rejects an ambiguous signal',()=>{
 const source=Array.from({length:420},(_,i)=>Math.sin(i*i*.51)+Math.cos(i*.041));
 const shifted=[...Array(25).fill(0),...source];
 const result=correlateAudio(source,shifted,100);
 assert.equal(result.offset,.5);
 assert.throws(()=>correlateAudio(Array(300).fill(-60),Array(300).fill(-60),40),/coincidencia/);
 assert(audioEffects({low:1,mid:1,high:1,threshold:-9,ratio:2,automation:[{at:0,gain:1}]}).some(filter=>filter.startsWith('acompressor')));
});
