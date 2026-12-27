'use strict';
/* Design Lab v1.0 — offline background removal for Windows 7. MIT. */
var $=function(id){return document.getElementById(id)};

/* ---------- Log tracker ---------- */
var logLines=[];
function log(msg){
  var line=new Date().toISOString()+' '+msg;
  logLines.push(line);
  var box=$('logBox');if(box){box.textContent=logLines.join('\n');box.scrollTop=box.scrollHeight}
  if(window.console)console.log('[DesignLab] '+msg);
}
window.addEventListener('error',function(e){log('ERROR '+(e.message||e.type)+' @ '+(e.filename||'')+':'+(e.lineno||''))});
window.addEventListener('unhandledrejection',function(e){log('ERROR unhandled: '+((e.reason&&e.reason.message)||e.reason))});
function baseUrl(){return location.href.replace(/[^\/]*(\?.*)?$/,'')}
function fetchTest(path){
  var url=baseUrl()+path,t0=Date.now();
  log('fetch test: '+url);
  return fetch(url).then(function(r){
    log('fetch '+path+' -> status '+r.status+' ok='+r.ok);
    return r.arrayBuffer().then(function(ab){log('fetch '+path+' bytes='+ab.byteLength+' in '+(Date.now()-t0)+'ms');return true});
  }).catch(function(e){log('fetch '+path+' FAILED: '+e.name+' '+e.message);return false});
}
function runDiagnostics(){
  log('--- Run Check ---');
  log('protocol='+location.protocol+' href='+location.href);
  log('browser='+navigator.userAgent);
  log('ort loaded='+(typeof ort!=='undefined'));
  if(typeof ort!=='undefined')log('ort wasmPaths='+(ort.env.wasm.wasmPaths||'(default)'));
  return fetchTest('model/'+MODELS[model].file)
    .then(function(){return fetchTest('lib/ort-wasm-simd.wasm')})
    .then(function(){return fetchTest('lib/ort-wasm.wasm')})
    .then(function(){
      if(location.protocol==='file:')log('hint: if fetch FAILED, close app and reopen via Start Design Lab.bat (dedicated profile). Do not open index.html directly.');
      log('--- check done ---');
    });
}

/* ---------- Activation (deterrent; open source) ---------- */
var PUB={kty:'EC',x:'9bhFZ_SHvTyyQ_YuzXBurzbvEYQVOUKzUMdlywug3zs',y:'6h5HDUlfhlFj1k70l2iWMlcUt6VACbOpCzKf21ZdgEI',crv:'P-256'};
function b64uToBuf(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer}
function machineId(){
  var id=localStorage.getItem('dl_machine');
  if(!id){var a=new Uint8Array(8);crypto.getRandomValues(a);id=Array.prototype.map.call(a,function(x){return ('0'+x.toString(16)).slice(-2)}).join('').toUpperCase();localStorage.setItem('dl_machine',id)}
  return 'DL-'+id.slice(0,4)+'-'+id.slice(4,8)+'-'+id.slice(8,12)+'-'+id.slice(12,16);
}
function checkLicence(){
  var raw=localStorage.getItem('dl_licence');if(!raw)return Promise.resolve(null);
  try{var lic=JSON.parse(raw)}catch(e){return Promise.resolve(null)}
  var payload=machineId()+'|'+lic.expiry;
  return crypto.subtle.importKey('jwk',PUB,{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
    .then(function(k){return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},k,b64uToBuf(lic.sig),new TextEncoder().encode(payload))})
    .then(function(ok){
      if(!ok)return null;
      var last=+(localStorage.getItem('dl_last')||0),now=Date.now();
      if(now<last-864e5)return null; /* clock rollback */
      localStorage.setItem('dl_last',String(Math.max(last,now)));
      return now<lic.expiry?lic:null;
    }).catch(function(){return null});
}
function showApp(lic){
  $('lockScreen').hidden=true;$('app').hidden=false;$('stepsBar').hidden=false;$('adjustBar').hidden=false;
  var days=Math.ceil((lic.expiry-Date.now())/864e5);
  $('licenceBadge').textContent='Licensed · '+days+' day'+(days===1?'':'s')+' left';
}
function initLicence(){
  $('machineId').textContent=machineId();
  checkLicence().then(function(lic){
    if(lic)showApp(lic);else{$('lockScreen').hidden=false}
  });
  $('activateBtn').onclick=function(){
    var code=$('codeInput').value.trim().replace(/\s+/g,'');
    var parts=code.split('.');
    if(parts.length!==2){$('lockMsg').textContent='That code does not look complete.';return}
    var expiry=parseInt(parts[0],36);
    if(!expiry||expiry<Date.now()){$('lockMsg').textContent='That code has expired.';return}
    localStorage.setItem('dl_licence',JSON.stringify({expiry:expiry,sig:parts[1]}));
    checkLicence().then(function(lic){
      if(lic)showApp(lic);
      else{localStorage.removeItem('dl_licence');$('lockMsg').textContent='Code rejected — it may belong to another desktop.'}
    });
  };
}

/* ---------- Image state ---------- */
var img=null,imgName='photo',mask=null,hasCut=false,showBefore=false,bg='transparent',brush='off';
var model='fast',bgImage=null,bgImageName='';
var MODELS={fast:{file:'u2netp.onnx',label:'Fast (u2netp, 4 MB)'},quality:{file:'modnet.onnx',label:'Quality (MODNet portrait matting, 25 MB)'}};
var crop={cx:0.5,cy:0.5,zoom:1,auto:false};
var viewZoom=1,panX=0,panY=0;
var maskVersion=0,maskCache={key:'',canvas:null};
var undoStack=[],redoStack=[];
function currentSettings(){
  return {bg:bg,bgImage:bgImage,model:model,feather:+$('feather').value,bright:+$('bright').value,contrast:+$('contrast').value,
    saturate:+$('saturate').value,skin:+$('skin').value,fmt:$('fmtSel').value,size:exportSize(),
    crop:{cx:crop.cx,cy:crop.cy,zoom:crop.zoom,auto:crop.auto}};
}
function setStatus(t){$('status').textContent=t}
function setViewZoom(z,px,py){
  viewZoom=Math.min(6,Math.max(0.25,z));
  if(px!==undefined)panX=px;if(py!==undefined)panY=py;
  if(viewZoom<=1){/* keep pan so user can still inspect edges */}
  var v=$('view');
  v.style.transform='translate('+panX+'px,'+panY+'px) scale('+viewZoom+')';
  $('zoomVal').textContent=Math.round(viewZoom*100)+'%';
}
function loadFile(file){
  if(!file)return;
  imgName=file.name.replace(/\.[^.]+$/,'');
  var url=URL.createObjectURL(file),im=new Image();
  im.onload=function(){
    img=im;hasCut=false;maskVersion++;mask=document.createElement('canvas');
    mask.width=im.naturalWidth;mask.height=im.naturalHeight;
    var c=mask.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,mask.width,mask.height);
    undoStack=[];redoStack=[];
    $('empty').hidden=true;$('view').hidden=false;
    $('removeBtn').disabled=false;$('beforeBtn').disabled=false;$('saveBtn').disabled=false;$('sheetBtn').disabled=false;$('autoFaceBtn').disabled=false;setCrop(0.5,0.5,1,false);setViewZoom(1,0,0);
    setStatus(file.name+' · '+im.naturalWidth+'×'+im.naturalHeight);log('photo loaded '+file.name+' '+im.naturalWidth+'x'+im.naturalHeight);
    render();updateSizeWarn();
  };
  im.onerror=function(){setStatus('Could not open that image.');log('photo load FAILED '+file.name)};
  im.src=url;
}
function checker(c,w,h){
  var s=16;c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#cfcfcf';
  for(var y=0;y<h;y+=s)for(var x=((y/s)%2)*s;x<w;x+=s*2)c.fillRect(x,y,s,s);
}
/* Feather: negative = sharpen/contract edge (erode + steepen alpha, kills
   the faded halo in the raw AI mask); positive = soften (blur).
   Cached so brightness/bg sliders don't recompute the mask. */
