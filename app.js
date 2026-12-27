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
  return fetchTest('model/u2netp.onnx')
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
  $('lockScreen').hidden=true;$('app').hidden=false;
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
var maskVersion=0,maskCache={key:'',canvas:null};
var undoStack=[],redoStack=[];
function currentSettings(){
  return {bg:bg,feather:+$('feather').value,bright:+$('bright').value,contrast:+$('contrast').value,
    saturate:+$('saturate').value,skin:+$('skin').value,fmt:$('fmtSel').value,size:exportSize()};
}
function setStatus(t){$('status').textContent=t}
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
    $('removeBtn').disabled=false;$('beforeBtn').disabled=false;$('saveBtn').disabled=false;$('sheetBtn').disabled=false;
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
function cutoutCanvas(w,h,srcImg,srcMask,st){
  srcImg=srcImg||img;srcMask=srcMask||mask;st=st||currentSettings();
  var out=document.createElement('canvas');out.width=w;out.height=h;
  var c=out.getContext('2d');
  var filt='brightness('+st.bright+'%) contrast('+st.contrast+'%) saturate('+st.saturate+'%)';
  c.filter=filt;
  c.drawImage(srcImg,0,0,w,h);c.filter='none';
  if(st.skin>0){c.globalAlpha=st.skin/100;c.filter=filt+' blur(3px)';c.drawImage(srcImg,0,0,w,h);c.filter='none';c.globalAlpha=1}
  c.globalCompositeOperation='destination-in';
  c.drawImage(processedMask(w,h,srcMask,st.feather),0,0);
  c.globalCompositeOperation='source-over';
  return out;
}
function render(){
  if(!img)return;
  var v=$('view'),maxW=1400,scale=Math.min(1,maxW/img.naturalWidth);
  v.width=Math.round(img.naturalWidth*scale);v.height=Math.round(img.naturalHeight*scale);
  var c=v.getContext('2d');
  if(showBefore){c.drawImage(img,0,0,v.width,v.height);return}
  /* touch-up sliders apply even before Remove Background (mask is all-white) */
  if(!hasCut){c.drawImage(cutoutCanvas(v.width,v.height),0,0);return}
  if(bg==='transparent')checker(c,v.width,v.height);
  else{c.fillStyle=bg;c.fillRect(0,0,v.width,v.height)}
  c.drawImage(cutoutCanvas(v.width,v.height),0,0);
}

/* ---------- AI cutout (u2netp via ONNX Runtime Web, WASM) ---------- */
var session=null;
function getSession(){
  if(session)return Promise.resolve(session);
  ort.env.wasm.numThreads=1;ort.env.wasm.simd=true;
  ort.env.wasm.wasmPaths=baseUrl()+'lib/';
  log('ORT wasmPaths='+ort.env.wasm.wasmPaths);
  log('ORT model='+baseUrl()+'model/u2netp.onnx');
  return ort.InferenceSession.create(baseUrl()+'model/u2netp.onnx',{executionProviders:['wasm']})
    .then(function(s){session=s;log('ORT session ready, inputs='+s.inputNames.join(','));return s});
}
function aiMaskFor(srcImg){
  var S=320,cv=document.createElement('canvas');cv.width=S;cv.height=S;
  var c=cv.getContext('2d');c.drawImage(srcImg,0,0,S,S);
  var d=c.getImageData(0,0,S,S).data;
  var mean=[0.485,0.456,0.406],std=[0.229,0.224,0.225],input=new Float32Array(3*S*S);
  var max=0,i;for(i=0;i<d.length;i+=4){var m=Math.max(d[i],d[i+1],d[i+2])/255;if(m>max)max=m}
  if(!max)max=1;
  for(var y=0;y<S;y++)for(var x=0;x<S;x++){
    var p=(y*S+x)*4;
    for(var ch=0;ch<3;ch++)input[ch*S*S+y*S+x]=((d[p+ch]/255/max)-mean[ch])/std[ch];
  }
  return getSession().then(function(s){
    var feeds={};feeds[s.inputNames[0]]=new ort.Tensor('float32',input,[1,3,S,S]);
    return s.run(feeds);
  }).then(function(out){
    var o=out[Object.keys(out)[0]].data,mn=1e9,mx=-1e9;
    for(i=0;i<o.length;i++){if(o[i]<mn)mn=o[i];if(o[i]>mx)mx=o[i]}
    var mc=document.createElement('canvas');mc.width=S;mc.height=S;
    var mctx=mc.getContext('2d'),id=mctx.createImageData(S,S);
    for(i=0;i<S*S;i++){var v=Math.round(255*(o[i]-mn)/(mx-mn||1));id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=255;id.data[i*4+3]=v}
    mctx.putImageData(id,0,0);
    var full=document.createElement('canvas');full.width=srcImg.naturalWidth;full.height=srcImg.naturalHeight;
    var fc=full.getContext('2d');fc.imageSmoothingEnabled=true;fc.drawImage(mc,0,0,full.width,full.height);
    return full;
  });
}
function removeBg(){
  if(!img)return;
  $('progress').hidden=false;$('removeBtn').disabled=true;setStatus('Removing background… first run loads the AI model.');log('remove background started');
  aiMaskFor(img).then(function(full){
    pushUndo();
    var m=mask.getContext('2d');m.clearRect(0,0,mask.width,mask.height);m.drawImage(full,0,0);
    maskVersion++;hasCut=true;showBefore=false;render();
    setStatus('Background removed. Fix edges with feather / eraser if needed.');log('remove background DONE');
  }).catch(function(e){
    log('AI FAILED: '+(e&&e.message||e));setStatus('AI failed: '+e.message+' — click Run Check below, then Copy Log. Reopen via Start Design Lab.bat.');
  }).then(function(){$('progress').hidden=true;$('removeBtn').disabled=false});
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
  if(st.bg!=='transparent'||st.fmt==='jpg'){c.fillStyle=st.bg==='transparent'?'#ffffff':st.bg;c.fillRect(0,0,W,H)}
  var src=cutoutCanvas(srcImg.naturalWidth,srcImg.naturalHeight,srcImg,srcMask,st);
  var scale=Math.max(W/srcImg.naturalWidth,H/srcImg.naturalHeight);
  var dw=srcImg.naturalWidth*scale,dh=srcImg.naturalHeight*scale;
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
  var st=currentSettings();
  var out=exportCanvasFor(img,mask,st);
  canvasBytes(out,st.fmt).then(function(bytes){
    downloadBytes(bytes,imgName+'-designlab-'+out.width+'x'+out.height+'.'+st.fmt,st.fmt==='png'?'image/png':'image/jpeg');
    setStatus('Saved '+out.width+'×'+out.height+' at 300 DPI.');log('saved '+out.width+'x'+out.height+' '+st.fmt);
  }).catch(function(e){log('save FAILED '+(e&&e.message||e));setStatus('Save failed: '+(e&&e.message||e))});
}

