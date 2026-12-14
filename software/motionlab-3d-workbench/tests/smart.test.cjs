// node tests/smart.test.cjs — in-memory pixels only
const test = require('node:test');
const assert = require('node:assert/strict');
const {run, cameraGuide}=require('../src/smart.js');
const fg=require('../src/foreground.js');
const pt=f=>({x:16+8*f,y:48,frame:f});
function options(missing=[],shift=0) {
  return {first:0,last:16,points:[pt(0),pt(1)],size:14,
    readFrame(f){
      const point=pt(f);
      return {canvas:{width:180,height:104},getImageData(x,y,width,height){
        const data=new Uint8ClampedArray(width*height*4);
        for(let j=0,k=0;j<height;j++) for(let i=0;i<width;i++,k+=4){
          const hit=!missing.includes(f) && Math.hypot(x+i+.5-point.x,y+j+.5-point.y-(f>=7?shift:0))<5;
          data[k]=hit?235:19;data[k+1]=data[k+2]=20;data[k+3]=255;
        }
        return {width,height,data};
      }};
    }};
}
test('predict with unequal and decreasing frame numbers',()=>{
  assert.deepEqual(fg.predict(pt(2),pt(5),10),{x:96,y:48});
  assert.deepEqual(fg.predict(pt(12),pt(9),4),{x:48,y:48});
});
test('never replace anchors, verify both sides and stride',async()=>{
  const r=await run({...options(),step:2,points:[pt(6),pt(8)]});
  assert.deepEqual(r.rows.map(p=>p.frame),[0,2,4,10,12,14,16]);
  assert(r.rows.every(p=>Math.abs(p.x-pt(p.frame).x)<.1));
  const reverse=await run({...options(),points:[pt(15),pt(16)],direction:'reverse'});
  assert.equal(reverse.rows.length,15);assert(Math.abs(reverse.rows[0].x-16)<.1);
});
test('do not invent positions under occlusion, then flag recovery',async()=>{
  const r=await run({...options([6,7]),direction:'forward'});
  assert(r.rows.filter(p=>p.frame===6||p.frame===7).every(p=>p.x===undefined));
  assert(r.rows.find(p=>p.frame===8).flags.includes('recovered'));
  const stop=await run({...options([5,6,7,8]),maxGap:2,direction:'forward'});
  assert(stop.rows.at(-1).flags.includes('lost'));
  const jump=await run({...options([],16),direction:'forward'});
  assert(jump.rows.find(p=>p.frame===7).flags.includes('recovered'));
});
test('peer camera follows FPS, height scale, sync offset and support limits',async()=>{
  const camera={scale:200,origin:{py:100},fps:30,syncFrame:5};
  const peer={scale:100,origin:{py:80},fps:15,syncFrame:7,track:[{frame:7,py:50},{frame:8,py:54},{frame:14,py:67}]};
  const guide=cameraGuide(camera,peer);
  assert.equal(guide(5),40);assert.equal(guide(6),44);assert.equal(guide(7),48);
  assert.equal(guide(8),null);assert.equal(guide(4),null);assert.equal(guide(20),null);
  assert.equal(cameraGuide({...camera,scale:null},peer),null);
  const r=await run({...options([5]),guide:f=>f<9?48:65,direction:'forward'});
  assert.equal(r.rows.find(p=>p.frame===5).x,undefined);
  assert(r.rows.find(p=>p.frame===9).flags.includes('height'));
});
test('aborting never changes supplied points',async()=>{
  const controller=new AbortController(),data=options();
  await assert.rejects(run({...data,signal:controller.signal,progress:()=>controller.abort()}),{name:'AbortError'});
  assert.deepEqual(data.points,[pt(0),pt(1)]);
});

test('gradual parallax does not produce permanent height warnings',async()=>{
  const r=await run({...options(),guide:f=>48+3*f});
  assert.equal(r.guided,15);
  assert(r.rows.every(p=>Number.isFinite(p.x) && !p.flags.includes('height')));
  const discontinuity=await run({...options(),guide:f=>f===9?80:48});
  assert(discontinuity.rows.find(p=>p.frame===9).flags.includes('height'));
});