function processedMask(w,h,srcMask,feather){
  var f=(feather===undefined?+$('feather').value:feather);
  srcMask=srcMask||mask;
  var key=f+'|'+maskVersion+'|'+w+'x'+h;
  if(srcMask===mask&&maskCache.key===key)return maskCache.canvas;
  var out=document.createElement('canvas');out.width=w;out.height=h;
  var c=out.getContext('2d');
  var unit=Math.max(0.5,w/720); /* feather units scale with image size */
  if(f>0){
    c.filter='blur('+(f*unit)+'px)';
    c.drawImage(srcMask,0,0,w,h);c.filter='none';
  }else if(f<0){
    c.drawImage(srcMask,0,0,w,h);
    /* erode: intersect mask with copies shifted in 8 directions */
    var r=Math.max(1,Math.round(-f*unit*0.6));
    var tmp=document.createElement('canvas');tmp.width=w;tmp.height=h;
    tmp.getContext('2d').drawImage(srcMask,0,0,w,h);
    c.globalCompositeOperation='destination-in';
    var dirs=[[r,0],[-r,0],[0,r],[0,-r],[r,r],[r,-r],[-r,r],[-r,-r]];
    for(var i=0;i<dirs.length;i++)c.drawImage(tmp,dirs[i][0],dirs[i][1]);
    c.globalCompositeOperation='source-over';
    /* steepen alpha curve so semi-transparent edge pixels snap in/out */
    var t=Math.min(0.45,-f*0.045),id=c.getImageData(0,0,w,h),d=id.data;
    for(var p=3;p<d.length;p+=4){
      var a=(d[p]/255-t)/(1-2*t);
      d[p]=a<=0?0:a>=1?255:Math.round(a*255);
    }
    c.putImageData(id,0,0);
  }else{
    c.drawImage(srcMask,0,0,w,h);
  }
  if(srcMask===mask)maskCache={key:key,canvas:out};
  return out;
}
function cutoutCanvas(w,h,srcImg,srcMask,st,rect){
  srcImg=srcImg||img;srcMask=srcMask||mask;st=st||currentSettings();
  var out=document.createElement('canvas');out.width=w;out.height=h;
  var c=out.getContext('2d');
  var filt='brightness('+st.bright+'%) contrast('+st.contrast+'%) saturate('+st.saturate+'%)';
  var sx=rect?rect.x:0,sy=rect?rect.y:0,sw=rect?rect.w:srcImg.naturalWidth,sh=rect?rect.h:srcImg.naturalHeight;
  c.filter=filt;
  c.drawImage(srcImg,sx,sy,sw,sh,0,0,w,h);c.filter='none';
  if(st.skin>0){c.globalAlpha=st.skin/100;c.filter=filt+' blur(3px)';c.drawImage(srcImg,sx,sy,sw,sh,0,0,w,h);c.filter='none';c.globalAlpha=1}
  c.globalCompositeOperation='destination-in';
  if(rect){
    var mc=document.createElement('canvas');mc.width=Math.max(1,Math.round(sw));mc.height=Math.max(1,Math.round(sh));
    mc.getContext('2d').drawImage(srcMask,sx,sy,sw,sh,0,0,mc.width,mc.height);
    c.drawImage(processedMask(w,h,mc,st.feather),0,0);
  }else c.drawImage(processedMask(w,h,srcMask,st.feather),0,0);
  c.globalCompositeOperation='source-over';
  return out;
}
function render(){
  if(!img)return;
  var v=$('view'),maxW=1400,scale=Math.min(1,maxW/img.naturalWidth);
  v.width=Math.round(img.naturalWidth*scale);v.height=Math.round(img.naturalHeight*scale);
  var c=v.getContext('2d');
  if(showBefore){c.drawImage(img,0,0,v.width,v.height);drawCropOverlay(c,v.width,v.height);return}
  /* touch-up sliders apply even before Remove Background (mask is all-white) */
  if(!hasCut){c.drawImage(cutoutCanvas(v.width,v.height),0,0);drawCropOverlay(c,v.width,v.height);return}
  if(bg==='transparent')checker(c,v.width,v.height);
  else if(bg==='image'&&bgImage)drawCover(c,bgImage,v.width,v.height);
  else{c.fillStyle=bg==='image'?'#ffffff':bg;c.fillRect(0,0,v.width,v.height)}
  c.drawImage(cutoutCanvas(v.width,v.height),0,0);
  drawCropOverlay(c,v.width,v.height);
}
function drawCover(c,im,w,h){
  var sc=Math.max(w/im.naturalWidth,h/im.naturalHeight);
  var dw=im.naturalWidth*sc,dh=im.naturalHeight*sc;
  c.drawImage(im,(w-dw)/2,(h-dh)/2,dw,dh);
}
/* Crop rectangle in source-photo coordinates for target aspect */
function cropRect(srcW,srcH,aspect,cr){
  cr=cr||crop;
  var baseW=Math.min(srcW,srcH*aspect),w=baseW/Math.max(0.2,cr.zoom),h=w/aspect;
  if(h>srcH){h=srcH/Math.max(0.2,cr.zoom);w=h*aspect}
  var x=Math.min(Math.max(cr.cx*srcW-w/2,0),srcW-w);
  var y=Math.min(Math.max(cr.cy*srcH-h/2,0),srcH-h);
  return {x:x,y:y,w:w,h:h};
}
function drawCropOverlay(c,vw,vh){
  var sz=exportSize();if(!sz[0])return;
  var r=cropRect(img.naturalWidth,img.naturalHeight,sz[0]/sz[1]);
  var kx=vw/img.naturalWidth,ky=vh/img.naturalHeight;
  c.strokeStyle='#E8A33D';c.lineWidth=Math.max(2,vw/400);
  c.setLineDash([10,7]);c.strokeRect(r.x*kx,r.y*ky,r.w*kx,r.h*ky);c.setLineDash([]);
}
function setCrop(cx,cy,zoom,auto){
  crop={cx:Math.min(1,Math.max(0,cx)),cy:Math.min(1,Math.max(0,cy)),zoom:Math.min(3,Math.max(0.5,zoom)),auto:!!auto};
  $('cropX').value=Math.round(crop.cx*100);$('cropXVal').value=Math.round(crop.cx*100);
  $('cropY').value=Math.round(crop.cy*100);$('cropYVal').value=Math.round(crop.cy*100);
  $('cropZoom').value=Math.round(crop.zoom*100);$('cropZoomVal').value=Math.round(crop.zoom*100);
}
/* Lightweight offline face estimate from the AI mask: head = top of subject,
   neck = first width narrowing below the head, shoulders widen after.
   Falls back to subject-bbox top-centre. Manual sliders always available. */
