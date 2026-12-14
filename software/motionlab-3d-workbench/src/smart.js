/* Offline foreground tracking for MotionLab. Never fill gaps with predictions. */
(function (root) {
  'use strict';
  const commonJS = typeof module !== 'undefined' && module.exports;
  const fg = commonJS ? require('./foreground.js') : root.MotionLabForeground;
  const sorted = points => [...points].sort((a,b) => a.frame-b.frame);

  // Compare height in metres, at the same physical time. A guide is not a measurement.
  function cameraGuide(own, peer) {
    if (![own,peer].every(v => v.origin && Number.isFinite(v.origin.py) &&
        v.fps > 0 && v.scale > 0 && Number.isFinite(v.syncFrame)) || peer.track.length < 2) return null;
    const points = sorted(peer.track);
    return function (frame) {
      const time = (frame-own.syncFrame)/own.fps;
      const f = time*peer.fps + peer.syncFrame;
      let l=0, r=points.length;
      while(l<r) {
        const m=(l+r)>>1;
        if(points[m].frame < f) l=m+1; else r=m;
      }
      let y;
      const a=points[l-1], b=points[l];
      if (b && Math.abs(f-b.frame)<1e-6) y=b.py;
      else if (a && Math.abs(f-a.frame)<1e-6) y=a.py;
      else if (a && b && b.frame-a.frame<=2) y=a.py+(b.py-a.py)*(f-a.frame)/(b.frame-a.frame);
      else return null;
      return own.origin.py - (peer.origin.py-y)*own.scale/peer.scale;
    };
  }

  async function run({first,last,readFrame,points,mode='red',size=30,step=1,
                      direction='both',maxGap=4,guide=null,signal,progress}) {
    if(![first,last,step,maxGap,size].every(Number.isSafeInteger) || first<0 || last-first<2 ||
       step<1 || maxGap<0 || maxGap>30 || size<10 || size>120 ||
       !['forward','reverse','both'].includes(direction)) throw Error('Invalid range or settings');
    const anchors=sorted(points.filter(p => p.frame>=first && p.frame<=last));
    const fixed=new Map(anchors.map(p=>[p.frame,p]));
    if (fixed.size<2 || fixed.size!==anchors.length) throw Error('Two distinct anchors required');
    const read=async (frame,phase)=>{
      signal?.throwIfAborted();
      progress?.(frame,phase);
      const ctx=await readFrame(frame);
      signal?.throwIfAborted();
      if(!ctx?.canvas?.width || !ctx.canvas.height) throw Error('Missing frame '+frame);
      return ctx;
    };
    const samples=[];
    for(const frame of fg.sampleFrames(first,last)){
      const ctx=await read(frame,'background');
      samples.push(ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height));
    }
    const bg=fg.medianBackground(samples);
    samples.length=0;
    if(anchors.some(p=>!Number.isSafeInteger(p.frame) ||
        !(p.x>=0 && p.y>=0 && p.x<bg.width && p.y<bg.height))) throw Error('Invalid anchor');
    // Correct a constant difference between the two independently marked origins.
    const offsets=guide ? anchors.map(p=>{
      const y=guide(p.frame);
      return Number.isFinite(y)?p.y-y:null;
    }).filter(Number.isFinite).sort((a,b)=>a-b) : [];
    const bias=offsets.length ? (offsets[(offsets.length-1)>>1]+offsets[offsets.length>>1])/2 : 0;
    const grid=new Set(fixed.keys());
    for(let i=first;i<=last;i+=step) grid.add(i);
    const frames=[...grid].sort((a,b)=>a-b);
    const guided=new Set();
    async function pass(reverse,initial) {
      const rows=new Map(), sequence=reverse?[...frames].reverse():frames;
      const seed=reverse?[...initial].reverse():initial;
      let b=seed[0], a=seed[1], misses=0, lastArea=null;
      for(const frame of sequence) {
        signal?.throwIfAborted();
        if(reverse ? frame>=b.frame : frame<=b.frame) continue;
        if(fixed.has(frame)){
          a=b; b=fixed.get(frame); misses=0; lastArea=null;
          continue;
        }
        if(misses>maxGap){
          rows.set(frame,{frame,flags:['lost']});
          continue;
        }
        const ctx=await read(frame,reverse?'reverse':'forward');
        const center=fg.predict(a,b,frame);
        const height=guide?.(frame);
        let y=Number.isFinite(height)?height+bias:null;
        // Independent camera perspective changes the height difference along
        // a trajectory. Estimate its local trend only from already measured
        // positions. Never use the candidate under test to predict itself.
        if (y!==null) {
          const hb=guide(b.frame), ha=guide(a.frame);
          if (Number.isFinite(hb)) {
            const offset=b.y-hb;
            const trend=Number.isFinite(ha)
              ? (offset-(a.y-ha))*(frame-b.frame)/(b.frame-a.frame) : 0;
            y=height+offset+Math.max(-size*.45,Math.min(size*.45,trend*.65));
          }
        }
        if(y!==null) guided.add(frame);
        let result=fg.measure(ctx,bg,center,mode,size,1,y);
        let recovered=misses>0;
        if(!result.ok && result.reason!=='ambiguous' && maxGap>0){
          const wider=Math.min(4,1.8+.55*misses);
          const retry={x:center.x,y:y!==null && Math.abs(y-center.y)<4*size ? y : center.y};
          result=fg.measure(ctx,bg,retry,mode,size,wider,y);
          recovered=true;
        }
        if(!result.ok){
          misses++;
          rows.set(frame,{frame,flags:[result.reason]});
          continue;
        }
        const flags=[];
        if(recovered) flags.push('recovered');
        if(Math.hypot(result.x-center.x,result.y-center.y)>size*.47) flags.push('jump');
        if(lastArea && (result.area>lastArea*3 || result.area*3<lastArea)) flags.push('area');
        if(y!==null && Math.abs(y-result.y)>size*.58) flags.push('height');
        const point={frame,x:result.x,y:result.y,flags};
        rows.set(frame,point);
        lastArea=result.area;
        a=b; b=point; misses=0;
      }
      return rows;
    }
    const forward=direction==='reverse'?new Map():await pass(false,anchors);
    const backSeeds=sorted([...anchors,...[...forward.values()].filter(p=>Number.isFinite(p.x))]);
    const reverse=direction==='forward'?new Map():await pass(true,backSeeds);
    const rows=[];
    for(const frame of frames){
      const f=forward.get(frame), r=reverse.get(frame);
      if(!f && !r) continue;
      const fm=Number.isFinite(f?.x), rm=Number.isFinite(r?.x);
      const pick=fm?f:rm?r:(f||r);
      const flags=new Set(pick.flags);
      if(fm && rm){
        if(Math.hypot(f.x-r.x,f.y-r.y)>Math.max(3,.18*size)) flags.add('disagree');
        for(const reason of r.flags) flags.add(reason);
      }else if(f && r && (fm||rm)) flags.add('single');
      rows.push({...pick,flags:[...flags]});
    }
    return {rows,guided:guided.size};
  }
  const api={run,cameraGuide};
  if(commonJS) module.exports=api; else root.MotionLabSmart=api;
})(globalThis);
