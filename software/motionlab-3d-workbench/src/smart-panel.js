// Shared review surface. The project remains untouched until Apply.
(function () {
  'use strict';
  function makeReader({urls,src,fps}) {
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const video=urls.length ? null : document.createElement('video');
    if(video){ video.muted=true; video.preload='auto'; video.src=src; }
    const wait=event=>new Promise((resolve,reject)=>{
      const finish=err=>{
        clearTimeout(timer);
        video.removeEventListener(event,ok);
        video.removeEventListener('error',fail);
        err ? reject(err) : resolve();
      };
      const ok=()=>finish(), fail=()=>finish(Error('Video decode failed'));
      const timer=setTimeout(fail,15000);
      video.addEventListener(event,ok);
      video.addEventListener('error',fail);
    });
    async function read(frame){
      let image;
      if(video){
        if(video.readyState<2) await wait('loadeddata');
        const time=Math.min((frame+.1)/fps,Math.max(0,video.duration-.0001));
        if(video.seeking || Math.abs(video.currentTime-time)>.00001){
          video.currentTime=time;
          await wait('seeked');
        }
        image=video;
      }else{
        image=new Image();
        image.src=urls[frame];
        await image.decode();
      }
      const w=image.naturalWidth || image.videoWidth, h=image.naturalHeight || image.videoHeight;
      if(!w || !h) throw Error('Empty frame');
      if(canvas.width!==w || canvas.height!==h){canvas.width=w; canvas.height=h;}
      ctx.drawImage(image,0,0);
      return ctx;
    }
    return {read,close(){
      if(video){ video.removeAttribute('src'); video.load(); }
      canvas.width=canvas.height=1;
    }};
  }

  function open(config){
    if(document.querySelector('dialog.ml-smart[open]')) return;
    const {en,current,first,last,step,points,guide,peer,commit}=config;
    const tr=(zh,eng)=>en?eng:zh;
    const reasons={
      jump:tr('位置突變','Large displacement'), area:tr('面積突變','Area changed'),
      outside:tr('超出畫面','Outside frame'), weak:tr('未偵測到目標','No detection'),
      ambiguous:tr('多個相似目標','Ambiguous'), recovered:tr('重新找到目標','Reacquired'),
      lost:tr('超過搜尋上限，請補標','Lost · add an anchor'), height:tr('雙視角高度差大','Height mismatch'),
      disagree:tr('正反向結果不一致','Direction mismatch'), single:tr('僅單向找到','One direction only')
    };
    const dialog=document.createElement('dialog');
    dialog.className='ml-smart';
    dialog.setAttribute('aria-labelledby','ml-title');
    const numeric=(id,label,v,min,max)=>`<label>${label}<input id="ml-${id}" type="number" required min="${min}" max="${max}" value="${v}"></label>`;
    dialog.innerHTML=`
      <div class="ml-head"><strong id="ml-title">${tr('智慧追蹤','Smart tracking')} <span></span></strong>
        <button id="ml-cancel">${tr('取消','Cancel')}</button></div>
      <div class="ml-body">
        <div class="ml-view">
          <div class="ml-stage"><canvas id="ml-image" width="640" height="360"></canvas></div>
          <div class="ml-row"><button id="ml-prev" aria-label="${tr('上一幀','Previous frame')}">◀</button>
            <input id="ml-frame" type="range" min="${first}" max="${last}" value="${current}" aria-label="${tr('選擇影格','Frame')}">
            <button id="ml-next" aria-label="${tr('下一幀','Next frame')}">▶</button>
            <input type="number" id="ml-go" min="${first}" max="${last}" value="${current}" aria-label="${tr('跳至影格','Go to frame')}">
          </div>
          <div id="ml-status" role="status"></div>
          <div class="ml-row"><button id="ml-flag">${tr('下一個異常','Next issue')}</button>
            <button id="ml-keep"></button><button id="ml-remove">${tr('移除補標','Remove mark')}</button>
          </div>
        </div>
        <div class="ml-controls">
          <fieldset id="ml-options">
          <label>${tr('目標外觀','Appearance')}<select id="ml-mode">
            <option value="red">${tr('紅色標記','Red marker')}</option>
            <option value="bright">${tr('白色或亮色旋轉物體','Bright rotating object')}</option>
            <option value="contrast">${tr('一般前景輪廓','Moving silhouette')}</option>
          </select></label>
          <label>${tr('追蹤方向','Direction')}<select id="ml-direction">
            <option value="both">${tr('雙向追蹤與比對','Both · cross-check')}</option>
            <option value="forward">${tr('正向','Forward')}</option>
            <option value="reverse">${tr('反向','Reverse')}</option>
          </select></label>
          <div class="ml-pair">${numeric('start',tr('起始幀','First frame'),first,first,last)}
            ${numeric('end',tr('結束幀','Last frame'),last,first,last)}
            ${numeric('size',tr('直徑 (px)','Diameter (px)'),30,10,120)}
            ${numeric('gap',tr('容許漏追幀數','Missed steps'),4,0,30)}</div>
          ${peer?`<label class="ml-guide"><input id="ml-peer" type="checkbox" ${guide?'checked':'disabled'}>${tr('參考相機','Use camera')} ${peer} ${tr('的高度','height')}</label>
            <small>${guide?tr('請確認兩台相機已設好同步幀。','Check sync frames before use.'):tr('兩側須設定原點和比例尺，另一側須有至少兩點。','Set both origins and scales, and mark two points in the other view.')}</small>`:''}
          </fieldset>
          <p>${tr('固定鏡頭拍攝。先在兩幀點選同一目標的中心，或沿用已有的標記。','Use a fixed camera. Click the same center in two frames or use existing marks.')} ${step>1?tr('步長','Step')+' '+step:''}</p>
          <button class="ml-primary" id="ml-run">${tr('預覽追蹤','Preview tracking')}</button>
        </div>
      </div>
      <div class="ml-foot"><div><div id="ml-summary" aria-live="polite"></div>
        <small>${tr('保留原有點。異常點需確認或手動修正才會寫入。','Existing points are protected. Confirm or correct flagged points to include them.')}</small></div>
        <button id="ml-apply" class="ml-primary">${tr('套用','Apply')}</button></div>`;
    document.body.appendChild(dialog);
    const el=id=>dialog.querySelector('#ml-'+id);
    el('title').querySelector('span').textContent=config.name;
    const viewer=makeReader(config), worker=makeReader(config);
    const saved=new Map(points.map(p=>[p.frame,p])), marks=new Map(), rows=new Map();
    const canvas=el('image'), ctx=canvas.getContext('2d');
    let frame=current, displayed=null, request=0, busy=false, controller, guided=0, reviewed=false;
    let queue=Promise.resolve();
    const start=()=>el('start').valueAsNumber, end=()=>el('end').valueAsNumber;
    const inside=p=>p.frame>=start() && p.frame<=end();
    const anchors=()=>[...saved.values(),...marks.values()].filter(inside);
    const valid=p=>Number.isFinite(p?.x) && Number.isFinite(p?.y);
    const pending=()=>[...rows.values()].filter(p=>p.flags.length && !p.keep && !marks.has(p.frame));
    const selected=()=>[...marks.values(),...[...rows.values()].filter(p=>p.keep && valid(p) && !marks.has(p.frame))].filter(inside);
    function update(){
      const p=rows.get(frame), marked=marks.has(frame), count=selected().length;
      el('options').disabled=busy;
      el('run').disabled=busy;
      el('apply').disabled=busy || !count;
      el('apply').textContent=tr('套用','Apply')+' ('+count+')';
      el('keep').disabled=busy || marked || !valid(p);
      el('keep').textContent=p?.keep?tr('略過此點','Skip point'):tr('採用此點','Keep point');
      el('remove').disabled=busy || !marked;
      el('flag').disabled=busy || !pending().length;
      for(const id of ['frame','go','prev','next']) el(id).disabled=busy;
      if(busy) return;
      el('summary').textContent=tr('區間標記 ','Anchors ')+anchors().length+
        (reviewed?'  ·  '+tr('待檢查 ','Review ')+pending().length+
        (el('peer')?.checked?'  ·  '+tr('參考高度幀數 ','Guided frames ')+guided:''):'');
      el('status').textContent='#'+frame+'  '+(saved.has(frame)?tr('原有標記，已保留','Original · protected'):
        marked?tr('手動標記','Manual mark'):p?
        [p.keep?tr('採用','Included'):tr('略過','Skipped'),...p.flags.map(f=>reasons[f])].join(' · '):
        inside({frame})?tr('點選畫面標記目標中心','Click the target center'):tr('區間外','Outside range'));
      el('status').classList.toggle('ml-warning',!!p?.flags.length && !marked && !p.keep);
    }
    function draw(){
      if(displayed!==frame) return;
      const image=displayedCanvas;
      if(canvas.width!==image.width || canvas.height!==image.height){canvas.width=image.width; canvas.height=image.height;}
      ctx.drawImage(image,0,0);
      const s=canvas.width/Math.max(canvas.clientWidth,1);
      for(let i=frame-12*step;i<=frame;i+=step){
        const p=saved.get(i)||marks.get(i)||rows.get(i);
        if(!valid(p)) continue;
        const color=saved.has(i)?'#68cdff':marks.has(i)||p.keep?'#3dffbb':'#ffb336';
        ctx.strokeStyle='#091528'; ctx.lineWidth=3*s;
        ctx.beginPath();ctx.arc(p.x,p.y,(i===frame?8:2.2)*s,0,2*Math.PI);
        ctx.stroke();ctx.strokeStyle=color;ctx.lineWidth=1.7*s;ctx.stroke();
        if(i===frame){ctx.fillStyle=color;ctx.fillRect(p.x-s,p.y-s,2*s,2*s);}
      }
    }
    let displayedCanvas;
    function show(f){
      frame=Math.max(first,Math.min(last,Math.round(f)||0));
      el('frame').value=el('go').value=frame;
      update();
      const n=++request, target=frame;
      displayed=null;
      queue=queue.then(async()=>{
        if(n!==request || !dialog.open) return;
        const image=await viewer.read(target);
        if(n!==request || !dialog.open) return;
        displayedCanvas=image.canvas; displayed=target; draw();
      }).catch(()=>{if(n===request) el('status').textContent=tr('無法讀取此幀','Frame unavailable');});
    }
    function reset(){rows.clear();guided=0;reviewed=false;update();draw();}
    el('options').onchange=()=>{
      reset();
      if(!inside({frame}) && start()<=end()) show(start());
    };
    el('prev').onclick=()=>show(frame-step);
    el('next').onclick=()=>show(frame+step);
    el('go').onchange=e=>show(+e.target.value);
    el('frame').oninput=e=>show(+e.target.value);
    el('keep').onclick=()=>{const p=rows.get(frame); p.keep=!p.keep; update();draw();};
    el('remove').onclick=()=>{marks.delete(frame);update();draw();};
    el('flag').onclick=()=>{const list=pending();show((list.find(r=>r.frame>frame)||list[0]).frame);};
    canvas.onclick=e=>{
      if(busy || displayed!==frame || !inside({frame}) || saved.has(frame)) return;
      const box=canvas.getBoundingClientRect();
      marks.set(frame,{frame,x:(e.clientX-box.left)*canvas.width/box.width,y:(e.clientY-box.top)*canvas.height/box.height});
      update();draw();
      if(!reviewed && anchors().length===1) show(frame+(el('direction').value==='reverse'||frame+step>end()?-step:step));
    };
    function close(){
      controller?.abort();request++;
      dialog.close(); dialog.remove(); viewer.close();worker.close();
    }
    el('cancel').onclick=close;
    dialog.oncancel=e=>{e.preventDefault();close();};
    el('apply').onclick=()=>{
      const accepted=selected().map(({frame,x,y})=>({frame,x,y}));
      if(!busy && accepted.length){ close();commit(accepted); }
    };
    el('run').onclick=async()=>{
      for(const input of el('options').querySelectorAll('input')) if(!input.reportValidity()) return;
      if(end()-start()<2 || anchors().length<2){
        el('status').textContent=tr('至少選取三幀，並在區間內標記兩幀。','Select at least three frames and mark two of them.');return;
      }
      reset();busy=true;controller=new AbortController();update();
      const names={background:tr('取樣背景','Background'),forward:tr('正向追蹤','Forward'),reverse:tr('反向追蹤','Reverse')};
      try{
        const result=await MotionLabSmart.run({first:start(),last:end(),points:anchors(),step,
          mode:el('mode').value,direction:el('direction').value,size:+el('size').value,maxGap:+el('gap').value,
          guide:el('peer')?.checked?guide:null,readFrame:worker.read,signal:controller.signal,
          progress:(i,phase)=>{el('status').textContent=names[phase]+' · #'+i;}});
        if(!dialog.open) return;
        for(const p of result.rows) rows.set(p.frame,{...p,keep:!p.flags.length});
        reviewed=true;guided=result.guided;busy=false;
        show(pending()[0]?.frame ?? result.rows[0]?.frame ?? frame);
        if(!rows.size) el('status').textContent=tr('此方向沒有可追蹤的空幀，請調整區間或方向。','No empty frames in this direction. Check range and direction.');
      }catch(error){
        if(!dialog.open) return;
        busy=false;update();
        el('status').textContent=tr('追蹤中止，請檢查影格或標記。','Tracking stopped. Check frames and marks.');
        console.error(error);
      }
    };
    dialog.showModal();show(frame);
  }
  window.MotionLabSmartPanel={open};
})();