function detectFace(srcMask){
  var W=160,H=Math.max(1,Math.round(160*srcMask.height/srcMask.width));
  var cv=document.createElement('canvas');cv.width=W;cv.height=H;
  var c=cv.getContext('2d');c.drawImage(srcMask,0,0,W,H);
  var d=c.getImageData(0,0,W,H).data;
  var rows=[],top=-1,bottom=-1,left=W,right=-1;
  for(var y=0;y<H;y++){
    var n=0,sx=0,l=W,r=-1;
    for(var x=0;x<W;x++)if(d[(y*W+x)*4+3]>128){n++;sx+=x;if(x<l)l=x;if(x>r)r=x}
    rows.push({n:n,cx:n?sx/n:W/2,l:l,r:r});
    if(n>2){if(top<0)top=y;bottom=y;if(l<left)left=l;if(r>right)right=r}
  }
  if(top<0)return null;
  var subjH=bottom-top+1,subjW=right-left+1;
  /* smooth width profile */
  var prof=rows.map(function(rw,i){
    var s=0,k=0;for(var j=-2;j<=2;j++){var q=rows[i+j];if(q){s+=q.n;k++}}return s/k;
  });
  var headPeak=top,peak=0,limit=top+Math.round(subjH*0.4);
  for(var i=top;i<Math.min(limit,H);i++)if(prof[i]>peak){peak=prof[i];headPeak=i}
  var neck=-1;
  for(var i2=headPeak+2;i2<Math.min(limit,H);i2++){
    if(prof[i2]<peak*0.62){neck=i2;break}
  }
  var headH=neck>top?neck-top:Math.round(subjH*0.22);
  headH=Math.max(headH,Math.round(subjH*0.08));
  /* face centre x: centroid over head rows */
  var fx=0,fn=0;
  for(var y2=top;y2<Math.min(top+headH,H);y2++){fx+=rows[y2].cx*rows[y2].n;fn+=rows[y2].n}
  fx=fn?fx/fn:(left+right)/2;
  return {cx:fx/W,top:top/H,headH:headH/H,subjH:subjH/H,neckFound:neck>top,subjW:subjW/W};
}
function autoFaceCrop(srcMask,srcW,srcH,aspect){
  var f=detectFace(srcMask);
  if(!f)return null;
  /* head should fill ~72% of passport frame height */
  var cropHfrac=Math.min(1,f.headH/0.72);
  var baseWfrac=Math.min(1,(srcH/srcW)*aspect); /* base crop width as frac of imgW at zoom 1... in height terms below */
  var baseHfrac=Math.min(1,(srcW/srcH)/aspect);
  var zoom=baseHfrac/Math.max(0.05,cropHfrac);
  var cy=f.top+cropHfrac/2-0.02;
  return {cx:f.cx,cy:cy,zoom:Math.min(3,Math.max(0.5,zoom)),face:f};
}
function applyAutoFace(){
  if(!img)return;
  if(!hasCut){setStatus('Remove Background first, then Auto Face Centre.');return}
  var sz=exportSize(),aspect=sz[0]?sz[0]/sz[1]:413/531;
  var r=autoFaceCrop(mask,img.naturalWidth,img.naturalHeight,aspect);
  if(!r){setStatus('No face found — use crop sliders.');log('auto face: none found');return}
  setCrop(r.cx,r.cy,r.zoom,true);render();
  setStatus('Face centred'+(r.face.neckFound?'':' (estimate)')+' — adjust crop sliders if needed.');
  log('auto face cx='+r.cx.toFixed(3)+' cy='+r.cy.toFixed(3)+' zoom='+r.zoom.toFixed(2)+' neck='+r.face.neckFound);
}