/* ---------- Wire UI ---------- */
function init(){
  log('Design Lab v1.3 started protocol='+location.protocol);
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
  $('bgRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-bg]');if(!b)return;bg=b.getAttribute('data-bg');
    Array.prototype.forEach.call($('bgRow').querySelectorAll('.chip'),function(x){x.classList.remove('sel')});
    b.classList.add('sel');render();
  });
  $('bgColor').oninput=function(){bg=this.value;render()};
  ['feather','bright','contrast','saturate','skin'].forEach(function(id){
    $(id).oninput=function(){this.nextElementSibling.textContent=this.value;render()};
    $(id).onchange=function(){log('control '+id+'='+this.value)};
  });
  $('brushSize').oninput=function(){$('brushVal').textContent=this.value};
  function setBrush(b){brush=b;$('eraseBtn').classList.toggle('sel',b==='erase');$('restoreBtn').classList.toggle('sel',b==='restore');$('brushOffBtn').classList.toggle('sel',b==='off');$('view').style.cursor=b==='off'?'default':'crosshair'}
  setBrush('off');
  $('eraseBtn').onclick=function(){setBrush('erase')};
  $('restoreBtn').onclick=function(){setBrush('restore')};
  $('brushOffBtn').onclick=function(){setBrush('off')};
  $('resetTouch').onclick=function(){['bright','contrast','saturate'].forEach(function(id){$(id).value=100;$(id).nextElementSibling.textContent='100'});$('skin').value=0;$('skin').nextElementSibling.textContent='0';render()};
  $('undoBtn').onclick=function(){if(!undoStack.length)return;redoStack.push(mask.toDataURL());restoreMask(undoStack.pop());syncUndo()};
  $('redoBtn').onclick=function(){if(!redoStack.length)return;undoStack.push(mask.toDataURL());restoreMask(redoStack.pop());syncUndo()};
  document.addEventListener('keydown',function(e){
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?$('redoBtn'):$('undoBtn')).click()}
  });
  var v=$('view');
  v.addEventListener('pointerdown',function(e){if(brush==='off'||!hasCut)return;painting=true;pushUndo();brushAt(e)});
  v.addEventListener('pointermove',function(e){if(painting)brushAt(e)});
  window.addEventListener('pointerup',function(){painting=false});
  $('sizeSel').onchange=updateSizeWarn;$('customW').oninput=updateSizeWarn;$('customH').oninput=updateSizeWarn;
}
document.addEventListener('DOMContentLoaded',init);
