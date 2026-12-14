/* MotionLab | fixed-camera foreground tracker. No dependencies or network.
 * Consumes RGBA pixels in original video coordinates. For recorded clips only.
 * Keep one instance per view. Coordinates are measured, never extrapolated.
 */
(function (root) {
  'use strict';
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  function predict(a,b,frame){
    const dt=b.frame-a.frame;
    if (!dt) throw Error('Distinct seed frames required');
    const ratio=(frame-b.frame)/dt;
    return {x:b.x+(b.x-a.x)*ratio,y:b.y+(b.y-a.y)*ratio};
  }
  function sampleFrames(first,last){
    if (last-first<2) throw Error('Select at least three frames');
    const n=last-first>=6?7:last-first>=4?5:3;
    return Array.from({length:n},(_,i)=>Math.round(first+(last-first)*i/(n-1)));
  }
  function medianBackground(samples) {
    const count=samples.length;
    if(![3,5,7].includes(count)) throw Error('Invalid sample count');
    const {width,height}=samples[0];
    if(samples.some(s=>s.width!==width||s.height!==height||s.data.length!==width*height*4)) throw Error('Inconsistent frame size');
    const data=new Uint8Array(width*height*3), v=new Uint8Array(count);
    for(let i=0,k=0;i<width*height*4;i++){
      if((i&3)===3) continue;
      for(let j=0;j<count;j++){
        const x=samples[j].data[i];
        let m=j;
        while(m>0 && v[m-1]>x){v[m]=v[m-1]; m--;}
        v[m]=x;
      }
      data[k++]=v[count>>1];
    }
    return {width,height,data};
  }
  // Measure a small colored marker or a bright moving silhouette.
  function measure(ctx,bg,center,mode,size=30,expand=1,guideY=null) {
    if(!['red','bright','contrast'].includes(mode)) throw Error('Unknown foreground mode');
    const {width:W,height:H,data:b}=bg;
    if(ctx.canvas.width!==W||ctx.canvas.height!==H||b.length!==W*H*3)throw Error('Frame size changed');
    const red=mode==='red',contrast=mode==='contrast',diameter=clamp(size,10,120),r=Math.round(diameter*(.65+.9*expand));
    const x0=Math.max(0,Math.round(center.x)-r), y0=Math.max(0,Math.round(center.y)-r);
    const w=Math.min(W,Math.round(center.x)+r+1)-x0,h=Math.min(H,Math.round(center.y)+r+1)-y0;
    if(w<5||h<5)return {ok:false,reason:'outside'};
    const rgba=ctx.getImageData(x0,y0,w,h).data;
    const signal=new Float32Array(w*h);
    const threshold=red?7:contrast?36:26;
    for(let j=0,k=0;j<h;j++) {
      for(let i=0,t=((y0+j)*W+x0)*3;i<w;i++,t+=3,k++){
        const p=k*4,R=rgba[p],G=rgba[p+1],B=rgba[p+2];
        const dr=R-b[t],dg=G-b[t+1],db=B-b[t+2];
        // Subtract static chroma. Positive red excess survives moderate motion blur.
        let val=contrast ? Math.max(Math.abs(dr),Math.abs(dg),Math.abs(db)) : red ? (dr-dg)*.78+(dr-db)*.22+clamp(-dg*.23,-3,8)
                    : Math.min((dr+dg+db)/3, (Math.min(R,G,B)-104)*1.9);
        if(red){
          // Large achromatic changes often come from hands and other foreground objects.
          if ((Math.max(dr,dg,db)>46 || Math.min(dr,dg,db)<-100) && (R-G<55 || R-B<42)) continue;
        }else if(!contrast && (Math.max(R,G,B)-Math.min(R,G,B)>53 || Math.min(R,G,B)<146)) continue;
        if(val>=threshold)signal[k]=Math.min(val,red?42:100);
      }
    }
    const stack=new Int32Array(w*h), seen=new Uint8Array(w*h), candidates=[];
    for(let i=0;i<signal.length;i++){
      if(seen[i]||!signal[i])continue;
      let n=1,area=0,sx=0,sy=0,mass=0,rawMass=0,peak=0;
      stack[0]=i;seen[i]=1;
      while(n){
        const id=stack[--n],x=id%w,y=(id-x)/w,s=signal[id];
        // Intensity is less reliable for white silhouettes than chroma.
        // Gradually downweight warm background touching the moving object.
        const t=id*4;
        const warm=(rgba[t]-rgba[t+1])*.65+(rgba[t]-rgba[t+2])*.35;
        const weight=contrast?Math.sqrt(s):red?s:Math.sqrt(s)/(1+Math.pow(Math.max(0,warm-12)/15,4));
        rawMass+=red?s:Math.sqrt(s);area++;peak=Math.max(peak,s);mass+=weight;sx+=x*weight;sy+=y*weight;
        for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++){
          for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
            const p=yy*w+xx;
            if(!seen[p]&&signal[p]){seen[p]=1;stack[n++]=p}
          }
        }
      }
      if(area<(red?7:20)||area>diameter*diameter*(red?1.35:2.8)||peak<threshold*1.25)continue;
      const x=x0+sx/mass+.5, y=y0+sy/mass+.5;
      const dist=Math.hypot(x-center.x,y-center.y);
      if(dist>diameter*.9*expand)continue;
      // The synchronized camera can rank actual components, never supply a point.
      const penalty=Number.isFinite(guideY)?Math.min(3,.5*((y-guideY)/(.32*diameter))**2):0;
      const rank=Math.log(rawMass)-.5*(dist/(diameter*.29*Math.sqrt(expand)))**2-penalty;
      candidates.push({x,y,area,dist,rank,peak});
    }
    candidates.sort((a,b)=>b.rank-a.rank);
    if(!candidates.length) return {ok:false,reason:'weak'};
    const best=candidates[0],second=candidates[1];
    if(!red && second){
      // Two disconnected bright wings may straddle the centre when part of
      // the shape moves over a similar background. Keep the actual pixels.
      let mass=0,sx=0,sy=0,area=0;
      for(const c of candidates){
        if(Math.hypot(c.x-best.x,c.y-best.y)>diameter || c.dist>diameter*.58 || c.area<best.area*.13) continue;
        mass+=c.area;sx+=c.x*c.area;sy+=c.y*c.area;area+=c.area;
      }
      if(area>best.area && Math.hypot(sx/mass-center.x,sy/mass-center.y)<best.dist){
        return {ok:true,x:sx/mass,y:sy/mass,area,dist:Math.hypot(sx/mass-center.x,sy/mass-center.y),split:true};
      }
    }
    if(second && best.rank-second.rank<.32 && Math.hypot(best.x-second.x,best.y-second.y)>diameter*.35)
      return {ok:false,reason:'ambiguous'};
    return {ok:true,...best};
  }
  const api={measure,predict,sampleFrames,medianBackground};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.MotionLabForeground=api;
})(globalThis);