/* ---------- AI cutout (u2netp via ONNX Runtime Web, WASM) ---------- */
var session=null,sessionModel=null;
function getSession(){
  if(session&&sessionModel===model)return Promise.resolve(session);
  if(session&&session.release){try{session.release()}catch(e){}}
  session=null;sessionModel=model;
  ort.env.wasm.numThreads=1;ort.env.wasm.simd=true;
  ort.env.wasm.wasmPaths=baseUrl()+'lib/';
  log('ORT wasmPaths='+ort.env.wasm.wasmPaths);
  log('ORT model='+MODELS[model].label+' '+baseUrl()+'model/'+MODELS[model].file);
  var t0=Date.now();
  return ort.InferenceSession.create(baseUrl()+'model/'+MODELS[model].file,{executionProviders:['wasm'],graphOptimizationLevel:'basic'})
    .then(function(s){session=s;log('ORT session ready ('+model+') in '+(Date.now()-t0)+'ms, inputs='+s.inputNames.join(','));return s});
}
function aiMaskFor(srcImg){
  var quality=model==='quality';
  /* Fast: u2netp 320x320. Quality: MODNet portrait matting, aspect kept,
     long edge 512, dims multiple of 32 — cleaner hair, still light. */
  var W=320,H=320;
  if(quality){
    var sc=512/Math.max(srcImg.naturalWidth,srcImg.naturalHeight);
    W=Math.max(32,Math.round(srcImg.naturalWidth*sc/32)*32);
    H=Math.max(32,Math.round(srcImg.naturalHeight*sc/32)*32);
  }
  var cv=document.createElement('canvas');cv.width=W;cv.height=H;
  var c=cv.getContext('2d');c.drawImage(srcImg,0,0,W,H);
  var d=c.getImageData(0,0,W,H).data;
  var mean=quality?[0.5,0.5,0.5]:[0.485,0.456,0.406],std=quality?[0.5,0.5,0.5]:[0.229,0.224,0.225];
  var input=new Float32Array(3*W*H);
  var max=0,i;for(i=0;i<d.length;i+=4){var m=Math.max(d[i],d[i+1],d[i+2])/255;if(m>max)max=m}
  if(!max||quality)max=1;
  for(var y=0;y<H;y++)for(var x=0;x<W;x++){
    var p=(y*W+x)*4;
    for(var ch=0;ch<3;ch++)input[ch*W*H+y*W+x]=((d[p+ch]/255/max)-mean[ch])/std[ch];
  }
  return getSession().then(function(s){
    var feeds={};feeds[s.inputNames[0]]=new ort.Tensor('float32',input,[1,3,H,W]);
    return s.run(feeds);
  }).then(function(out){
    var o=out[Object.keys(out)[0]].data,mn=1e9,mx=-1e9;
    if(quality){mn=0;mx=1}else for(i=0;i<o.length;i++){if(o[i]<mn)mn=o[i];if(o[i]>mx)mx=o[i]}
    var mc=document.createElement('canvas');mc.width=W;mc.height=H;
    var mctx=mc.getContext('2d'),id=mctx.createImageData(W,H);
    for(i=0;i<W*H;i++){var v=Math.round(255*Math.min(1,Math.max(0,(o[i]-mn)/(mx-mn||1))));id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=255;id.data[i*4+3]=v}
    mctx.putImageData(id,0,0);
    var full=document.createElement('canvas');full.width=srcImg.naturalWidth;full.height=srcImg.naturalHeight;
    var fc=full.getContext('2d');fc.imageSmoothingEnabled=true;fc.drawImage(mc,0,0,full.width,full.height);
    return full;
  });
}
function removeBg(){
  if(!img)return;
  $('progress').hidden=false;$('removeBtn').disabled=true;setStatus('Removing background… first run loads the AI model.');log('remove background started model='+model);
  aiMaskFor(img).then(function(full){
    pushUndo();
    var m=mask.getContext('2d');m.clearRect(0,0,mask.width,mask.height);m.drawImage(full,0,0);
    maskVersion++;hasCut=true;showBefore=false;render();
    setStatus('Background removed ('+model+'). Fix edges with feather / eraser if needed.');log('remove background DONE model='+model);applyAutoFaceIfPassport();
  }).catch(function(e){
    log('AI FAILED: '+(e&&e.message||e));setStatus('AI failed: '+e.message+' — click Run Check below, then Copy Log. Reopen via Start Design Lab.bat.');
  }).then(function(){$('progress').hidden=true;$('removeBtn').disabled=false});
}

function applyAutoFaceIfPassport(){
  var sz=exportSize();
  if(sz[0]&&(sz[0]===413||sz[0]===600))applyAutoFace();
}
/* ---------- Brush + undo ---------- */
function pushUndo(){
  undoStack.push(mask.toDataURL());if(undoStack.length>12)undoStack.shift();
  redoStack=[];syncUndo();
}
function restoreMask(url){
  var im=new Image();im.onload=function(){var c=mask.getContext('2d');c.clearRect(0,0,mask.width,mask.height);c.drawImage(im,0,0);maskVersion++;render()};im.src=url;
}
function syncUndo(){$('undoBtn').disabled=!undoStack.length;$('redoBtn').disabled=!redoStack.length}
var painting=false;
function brushAt(e){
  var v=$('view'),r=v.getBoundingClientRect();
  var x=(e.clientX-r.left)/r.width*mask.width,y=(e.clientY-r.top)/r.height*mask.height;
  var size=+$('brushSize').value*(mask.width/r.width);
  var c=mask.getContext('2d');
  c.globalCompositeOperation=brush==='erase'?'destination-out':'source-over';
  c.fillStyle='#fff';
  c.beginPath();c.arc(x,y,size/2,0,7);c.fill();
  c.globalCompositeOperation='source-over';maskVersion++;render();
}

/* ---------- Export with 300 DPI ---------- */
function exportSize(){
  var v=$('sizeSel').value;
  if(v==='custom')return[Math.round(+$('customW').value*300),Math.round(+$('customH').value*300)];
  var p=v.split('x');return[+p[0],+p[1]];
}
function updateSizeWarn(){
  var s=exportSize();$('customRow').hidden=$('sizeSel').value!=='custom';
  if(!img||!s[0]){$('sizeWarn').textContent='';return}
  $('sizeWarn').textContent=(img.naturalWidth<s[0]||img.naturalHeight<s[1])
    ?'Note: photo is smaller than this print size — result may look soft.':'';
}
function crc32(buf){
  var table=crc32.t;
  if(!table){table=crc32.t=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;table[n]=c>>>0}}
  var crc=0xFFFFFFFF;for(var i=0;i<buf.length;i++)crc=table[(crc^buf[i])&255]^(crc>>>8);
  return (crc^0xFFFFFFFF)>>>0;
}
function pngDpi(bytes,dpi){
  var ppm=Math.round(dpi/0.0254),chunk=new Uint8Array(21),dv=new DataView(chunk.buffer);
  dv.setUint32(0,9);chunk.set([112,72,89,115],4);dv.setUint32(8,ppm);dv.setUint32(12,ppm);chunk[16]=1;
  dv.setUint32(17,crc32(chunk.subarray(4,17)));
  /* insert after IHDR (33 bytes) */
  var out=new Uint8Array(bytes.length+21);
  out.set(bytes.subarray(0,33));out.set(chunk,33);out.set(bytes.subarray(33),54);
  return out;
}
function jpgDpi(bytes,dpi){
  var b=new Uint8Array(bytes);
  if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF&&b[3]===0xE0){b[13]=1;b[14]=dpi>>8;b[15]=dpi&255;b[16]=dpi>>8;b[17]=dpi&255}
  return b;
}
function exportCanvasFor(srcImg,srcMask,st,W,H){
  W=W||st.size[0]||srcImg.naturalWidth;H=H||st.size[1]||srcImg.naturalHeight;
  var out=document.createElement('canvas');out.width=W;out.height=H;
  var c=out.getContext('2d');
  if(st.bg==='image'&&st.bgImage)drawCover(c,st.bgImage,W,H);
  else if(st.bg!=='transparent'||st.fmt==='jpg'){c.fillStyle=(st.bg==='transparent'||st.bg==='image')?'#ffffff':st.bg;c.fillRect(0,0,W,H)}
  var sized=!!(st.size&&st.size[0]);
  if(sized){
    /* crop rectangle (face/manual) fills the print frame exactly */
    var cr=st.crop||{cx:0.5,cy:0.5,zoom:1};
    if(cr.auto&&st.autoFaceMask){
      var af=autoFaceCrop(st.autoFaceMask,srcImg.naturalWidth,srcImg.naturalHeight,W/H);
      if(af)cr=af;
    }
    var rect=cropRect(srcImg.naturalWidth,srcImg.naturalHeight,W/H,cr);
    c.drawImage(cutoutCanvas(W,H,srcImg,srcMask,st,rect),0,0);
    return out;
  }
  var scale=Math.max(W/srcImg.naturalWidth,H/srcImg.naturalHeight);
  var dw=Math.round(srcImg.naturalWidth*scale),dh=Math.round(srcImg.naturalHeight*scale);
  var src=cutoutCanvas(dw,dh,srcImg,srcMask,st);
  c.drawImage(src,(W-dw)/2,(H-dh)/2,dw,dh);
  return out;
}
function canvasBytes(canvas,fmt){
  return new Promise(function(resolve,reject){
    canvas.toBlob(function(blob){
      if(!blob){reject(new Error('could not encode image'));return}
      blob.arrayBuffer().then(function(ab){
        var bytes=new Uint8Array(ab);
        resolve(fmt==='png'?pngDpi(bytes,300):jpgDpi(bytes,300));
      },reject);
    },fmt==='png'?'image/png':'image/jpeg',0.95);
  });
}
function downloadBytes(bytes,name,type){
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([bytes],{type:type}));
  a.download=name;a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href)},4000);
}
function save(){
  if(!img)return;
  uiSaved=true;setTimeout(uiSync,50);
  var st=currentSettings();
  var out=exportCanvasFor(img,mask,st);
  canvasBytes(out,st.fmt).then(function(bytes){
    downloadBytes(bytes,imgName+'-designlab-'+out.width+'x'+out.height+'.'+st.fmt,st.fmt==='png'?'image/png':'image/jpeg');
    setStatus('Saved '+out.width+'×'+out.height+' at 300 DPI.');log('saved '+out.width+'x'+out.height+' '+st.fmt);
  }).catch(function(e){log('save FAILED '+(e&&e.message||e));setStatus('Save failed: '+(e&&e.message||e))});
}


/* ---------- Passport sheet (4/6/8-up, 4x6 or A4, 300 DPI) ---------- */
var sheetCanvas=null;
function sheetLayout(count,paper,pw,ph){
  var papers=paper==='a4'?[[2480,3508],[3508,2480]]:[[1200,1800],[1800,1200]];
  var gap=24,margin=36,best=null;
  papers.forEach(function(p,pi){
    for(var cols=1;cols<=count;cols++){
      var rows=Math.ceil(count/cols);
      var w=cols*pw+(cols-1)*gap,h=rows*ph+(rows-1)*gap;
      if(w<=p[0]-2*margin&&h<=p[1]-2*margin){
        /* prefer portrait paper and a balanced grid over a long strip */
        var score=pi*100000+Math.abs(cols-rows)*1000+((p[0]-w)+(p[1]-h));
        if(!best||score<best.waste)best={paperW:p[0],paperH:p[1],cols:cols,rows:rows,gap:gap,waste:score};
      }
    }
  });
  return best;
}
function makeSheet(){
  if(!img)return;
  var st=currentSettings();
  var pw=413,ph=531; /* passport 35x45mm default */
  if(st.size[0]===600&&st.size[1]===600){pw=600;ph=600}
  if(st.bg==='transparent')st.bg='#ffffff'; /* passport needs a background */
  var count=+$('sheetCount').value,paper=$('sheetPaper').value;
  var lay=sheetLayout(count,paper,pw,ph);
  if(!lay){setStatus('That sheet does not fit — try A4 paper.');log('sheet FAILED no layout count='+count+' paper='+paper);return}
  st.size=[pw,ph];var photo=exportCanvasFor(img,mask,st,pw,ph);
  var sheet=document.createElement('canvas');sheet.width=lay.paperW;sheet.height=lay.paperH;
  var c=sheet.getContext('2d');
  c.fillStyle='#ffffff';c.fillRect(0,0,sheet.width,sheet.height);
  var gridW=lay.cols*pw+(lay.cols-1)*lay.gap,gridH=lay.rows*ph+(lay.rows-1)*lay.gap;
  var x0=Math.round((sheet.width-gridW)/2),y0=Math.round((sheet.height-gridH)/2);
  for(var i=0;i<count;i++){
    var x=x0+(i%lay.cols)*(pw+lay.gap),y=y0+Math.floor(i/lay.cols)*(ph+lay.gap);
    c.drawImage(photo,x,y);
    /* cut guides: light border + corner crop marks */
    c.strokeStyle='#bbbbbb';c.lineWidth=1;c.strokeRect(x+0.5,y+0.5,pw-1,ph-1);
    c.strokeStyle='#888888';var m=18;
    [[x,y,1,1],[x+pw,y,-1,1],[x,y+ph,1,-1],[x+pw,y+ph,-1,-1]].forEach(function(k){
      c.beginPath();
      c.moveTo(k[0]-k[2]*6,k[1]);c.lineTo(k[0]-k[2]*(6+m),k[1]);
      c.moveTo(k[0],k[1]-k[3]*6);c.lineTo(k[0],k[1]-k[3]*(6+m));
      c.stroke();
    });
  }
  sheetCanvas=sheet;
  var v=$('sheetView');v.hidden=false;
  var sc=Math.min(1,560/sheet.width);
  v.width=Math.round(sheet.width*sc);v.height=Math.round(sheet.height*sc);
  v.getContext('2d').drawImage(sheet,0,0,v.width,v.height);
  $('saveSheetBtn').disabled=false;
  var info=count+'-up on '+(paper==='a4'?'A4':'4×6 in')+' · sheet '+sheet.width+'×'+sheet.height+'px @300 DPI · each '+pw+'×'+ph+'px · '+lay.cols+'×'+lay.rows+' grid';
  $('sheetInfo').textContent=info+'. Print at 100% / Actual size, cut on guides.';
  setStatus('Passport sheet ready — Save Sheet to download.');
  log('sheet made '+info);
}
function saveSheet(){
  if(!sheetCanvas)return;
  var fmt=$('fmtSel').value;
  canvasBytes(sheetCanvas,fmt).then(function(bytes){
    downloadBytes(bytes,imgName+'-passport-sheet-'+$('sheetCount').value+'up-'+sheetCanvas.width+'x'+sheetCanvas.height+'.'+fmt,fmt==='png'?'image/png':'image/jpeg');
    setStatus('Sheet saved '+sheetCanvas.width+'×'+sheetCanvas.height+' at 300 DPI.');
    log('sheet saved '+sheetCanvas.width+'x'+sheetCanvas.height+' '+fmt);
  }).catch(function(e){log('sheet save FAILED '+(e&&e.message||e))});
}

/* ---------- Batch mode (same settings, ZIP download, offline) ---------- */
var batchFiles=[],batchRunning=false,batchCancel=false;
function loadImageFile(file){
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(file),im=new Image();
    im.onload=function(){resolve(im)};
    im.onerror=function(){URL.revokeObjectURL(url);reject(new Error('could not open image'))};
    im.src=url;
  });
}
/* Store-only ZIP writer (photos are already compressed; no library needed) */
function zipStore(files){
  var enc=new TextEncoder(),chunks=[],central=[],offset=0;
  files.forEach(function(f){
    var name=enc.encode(f.name),data=f.bytes,crc=crc32(data);
    var head=new DataView(new ArrayBuffer(30));
    head.setUint32(0,0x04034b50,true);head.setUint16(4,20,true);head.setUint16(6,0x0800,true);
    head.setUint16(8,0,true);head.setUint32(14,crc,true);
    head.setUint32(18,data.length,true);head.setUint32(22,data.length,true);
    head.setUint16(26,name.length,true);
    chunks.push(new Uint8Array(head.buffer),name,data);
    var cen=new DataView(new ArrayBuffer(46));
    cen.setUint32(0,0x02014b50,true);cen.setUint16(4,20,true);cen.setUint16(6,20,true);
    cen.setUint16(8,0x0800,true);cen.setUint32(16,crc,true);
    cen.setUint32(20,data.length,true);cen.setUint32(24,data.length,true);
    cen.setUint16(28,name.length,true);cen.setUint32(42,offset,true);
    central.push(new Uint8Array(cen.buffer),name);
    offset+=30+name.length+data.length;
  });
  var cenSize=central.reduce(function(a,c){return a+c.length},0);
  var end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);
  end.setUint32(12,cenSize,true);end.setUint32(16,offset,true);
  return new Blob(chunks.concat(central,[new Uint8Array(end.buffer)]),{type:'application/zip'});
}
function batchRenderList(states){
  var ul=$('batchList');ul.innerHTML='';
  batchFiles.forEach(function(f,i){
    var li=document.createElement('li');
    li.textContent=(i+1)+'. '+f.name+(states&&states[i]?' — '+states[i]:'');
    if(states&&states[i]==='done')li.className='done';
    if(states&&/^failed/.test(states[i]||''))li.className='fail';
    ul.appendChild(li);
  });
}
function runBatch(){
  if(batchRunning||!batchFiles.length)return;
  var st=currentSettings();
  batchRunning=true;batchCancel=false;
  $('batchStartBtn').disabled=true;$('batchCancelBtn').disabled=false;$('batchOpenBtn').disabled=true;
  $('batchProgress').hidden=false;
  var states=batchFiles.map(function(){return 'waiting'}),results=[],done=0,failed=0;
  if(st.size[0]&&(st.size[0]===413||st.size[0]===600))st.crop.auto=true;
  log('batch started count='+batchFiles.length+' model='+model+' bg='+st.bg+' feather='+st.feather+' size='+(st.size[0]?st.size.join('x'):'original')+' fmt='+st.fmt+' autoFace='+!!st.crop.auto);
  function progress(){
    var pct=Math.round((done+failed)/batchFiles.length*100);
    $('batchBar').style.width=pct+'%';
    $('batchStatus').textContent='Batch: '+(done+failed)+' / '+batchFiles.length+' ('+done+' done, '+failed+' failed)';
    batchRenderList(states);
  }
  progress();
  var chain=Promise.resolve();
  batchFiles.forEach(function(file,i){
    chain=chain.then(function(){
      if(batchCancel){states[i]='cancelled';progress();return}
      states[i]='working…';progress();
      log('batch '+(i+1)+'/'+batchFiles.length+' '+file.name);
      return loadImageFile(file).then(function(im){
        return aiMaskFor(im).then(function(m){
          st.autoFaceMask=m;var out=exportCanvasFor(im,m,st);st.autoFaceMask=null;
          return canvasBytes(out,st.fmt).then(function(bytes){
            var base=file.name.replace(/\.[^.]+$/,'').replace(/[^\w\- ]+/g,'_');
            results.push({name:('0'+(i+1)).slice(-2)+'-'+base+'-designlab.'+st.fmt,bytes:bytes});
            states[i]='done';done++;
            log('batch done '+file.name+' -> '+out.width+'x'+out.height);
          });
        });
      }).catch(function(e){
        states[i]='failed: '+(e&&e.message||e);failed++;
        log('batch FAILED '+file.name+': '+(e&&e.message||e)+' (continuing)');
      }).then(progress);
    });
  });
  chain.then(function(){
    batchRunning=false;
    $('batchStartBtn').disabled=false;$('batchCancelBtn').disabled=true;$('batchOpenBtn').disabled=false;
    if(results.length){
      var zip=zipStore(results);
      var a=document.createElement('a');a.href=URL.createObjectURL(zip);
      a.download='design-lab-batch-'+results.length+'-photos.zip';a.click();
      setTimeout(function(){URL.revokeObjectURL(a.href)},4000);
      $('batchStatus').textContent='Batch '+(batchCancel?'cancelled':'finished')+': '+done+' done, '+failed+' failed. ZIP downloaded ('+results.length+' photos).';
      log('batch zip downloaded files='+results.length+' bytes='+zip.size);
    }else{
      $('batchStatus').textContent='Batch finished: no photos succeeded ('+failed+' failed). See Log.';
    }
    log('batch ended done='+done+' failed='+failed+' cancelled='+batchCancel);
    batchRenderList(states); /* final status text above must not be overwritten */
  });
}

/* ---------- Wire UI ---------- */
function init(){
  log('Design Lab v1.6 started protocol='+location.protocol);
  log('browser='+navigator.userAgent);
  log('href='+location.href);
  $('diagBtn').onclick=runDiagnostics;
  $('copyLogBtn').onclick=function(){
    var text=logLines.join('\n');
    function done(){log('log copied');setStatus('Log copied — paste it to ZCODE Studio.')}
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done,function(){fallback()});
    else fallback();
    function fallback(){var t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();try{document.execCommand('copy')}catch(e){}document.body.removeChild(t);done()}
  };
  $('dlLogBtn').onclick=function(){
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([logLines.join('\n')],{type:'text/plain'}));
    a.download='design-lab-log.txt';a.click();log('log downloaded');
  };
  initLicence();
  $('openBtn').onclick=function(){$('fileInput').click()};
  $('fileInput').onchange=function(){loadFile(this.files[0])};
  var drop=$('drop');
  ['dragover','dragleave','drop'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.toggle('over',ev==='dragover');if(ev==='drop')loadFile(e.dataTransfer.files[0])})});
  $('removeBtn').onclick=removeBg;
  $('beforeBtn').onclick=function(){showBefore=!showBefore;render()};
  $('saveBtn').onclick=save;
  $('sheetBtn').onclick=makeSheet;
  $('saveSheetBtn').onclick=saveSheet;
  $('batchOpenBtn').onclick=function(){$('batchInput').click()};
  $('batchInput').onchange=function(){
    batchFiles=Array.prototype.slice.call(this.files||[]);
    batchRenderList(null);
    $('batchStartBtn').disabled=!batchFiles.length;
    $('batchStatus').textContent=batchFiles.length?batchFiles.length+' photo(s) queued. Check settings above, then Start Batch.':'';
    log('batch queued '+batchFiles.length+' photo(s)');
  };
  $('batchStartBtn').onclick=runBatch;
  $('batchCancelBtn').onclick=function(){batchCancel=true;$('batchStatus').textContent='Cancelling after current photo…';log('batch cancel requested')};
  $('bgRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-bg]');if(!b)return;bg=b.getAttribute('data-bg');
    Array.prototype.forEach.call($('bgRow').querySelectorAll('.chip'),function(x){x.classList.remove('sel')});
    b.classList.add('sel');render();
  });
  $('bgColor').oninput=function(){bg=this.value;render()};
  $('modelRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-model]');if(!b)return;
    model=b.getAttribute('data-model');
    Array.prototype.forEach.call($('modelRow').querySelectorAll('.chip'),function(x){x.classList.toggle('sel',x===b)});
    log('model selected='+model+' '+MODELS[model].label);
    setStatus(model==='quality'?'Quality model selected (25 MB, best for people/passport hair). Click Remove Background.':'Fast model selected. Click Remove Background.');
  });
  $('bgImageBtn').onclick=function(){$('bgImageInput').click()};
  $('bgImageInput').onchange=function(){
    var f=this.files[0];if(!f)return;
    loadImageFile(f).then(function(im){
      bgImage=im;bgImageName=f.name;bg='image';
      Array.prototype.forEach.call($('bgRow').querySelectorAll('.chip'),function(x){x.classList.remove('sel')});
      $('bgImageBtn').classList.add('sel');
      $('bgImageName').textContent='Background image: '+f.name+' ('+im.naturalWidth+'×'+im.naturalHeight+')';
      log('background image set '+f.name+' '+im.naturalWidth+'x'+im.naturalHeight);
      render();
    }).catch(function(e){log('background image FAILED '+(e&&e.message||e));setStatus('Could not open that background image.')});
  };
  $('autoFaceBtn').onclick=applyAutoFace;
  $('cropResetBtn').onclick=function(){setCrop(0.5,0.5,1,false);render();log('crop reset centre')};
  [['cropX','cx'],['cropY','cy'],['cropZoom','zoom']].forEach(function(pair){
    $(pair[0]).oninput=function(){
      var n=$(pair[0]+'Val');if(document.activeElement!==n)n.value=this.value;
      crop[pair[1]]=+this.value/100;crop.auto=false;render();
    };
    $(pair[0]).onchange=function(){log('crop '+pair[1]+'='+crop[pair[1]].toFixed(2))};
  });
  ['feather','bright','contrast','saturate','skin'].forEach(function(id){
    $(id).oninput=function(){var n=$(id+'Val');if(document.activeElement!==n)n.value=this.value;render()};
    $(id).onchange=function(){log('control '+id+'='+this.value)};
  });
  $('brushSize').oninput=function(){if(document.activeElement!==$('brushSizeVal'))$('brushSizeVal').value=this.value};
  function setBrush(b){brush=b;$('eraseBtn').classList.toggle('sel',b==='erase');$('restoreBtn').classList.toggle('sel',b==='restore');$('brushOffBtn').classList.toggle('sel',b==='off');$('view').style.cursor=b==='off'?'grab':'crosshair'}
  setBrush('off');
  $('eraseBtn').onclick=function(){setBrush('erase')};
  $('restoreBtn').onclick=function(){setBrush('restore')};
  $('brushOffBtn').onclick=function(){setBrush('off')};
  $('resetTouch').onclick=function(){['bright','contrast','saturate'].forEach(function(id){$(id).value=100;$(id+'Val').value=100});$('skin').value=0;$('skinVal').value=0;render()};
  $('undoBtn').onclick=function(){if(!undoStack.length)return;redoStack.push(mask.toDataURL());restoreMask(undoStack.pop());syncUndo()};
  $('redoBtn').onclick=function(){if(!redoStack.length)return;undoStack.push(mask.toDataURL());restoreMask(redoStack.pop());syncUndo()};
  document.addEventListener('keydown',function(e){
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?$('redoBtn'):$('undoBtn')).click()}
  });
  var v=$('view');
  var panning=null;
  v.addEventListener('pointerdown',function(e){
    if(brush!=='off'&&hasCut){painting=true;pushUndo();brushAt(e);return}
    panning={x:e.clientX,y:e.clientY,panX:panX,panY:panY};
    v.style.cursor='grabbing';
  });
  window.addEventListener('pointermove',function(e){
    if(painting){brushAt(e);return}
    if(panning)setViewZoom(viewZoom,panning.panX+(e.clientX-panning.x),panning.panY+(e.clientY-panning.y));
  });
  window.addEventListener('pointerup',function(){painting=false;panning=null;v.style.cursor=brush==='off'?'grab':'crosshair'});
  $('drop').addEventListener('wheel',function(e){
    if(!img)return;e.preventDefault();
    setViewZoom(viewZoom*(e.deltaY<0?1.15:0.87));
  },{passive:false});
  $('zoomInBtn').onclick=function(){setViewZoom(viewZoom*1.25)};
  $('zoomOutBtn').onclick=function(){setViewZoom(viewZoom/1.25)};
  $('zoomFitBtn').onclick=function(){setViewZoom(1,0,0);log('view zoom fit')};
  $('sizeSel').onchange=function(){updateSizeWarn();render();if(hasCut)applyAutoFaceIfPassport();uiSync()};$('customW').oninput=updateSizeWarn;$('customH').oninput=updateSizeWarn;
  initUI();
}

/* ---------- v1.5 editor UI: rail, presets, mode, steps, shortcuts ---------- */
var uiSaved=false,uiLastImg=null;
function uiSync(){
  /* steps: 1 Open, 2 Remove, 3 Fix, 4 Size, 5 Save */
  if(img!==uiLastImg){uiLastImg=img;uiSaved=false}
  var cur=!img?1:!hasCut?2:($('sizeSel').value==='0x0'?3:uiSaved?5:4);
  Array.prototype.forEach.call(document.querySelectorAll('.step'),function(s){
    var n=+s.getAttribute('data-step');
    s.classList.toggle('done',n<cur||(n===5&&uiSaved));
    s.classList.toggle('on',n===cur&&!(n===5&&uiSaved));
    s.textContent=(n<cur||(n===5&&uiSaved)?'✓ ':'')+['','1 Open','2 Remove','3 Fix Edges','4 Size','5 Save'][n];
  });
  /* rail active states mirror real tool state */
  $('railErase').classList.toggle('sel',brush==='erase');
  $('railRestore').classList.toggle('sel',brush==='restore');
  $('railPan').classList.toggle('sel',brush==='off'&&!!img);
  $('railRemove').classList.toggle('sel',!!hasCut);
  $('railUndo').disabled=!undoStack.length;
  $('railRemove').disabled=!img||$('removeBtn').disabled;
}
function applyPreset(name){
  Array.prototype.forEach.call($('presetRow').querySelectorAll('.preset'),function(b){
    b.classList.toggle('sel',b.getAttribute('data-preset')===name);
  });
  function pickBg(v){var b=$('bgRow').querySelector('[data-bg="'+v+'"]');if(b)b.click()}
  function pickSize(v){$('sizeSel').value=v;$('sizeSel').onchange()}
  if(name==='passport-white'){pickBg('#ffffff');pickSize('413x531')}
  else if(name==='passport-blue'){pickBg('#2f6fd0');pickSize('413x531')}
  else if(name==='enlargement'){pickBg('transparent');pickSize('1500x2100')}
  log('preset '+name+' bg='+bg+' size='+$('sizeSel').value);
  setStatus('Preset: '+name.replace('-',' ')+'. '+(img?(hasCut?'Adjust, then Save Photo.':'Click Remove Background.'):'Open a photo to start.'));
  uiSync();
}
function setMode(m){
  document.body.classList.toggle('beginner',m==='beginner');
  Array.prototype.forEach.call($('modeRow').querySelectorAll('[data-mode]'),function(b){
    b.classList.toggle('sel',b.getAttribute('data-mode')===m);
  });
  try{localStorage.setItem('dl_mode',m)}catch(e){}
  log('mode '+m);
  var cur=document.querySelector('#adjustBar .adj.sel');
  if(m==='beginner'&&cur&&cur.getAttribute('data-panel')==='touchup')showPanel('fix');
}
var PANEL_TITLES={background:'Background',fix:'Fix Edges',touchup:'Touch-up',size:'Print Size',sheet:'Passport Sheet',batch:'Batch Mode'};
function showPanel(name){
  if(document.body.classList.contains('beginner')&&name==='touchup')name='fix';
  Array.prototype.forEach.call(document.querySelectorAll('#adjustBar .adj'),function(b){
    b.classList.toggle('sel',b.getAttribute('data-panel')===name);
  });
  Array.prototype.forEach.call(document.querySelectorAll('.card[data-panel]'),function(c){
    c.classList.toggle('open',c.getAttribute('data-panel')===name);
    c.classList.remove('collapsed');
    var ch=c.querySelector('.chev');if(ch)ch.textContent='▾';
  });
  $('panelTitle').textContent=PANEL_TITLES[name]||name;
  log('panel '+name);
}
function initUI(){
  /* v1.6 top adjustment bar: one panel open in right column */
  $('adjustBar').addEventListener('click',function(e){
    var b=e.target.closest('[data-panel]');if(b)showPanel(b.getAttribute('data-panel'));
  });
  showPanel('fix');
  /* v1.6 type-in numbers beside every slider, synced both ways */
  Array.prototype.forEach.call(document.querySelectorAll('.slider input[type=range]'),function(sl){
    var num=$(sl.id+'Val');if(!num)return;
    function applyTyped(){
      if(num._lastTyped===num.value&&document.activeElement!==num)return;
      var v=parseFloat(num.value);
      if(isNaN(v)){num.value=sl.value;return}
      v=Math.max(+sl.min,Math.min(+sl.max,Math.round(v)));
      num.value=v;sl.value=v;num._lastTyped=String(v);
      if(sl.oninput)sl.oninput.call(sl);
      if(sl.onchange)sl.onchange.call(sl);
      log('typed '+sl.id+'='+v);
    }
    num.addEventListener('focus',function(){num.select()});
    num.addEventListener('change',applyTyped);
    num.addEventListener('keydown',function(e){if(e.key==='Enter'){applyTyped();num.blur()}});
  });
  /* collapsible panels */
  Array.prototype.forEach.call(document.querySelectorAll('[data-collapse]'),function(h){
    h.onclick=function(){
      var card=h.parentNode;card.classList.toggle('collapsed');
      h.querySelector('.chev').textContent=card.classList.contains('collapsed')?'▸':'▾';
    };
  });
  /* presets + mode */
  $('presetRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-preset]');if(b)applyPreset(b.getAttribute('data-preset'));
  });
  $('modeRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-mode]');if(b)setMode(b.getAttribute('data-mode'));
  });
  var savedMode='pro';try{savedMode=localStorage.getItem('dl_mode')||'pro'}catch(e){}
  setMode(savedMode==='beginner'?'beginner':'pro');
  /* rail proxies existing controls — single source of truth */
  $('railOpen').onclick=function(){$('fileInput').click()};
  $('railRemove').onclick=function(){if(!$('removeBtn').disabled)removeBg()};
  $('railErase').onclick=function(){showPanel('fix');$('eraseBtn').click();uiSync()};
  $('railRestore').onclick=function(){showPanel('fix');$('restoreBtn').click();uiSync()};
  $('railPan').onclick=function(){$('brushOffBtn').click();uiSync()};
  $('railZoom').onclick=function(){$('zoomInBtn').click()};
  $('railUndo').onclick=function(){$('undoBtn').click();uiSync()};
  $('railBatch').onclick=function(){showPanel('batch');$('batchOpenBtn').focus()};
  $('railLog').onclick=function(){$('logPanel').hidden=!$('logPanel').hidden;$('railLog').classList.toggle('sel',!$('logPanel').hidden)};
  $('closeLogBtn').onclick=function(){$('logPanel').hidden=true;$('railLog').classList.remove('sel')};
  $('saveBtn').addEventListener('click',function(){uiSaved=true;setTimeout(uiSync,50)});
  /* keyboard shortcuts (ignore while typing) */
  document.addEventListener('keydown',function(e){
    var t=e.target,tag=t&&t.tagName;
    if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||(t&&t.isContentEditable))return;
    if($('app').hidden)return;
    var k=(e.key||'').toLowerCase();
    if((e.ctrlKey||e.metaKey)&&k==='s'){e.preventDefault();if(!$('saveBtn').disabled)save();return}
    if(e.ctrlKey||e.metaKey||e.altKey)return; /* Ctrl+Z handled in init */
    if(k==='o'){$('fileInput').click()}
    else if(k==='r'){if(img&&!$('removeBtn').disabled)removeBg()}
    else if(k==='e'){$('eraseBtn').click();uiSync()}
    else if(k==='b'){$('restoreBtn').click();uiSync()}
    else if(k==='h'){$('brushOffBtn').click();uiSync()}
    else if(k==='z'){$('zoomInBtn').click()}
  });
  setInterval(uiSync,600);
  uiSync();
}
document.addEventListener('DOMContentLoaded',init);
