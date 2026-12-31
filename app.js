'use strict';
/* Design Lab — offline background removal for Windows 7. MIT. */
var VERSION='2.29'; /* single version source: DOM [data-version], log. Bump with tools/bump-version.mjs (also updates cache-bust queries + README.txt). */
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
/* Global shortcuts must never fire while typing or while a dialog /
   lightbox / custom select owns the keyboard. */
function shortcutsBlocked(e){
  var t=e&&e.target,tag=t&&t.tagName;
  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||(t&&t.isContentEditable))return true;
  var ids=['modalBackdrop','settingsBackdrop','lightboxBackdrop'];
  for(var i=0;i<ids.length;i++){var el=$(ids[i]);if(el&&!el.hidden)return true}
  return !!document.querySelector('.csel.open');
}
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
  return ((model==='pro'||model==='beta')?Promise.resolve(log('fetch test skipped for '+model+' (optional pack)')):fetchTest('model/'+MODELS[model].file))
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
      /* v2.14: a wrong PC clock (dead CMOS battery resets to 2010 on
         restart) must not lock out a valid licence. Warn, don't reject. */
      lic.clockWarn=(now<last-864e5)||now<1577836800000; /* before 2020 */
      if(lic.clockWarn)log('licence clock warning now='+new Date(now).toISOString()+' last='+(last?new Date(last).toISOString():'-'));
      if(now>last)localStorage.setItem('dl_last',String(now));
      return now<lic.expiry?lic:null;
    }).catch(function(){return null});
}
var licenceInfo=null;
function showApp(lic){
  licenceInfo=lic;
  $('lockScreen').hidden=true;$('app').hidden=false;$('stepsBar').hidden=false;$('adjustBar').hidden=false;
  var days=Math.ceil((lic.expiry-Date.now())/864e5);
  var badge=$('licenceBadge');
  badge.textContent=lic.clockWarn?'Licensed · check PC date/time':(days<=30?('Licence expires in '+days+' day'+(days===1?'':'s')):('Licensed · '+days+' days left'));
  if(lic.clockWarn)setTimeout(function(){if(typeof toast==='function')toast('error','PC date/time looks wrong','Your licence is still valid, but set the Windows date and time correctly (click the clock, bottom-right) so expiry works.')},600);
  badge.classList.toggle('warn-badge',days<=30&&days>7);
  badge.classList.toggle('danger-badge',days<=7);
  if(days<=30){log('licence expiry warning days='+days);
    setTimeout(function(){if(typeof toast==='function')toast(days<=7?'error':'info','Licence expires in '+days+' day'+(days===1?'':'s'),'Send this computer\'s ID (Settings → About) to ZCODE Studio for a new code before it runs out.')},600);}
  if(typeof syncPanelResizeAria==='function')syncPanelResizeAria();
}
function copyText(text,okTitle){
  function done(){toast('success',okTitle,'Paste it to ZCODE Studio.');log('copied: '+okTitle)}
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done,function(){fallback()});
  else fallback();
  function fallback(){var t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();try{document.execCommand('copy')}catch(e){}document.body.removeChild(t);done()}
}
function initLicence(){
  $('machineId').textContent=machineId();
  if(location.protocol==='file:'&&location.search.indexOf('via=launcher')<0){
    log('opened directly (no via=launcher) - profile may differ from launcher profile');
    var lw=$('lockWarn');
    if(lw){lw.hidden=false;lw.textContent='You opened index.html directly. That uses a different browser profile from Start Design Lab.bat, so it can ask for a new code even on an activated PC. Close this and open Start Design Lab.bat instead.'}
  }
  if($('copyMachineLockBtn'))$('copyMachineLockBtn').onclick=function(){copyText(machineId(),'Computer ID copied')};
  if($('copyWhatsLockBtn'))$('copyWhatsLockBtn').onclick=function(){copyText('Hello ZCODE Studio, please send my Design Lab activation code. My computer ID is '+machineId(),'WhatsApp message copied')};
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
var bgBlur=0,blurMask=null,blurMaskPainted=false,lastBlurPoint=null; /* Gaussian Blur v2.28 */
var model='people',bgImage=null,bgImageName=''; /* v2.14 People (MODNet) default: faster + cleaner than Objects on people, incl. 2GB shop PC */
var MODELS={
  people:{file:'modnet.onnx',label:'People (MODNet portrait matting, 25 MB)',short:'People'},
  peopleplus:{file:'modnet.onnx',label:'People+ (MODNet flip-TTA, cleaner, 2x slower)',short:'People+'},
  objects:{file:'u2netp.onnx',label:'Objects (u2netp, 5 MB)',short:'Objects'},
  beta:{file:'bilite-dc-w8.onnx',label:'Beta (BiRefNet-Lite int8 384, 47 MB)',short:'Beta'},
  pro:{file:'birefnet-lite-512-fp16.onnx',label:'Pro (BiRefNet-Lite 512, 94 MB)',short:'Pro'}};
var MODEL_ALIAS={fast:'objects',quality:'people',people_plus:'peopleplus'};
function normModel(m){return MODELS[m]?m:(MODEL_ALIAS[m]||'people')}
var PRO_URL='https://huggingface.co/studioludens/birefnet-lite-512/resolve/main/onnx/model_fp16.onnx';
var PRO_BYTES=98484532,PRO_CACHE='design-lab-pro-v1',proState='unknown',proBuffer=null,proDownloading=false;
function proStatus(t){var el=$('proStatus');if(el)el.textContent=t;log('pro: '+t)}
function proSetState(st,msg){
  proState=st;
  var btn=$('proDownloadBtn');
  if(btn){btn.hidden=(st==='ready'||st==='downloading');
    btn.textContent=st==='error'?'Retry Pro download · 94 MB':'Download Pro model · 94 MB';}
  var pr=$('proProgress');if(pr&&st!=='downloading')pr.hidden=true;
  if(msg)proStatus(msg);
}
function proCacheMatch(){
  if(!window.caches)return Promise.resolve(null);
  return caches.open(PRO_CACHE).then(function(c){return c.match(PRO_URL)}).catch(function(){return null});
}
function proCheck(){
  /* online: cached copy? offline: local Pro pack file beside the app? */
  return proCacheMatch().then(function(hit){
    if(hit){proSetState('ready','Pro model ready — downloaded and cached in this browser. Pick Pro, then Remove Background (~20s/photo).');return true}
    if(location.protocol==='file:'){
      return fetch(baseUrl()+'model/'+MODELS.pro.file,{method:'HEAD'}).then(function(r){
        if(r.ok){proSetState('ready','Pro model ready — found in the app model folder. Pick Pro, then Remove Background (~20s/photo).');return true}
        proSetState('missing','Pro pack not installed on this PC. Copy birefnet-lite-512-fp16.onnx into the app model folder, or open the online link on an 8 GB PC to download it.');return false;
      }).catch(function(){proSetState('missing','Pro pack not installed on this PC. Copy birefnet-lite-512-fp16.onnx into the app model folder.');return false});
    }
    proSetState('missing','Not downloaded yet. Download once (94 MB), then it is cached in this browser. Needs 8 GB RAM +; ~20s/photo.');
    return false;
  });
}
function proDownload(){
  if(proDownloading)return Promise.resolve(false);
  if(location.protocol==='file:'){proCheck();toast('info','Pro pack needed offline','Copy birefnet-lite-512-fp16.onnx into the app model folder, then pick Pro again.');return Promise.resolve(false)}
  proDownloading=true;proSetState('downloading');
  var bar=$('proProgressBar'),wrap=$('proProgress');
  if(wrap)wrap.hidden=false;if(bar)bar.style.width='0%';
  proStatus('Downloading Pro model… 0 of 94 MB');
  log('pro download start '+PRO_URL);
  return fetch(PRO_URL).then(function(r){
    if(!r.ok)throw new Error('download HTTP '+r.status);
    var total=+(r.headers.get('content-length')||PRO_BYTES)||PRO_BYTES;
    if(!r.body||!r.body.getReader)return r.arrayBuffer().then(function(ab){return {ab:ab,total:total}});
    var reader=r.body.getReader(),chunks=[],got=0;
    function pump(){
      return reader.read().then(function(x){
        if(x.done){
          var ab=new Uint8Array(got),off=0;
          chunks.forEach(function(ch){ab.set(ch,off);off+=ch.length});
          return {ab:ab.buffer,total:total};
        }
        chunks.push(x.value);got+=x.value.length;
        if(got>PRO_BYTES){if(reader.cancel)reader.cancel();throw new Error('download larger than expected Pro model ('+PRO_BYTES+' bytes)')}
        var pct=Math.min(100,Math.round(got/total*100));
        if(bar)bar.style.width=pct+'%';
        proStatus('Downloading Pro model… '+Math.round(got/1048576)+' of '+Math.round(total/1048576)+' MB ('+pct+'%)');
        return pump();
      });
    }
    return pump();
  }).then(function(res){
    if(res.ab.byteLength!==PRO_BYTES)throw new Error('download wrong size ('+res.ab.byteLength+' bytes, expected '+PRO_BYTES+')');
    proBuffer=res.ab;
    var store=window.caches?caches.open(PRO_CACHE).then(function(c){
      return c.put(PRO_URL,new Response(res.ab.slice(0),{headers:{'Content-Type':'application/octet-stream'}}));
    }).catch(function(e){log('pro cache put FAILED '+(e&&e.message||e))}):Promise.resolve();
    return store.then(function(){
      proDownloading=false;
      proSetState('ready','Pro model ready — cached in this browser. Pick Pro, then Remove Background (~20s/photo).');
      toast('success','Pro model downloaded','94 MB cached. It will not download again in this browser.');
      return true;
    });
  }).catch(function(e){
    proDownloading=false;
    log('pro download FAILED '+(e&&e.message||e));
    proSetState('error','Pro download failed: '+(e&&e.message||e)+' — check internet and retry. People model still works.');
    toast('error','Pro download failed','Check internet and retry. People model still works.');
    return false;
  });
}
function proLoadBuffer(){
  if(proBuffer)return Promise.resolve(proBuffer);
  return proCacheMatch().then(function(hit){
    if(hit)return hit.arrayBuffer();
    /* offline Pro pack file in model/ (also works online if ever bundled) */
    return fetch(baseUrl()+'model/'+MODELS.pro.file).then(function(r){
      if(!r.ok)throw new Error('Pro model not downloaded yet');
      return r.arrayBuffer();
    });
  }).then(function(ab){
    if(ab.byteLength!==PRO_BYTES){
      if(window.caches)caches.open(PRO_CACHE).then(function(c){return c.delete(PRO_URL)}).catch(function(){});
      proSetState('error','Pro model file is the wrong size ('+ab.byteLength+' bytes, expected '+PRO_BYTES+') — removed from cache. Download it again, or re-copy the Pro pack.');
      throw new Error('Pro model file wrong size ('+ab.byteLength+' bytes)');
    }
    proBuffer=ab;return ab;
  });
}

/* Beta BiRefNet-Lite int8 @384: optional 47MB pack + ORT Web 1.26 in an
   isolated iframe (beta.html) so the newer runtime can never break the
   bundled 1.17 runtime used by People/Objects/Pro. Fallback = People. */
var BETA_URL='https://huggingface.co/pablitoooo/birefnet-lite-onnx-int8/resolve/main/bilite-dc-w8.onnx';
var BETA_BYTES=47428513,BETA_CACHE='design-lab-beta-v1',betaState='unknown',betaBuffer=null,betaDownloading=false,betaFrame=null,betaReady=null,betaSeq=0,betaPending={};
function betaStatus(t){var el=$('betaStatus');if(el)el.textContent=t;log('beta: '+t)}
function betaSetState(st,msg){betaState=st;var btn=$('betaDownloadBtn');
  if(btn){btn.hidden=(st==='ready'||st==='downloading');btn.textContent=st==='error'?'Retry Beta download · 47 MB':'Download Beta model · 47 MB';}
  var pr=$('betaProgress');if(pr&&st!=='downloading')pr.hidden=true;
  if(msg)betaStatus(msg);}
function betaCacheMatch(){if(!window.caches)return Promise.resolve(null);
  return caches.open(BETA_CACHE).then(function(c){return c.match(BETA_URL)}).catch(function(){return null});}
function betaCheck(){return betaCacheMatch().then(function(hit){
  if(hit){betaSetState('ready','Beta model ready — cached in this browser. Pick Beta, then Remove Background (slow, single photos).');return true}
  if(location.protocol==='file:'){
    return fetch(baseUrl()+'model/'+MODELS.beta.file,{method:'HEAD'}).then(function(r){
      if(r.ok){betaSetState('ready','Beta model ready — found in the app model folder. Pick Beta, then Remove Background (slow, single photos).');return true}
      betaSetState('missing','Beta pack not installed on this PC. Copy the Beta pack into the app folder, or open the online link to download it.');return false;
    }).catch(function(){betaSetState('missing','Beta pack not installed on this PC. Copy the Beta pack into the app folder.');return false});
  }
  betaSetState('missing','Not downloaded yet. Download once (47 MB), then cached. Experimental on Win 7 / 2 GB — single photos, close Photoshop/Corel first.');
  return false;});}
function betaDownload(){
  if(betaDownloading)return Promise.resolve(false);
  if(location.protocol==='file:'){betaCheck();toast('info','Beta pack needed offline','Copy the Beta pack into the app folder, then pick Beta again.');return Promise.resolve(false)}
  betaDownloading=true;betaSetState('downloading');
  var bar=$('betaProgressBar'),wrap=$('betaProgress');
  if(wrap)wrap.hidden=false;if(bar)bar.style.width='0%';
  betaStatus('Downloading Beta model… 0 of 47 MB');log('beta download start '+BETA_URL);
  return fetch(BETA_URL).then(function(r){
    if(!r.ok)throw new Error('download HTTP '+r.status);
    var total=+(r.headers.get('x-linked-size')||r.headers.get('content-length')||BETA_BYTES)||BETA_BYTES;
    if(!r.body||!r.body.getReader)return r.arrayBuffer().then(function(ab){return {ab:ab,total:total}});
    var reader=r.body.getReader(),chunks=[],got=0;
    function pump(){return reader.read().then(function(x){
      if(x.done){var ab=new Uint8Array(got),off=0;chunks.forEach(function(ch){ab.set(ch,off);off+=ch.length});return {ab:ab.buffer,total:total};}
      chunks.push(x.value);got+=x.value.length;
      if(got>BETA_BYTES){if(reader.cancel)reader.cancel();throw new Error('download larger than expected Beta model ('+BETA_BYTES+' bytes)')}
      var pct=Math.min(100,Math.round(got/total*100));
      if(bar)bar.style.width=pct+'%';
      betaStatus('Downloading Beta model… '+Math.round(got/1048576)+' of '+Math.round(total/1048576)+' MB ('+pct+'%)');
      return pump();});}
    return pump();
  }).then(function(res){
    if(res.ab.byteLength!==BETA_BYTES)throw new Error('download wrong size ('+res.ab.byteLength+' bytes, expected '+BETA_BYTES+')');
    betaBuffer=res.ab;
    var store=window.caches?caches.open(BETA_CACHE).then(function(c){
      return c.put(BETA_URL,new Response(res.ab.slice(0),{headers:{'Content-Type':'application/octet-stream'}}));
    }).catch(function(e){log('beta cache put FAILED '+(e&&e.message||e))}):Promise.resolve();
    return store.then(function(){betaDownloading=false;
      betaSetState('ready','Beta model ready — cached in this browser. Pick Beta, then Remove Background (slow, single photos).');
      toast('success','Beta model downloaded','47 MB cached. It will not download again in this browser.');return true;});
  }).catch(function(e){betaDownloading=false;log('beta download FAILED '+(e&&e.message||e));
    betaSetState('error','Beta download failed: '+(e&&e.message||e)+' — check internet and retry. People model still works.');
    toast('error','Beta download failed','Check internet and retry. People model still works.');return false;});
}
function betaLoadBuffer(){
  if(betaBuffer)return Promise.resolve(betaBuffer);
  return betaCacheMatch().then(function(hit){
    if(hit)return hit.arrayBuffer();
    return fetch(baseUrl()+'model/'+MODELS.beta.file).then(function(r){
      if(!r.ok)throw new Error('Beta model not downloaded yet');return r.arrayBuffer();});
  }).then(function(ab){
    if(ab.byteLength!==BETA_BYTES){
      if(window.caches)caches.open(BETA_CACHE).then(function(c){return c.delete(BETA_URL)}).catch(function(){});
      betaSetState('error','Beta model file is the wrong size ('+ab.byteLength+' bytes, expected '+BETA_BYTES+') — removed from cache. Download it again, or re-copy the Beta pack.');
      throw new Error('Beta model file wrong size ('+ab.byteLength+' bytes)');
    }
    betaBuffer=ab;return ab;});
}
function betaEnsureFrame(){
  if(betaReady)return betaReady;
  betaReady=new Promise(function(resolve,reject){
    var f=document.createElement('iframe');
    f.style.display='none';f.setAttribute('aria-hidden','true');f.title='Beta model runner';
    var to=setTimeout(function(){reject(new Error('Beta runner did not start (lib-beta missing?)'))},30000);
    function onMsg(e){if(e.data&&e.data.type==='beta-ready'){clearTimeout(to);window.removeEventListener('message',onMsg);resolve(f)}}
    window.addEventListener('message',onMsg);
    f.src=baseUrl()+'beta.html';document.body.appendChild(f);betaFrame=f;
  }).catch(function(e){betaReady=null;throw e});
  return betaReady;
}
window.addEventListener('message',function(e){
  var d=e.data;if(!d||d.type!=='beta-result')return;
  var p=betaPending[d.id];if(!p)return;delete betaPending[d.id];
  if(d.error)p.reject(new Error(d.error));else p.resolve(d);
});
function betaRun(input,W,H){
  return Promise.all([betaEnsureFrame(),betaLoadBuffer()]).then(function(r){
    var frame=r[0],buf=r[1],id=++betaSeq;
    return new Promise(function(resolve,reject){
      var to=setTimeout(function(){delete betaPending[id];window._betaModelSent=false;reject(new Error('Beta timed out after 3 minutes'))},180000);
      betaPending[id]={resolve:function(d){clearTimeout(to);log('beta run '+d.ms+'ms (load '+d.loadMs+'ms)');resolve(new Float32Array(d.mask))},
                       reject:function(e){clearTimeout(to);window._betaModelSent=false;reject(e)}}; /* resend model next try */
      var sendModel=window._betaModelSent?null:buf.slice(0);
      window._betaModelSent=true;
      var inp=input.slice();
      var transfer=[inp.buffer];if(sendModel)transfer.push(sendModel);
      try{frame.contentWindow.postMessage({type:'beta-run',id:id,model:sendModel,input:inp,W:W,H:H},'*',transfer)}
      catch(e){delete betaPending[id];clearTimeout(to);window._betaModelSent=false;reject(e)}
    });
  });
}
function selectModel(m,quiet){
  model=normModel(m);
  Array.prototype.forEach.call($('modelRow').querySelectorAll('[data-model]'),function(x){
    var on=x.getAttribute('data-model')===model;
    x.classList.toggle('sel',on);x.setAttribute('aria-checked',on?'true':'false');
  });
  var pc=$('proCard');if(pc)pc.classList.toggle('sel',model==='pro');var bc=$('betaCard');if(bc)bc.classList.toggle('sel',model==='beta');
  log('model selected='+model+' '+MODELS[model].label);
  if(quiet)return;
  if(model==='people')setStatus('People model selected — fast default for passport/people. Click Remove Background.');
  else if(model==='peopleplus')setStatus('People+ selected — cleaner edges, about 2× slower. Click Remove Background.');
  else if(model==='objects')setStatus('Objects model selected — products/objects, not people. Click Remove Background.');
  else if(model==='beta'){setStatus('Beta selected — near-Pro, slow, single photos. Close Photoshop/Corel first. Click Remove Background.');
    if(betaState!=='ready'&&betaState!=='downloading')betaCheck();}
  else{
    setStatus('Pro model selected — cleanest edges, ~20s/photo, 8 GB RAM +. Click Remove Background.');
    if(navigator.deviceMemory&&navigator.deviceMemory<=4&&!window._proRamWarned){
      window._proRamWarned=true;
      toast('error','This PC may be too small for Pro','Pro needs 8 GB RAM +. On a 2 GB shop PC use People — Pro can freeze it.');
    }
    if(proState!=='ready'&&proState!=='downloading')proCheck();
  }
}
var crop={cx:0.5,cy:0.5,zoom:1,angle:0,auto:false};
var cropOrient='portrait',cropFit='fill'; /* Crop Studio v2.17 */
/* ---------- Polish v2.18: lighting, Portraiture skin, Reduce Noise ---------- */
var POLISH_DEFAULTS={exposure:0,shadows:0,highlights:0,contrast:0,warmCool:0,colour:0,skin:0,noise:0,sharpness:0,vignette:0,wholeBlur:0,mode:'colour'};
var polishMode='colour',polishCompare=true,polishRenderTimer=null;
function clampNum(v,lo,hi){v=+v;if(isNaN(v))v=0;return Math.max(lo,Math.min(hi,v))}
function normPolish(src){
  src=src||{};var p={},k;
  for(k in POLISH_DEFAULTS)p[k]=POLISH_DEFAULTS[k];
  /* legacy Touch-up / old recipes: bright/contrast/saturate were 100-based, skin 0..60 */
  if(src.exposure===undefined&&src.bright!==undefined)p.exposure=clampNum(src.bright-100,-100,100);
  if(src.contrast!==undefined&&Math.abs(src.contrast)>100)p.contrast=clampNum(src.contrast-100,-100,100);
  if(src.colour===undefined&&src.saturate!==undefined)p.colour=clampNum(src.saturate-100,-100,100);
  ['exposure','shadows','highlights','contrast','warmCool','colour'].forEach(function(k2){
    if(src[k2]!==undefined&&!(k2==='contrast'&&Math.abs(src[k2])>100))p[k2]=clampNum(src[k2],-100,100);});
  if(src.skin!==undefined)p.skin=clampNum(src._legacySkin?src.skin*100/60:src.skin,0,100);
  ['noise','sharpness','vignette'].forEach(function(k2){if(src[k2]!==undefined)p[k2]=clampNum(src[k2],0,100)});
  if(src.wholeBlur!==undefined)p.wholeBlur=clampNum(src.wholeBlur,0,40);
  if(src.mode==='bw'||src.mode==='sepia'||src.mode==='colour')p.mode=src.mode;
  return p;
}
function readPolish(){
  return normPolish({exposure:$('exposure').value,shadows:$('shadows').value,highlights:$('highlights').value,
    contrast:$('contrast').value,warmCool:$('warmCool').value,colour:$('colour').value,skin:$('skin').value,
    noise:$('noise').value,sharpness:$('sharpness').value,vignette:$('vignette').value,wholeBlur:$('wholeBlur').value,mode:polishMode});
}
function setPolish(src){
  var p=normPolish(src);
  ['exposure','shadows','highlights','contrast','warmCool','colour','skin','noise','sharpness','vignette','wholeBlur'].forEach(function(id){
    $(id).value=Math.round(p[id]);var n=$(id+'Val');if(n)n.value=Math.round(p[id]);});
  polishMode=p.mode;
  Array.prototype.forEach.call(document.querySelectorAll('[data-polish-mode]'),function(b){
    var on=b.getAttribute('data-polish-mode')===polishMode;
    b.classList.toggle('sel',on);b.textContent=(on&&polishMode==='colour')?'Colour ✓':b.getAttribute('data-polish-mode')==='bw'?'B&W':b.getAttribute('data-polish-mode')==='sepia'?'Sepia':'Colour';});
  return p;
}
function polishActive(p){p=normPolish(p);
  return p.mode!=='colour'||['exposure','shadows','highlights','contrast','warmCool','colour','skin','noise','sharpness','vignette','wholeBlur'].some(function(k){return p[k]!==0});}
function blurredCopy(src,radius){
  var out=document.createElement('canvas');out.width=src.width;out.height=src.height;
  var c=out.getContext('2d');c.filter='blur('+Math.max(0.4,radius)+'px)';
  /* draw expanded so blur does not fade the edges */
  var m=Math.ceil(radius*2);c.drawImage(src,-m,-m,src.width+2*m,src.height+2*m);c.filter='none';return out;
}
function skinScore(r,g,b){
  var mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
  if(r<45||r<g-8||g<b-18||r-b<12||d<10||d>150)return 0;
  if(r-g>85)return 0; /* strong red lips / clothes */
  var s=Math.min(1,(r-b-10)/45)*Math.min(1,(150-d)/70+0.35);
  if(g<b)s*=0.45;
  return Math.max(0,Math.min(1,s));
}
function applyPolish(canvas,src){
  var p=normPolish(src);p.wholeBlur=0; /* whole-photo blur applies to the finished composite, see finishBlur */
  if(!polishActive(p))return canvas;
  var w=canvas.width,h=canvas.height,c=canvas.getContext('2d');
  var longEdge=Math.max(w,h),unit=Math.max(0.7,longEdge/900);
  var blurData=null;
  if(p.skin>0||p.noise>0){
    var radius=unit*Math.max(p.skin>0?1.6+p.skin/45:0,p.noise>0?1.1+p.noise/60:0);
    blurData=blurredCopy(canvas,radius).getContext('2d').getImageData(0,0,w,h).data;
  }
  var id=c.getImageData(0,0,w,h),d=id.data;
  var expMul=Math.pow(2,p.exposure/100*0.75),conF=1+p.contrast/100*0.8;
  var warmR=1+p.warmCool/100*0.18,warmB=1-p.warmCool/100*0.20;
  for(var i=0;i<d.length;i+=4){
    if(d[i+3]===0)continue;
    var r=d[i],g=d[i+1],b=d[i+2];
    if(blurData){
      var br=blurData[i],bg2=blurData[i+1],bb=blurData[i+2];
      var lum=0.299*r+0.587*g+0.114*b,blum=0.299*br+0.587*bg2+0.114*bb;
      var detail=Math.abs(lum-blum)/255,edgeGuard=Math.exp(-detail*9);
      var aNoise=p.noise>0?(p.noise/100*0.78)*edgeGuard:0;
      var aSkin=p.skin>0?(p.skin/100*0.72)*skinScore(r,g,b)*Math.exp(-detail*11):0;
      var a=Math.min(0.85,Math.max(aNoise,aSkin));
      if(a>0.003){r+=(br-r)*a;g+=(bg2-g)*a;b+=(bb-b)*a;}
    }
    r*=expMul*warmR;g*=expMul;b*=expMul*warmB;
    var vals=[r,g,b];
    for(var ch=0;ch<3;ch++){
      var v=vals[ch]/255;
      if(p.shadows)v+=p.shadows/100*0.34*Math.pow(1-Math.max(0,Math.min(1,v)),2);
      if(p.highlights)v+=p.highlights/100*0.30*Math.pow(Math.max(0,Math.min(1,v)),2);
      v=(v-0.5)*conF+0.5;vals[ch]=v*255;
    }
    r=vals[0];g=vals[1];b=vals[2];
    if(p.colour||p.mode!=='colour'){
      var avg=(r+g+b)/3,mx=Math.max(r,g,b),mn=Math.min(r,g,b);
      var sat=mx>0?(mx-mn)/Math.max(1,mx):0;
      var cf=p.colour>0?1+p.colour/100*0.95*(1.15-sat):1+p.colour/100;
      r=avg+(r-avg)*cf;g=avg+(g-avg)*cf;b=avg+(b-avg)*cf;
      if(p.mode==='bw'){var y=0.299*r+0.587*g+0.114*b;r=g=b=y;}
      else if(p.mode==='sepia'){
        var sr=0.393*r+0.769*g+0.189*b,sg=0.349*r+0.686*g+0.168*b,sb=0.272*r+0.534*g+0.131*b;
        r=sr;g=sg;b=sb;}
    }
    d[i]=r;d[i+1]=g;d[i+2]=b;
  }
  c.putImageData(id,0,0);
  if(p.sharpness>0){
    var blur2=blurredCopy(canvas,Math.max(0.6,unit*0.9)).getContext('2d').getImageData(0,0,w,h).data;
    var id2=c.getImageData(0,0,w,h),d2=id2.data,amt=p.sharpness/100*1.05;
    for(var j=0;j<d2.length;j+=4){
      if(d2[j+3]===0)continue;
      for(var k3=0;k3<3;k3++){
        var diff=(d2[j+k3]-blur2[j+k3])*amt;
        if(diff>38)diff=38;if(diff<-38)diff=-38; /* halo cap */
        d2[j+k3]+=diff;
      }
    }
    c.putImageData(id2,0,0);
  }
  if(p.vignette>0){
    var grad=c.createRadialGradient(w/2,h/2,Math.min(w,h)*0.34,w/2,h/2,Math.max(w,h)*0.72);
    grad.addColorStop(0,'rgba(0,0,0,0)');
    grad.addColorStop(1,'rgba(0,0,0,'+(p.vignette/100*0.55).toFixed(3)+')');
    c.fillStyle=grad;c.fillRect(0,0,w,h);
  }
  return canvas;
}
function computeAutoPolish(srcImg,skin,noise){
  var img=srcImg;
  var sc=Math.min(1,420/Math.max(img.naturalWidth,img.naturalHeight));
  var cv=document.createElement('canvas');
  cv.width=Math.max(1,Math.round(img.naturalWidth*sc));cv.height=Math.max(1,Math.round(img.naturalHeight*sc));
  cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
  var d=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
  /* Gentle visible Auto (v2.24): a good photo still gets a small polish
     (Exposure +6, Shadows +10, Contrast +6, Colour +8, Sharpness 16) so
     tapping Auto visibly does something; dark/flat/dull photos get more.
     Never dulls: exposure/contrast/colour only ever go up, warm/cool is
     judged from neutral areas only (v2.23 lesson: a red/yellow gown read
     as a warm cast and got cooled -45). Blown highlights are the one
     guard: real clipping pulls the exposure floor back and tames
     Highlights instead of lifting whites further. */
  var hist=new Array(256).fill(0),n=0,satSum=0,skinHist=new Array(256).fill(0),skinN=0,clipN=0;
  var neuR=0,neuB=0,neuN=0; /* near-neutral pixels only, for white balance */
  for(var i=0;i<d.length;i+=16){
    var r=d[i],g=d[i+1],b=d[i+2],y=Math.round(0.299*r+0.587*g+0.114*b);
    hist[y]++;n++;if(y>=250)clipN++;
    var mx=Math.max(r,g,b),mn=Math.min(r,g,b),sat=mx?(mx-mn)/mx:0;satSum+=sat;
    if(skinScore(r,g,b)>0.45){skinHist[y]++;skinN++}
    if(sat<0.14&&y>45&&y<225){neuR+=r;neuB+=b;neuN++}
  }
  function pctOf(h,total,q){var need=total*q,acc=0;for(var v=0;v<256;v++){acc+=h[v];if(acc>=need)return v}return 255}
  var lo=pctOf(hist,n,0.02),hi=pctOf(hist,n,0.98),mid=pctOf(hist,n,0.5);
  /* Exposure from median + skin (face), not whole-image mean. Floor +6 so
     a good photo visibly lifts; darker photos scale up to +38. */
  var ref=mid;
  if(skinN>n*0.01)ref=0.55*mid+0.45*pctOf(skinHist,skinN,0.35);
  var exposure=clampNum(Math.round(6+Math.max(0,118-ref)*0.34),6,38);
  var shadows=clampNum(Math.round(10+Math.max(0,105-mid)*0.28),10,36);
  var range=hi-lo;
  var contrast=clampNum(Math.round(6+Math.max(0,165-range)*0.12),6,20);
  /* Blown-highlight guard: only real clipping (>=0.5% near-white) counts,
     not a bright wall or teeth. Pull exposure back, tame Highlights. */
  var clip=clipN/n,highlights=0;
  if(clip>=0.02){exposure=Math.min(exposure,0);highlights=-18;shadows=Math.min(shadows,14)}
  else if(clip>=0.005){exposure=Math.min(exposure,3);highlights=-12}
  else if(hi>248){highlights=clampNum(-Math.round((hi-248)*1.2),-8,0)}
  /* Warm/Cool only from neutral areas (walls/shirts), never from clothes/skin.
     No neutrals = no guess. Small cap + deadzone. */
  var warmCool=0;
  if(neuN>n*0.03){var cast=(neuB-neuR)/neuN;
    if(Math.abs(cast)>=7)warmCool=clampNum(Math.round(cast*0.55),-18,18);}
  var avgSat=satSum/n;
  /* Colour floor +8 (vibrance formula already protects saturated areas);
     dull photos get more. Never desaturates. */
  var colour=clampNum(Math.round(8+Math.max(0,0.30-avgSat)*35),8,22);
  return normPolish({exposure:exposure,shadows:shadows,highlights:highlights,contrast:contrast,
    warmCool:warmCool,colour:colour,skin:skin||0,noise:noise||0,sharpness:16});
}
function autoEnhance(){
  if(!img){setStatus('Open a photo first, then Auto Enhance.');return}
  var ap=computeAutoPolish(img,+$('skin').value,+$('noise').value);
  ap.sharpness=Math.max(16,+$('sharpness').value);ap.vignette=+$('vignette').value;ap.wholeBlur=+$('wholeBlur').value;ap.mode=polishMode;
  var p=setPolish(ap);
  log('auto enhance '+JSON.stringify(p));
  setStatus('Auto Enhance applied — sliders show what changed. Pull any back if it is too much.');
  toast('success','Auto Enhance','Exposure '+p.exposure+', Shadows '+p.shadows+', Colour '+p.colour+'. Adjust any slider.');
  render();
}
function schedulePolishRender(){
  if(polishRenderTimer)clearTimeout(polishRenderTimer);
  polishRenderTimer=setTimeout(function(){polishRenderTimer=null;render()},110);
}
var PRINT_LABELS={'1200x1800':'PC 4×6','1500x2100':'5×7','2400x3000':'8×10','3000x3600':'10×12','3600x4800':'12×16','1240x1748':'A6','1748x2480':'A5','2480x3508':'A4','1050x1500':'Wallet 3.5×5','413x531':'Passport 35×45','600x600':'Passport 2×2'};
var lastFace=null; /* passport guide metrics from latest mask */
var viewZoom=1,panX=0,panY=0;
var maskVersion=0,maskCache={key:'',canvas:null};
var undoStack=[],redoStack=[];
function currentSettings(){
  var pol=readPolish();
  return {bg:bg,bgImage:bgImage,model:model,feather:+$('feather').value,polish:pol,bgBlur:bgBlur,
    blurMask:blurMask,blurMaskPainted:blurMaskPainted,blurBrushRadius:4+clampNum(+$('blurBrushStrength').value,5,100)/100*28,
    bright:100+pol.exposure,contrast:100+pol.contrast,saturate:100+pol.colour,skin:pol.skin,
    fmt:$('fmtSel').value,size:exportSize(),
    crop:{cx:crop.cx,cy:crop.cy,zoom:crop.zoom,angle:crop.angle||0,auto:crop.auto,fit:cropFit,orient:cropOrient}};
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
  clearSheet('Open a photo, remove background, then Make Passport Sheet.'); /* never hand over previous customer sheet */
  imgName=file.name.replace(/\.[^.]+$/,'');
  var url=URL.createObjectURL(file),im=new Image();
  im.onload=function(){
    img=im;hasCut=false;maskVersion++;mask=document.createElement('canvas');
    mask.width=im.naturalWidth;mask.height=im.naturalHeight;
    var c=mask.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,mask.width,mask.height);
    undoStack=[];redoStack=[];blurMask=document.createElement('canvas');blurMask.width=im.naturalWidth;blurMask.height=im.naturalHeight;blurMaskPainted=false;lastBlurPoint=null;
    $('empty').hidden=true;$('view').hidden=false;
    $('removeBtn').disabled=false;$('beforeBtn').disabled=false;$('saveBtn').disabled=false;$('sheetBtn').disabled=false;$('autoFaceBtn').disabled=false;if($('cropAutoBtn'))$('cropAutoBtn').disabled=false;lastFace=null;setCrop(0.5,0.5,1,false,0);setViewZoom(1,0,0);
    var mp=im.naturalWidth*im.naturalHeight/1e6,mb=(file.size||0)/1048576;
    setStatus(file.name+' · '+im.naturalWidth+'×'+im.naturalHeight+(mp>12||mb>15?' · very large photo — may be slow on old PCs':''));log('photo loaded '+file.name+' '+im.naturalWidth+'x'+im.naturalHeight+' mp='+mp.toFixed(1)+' mb='+mb.toFixed(1));
    if(mp>12||mb>15){log('large photo warning mp='+mp.toFixed(1));setTimeout(function(){toast('info','Very large photo',im.naturalWidth+'×'+im.naturalHeight+' — editing may be slow on an old PC. For passport size, People model is recommended.')},300)}
    render();updateSizeWarn();
  };
  im.onerror=function(){setStatus('Could not open that image.');toast('error','Could not open photo',file.name);log('photo load FAILED '+file.name)};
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
  var sx=rect?rect.x:0,sy=rect?rect.y:0,sw=rect?rect.w:srcImg.naturalWidth,sh=rect?rect.h:srcImg.naturalHeight;
  c.drawImage(srcImg,sx,sy,sw,sh,0,0,w,h);
  applyPolish(out,st.polish||normPolish({bright:st.bright,contrast:st.contrast,saturate:st.saturate,skin:st.skin,_legacySkin:true}));
  c.globalCompositeOperation='destination-in';
  if(rect){
    var mc=document.createElement('canvas');mc.width=Math.max(1,Math.round(sw));mc.height=Math.max(1,Math.round(sh));
    mc.getContext('2d').drawImage(srcMask,sx,sy,sw,sh,0,0,mc.width,mc.height);
    c.drawImage(processedMask(w,h,mc,st.feather),0,0);
  }else c.drawImage(processedMask(w,h,srcMask,st.feather),0,0);
  c.globalCompositeOperation='source-over';
  return out;
}
/* ---------- Gaussian Blur v2.28 (CS6 Filter > Blur) ----------
   Win7-safe: blur by downscaling hard, then upscaling smooth (two passes).
   No per-pixel kernel at full size, so the 2 GB shop PC stays responsive.
   Slider units are px at a 1400px-long-edge photo, scaled to output size. */
function blurRadiusPx(amount,w,h){return amount>0?Math.max(0.6,amount*Math.max(w,h)/1400):0}
function gaussianBlurCanvas(src,radius){
  var w=src.width,h=src.height,out=document.createElement('canvas');out.width=w;out.height=h;
  var c=out.getContext('2d');
  if(radius<0.6){c.drawImage(src,0,0);return out}
  var cur=src;
  [1,0.55].forEach(function(f){
    var r=radius*f;
    /* Edge-replication padding: blur must not zoom/shift the picture
       (an expanded draw misaligns backdrop vs person) or fade edges. */
    var pad=Math.min(160,Math.max(2,Math.ceil(r*1.8)));
    var pw=w+2*pad,ph=h+2*pad;
    var padded=document.createElement('canvas');padded.width=pw;padded.height=ph;
    var pc=padded.getContext('2d');
    pc.drawImage(cur,pad,pad);
    pc.drawImage(cur,0,0,1,h,0,pad,pad,h);              /* left edge */
    pc.drawImage(cur,w-1,0,1,h,pad+w,pad,pad,h);        /* right edge */
    pc.drawImage(cur,0,0,w,1,pad,0,w,pad);              /* top edge */
    pc.drawImage(cur,0,h-1,w,1,pad,pad+h,w,pad);        /* bottom edge */
    pc.drawImage(cur,0,0,1,1,0,0,pad,pad);
    pc.drawImage(cur,w-1,0,1,1,pad+w,0,pad,pad);
    pc.drawImage(cur,0,h-1,1,1,0,pad+h,pad,pad);
    pc.drawImage(cur,w-1,h-1,1,1,pad+w,pad+h,pad,pad);
    var scale=Math.max(0.02,Math.min(0.5,2.2/(r+2.2)));
    var sw=Math.max(2,Math.round(pw*scale)),sh=Math.max(2,Math.round(ph*scale));
    var small=document.createElement('canvas');small.width=sw;small.height=sh;
    var sc=small.getContext('2d');sc.imageSmoothingEnabled=true;sc.imageSmoothingQuality='high';
    sc.drawImage(padded,0,0,sw,sh);
    var up=document.createElement('canvas');up.width=w;up.height=h;
    var uc=up.getContext('2d');uc.imageSmoothingEnabled=true;uc.imageSmoothingQuality='high';
    uc.drawImage(small,pad*scale,pad*scale,w*scale,h*scale,0,0,w,h);
    cur=up;
  });
  c.drawImage(cur,0,0);
  return out;
}
function bgBlurActive(st){return st&&st.bgBlur>0&&(st.bg==='transparent'||st.bg==='image')}
/* Blurred backdrop: original photo (Transparent) or chosen background
   image, built small (it is blurred anyway) with lighting matched. */
function blurredBackdrop(w,h,srcImg,st,rect,srcMask){
  var cap=1400,sc=Math.min(1,cap/Math.max(w,h));
  var bw=Math.max(2,Math.round(w*sc)),bh=Math.max(2,Math.round(h*sc));
  var base=document.createElement('canvas');base.width=bw;base.height=bh;
  var bc=base.getContext('2d');
  if(st.bg==='image'&&st.bgImage)drawCover(bc,st.bgImage,bw,bh);
  else if(rect)bc.drawImage(srcImg,rect.x,rect.y,rect.w,rect.h,0,0,bw,bh);
  else drawCover(bc,srcImg,bw,bh);
  var pol=normPolish(st.polish);pol.skin=0;pol.noise=0;pol.sharpness=0;pol.vignette=0;pol.wholeBlur=0;
  applyPolish(base,pol);
  /* Ghost control: the blurred original still contains the person, which
     shows as a coloured silhouette around the sharp cut-out. Fill the
     person area with background-only colour first (normalised convolution
     at small size: blur colour x background-weight, divide by blurred
     weight), then blur the whole backdrop. Win7-cheap: ~192px maths. */
  if(srcMask&&st.bg!=='image'){
    var mCan=document.createElement('canvas');mCan.width=bw;mCan.height=bh;
    var mc2=mCan.getContext('2d');
    if(rect)mc2.drawImage(srcMask,rect.x,rect.y,rect.w,rect.h,0,0,bw,bh);
    else mc2.drawImage(srcMask,0,0,bw,bh);
    var dil=gaussianBlurCanvas(mCan,Math.max(3,blurRadiusPx(st.bgBlur,bw,bh)*0.7));
    var dc=dil.getContext('2d'),did=dc.getImageData(0,0,bw,bh),dd=did.data;
    for(var di=3;di<dd.length;di+=4)dd[di]=dd[di]>14?255:0;
    dc.putImageData(did,0,0);
    var fs=Math.min(1,192/Math.max(bw,bh));
    var fw=Math.max(8,Math.round(bw*fs)),fh=Math.max(8,Math.round(bh*fs));
    var fBase=document.createElement('canvas');fBase.width=fw;fBase.height=fh;
    fBase.getContext('2d').drawImage(base,0,0,fw,fh);
    var fMask=document.createElement('canvas');fMask.width=fw;fMask.height=fh;
    fMask.getContext('2d').drawImage(dil,0,0,fw,fh);
    var bd=fBase.getContext('2d').getImageData(0,0,fw,fh);
    var md=fMask.getContext('2d').getImageData(0,0,fw,fh).data;
    var wCan=document.createElement('canvas');wCan.width=fw;wCan.height=fh;
    var wid=wCan.getContext('2d').createImageData(fw,fh);
    for(var fi=0;fi<bd.data.length;fi+=4){
      var wt=md[fi+3]>40?0:1;
      bd.data[fi]*=wt;bd.data[fi+1]*=wt;bd.data[fi+2]*=wt;bd.data[fi+3]=255;
      wid.data[fi]=wid.data[fi+1]=wid.data[fi+2]=wt*255;wid.data[fi+3]=255;
    }
    fBase.getContext('2d').putImageData(bd,0,0);
    wCan.getContext('2d').putImageData(wid,0,0);
    var blurR=Math.max(6,Math.round(Math.max(fw,fh)*0.09));
    var colBlur=gaussianBlurCanvas(fBase,blurR).getContext('2d').getImageData(0,0,fw,fh);
    var wBlur=gaussianBlurCanvas(wCan,blurR).getContext('2d').getImageData(0,0,fw,fh).data;
    for(var fj=0;fj<colBlur.data.length;fj+=4){
      var den=Math.max(0.04,wBlur[fj]/255);
      colBlur.data[fj]=Math.min(255,colBlur.data[fj]/den);
      colBlur.data[fj+1]=Math.min(255,colBlur.data[fj+1]/den);
      colBlur.data[fj+2]=Math.min(255,colBlur.data[fj+2]/den);
      colBlur.data[fj+3]=255;
    }
    var fillSmall=document.createElement('canvas');fillSmall.width=fw;fillSmall.height=fh;
    fillSmall.getContext('2d').putImageData(colBlur,0,0);
    var fill=document.createElement('canvas');fill.width=bw;fill.height=bh;
    var fc2=fill.getContext('2d');fc2.imageSmoothingEnabled=true;fc2.imageSmoothingQuality='high';
    fc2.drawImage(fillSmall,0,0,bw,bh);
    fc2.globalCompositeOperation='destination-in';fc2.drawImage(dil,0,0);
    fc2.globalCompositeOperation='source-over';
    bc.drawImage(fill,0,0);
  }
  var blurred=gaussianBlurCanvas(base,blurRadiusPx(st.bgBlur,bw,bh));
  var out=document.createElement('canvas');out.width=w;out.height=h;
  var oc=out.getContext('2d');oc.imageSmoothingEnabled=true;oc.imageSmoothingQuality='high';
  oc.drawImage(blurred,0,0,w,h);
  return out;
}
/* Whole-photo blur + painted blur brush, applied to the finished
   composite so background and person soften together. Alpha shape is
   kept for whole blur (transparent cut-outs do not grow a halo). */
function finishBlur(canvas,st,rect,fitBox){
  st=st||{};
  var whole=st.polish?normPolish(st.polish).wholeBlur:0;
  var out=canvas,w=canvas.width,h=canvas.height;
  if(whole>0){
    var soft=gaussianBlurCanvas(out,blurRadiusPx(whole,w,h));
    var sc2=soft.getContext('2d');
    sc2.globalCompositeOperation='destination-in';sc2.drawImage(out,0,0);
    sc2.globalCompositeOperation='source-over';
    out=soft;
  }
  if(st.blurMask&&st.blurMaskPainted){
    var local=gaussianBlurCanvas(out,blurRadiusPx(st.blurBrushRadius||20,w,h));
    var lc=local.getContext('2d');
    var mc=document.createElement('canvas');mc.width=w;mc.height=h;
    var mctx=mc.getContext('2d');
    if(fitBox)mctx.drawImage(st.blurMask,fitBox.x,fitBox.y,fitBox.w,fitBox.h);
    else if(rect)mctx.drawImage(st.blurMask,rect.x,rect.y,rect.w,rect.h,0,0,w,h);
    else mctx.drawImage(st.blurMask,0,0,w,h);
    lc.globalCompositeOperation='destination-in';lc.drawImage(mc,0,0);
    lc.globalCompositeOperation='source-over';
    var merged=document.createElement('canvas');merged.width=w;merged.height=h;
    var mg=merged.getContext('2d');mg.drawImage(out,0,0);mg.drawImage(local,0,0);
    out=merged;
  }
  return out;
}
function drawScene(c,w,h,st){
  var out=document.createElement('canvas');out.width=w;out.height=h;
  var oc=out.getContext('2d');
  if(hasCut&&bgBlurActive(st))oc.drawImage(blurredBackdrop(w,h,img,st,null,mask),0,0);
  else if(!hasCut){/* whole photo, no backdrop yet */}
  else if(bg==='transparent'){if(dlSettings.checker)checker(oc,w,h);else{oc.fillStyle=document.documentElement.getAttribute('data-theme')==='light'?'#e8e8e8':'#2b362f';oc.fillRect(0,0,w,h)}}
  else if(bg==='image'&&bgImage)drawCover(oc,bgImage,w,h);
  else{oc.fillStyle=bg==='image'?'#ffffff':bg;oc.fillRect(0,0,w,h)}
  oc.drawImage(cutoutCanvas(w,h,img,mask,st),0,0);
  c.drawImage(finishBlur(out,st,null),0,0);
}
function render(){
  if(!img)return;
  var v=$('view');
  /* Win7 preview cap: max 1400 wide / 1600 long edge; full quality on Save */
  var scale=Math.min(1,1400/img.naturalWidth,1600/Math.max(img.naturalWidth,img.naturalHeight));
  v.width=Math.round(img.naturalWidth*scale);v.height=Math.round(img.naturalHeight*scale);
  var c=v.getContext('2d');
  if(showBefore){c.drawImage(img,0,0,v.width,v.height);drawCropOverlay(c,v.width,v.height);return}
  drawScene(c,v.width,v.height,currentSettings());
  if(currentPanel==='touchup'&&polishCompare&&brush==='off'){
    var splitX=Math.round(v.width*clampNum(+$('polishSplit').value,0,100)/100);
    var beforeSt=currentSettings();beforeSt.polish=normPolish({});beforeSt.bgBlur=0;beforeSt.blurMaskPainted=false;
    c.save();c.beginPath();c.rect(0,0,splitX,v.height);c.clip();
    drawScene(c,v.width,v.height,beforeSt);c.restore();
    c.fillStyle='#f5b921';c.fillRect(splitX-1,0,3,v.height);
    c.beginPath();c.arc(splitX,v.height/2,17,0,7);c.fill();
    c.fillStyle='#2e1d05';c.font='bold 15px "Segoe UI",Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText('‹›',splitX,v.height/2+1);
    function tag(txt,x,align){c.font='bold 11px "Segoe UI",Arial';var tw=c.measureText(txt).width+18;
      var tx=align==='right'?x-tw:x;c.fillStyle='rgba(13,21,18,.88)';
      c.beginPath();if(c.roundRect)c.roundRect(tx,10,tw,22,11);else c.rect(tx,10,tw,22);c.fill();
      c.strokeStyle='rgba(245,185,33,.65)';c.stroke();c.fillStyle='#ffd97a';c.textAlign='center';c.fillText(txt,tx+tw/2,21);}
    if(splitX>70)tag('BEFORE',10,'left');
    if(v.width-splitX>110)tag('AFTER · POLISH',v.width-10,'right');
  }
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
  var zoom=Math.max(1,cr.zoom||1); /* zoom<1 would need pixels outside the photo */
  var baseW=Math.min(srcW,srcH*aspect),w=baseW/zoom,h=w/aspect;
  if(h>srcH){h=srcH/zoom;w=h*aspect}
  var x=Math.min(Math.max(cr.cx*srcW-w/2,0),Math.max(0,srcW-w));
  var y=Math.min(Math.max(cr.cy*srcH-h/2,0),Math.max(0,srcH-h));
  return {x:x,y:y,w:w,h:h};
}
function isPassportSize(sz){sz=sz||exportSize();return (sz[0]===413&&sz[1]===531)||(sz[0]===600&&sz[1]===600)}
function passportMetrics(){
  if(!img||!lastFace)return null;
  var sz=exportSize();if(!sz[0])return null;
  var r=cropRect(img.naturalWidth,img.naturalHeight,sz[0]/sz[1]);
  var f=lastFace,H=img.naturalHeight;
  var headPct=f.headH*H/r.h*100;
  var crownPct=(f.crown*H-r.y)/r.h*100;
  var eyePct=(f.eyeY*H-r.y)/r.h*100;
  var chinPct=(f.chin*H-r.y)/r.h*100;
  return {rect:r,headPct:headPct,crownPct:crownPct,eyePct:eyePct,chinPct:chinPct,
    chinIn:chinPct>0&&chinPct<96,shoulders:chinPct<88};
}
function drawCropOverlay(c,vw,vh){
  var sz=exportSize();if(!sz[0])return;
  var r=cropRect(img.naturalWidth,img.naturalHeight,sz[0]/sz[1]);
  var kx=vw/img.naturalWidth,ky=vh/img.naturalHeight;
  var x=r.x*kx,y=r.y*ky,w=r.w*kx,h=r.h*ky;
  if(!isPassportSize(sz)){
    /* Crop Studio frame: dim outside, thirds, safe margin incl. headwear */
    var fitMode=cropFit==='fit';
    var fx=fitMode?2:x,fy=fitMode?2:y,fw=fitMode?vw-4:w,fh=fitMode?vh-4:h;
    if(!fitMode){
      c.fillStyle='rgba(5,10,8,0.52)';
      c.fillRect(0,0,vw,y);c.fillRect(0,y+h,vw,vh-y-h);
      c.fillRect(0,y,x,h);c.fillRect(x+w,y,vw-x-w,h);
    }
    c.strokeStyle='#F5B921';c.lineWidth=Math.max(2.5,vw/350);
    c.strokeRect(fx,fy,fw,fh);
    c.strokeStyle='rgba(255,255,255,0.45)';c.lineWidth=1;
    [1/3,2/3].forEach(function(t){
      c.beginPath();c.moveTo(fx+fw*t,fy);c.lineTo(fx+fw*t,fy+fh);c.stroke();
      c.beginPath();c.moveTo(fx,fy+fh*t);c.lineTo(fx+fw,fy+fh*t);c.stroke();
    });
    var sm=Math.min(fw,fh)*0.045;
    c.strokeStyle='rgba(255,217,122,0.9)';c.setLineDash([6,5]);
    c.strokeRect(fx+sm,fy+sm,fw-2*sm,fh-2*sm);c.setLineDash([]);
    c.font='700 '+Math.max(10,Math.round(vw/95))+'px "Segoe UI",Arial,sans-serif';
    var safe='KEEP HEAD + HEADWEAR INSIDE';
    var sw2=c.measureText(safe).width+16;
    if(sw2<fw-8){
      c.fillStyle='rgba(10,18,14,0.88)';c.fillRect(fx+fw-sw2-6,fy+6,sw2,19);
      c.fillStyle='#FFD97A';c.fillText(safe,fx+fw-sw2+2,fy+19);
    }
    var tag=(PRINT_LABELS[$('sizeSel').value]||(sz[0]+'×'+sz[1]))+' · '+cropOrient+(fitMode?' · fit':'');
    var tw3=c.measureText(tag).width+18;
    c.fillStyle='#F5B921';c.fillRect(Math.max(4,fx),Math.max(4,fy-26),tw3,21);
    c.fillStyle='#2E1D05';c.fillText(tag,Math.max(4,fx)+9,Math.max(4,fy-26)+14);
    if(!fitMode){
      c.fillStyle='#F5B921';c.strokeStyle='#0D1512';c.lineWidth=2;
      [[x,y],[x+w,y],[x,y+h],[x+w,y+h]].forEach(function(pt){
        c.fillRect(pt[0]-8,pt[1]-8,16,16);c.strokeRect(pt[0]-8,pt[1]-8,16,16);
      });
    }
    updateCropStudio();
    return;
  }
  /* Passport Studio guides: dim outside frame, crown/eye/chin lines */
  c.fillStyle='rgba(5,10,8,0.45)';
  c.fillRect(0,0,vw,y);c.fillRect(0,y+h,vw,vh-y-h);
  c.fillRect(0,y,x,h);c.fillRect(x+w,y,vw-x-w,h);
  c.strokeStyle='#F5B921';c.lineWidth=Math.max(2.5,vw/350);
  c.strokeRect(x,y,w,h);
  c.strokeStyle='rgba(255,255,255,0.55)';c.lineWidth=1;c.setLineDash([5,5]);
  c.strokeRect(x+w*0.04,y+h*0.03,w*0.92,h*0.94); /* safe margin */
  c.beginPath();c.moveTo(x+w/2,y);c.lineTo(x+w/2,y+h);c.stroke();c.setLineDash([]);
  var m=passportMetrics();
  var lines=m?[
    {pct:m.crownPct,label:'CROWN + HEADWEAR',col:'#F5B921'},
    {pct:m.eyePct,label:'EYE LINE',col:'#4ADE80'},
    {pct:m.chinPct,label:'CHIN',col:'#FF8A7A'}
  ]:[
    {pct:8,label:'CROWN + HEADWEAR',col:'#F5B921'},
    {pct:42,label:'EYE LINE',col:'#4ADE80'},
    {pct:72,label:'CHIN',col:'#FF8A7A'}
  ];
  c.font='700 '+Math.max(10,Math.round(vw/90))+'px "Segoe UI",Arial,sans-serif';
  lines.forEach(function(L){
    var ly=y+h*L.pct/100;
    if(ly<y-2||ly>y+h+2)return;
    c.strokeStyle=L.col;c.lineWidth=1.6;c.setLineDash([7,5]);
    c.beginPath();c.moveTo(x,ly);c.lineTo(x+w,ly);c.stroke();c.setLineDash([]);
    var tw=c.measureText(L.label).width+14;
    c.fillStyle='rgba(10,18,14,0.88)';
    c.fillRect(x+6,ly-10,tw,18);
    c.strokeStyle=L.col;c.lineWidth=1;c.strokeRect(x+6,ly-10,tw,18);
    c.fillStyle=L.col;c.fillText(L.label,x+13,ly+3);
  });
  if(m){
    var label='HEAD '+Math.round(m.headPct)+'%'+(m.headPct>=60&&m.headPct<=75?' ✓':' !');
    c.font='800 '+Math.max(11,Math.round(vw/80))+'px "Segoe UI",Arial,sans-serif';
    var tw2=c.measureText(label).width+18;
    var bx=Math.min(vw-tw2-6,x+w+8),by=y+h*0.42;
    c.fillStyle=(m.headPct>=60&&m.headPct<=75)?'#F5B921':'#E4572E';
    c.fillRect(bx,by,tw2,24);
    c.fillStyle='#2E1D05';c.fillText(label,bx+9,by+16);
    /* head bracket */
    var hx=x+w+3;
    if(hx<vw-4){
      c.strokeStyle='#F5B921';c.lineWidth=2.5;
      c.beginPath();
      c.moveTo(hx-4,y+h*m.crownPct/100);c.lineTo(hx,y+h*m.crownPct/100);
      c.lineTo(hx,y+h*m.chinPct/100);c.lineTo(hx-4,y+h*m.chinPct/100);
      c.stroke();
    }
  }
  updatePassportCheck(m);
}
var ppCheckTimer=null;
function updatePassportCheck(m){
  /* called from render overlay; throttle DOM + exact preview */
  if(ppCheckTimer)return;
  ppCheckTimer=setTimeout(function(){
    ppCheckTimer=null;
    m=passportMetrics(); /* recompute: first call may predate the mask */
    var ul=$('passportCheck');if(!ul)return;
    var sz=exportSize();
    document.querySelectorAll('[data-pp-size]').forEach(function(b){
      b.classList.toggle('sel',b.getAttribute('data-pp-size')===$('sizeSel').value);
    });
    document.querySelectorAll('[data-pp-bg]').forEach(function(b){
      b.classList.toggle('sel',b.getAttribute('data-pp-bg')===bg);
    });
    /* exact preview */
    var pv=$('passportPreview');
    if(pv&&img){
      var pw=isPassportSize(sz)?sz[0]:413,ph=isPassportSize(sz)?sz[1]:531;
      pv.width=124;pv.height=Math.round(124*ph/pw);
      var st=currentSettings();st.size=[pw,ph];
      if(st.bg==='transparent')st.bg='#ffffff';
      try{pv.getContext('2d').drawImage(exportCanvasFor(img,mask,st,pw,ph),0,0,pv.width,pv.height)}catch(e){}
    }
    if(!img||!hasCut||!m){
      ul.innerHTML='<li class="warn">! '+(img?'Remove Background first':'Open a photo')+' — then head, eye line and chin are checked here.</li>'
        +'<li class="warn">! Glasses glare: check manually</li>';
      return;
    }
    function row(ok,label,val){
      return '<li><span class="'+(ok?'ok':'bad')+'">'+(ok?'✓':'✕')+'</span> '+label+(val?' <b>'+val+'</b>':'')+'</li>';
    }
    var plainBg=(bg!=='image'&&bg!=='transparent');
    ul.innerHTML=
      row(m.headPct>=60&&m.headPct<=75,'Head height 60–75%',Math.round(m.headPct)+'%')+
      row(m.eyePct>=34&&m.eyePct<=52,'Eye line centred',Math.round(m.eyePct)+'%')+
      row(m.crownPct>=3&&m.crownPct<=16,'Space above head + headwear',Math.round(m.crownPct)+'%')+
      row(m.chinIn&&m.shoulders,'Chin &amp; shoulders visible')+
      row(plainBg,'Plain background, no shadows')+
      row(isPassportSize(sz),'Print quality',sz[0]+'×'+sz[1]+' · 300 DPI')+
      '<li class="warn">! Glasses glare: check manually</li>';
  },120);
}
function setCrop(cx,cy,zoom,auto,angle){
  crop={cx:Math.min(1,Math.max(0,cx)),cy:Math.min(1,Math.max(0,cy)),zoom:Math.min(3,Math.max(1,zoom)),
    angle:Math.min(15,Math.max(-15,angle===undefined?(crop.angle||0):angle)),auto:!!auto};
  $('cropX').value=Math.round(crop.cx*100);$('cropXVal').value=Math.round(crop.cx*100);
  $('cropY').value=Math.round(crop.cy*100);$('cropYVal').value=Math.round(crop.cy*100);
  $('cropZoom').value=Math.round(crop.zoom*100);$('cropZoomVal').value=Math.round(crop.zoom*100);
  var ca=$('cropAngle');if(ca){ca.value=crop.angle;$('cropAngleVal').value=crop.angle}
  var cz=$('cropStudioZoom');if(cz){cz.value=Math.round(crop.zoom*100);$('cropStudioZoomVal').value=Math.round(crop.zoom*100)}
  var csa=$('cropStudioAngle');if(csa){csa.value=crop.angle;$('cropStudioAngleVal').value=crop.angle}
  if(sheetCanvas&&img&&hasCut)scheduleSheetRefresh();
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
    rows.push({n:n,cx:n?sx/n:W/2,l:l,r:r,w:r>=l?r-l+1:0});
    if(n>2){if(top<0)top=y;bottom=y;if(l<left)left=l;if(r>right)right=r}
  }
  if(top<0)return null;
  var subjH=bottom-top+1,subjW=right-left+1;
  var prof=rows.map(function(rw,i){
    var s=0,k=0;for(var j=-2;j<=2;j++){var q=rows[i+j];if(q){s+=q.n;k++}}return s/k;
  });
  var wprof=rows.map(function(rw,i){
    var s=0,k=0;for(var j=-2;j<=2;j++){var q=rows[i+j];if(q){s+=q.w;k++}}return s/k;
  });
  /* head peak: widest subject row in the top 40% (ears/cheeks) */
  var headPeak=top,peak=0,limit=top+Math.round(subjH*0.42);
  for(var i=top;i<Math.min(limit,H);i++)if(wprof[i]>peak){peak=wprof[i];headPeak=i}
  /* neck: sustained narrowing below the head peak (jaw -> neck) */
  var neck=-1,run=0;
  for(var i2=headPeak+2;i2<Math.min(limit,H);i2++){
    if(prof[i2]<peak*0.62){run++;if(run>=3){neck=i2-2;break}}else run=0;
  }
  /* head height estimates (same pixel scale in x and y here):
     a) crown -> neck narrowing, chin sits a little above the neck minimum
     b) head width x 1.32 (typical head height/width ratio)
     Take the larger sane estimate: under-estimating head height was the
     over-zoom bug (sheet cutting chin). Clamp to subject proportions. */
  var estNeck=neck>top?(neck-top)*0.92:0;
  var estWidth=peak*1.32;
  var headH=Math.max(estNeck,estWidth);
  if(!headH)headH=subjH*0.24;
  headH=Math.min(Math.max(headH,subjH*0.10),subjH*0.62);
  var chin=top+headH;
  var fx=0,fn=0;
  for(var y2=top;y2<Math.min(Math.round(chin),H);y2++){fx+=rows[y2].cx*rows[y2].n;fn+=rows[y2].n}
  fx=fn?fx/fn:(left+right)/2;
  return {cx:fx/W,crown:top/H,top:top/H,chin:chin/H,eyeY:(top+headH*0.46)/H,
    headH:headH/H,headW:peak/W,subjH:subjH/H,subjTop:top/H,subjBottom:(bottom+1)/H,
    neckFound:neck>top,subjW:subjW/W};
}
function autoFaceCrop(srcMask,srcW,srcH,aspect){
  var f=detectFace(srcMask);
  if(!f)return null;
  /* Passport Studio target: head 64% of frame height (60-75% range),
     crown 8% from top, chin ~72%, shoulders below. */
  var cropHfrac=f.headH/0.64;
  /* never crop tighter than 55% of the visible subject height when the
     subject is a head-and-shoulders portrait: keeps shoulders in frame */
  if(f.subjH>0.45)cropHfrac=Math.max(cropHfrac,Math.min(f.subjH*0.92,f.headH/0.60));
  cropHfrac=Math.min(1,cropHfrac);
  var baseHfrac=Math.min(1,(srcW/srcH)/aspect);
  var zoom=baseHfrac/Math.max(0.05,cropHfrac);
  var topFrac=f.crown-0.08*cropHfrac;
  var cy=topFrac+cropHfrac/2;
  /* actual head % after zoom clamping, for logs/checklist */
  var zoomClamped=Math.min(3,Math.max(1,zoom));
  var actualCropH=baseHfrac/zoomClamped;
  return {cx:f.cx,cy:cy,zoom:zoomClamped,angle:0,face:f,
    headPct:f.headH/actualCropH*100};
}
/* Crop Studio / batch auto-centre: whole subject (head + headwear to feet)
   inside the frame with margin, not passport head framing. */
function autoSubjectCrop(srcMask,srcW,srcH,aspect){
  var f=detectFace(srcMask);
  if(!f)return null;
  var cropHfrac=Math.min(1,Math.max(f.subjH/0.88,0.35));
  var baseHfrac=Math.min(1,(srcW/srcH)/aspect);
  var zoom=Math.min(3,Math.max(1,baseHfrac/Math.max(0.05,cropHfrac)));
  return {cx:f.cx,cy:(f.subjTop+f.subjBottom)/2,zoom:zoom,angle:0,face:f,headPct:0};
}
function applyAutoSubject(){
  if(!img)return;
  if(!hasCut){setStatus('Remove Background first, then Auto centre person.');return}
  var sz=exportSize(),aspect=sz[0]?sz[0]/sz[1]:5/7;
  var r=autoSubjectCrop(mask,img.naturalWidth,img.naturalHeight,aspect);
  if(!r){setStatus('No person found — drag the frame.');return}
  lastFace=r.face;
  setCrop(r.cx,r.cy,r.zoom,true,0);render();
  setStatus('Person centred — head + headwear inside the safe margin. Drag frame to adjust.');
  log('crop auto subject cx='+r.cx.toFixed(3)+' cy='+r.cy.toFixed(3)+' zoom='+r.zoom.toFixed(2));
}
var cropStudioTimer=null;
function effectiveDpi(){
  if(!img)return 0;
  var sz=exportSize();if(!sz[0])return 0;
  if(cropFit==='fit'){
    var sc=Math.min(sz[0]/img.naturalWidth,sz[1]/img.naturalHeight);
    return Math.round(300/sc);
  }
  var r=cropRect(img.naturalWidth,img.naturalHeight,sz[0]/sz[1]);
  return Math.round(r.w/(sz[0]/300));
}
function updateCropStudio(){
  if(cropStudioTimer)return;
  cropStudioTimer=setTimeout(function(){
    cropStudioTimer=null;
    document.querySelectorAll('[data-crop-size]').forEach(function(b){
      b.classList.toggle('sel',b.getAttribute('data-crop-size')===$('sizeSel').value);
    });
    document.querySelectorAll('[data-crop-orient]').forEach(function(b){
      b.classList.toggle('sel',b.getAttribute('data-crop-orient')===cropOrient);
    });
    document.querySelectorAll('[data-crop-fit]').forEach(function(b){
      b.classList.toggle('sel',b.getAttribute('data-crop-fit')===cropFit);
    });
    var cr=$('cropCustomRow');if(cr)cr.hidden=$('sizeSel').value!=='custom';
    var ab=$('cropAutoBtn');if(ab)ab.disabled=!img;
    var sz=exportSize(),label=PRINT_LABELS[$('sizeSel').value]||'Custom';
    var saveBtn=$('saveBtn');
    if(saveBtn&&typeof currentPanel!=='undefined'&&currentPanel==='crop'&&sz[0])
      saveBtn.textContent='Save '+label;
    else if(saveBtn)saveBtn.textContent='Save Photo';
    var badge=$('cropDpi');if(!badge)return;
    if(!img||!sz[0]){
      badge.className='crop-dpi';
      badge.innerHTML='<span class="dot"></span><div><b>'+(sz[0]?sz[0]+' × '+sz[1]+' px':(customSizeBad()?'Custom size: 1–24 inches':'Original size'))+'</b><small>Open a photo for the DPI check</small></div>';
      return;
    }
    var dpi=effectiveDpi();
    var cls=dpi>=250?'':(dpi>=150?' amber':' red');
    var verdict=dpi>=250?'Sharp print':(dpi>=150?'Okay print — slight softness':'Will look soft — smaller size advised');
    badge.className='crop-dpi'+cls;
    badge.innerHTML='<span class="dot"></span><div><b>'+sz[0]+' × '+sz[1]+' · '+verdict+'</b><small>About '+dpi+' DPI at '+label+' '+cropOrient+' ('+(cropFit==='fit'?'fit — cut nobody':'fill — crop edges')+')'+(dpi>=250?' — this photo is big enough ✓':'')+'</small></div>';
    /* exact preview, scaled: same composition as saved file */
    var pv=$('cropPreview');
    if(pv&&typeof currentPanel!=='undefined'&&currentPanel==='crop'){
      var pw=124,ph=Math.round(124*sz[1]/sz[0]);
      if(ph>220){ph=220;pw=Math.round(220*sz[0]/sz[1])}
      pv.width=pw;pv.height=ph;
      var st=currentSettings();st.size=[pw,ph];
      try{
        var pc=pv.getContext('2d');
        if(st.bg==='transparent')checker(pc,pw,ph);
        pc.drawImage(exportCanvasFor(img,mask,st,pw,ph),0,0);
      }catch(e){}
    }
  },90);
}
function applyAutoFace(){
  if(!img)return;
  if(!hasCut){setStatus('Remove Background first, then Auto Face Centre.');return}
  var sz=exportSize(),aspect=sz[0]?sz[0]/sz[1]:413/531;
  var r=autoFaceCrop(mask,img.naturalWidth,img.naturalHeight,aspect);
  if(!r){setStatus('No face found — use crop sliders.');log('auto face: none found');return}
  lastFace=r.face;
  setCrop(r.cx,r.cy,r.zoom,true,0);render();
  setStatus('Face centred — head '+Math.round(r.headPct)+'% of frame'+(r.face.neckFound?'':' (estimate)')+'. Check guides, adjust sliders if needed.');
  log('auto face cx='+r.cx.toFixed(3)+' cy='+r.cy.toFixed(3)+' zoom='+r.zoom.toFixed(2)+' headPct='+r.headPct.toFixed(0)+' crown='+r.face.crown.toFixed(3)+' chin='+r.face.chin.toFixed(3)+' neck='+r.face.neckFound);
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
  log('ORT model='+MODELS[model].label);
  var t0=Date.now(),want=model;
  var src=(want==='pro')?proLoadBuffer():Promise.resolve(baseUrl()+'model/'+MODELS[want].file);
  return src.then(function(modelSrc){
    return ort.InferenceSession.create(modelSrc,{executionProviders:['wasm'],graphOptimizationLevel:'basic'});
  }).then(function(s){session=s;sessionModel=want;log('ORT session ready ('+want+') in '+(Date.now()-t0)+'ms, inputs='+s.inputNames.join(','));return s});
}
function aiMaskFor(srcImg){
  var want=model;
  var run=(want==='peopleplus')?aiMaskPeoplePlus(srcImg):aiMaskOnce(srcImg,want);
  return run.catch(function(e){
    if(want!=='pro'&&want!=='beta')throw e;
    /* Beta/Pro must never strand the user: fall back to People and say so. */
    log(want.toUpperCase()+' FAILED, falling back to People: '+(e&&e.message||e));
    selectModel('people',true);
    if(typeof toast==='function')toast('error',MODELS[want].short+' failed — used People instead',(e&&e.message||e)+'');
    setStatus(MODELS[want].short+' failed, People model used instead. Fix edges if needed.');
    return aiMaskOnce(srcImg,'people');
  });
}
/* People+: MODNet flip-TTA — run normal + mirrored, average the masks.
   Same 25MB model, ~2x time, cleaner on complex photos, Win7-safe. */
function aiMaskPeoplePlus(srcImg){
  var sw=srcImg.naturalWidth||srcImg.width,sh=srcImg.naturalHeight||srcImg.height;
  var flip=document.createElement('canvas');flip.width=sw;flip.height=sh;
  var fc=flip.getContext('2d');fc.translate(sw,0);fc.scale(-1,1);fc.drawImage(srcImg,0,0);
  return aiMaskOnce(srcImg,'people',true).then(function(a){
    return aiMaskOnce(flip,'people',true).then(function(b){
      var W=a.width,H=a.height;
      var ac=a.getContext('2d'),ad=ac.getImageData(0,0,W,H);
      var bd=b.getContext('2d').getImageData(0,0,W,H).data;
      for(var y=0;y<H;y++)for(var x=0;x<W;x++){
        var i=(y*W+x)*4,j=(y*W+(W-1-x))*4;
        ad.data[i+3]=Math.round((ad.data[i+3]+bd[j+3])/2);
      }
      ac.putImageData(ad,0,0);
      log('AI run peopleplus flip-TTA averaged '+W+'x'+H);
      var full=document.createElement('canvas');full.width=sw;full.height=sh;
      var fctx=full.getContext('2d');fctx.imageSmoothingEnabled=true;fctx.drawImage(a,0,0,sw,sh);
      return full;
    });
  });
}
function aiMaskOnce(srcImg,want,rawOnly){
  var quality=want==='people',pro=want==='pro',beta=want==='beta';
  var sw=srcImg.naturalWidth||srcImg.width,sh=srcImg.naturalHeight||srcImg.height;
  /* Objects: u2netp 320. People: MODNet aspect kept, long edge 512, /32.
     Beta: BiRefNet int8 fixed 384. Pro: BiRefNet-Lite fixed 512. */
  var W=320,H=320;
  if(pro){W=512;H=512}
  else if(beta){W=384;H=384}
  else if(quality){
    var sc=512/Math.max(sw,sh);
    W=Math.max(32,Math.round(sw*sc/32)*32);
    H=Math.max(32,Math.round(sh*sc/32)*32);
  }
  var cv=document.createElement('canvas');cv.width=W;cv.height=H;
  var c=cv.getContext('2d');c.drawImage(srcImg,0,0,W,H);
  var d=c.getImageData(0,0,W,H).data;
  var mean=quality?[0.5,0.5,0.5]:[0.485,0.456,0.406],std=quality?[0.5,0.5,0.5]:[0.229,0.224,0.225];
  var input=new Float32Array(3*W*H);
  var max=0,i;for(i=0;i<d.length;i+=4){var m=Math.max(d[i],d[i+1],d[i+2])/255;if(m>max)max=m}
  if(!max||quality||pro||beta)max=1;
  for(var y=0;y<H;y++)for(var x=0;x<W;x++){
    var p=(y*W+x)*4;
    for(var ch=0;ch<3;ch++)input[ch*W*H+y*W+x]=((d[p+ch]/255/max)-mean[ch])/std[ch];
  }
  var runP;
  if(beta){
    runP=betaRun(input,W,H).then(function(o){return {data:o}});
  }else{
    var prevModel=model;model=want;
    runP=getSession().then(function(sess){
      model=prevModel;
      var feeds={};feeds[sess.inputNames[0]]=new ort.Tensor('float32',input,[1,3,H,W]);
      var tRun=Date.now();
      return sess.run(feeds).then(function(out){log('AI run '+want+' '+(Date.now()-tRun)+'ms');return out[Object.keys(out)[0]]});
    },function(e){model=prevModel;throw e});
  }
  return runP.then(function(tensor){
    var o=tensor.data,mn=1e9,mx=-1e9;
    if(pro||beta){mn=0;mx=1;for(i=0;i<o.length;i++)o[i]=1/(1+Math.exp(-o[i]))}
    else if(quality){mn=0;mx=1}
    else for(i=0;i<o.length;i++){if(o[i]<mn)mn=o[i];if(o[i]>mx)mx=o[i]}
    var mc=document.createElement('canvas');mc.width=W;mc.height=H;
    var mctx=mc.getContext('2d'),id=mctx.createImageData(W,H);
    for(i=0;i<W*H;i++){var v=Math.round(255*Math.min(1,Math.max(0,(o[i]-mn)/(mx-mn||1))));id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=255;id.data[i*4+3]=v}
    mctx.putImageData(id,0,0);
    if(rawOnly)return mc;
    var full=document.createElement('canvas');full.width=sw;full.height=sh;
    var fctx=full.getContext('2d');fctx.imageSmoothingEnabled=true;fctx.drawImage(mc,0,0,sw,sh);
    return full;
  });
}
function removeBg(){
  if(!img)return;
  $('progress').hidden=false;$('removeBtn').disabled=true;setBusy(true);setStatus('Removing background… first run loads the AI model.');log('remove background started model='+model);
  aiMaskFor(img).then(function(full){
    pushUndo();
    var m=mask.getContext('2d');m.clearRect(0,0,mask.width,mask.height);m.drawImage(full,0,0);
    maskVersion++;hasCut=true;showBefore=false;if(window.syncBgBlurUI)syncBgBlurUI();render();
    setStatus('Background removed ('+MODELS[model].short+'). Fix edges with edge softness (feather) / eraser if needed.');toast('success','Background removed','Fix edges with edge softness (feather) / eraser if needed.');log('remove background DONE model='+model);lastFace=detectFace(mask);applyAutoFaceIfPassport();render();
  }).catch(function(e){
    log('AI FAILED: '+(e&&e.message||e));setStatus('AI failed: '+e.message+' — click Run Check below, then Copy Log. Reopen via Start Design Lab.bat.');toast('error','Remove failed',e.message+' — Run Check in Log, then Copy Log.');
  }).then(function(){$('progress').hidden=true;$('removeBtn').disabled=false;setBusy(false)});
}

function applyAutoFaceIfPassport(){
  var sz=exportSize();
  if(sz[0]&&(sz[0]===413||sz[0]===600))applyAutoFace();
}
/* ---------- Brush + undo ---------- */
function undoSnapshot(){
  return {mask:mask.toDataURL(),blur:blurMaskPainted&&blurMask?blurMask.toDataURL():null};
}
function pushUndo(){
  var snap=undoSnapshot();undoStack.push(snap);
  var len=snap.mask.length+(snap.blur?snap.blur.length:0);
  var cap=len>2e6?4:(len>8e5?8:12); /* large masks: fewer undo steps, protect RAM */
  while(undoStack.length>cap)undoStack.shift();
  redoStack=[];syncUndo();
}
function restoreMask(snap){
  if(typeof snap==='string')snap={mask:snap,blur:null};
  var im=new Image();im.onload=function(){var c=mask.getContext('2d');c.clearRect(0,0,mask.width,mask.height);c.drawImage(im,0,0);maskVersion++;
    if(blurMask){var bc=blurMask.getContext('2d');bc.clearRect(0,0,blurMask.width,blurMask.height);
      if(snap.blur){var bim=new Image();bim.onload=function(){bc.drawImage(bim,0,0);blurMaskPainted=true;render()};bim.src=snap.blur;return}
      blurMaskPainted=false;}
    render()};im.src=snap.mask;
}
function syncUndo(){$('undoBtn').disabled=!undoStack.length;$('redoBtn').disabled=!redoStack.length}
var painting=false;
function blurBrushAt(e){
  if(!blurMask)return;
  var v=$('view'),r=v.getBoundingClientRect();
  var x=(e.clientX-r.left)/r.width*blurMask.width,y=(e.clientY-r.top)/r.height*blurMask.height;
  var size=+$('blurBrushSize').value*(blurMask.width/r.width);
  var strength=clampNum(+$('blurBrushStrength').value,5,100);
  var c=blurMask.getContext('2d');
  function stamp(px,py){
    var g=c.createRadialGradient(px,py,0,px,py,size/2);
    var a=0.16+strength/100*0.5;
    g.addColorStop(0,'rgba(255,255,255,'+a.toFixed(3)+')');
    g.addColorStop(0.7,'rgba(255,255,255,'+(a*0.55).toFixed(3)+')');
    g.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=g;c.beginPath();c.arc(px,py,size/2,0,7);c.fill();
  }
  if(lastBlurPoint){
    var dx=x-lastBlurPoint.x,dy=y-lastBlurPoint.y,dist=Math.hypot(dx,dy);
    var steps=Math.max(1,Math.min(24,Math.round(dist/Math.max(4,size/5))));
    for(var i=1;i<=steps;i++)stamp(lastBlurPoint.x+dx*i/steps,lastBlurPoint.y+dy*i/steps);
  }else stamp(x,y);
  lastBlurPoint={x:x,y:y};blurMaskPainted=true;render();
}
function brushAt(e){
  if(brush==='blur'){blurBrushAt(e);return}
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
function customSizeBad(){
  if($('sizeSel').value!=='custom')return false;
  var w=+$('customW').value,h=+$('customH').value;
  return !(w>=1&&w<=24&&h>=1&&h<=24);
}
function exportSize(){
  var v=$('sizeSel').value,sz;
  if(v==='custom'){if(customSizeBad())return[0,0]; /* invalid: no giant/zero canvas; save() blocks with message */
    sz=[Math.round(+$('customW').value*300),Math.round(+$('customH').value*300)];}
  else{var p=v.split('x');sz=[+p[0],+p[1]]}
  /* Crop Studio orientation swaps print sizes (passport/sheet stay portrait) */
  if(cropOrient==='landscape'&&sz[0]&&!((sz[0]===413&&sz[1]===531)||(sz[0]===600&&sz[1]===600)))
    return[sz[1],sz[0]];
  return sz;
}
function updateSizeWarn(){
  var s=exportSize();$('customRow').hidden=$('sizeSel').value!=='custom';
  if(customSizeBad()){$('sizeWarn').textContent='Type a print size between 1 and 24 inches, e.g. 5 × 7.';return}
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
  /* Background blur backdrop is painted once the crop rect is known
     (fill mode) so the blurred original lines up with the sharp person.
     Fit/original modes blur-cover the whole frame. */
  var blurBackdropPending=bgBlurActive(st);
  if(!blurBackdropPending){
    if(st.bg==='image'&&st.bgImage)drawCover(c,st.bgImage,W,H);
    else if(st.bg!=='transparent'||st.fmt==='jpg'){c.fillStyle=(st.bg==='transparent'||st.bg==='image')?'#ffffff':st.bg;c.fillRect(0,0,W,H)}
  }
  var sized=!!(st.size&&st.size[0]);
  if(sized){
    /* crop rectangle (face/manual) fills the print frame exactly */
    var cr=st.crop||{cx:0.5,cy:0.5,zoom:1};var af=null,isPP=false;
    if(cr.fit==='fit'){
      /* Fit — cut nobody: whole photo inside frame, background fills gaps */
      var fsc=Math.min(W/srcImg.naturalWidth,H/srcImg.naturalHeight);
      var fdw=Math.round(srcImg.naturalWidth*fsc),fdh=Math.round(srcImg.naturalHeight*fsc);
      if(blurBackdropPending)c.drawImage(blurredBackdrop(W,H,srcImg,st,null,srcMask),0,0);
      var fsrc=cutoutCanvas(fdw,fdh,srcImg,srcMask,st);
      var fang=(cr.angle||0)*Math.PI/180;
      if(!fang){c.drawImage(fsrc,(W-fdw)/2,(H-fdh)/2);
        return finishBlur(out,st,null,{x:(W-fdw)/2,y:(H-fdh)/2,w:fdw,h:fdh})}
      c.save();c.translate(W/2,H/2);c.rotate(fang);
      c.drawImage(fsrc,-fdw/2,-fdh/2,fdw,fdh);c.restore();
      return finishBlur(out,st,null,{x:(W-fdw)/2,y:(H-fdh)/2,w:fdw,h:fdh});
    }
    if(cr.auto&&st.autoFaceMask){
      isPP=(W===413&&H===531)||(W===600&&H===600)||
        (st.size&&((st.size[0]===413&&st.size[1]===531)||(st.size[0]===600&&st.size[1]===600)));
      af=isPP?autoFaceCrop(st.autoFaceMask,srcImg.naturalWidth,srcImg.naturalHeight,W/H)
             :autoSubjectCrop(st.autoFaceMask,srcImg.naturalWidth,srcImg.naturalHeight,W/H);
      if(af){var keepFit=cr.fit,keepOrient=cr.orient;cr=af;cr.fit=keepFit;cr.orient=keepOrient}
    }
    var rect=cropRect(srcImg.naturalWidth,srcImg.naturalHeight,W/H,cr);
    /* Passport head % only exists for passport framing. Subject crops
       (5x7, PC, 8x10…) return headPct 0 and must never trip the
       passport CHECK flag in Automate. */
    if(af&&isPP)st._passport={headPct:af.headPct,face:af.face};
    var angle=(cr.angle||0)*Math.PI/180;
    if(blurBackdropPending)c.drawImage(blurredBackdrop(W,H,srcImg,st,rect,srcMask),0,0);
    if(!angle){c.drawImage(cutoutCanvas(W,H,srcImg,srcMask,st,rect),0,0);return finishBlur(out,st,rect)}
    /* straighten: render an expanded crop, rotate about frame centre */
    var k=1.3,ew=Math.round(W*k),eh=Math.round(H*k);
    var er={x:rect.x+rect.w/2-rect.w*k/2,y:rect.y+rect.h/2-rect.h*k/2,w:rect.w*k,h:rect.h*k};
    var big=cutoutCanvas(ew,eh,srcImg,srcMask,st,er);
    c.save();c.translate(W/2,H/2);c.rotate(angle);
    c.drawImage(big,-ew/2,-eh/2,ew,eh);c.restore();
    return finishBlur(out,st,rect);
  }
  if(blurBackdropPending)c.drawImage(blurredBackdrop(W,H,srcImg,st,null,srcMask),0,0);
  var scale=Math.max(W/srcImg.naturalWidth,H/srcImg.naturalHeight);
  var dw=Math.round(srcImg.naturalWidth*scale),dh=Math.round(srcImg.naturalHeight*scale);
  var src=cutoutCanvas(dw,dh,srcImg,srcMask,st);
  c.drawImage(src,(W-dw)/2,(H-dh)/2,dw,dh);
  return finishBlur(out,st,null);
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
  if(customSizeBad()){setStatus('Type a print size between 1 and 24 inches, e.g. 5 × 7.');toast('error','Check print size','Custom size must be between 1 and 24 inches.');updateSizeWarn();return}
  uiSaved=true;setTimeout(uiSync,50);
  var st=currentSettings();
  var out=exportCanvasFor(img,mask,st);
  canvasBytes(out,st.fmt).then(function(bytes){
    downloadBytes(bytes,imgName+'-designlab-'+out.width+'x'+out.height+'.'+st.fmt,st.fmt==='png'?'image/png':'image/jpeg');
    setStatus('Saved '+out.width+'×'+out.height+' at 300 DPI.');toast('success','Saved',out.width+'×'+out.height+' at 300 DPI.');log('saved '+out.width+'x'+out.height+' '+st.fmt);
  }).catch(function(e){log('save FAILED '+(e&&e.message||e));setStatus('Save failed: '+(e&&e.message||e))});
}


/* ---------- Passport sheet (4/6/8-up, 4x6 or A4, 300 DPI) ---------- */
var sheetCanvas=null;
function clearSheet(msg){sheetCanvas=null;var b=$('saveSheetBtn');if(b)b.disabled=true;var v=$('sheetView');if(v)v.hidden=true;var i=$('sheetInfo');if(i)i.textContent=msg||''}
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
function buildSheetCanvas(photo,count,paper,pw,ph){
  var lay=sheetLayout(count,paper,pw,ph);if(!lay)return null;
  var sheet=document.createElement('canvas');sheet.width=lay.paperW;sheet.height=lay.paperH;
  var c=sheet.getContext('2d');
  c.fillStyle='#ffffff';c.fillRect(0,0,sheet.width,sheet.height);
  var gridW=lay.cols*pw+(lay.cols-1)*lay.gap,gridH=lay.rows*ph+(lay.rows-1)*lay.gap;
  var x0=Math.round((sheet.width-gridW)/2),y0=Math.round((sheet.height-gridH)/2);
  for(var i=0;i<count;i++){
    var x=x0+(i%lay.cols)*(pw+lay.gap),y=y0+Math.floor(i/lay.cols)*(ph+lay.gap);
    c.drawImage(photo,x,y);
    c.strokeStyle='#bbbbbb';c.lineWidth=1;c.strokeRect(x+0.5,y+0.5,pw-1,ph-1);
    c.strokeStyle='#888888';var m=18;
    [[x,y,1,1],[x+pw,y,-1,1],[x,y+ph,1,-1],[x+pw,y+ph,-1,-1]].forEach(function(k){
      c.beginPath();
      c.moveTo(k[0]-k[2]*6,k[1]);c.lineTo(k[0]-k[2]*(6+m),k[1]);
      c.moveTo(k[0],k[1]-k[3]*6);c.lineTo(k[0],k[1]-k[3]*(6+m));
      c.stroke();
    });
  }
  sheet._layout=lay;
  return sheet;
}
var sheetRefreshTimer=null;
function scheduleSheetRefresh(){
  if(sheetRefreshTimer)clearTimeout(sheetRefreshTimer);
  sheetRefreshTimer=setTimeout(function(){
    sheetRefreshTimer=null;
    if(img&&hasCut&&sheetCanvas)makeSheet(true);
  },250);
}
function makeSheet(quiet){
  if(!img){clearSheet('Open a photo, remove background, then Make Passport Sheet.');return}
  var st=currentSettings();
  var pw=413,ph=531; /* passport 35x45mm default */
  if(st.size[0]===600&&st.size[1]===600){pw=600;ph=600}
  if(st.bg==='transparent')st.bg='#ffffff'; /* passport needs a background */
  st.bgBlur=0;st.blurMaskPainted=false;st.polish=normPolish(st.polish);st.polish.wholeBlur=0; /* passport sheet: plain, sharp */
  var count=+$('sheetCount').value,paper=$('sheetPaper').value;
  var lay=sheetLayout(count,paper,pw,ph);
  if(!lay){clearSheet('That sheet does not fit — try A4 paper.');setStatus('That sheet does not fit — try A4 paper.');log('sheet FAILED no layout count='+count+' paper='+paper);return}
  st.size=[pw,ph];var photo=exportCanvasFor(img,mask,st,pw,ph);
  var sheet=buildSheetCanvas(photo,count,paper,pw,ph);
  if(!sheet){clearSheet('That sheet does not fit — try A4 paper.');setStatus('That sheet does not fit — try A4 paper.');return}
  lay=sheet._layout;
  sheetCanvas=sheet;
  var v=$('sheetView');v.hidden=false;
  var sc=Math.min(1,560/sheet.width);
  v.width=Math.round(sheet.width*sc);v.height=Math.round(sheet.height*sc);
  v.getContext('2d').drawImage(sheet,0,0,v.width,v.height);
  $('saveSheetBtn').disabled=false;
  var info=count+'-up on '+(paper==='a4'?'A4':'4×6 in')+' · sheet '+sheet.width+'×'+sheet.height+'px @300 DPI · each '+pw+'×'+ph+'px · '+lay.cols+'×'+lay.rows+' grid';
  $('sheetInfo').textContent=info+'. Print at 100% / Actual size, cut on guides.';
  if(!quiet)setStatus('Passport sheet ready — preview is the exact print. Save Sheet to download.');
  log('sheet made '+info);
}
function saveSheet(){
  if(!sheetCanvas)return;
  var fmt=$('fmtSel').value;
  canvasBytes(sheetCanvas,fmt).then(function(bytes){
    downloadBytes(bytes,imgName+'-passport-sheet-'+$('sheetCount').value+'up-'+sheetCanvas.width+'x'+sheetCanvas.height+'.'+fmt,fmt==='png'?'image/png':'image/jpeg');
    setStatus('Sheet saved '+sheetCanvas.width+'×'+sheetCanvas.height+' at 300 DPI.');toast('success','Sheet saved',sheetCanvas.width+'×'+sheetCanvas.height+' at 300 DPI. Print at 100%.');
    log('sheet saved '+sheetCanvas.width+'x'+sheetCanvas.height+' '+fmt);
  }).catch(function(e){log('sheet save FAILED '+(e&&e.message||e))});
}

/* ---------- Batch workflow v1.7: queue, recipe, review, output ----------
   Light on old PCs: thumbs are small data-URLs, full images are loaded one
   at a time and released; only finished bytes are kept for the ZIP. */
var BATCH_ICONS={
  preview:'<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  edit:'<svg viewBox="0 0 24 24"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/></svg>',
  redo:'<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.3M21 3v6h-6"/></svg>',
  remove:'<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6"/></svg>',
  ok:'<svg viewBox="0 0 24 24"><path d="M4 12l5 5L20 6"/></svg>',
  flag:'<svg viewBox="0 0 24 24"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  expand:'<svg viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>'};
var batchItems=[],batchRunning=false,batchPaused=false,batchCancel=false,batchSeq=0;
var batchAvgSec=0,editingBatchId=null;
/* v2.7 centre progress card state */
var batchQueueRef=null,batchStartedAt=0,batchTimer=null,batchMinimised=false,batchStage='Removing background',batchRecipeLabel='';

/* ---------- Automate v2.19: checkbox actions replace Batch recipes ---------- */
var autoBg='#ffffff',autoBgImage=null,autoBgImageName='',autoPolishMode='auto',autoActionLabel='5×7 Polish ★',lastSnapshot=null;
function autoDefaultSteps(){return{
  remove:{on:true,model:'peopleplus',feather:-2},
  background:{on:true,bg:'#ffffff'},
  blur:{on:false,bg:18,whole:0},
  polish:{on:true,mode:'auto',values:normPolish({skin:35,noise:40,sharpness:16})},
  crop:{on:true,size:'1500x2100',orient:'portrait',fit:'fill',customW:5,customH:7},
  sheet:{on:false,count:8,paper:'4x6',single:true},
  save:{on:true,fmt:'jpg',pattern:'{name}_5x7',mode:'zip',transparent:false,readme:true}};}
var BUILTIN_ACTIONS={
  'passport-blue':{label:'Passport Blue',steps:{remove:{on:true,model:'people',feather:-2},background:{on:true,bg:'#2f6fd0'},polish:{on:false,mode:'auto',values:normPolish({})},crop:{on:true,size:'413x531',orient:'portrait',fit:'fill'},sheet:{on:true,count:8,paper:'4x6',single:true},save:{on:true,fmt:'jpg',pattern:'{name}_passport',mode:'zip',transparent:false,readme:true}}},
  'passport-white':{label:'Passport White',steps:{remove:{on:true,model:'people',feather:-2},background:{on:true,bg:'#ffffff'},polish:{on:false,mode:'auto',values:normPolish({})},crop:{on:true,size:'413x531',orient:'portrait',fit:'fill'},sheet:{on:true,count:8,paper:'4x6',single:true},save:{on:true,fmt:'jpg',pattern:'{name}_passport',mode:'zip',transparent:false,readme:true}}},
  'print-5x7-polish':{label:'5×7 Polish ★',steps:autoDefaultSteps()},
  'print-pc':{label:'PC Quick',steps:{remove:{on:true,model:'people',feather:-2},background:{on:true,bg:'#ffffff'},polish:{on:false,mode:'auto',values:normPolish({})},crop:{on:true,size:'1200x1800',orient:'portrait',fit:'fill'},sheet:{on:false,count:8,paper:'4x6',single:true},save:{on:true,fmt:'jpg',pattern:'{name}_PC4x6',mode:'zip',transparent:false,readme:true}}},
  'print-8x10':{label:'8×10 Frame',steps:{remove:{on:true,model:'peopleplus',feather:-2},background:{on:true,bg:'#ffffff'},polish:{on:true,mode:'auto',values:normPolish({skin:35,noise:40,sharpness:22})},crop:{on:true,size:'2400x3000',orient:'portrait',fit:'fill'},sheet:{on:false,count:8,paper:'4x6',single:true},save:{on:true,fmt:'jpg',pattern:'{name}_8x10',mode:'zip',transparent:false,readme:true}}}
};
function savedActions(){try{var a=JSON.parse(localStorage.getItem('dl_actions_v1')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
function storeActions(a){localStorage.setItem('dl_actions_v1',JSON.stringify(a))}
function recipeToAction(r){
  var pol=r.polish?normPolish(r.polish):normPolish({bright:r.bright,contrast:r.contrast,saturate:r.saturate,skin:r.skin,_legacySkin:true});
  return {id:'migrated-'+Math.random().toString(36).slice(2,8),name:r.label||'Saved action',version:1,steps:{
    remove:{on:true,model:normModel(r.model),feather:(r.feather===undefined?-2:r.feather)},
    background:{on:true,bg:r.bg||'#ffffff'},
    blur:{on:false,bg:18,whole:0},
    polish:{on:polishActive(pol),mode:'manual',values:pol},
    crop:{on:!!r.size,size:r.size||'1500x2100',orient:r.orient||'portrait',fit:r.fit||'fill'},
    sheet:{on:false,count:8,paper:'4x6',single:true},
    save:{on:true,fmt:r.fmt||'jpg',pattern:'{name}_'+((r.size||'').replace('x','x')||'photo'),mode:'zip',transparent:false,readme:true}}};
}
function migrateRecipes(){
  if(localStorage.getItem('dl_actions_v1')!==null)return;
  var out=[];
  try{var rec=JSON.parse(localStorage.getItem('dl_recipes')||'{}');
    Object.keys(rec).forEach(function(k){try{out.push(recipeToAction(rec[k]))}catch(e){log('automate migration skipped '+k)}});
  }catch(e){log('automate migration: old recipes unreadable, skipped')}
  try{storeActions(out);if(out.length)log('automate migrated '+out.length+' saved recipes to actions (dl_recipes kept as backup)')}catch(e){}
}
function readAction(){
  var vals={skin:+$('aSkin').value||0,noise:+$('aNoise').value||0};
  Array.prototype.forEach.call(document.querySelectorAll('.aPol'),function(i){vals[i.getAttribute('data-k')]=+i.value||0});
  vals.mode=$('aPolishMode').value;
  return {label:autoActionLabel,steps:{
    remove:{on:$('aRemoveOn').checked,model:normModel($('aModel').value),feather:+$('aFeather').value||0},
    background:{on:$('aBgOn').checked,bg:autoBg},
    blur:{on:$('aBlurOn').checked,bg:clampNum(+$('aBgBlur').value,0,40),whole:clampNum(+$('aWholeBlur').value,0,40)},
    polish:{on:$('aPolishOn').checked,mode:autoPolishMode,values:normPolish(vals)},
    crop:{on:$('aCropOn').checked,size:$('aCropSize').value,orient:$('aOrient').value,fit:$('aFit').value,customW:+$('aCustomW').value,customH:+$('aCustomH').value},
    sheet:{on:$('aSheetOn').checked,count:+$('aSheetCount').value,paper:$('aSheetPaper').value,single:$('aSheetSingle').checked},
    save:{on:true,fmt:$('aFmt').value,pattern:$('batchNamePattern').value,mode:$('aSaveMode').value,transparent:$('aTransparent').checked,readme:$('aReadme').checked}}};
}
function applyAction(action,label){
  var st=JSON.parse(JSON.stringify(action.steps||action));
  var d=autoDefaultSteps();['remove','background','blur','polish','crop','sheet','save'].forEach(function(k){st[k]=Object.assign({},d[k],st[k]||{})});
  autoActionLabel=label||action.name||action.label||'My action';
  $('aRemoveOn').checked=!!st.remove.on;$('aModel').value=normModel(st.remove.model);$('aFeather').value=st.remove.feather;
  $('aBgOn').checked=!!st.background.on;autoBg=st.background.bg||'#ffffff';
  if(autoBg==='image'){autoBg='#ffffff';$('aBgNote').textContent='Background picture must be chosen again on this PC.'}
  $('aBlurOn').checked=!!st.blur.on;$('aBgBlur').value=clampNum(st.blur.bg,0,40);$('aWholeBlur').value=clampNum(st.blur.whole,0,40);
  $('aPolishOn').checked=!!st.polish.on;autoPolishMode=st.polish.mode==='manual'?'manual':'auto';
  var v=normPolish(st.polish.values);$('aSkin').value=v.skin;$('aNoise').value=v.noise;
  Array.prototype.forEach.call(document.querySelectorAll('.aPol'),function(i){i.value=v[i.getAttribute('data-k')]||0});
  $('aPolishMode').value=v.mode;
  $('aCropOn').checked=!!st.crop.on;
  var sizeOpts=Array.prototype.map.call($('aCropSize').options,function(o){return o.value});
  if(sizeOpts.indexOf(st.crop.size)>=0)$('aCropSize').value=st.crop.size;
  else if(/^\d+x\d+$/.test(st.crop.size||'')){var pp=st.crop.size.split('x');$('aCropSize').value='custom';$('aCustomW').value=(pp[0]/300).toFixed(1);$('aCustomH').value=(pp[1]/300).toFixed(1)}
  if(st.crop.customW)$('aCustomW').value=st.crop.customW;if(st.crop.customH)$('aCustomH').value=st.crop.customH;
  $('aOrient').value=st.crop.orient||'portrait';$('aFit').value=st.crop.fit||'fill';
  $('aSheetOn').checked=!!st.sheet.on;$('aSheetCount').value=String(st.sheet.count||8);$('aSheetPaper').value=st.sheet.paper||'4x6';$('aSheetSingle').checked=st.sheet.single!==false;
  $('aFmt').value=st.save.fmt||'jpg';$('batchNamePattern').value=st.save.pattern||'{name}_photo';$('aSaveMode').value=st.save.mode||'zip';
  $('aTransparent').checked=!!st.save.transparent;$('aReadme').checked=st.save.readme!==false;
  syncAutoUI();log('automate action applied '+autoActionLabel);
}
function cropSizePx(crop){
  if(crop.size==='custom')return[Math.round(crop.customW*300),Math.round(crop.customH*300)];
  var p=String(crop.size).split('x');var sz=[+p[0]||0,+p[1]||0];
  if(crop.orient==='landscape'&&sz[0]&&!(sz[0]===413&&sz[1]===531))return[sz[1],sz[0]];
  return sz;
}
function sizeLabel(crop){var sz=cropSizePx(crop);return PRINT_LABELS[sz.join('x')]||PRINT_LABELS[crop.size]||(sz[0]?sz.join('×'):'original')}
function actionSummary(a){
  var s=a.steps,parts=[batchItems.length+' photos'];
  if(s.remove.on)parts.push('Remove ('+MODELS[s.remove.model].short+')');
  if(s.background.on)parts.push(s.background.bg==='transparent'?'Transparent':s.background.bg==='image'?'Background image':'Background '+s.background.bg);
  if(s.blur&&s.blur.on)parts.push('Gaussian Blur'+(s.blur.bg>0?' bg '+s.blur.bg:'')+(s.blur.whole>0?' whole '+s.blur.whole:''));
  if(s.polish.on)parts.push('Polish '+(s.polish.mode==='auto'?'Auto':'Manual')+', Skin '+s.polish.values.skin+', Noise '+s.polish.values.noise);
  if(s.crop.on)parts.push('Crop '+sizeLabel(s.crop)+' '+s.crop.orient+' '+s.crop.fit);
  if(s.sheet.on)parts.push('Sheet '+s.sheet.count+'-up '+(s.sheet.paper==='a4'?'A4':'4×6'));
  parts.push('Save '+s.save.fmt.toUpperCase()+(s.save.mode==='zip'?' in one ZIP':' each file'));
  return parts.join(' → ');
}
function syncAutoUI(){
  var map={remove:'aRemoveOn',background:'aBgOn',blur:'aBlurOn',polish:'aPolishOn',crop:'aCropOn',sheet:'aSheetOn',save:'aSaveOn'};
  Object.keys(map).forEach(function(k){
    var card=document.querySelector('.auto-step[data-step="'+k+'"]');
    if(card)card.classList.toggle('off',!$(map[k]).checked);
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-ablur]'),function(b){
    b.classList.toggle('sel',+b.getAttribute('data-ablur')===clampNum(+$('aBgBlur').value,0,40));});
  $('aPolishAuto').classList.toggle('sel',autoPolishMode==='auto');
  $('aPolishManual').classList.toggle('sel',autoPolishMode==='manual');
  $('aPolishManualFields').hidden=autoPolishMode!=='manual';
  $('aCustomRow').hidden=$('aCropSize').value!=='custom';
  Array.prototype.forEach.call($('aBgRow').querySelectorAll('[data-abg]'),function(b){b.classList.toggle('sel',b.getAttribute('data-abg')===autoBg)});
  $('aTransparent').disabled=!$('aRemoveOn').checked;
  var a=readAction();
  $('autoSummary').textContent=actionSummary(a);
  var first=batchItems[0];
  $('aNameExample').textContent='{name} photo name · {n} number · {size} print size · {action} action name'+(first?' · e.g. '+outputName(first,0,{size:a.steps.crop.on?cropSizePx(a.steps.crop):[0,0]},'',a.steps.save.fmt,a):'');
  Array.prototype.forEach.call($('autoPresets').children,function(b){b.classList.toggle('sel',b.textContent.replace(' ★','')===autoActionLabel.replace(' ★','')||b.textContent===autoActionLabel)});
  var q=batchItems.filter(function(it){return it.status==='queued'||it.status==='failed'}).length;
  $('batchStartBtn').textContent=q?'▶ Run on '+q+' photo'+(q===1?'':'s'):'▶ Run on photos';
}
function refreshAutoPresets(){
  var box=$('autoPresets');box.innerHTML='';
  Object.keys(BUILTIN_ACTIONS).forEach(function(k){
    var b=document.createElement('button');b.textContent=BUILTIN_ACTIONS[k].label;
    b.onclick=function(){applyAction(BUILTIN_ACTIONS[k],BUILTIN_ACTIONS[k].label);setStatus('Action ready: '+BUILTIN_ACTIONS[k].label+' — tick/untick any step, then Run.')};
    box.appendChild(b);
  });
  savedActions().forEach(function(a){
    var b=document.createElement('button');b.textContent=a.name;b.title='Saved action — right-click to delete';
    b.onclick=function(){applyAction(a,a.name)};
    b.oncontextmenu=function(e){e.preventDefault();
      confirmModal('Delete saved action?','Delete "'+a.name+'"?','Delete',function(){
        storeActions(savedActions().filter(function(x){return x.id!==a.id}));refreshAutoPresets();syncAutoUI();log('automate action deleted '+a.name)});};
    box.appendChild(b);
  });
}
function saveMyAction(){
  var name=$('autoActionName').value.trim();
  if(!name){setStatus('Type a name for my action first.');$('autoActionName').focus();return}
  var all=savedActions();
  if(all.length>=24){toast('error','Saved actions full','Delete an old saved action first (right-click its chip).');return}
  var a=readAction();a.steps.background.bg=(a.steps.background.bg==='image'?'image':a.steps.background.bg);
  all.push({id:'a'+Date.now().toString(36),name:name,version:1,steps:a.steps});
  try{storeActions(all)}catch(e){toast('error','Storage full','This browser storage is full — delete an old saved action.');return}
  autoActionLabel=name;$('autoActionName').value='';refreshAutoPresets();syncAutoUI();
  log('automate action saved '+name);toast('success','Action saved',name);
}
function actionFromEditor(){
  var st=currentSettings(),pol=st.polish;
  applyAction({steps:{
    remove:{on:true,model:model,feather:st.feather},
    background:{on:true,bg:st.bg},
    blur:{on:st.bgBlur>0||pol.wholeBlur>0,bg:st.bgBlur,whole:pol.wholeBlur},
    polish:{on:polishActive(pol),mode:'manual',values:pol},
    crop:{on:!!st.size[0],size:$('sizeSel').value==='custom'?'custom':$('sizeSel').value,orient:cropOrient,fit:cropFit,customW:+$('customW').value,customH:+$('customH').value},
    sheet:{on:false,count:8,paper:'4x6',single:true},
    save:{on:true,fmt:st.fmt,pattern:$('batchNamePattern').value||'{name}_photo',mode:'zip',transparent:false,readme:true}}},'Editor settings');
  if(st.bg==='image'&&bgImage){autoBg='image';autoBgImage=bgImage;$('aBgNote').textContent='Background image from editor.';syncAutoUI()}
  setStatus('Editor settings copied into Automate steps.');
}
function autoBlock(step,msg){
  Array.prototype.forEach.call(document.querySelectorAll('.auto-step'),function(c){c.classList.remove('err')});
  var card=document.querySelector('.auto-step[data-step="'+step+'"]');
  if(card){card.classList.add('err');card.scrollIntoView({block:'center'})}
  $('autoError').hidden=false;$('autoError').textContent=msg;
  setStatus(msg);log('automate blocked: '+msg);
}
function validateAction(a,queue){
  var s=a.steps;
  if(!queue.length)return{step:'remove',msg:'Add photos first.'};
  if(!s.remove.on&&!(s.blur&&s.blur.on)&&!s.polish.on&&!s.crop.on&&!s.sheet.on)return{copyOnly:true,msg:'Only Save is ticked — this just re-saves copies (format conversion). Continue?'};
  if(s.blur&&s.blur.on&&s.blur.bg>0&&!s.remove.on)return{step:'blur',msg:'Background blur needs Remove background ticked — tick Remove, or set Background blur to 0 (whole photo blur works without Remove).'};
  if(s.blur&&s.blur.on&&!(s.blur.bg>0)&&!(s.blur.whole>0))return{step:'blur',msg:'Gaussian Blur is ticked but both amounts are 0. Pick Light / Studio / Strong, or untick it.'};
  if(s.background.on&&s.background.bg==='transparent'&&s.save.fmt==='jpg'&&!(s.blur&&s.blur.on&&s.blur.bg>0))return{step:'save',msg:'JPG cannot hold transparency. Choose PNG, pick a background colour, or tick Gaussian Blur (blurred original fills the background).'};
  if(s.background.on&&s.background.bg==='image'&&!autoBgImage)return{step:'background',msg:'Choose a background picture, or pick a colour.'};
  if(s.crop.on&&s.crop.size==='custom'&&(!(s.crop.customW>=1&&s.crop.customW<=24)||!(s.crop.customH>=1&&s.crop.customH<=24)))return{step:'crop',msg:'Type a print size between 1 and 24 inches, e.g. 5 × 7.'};
  if(!s.save.pattern||!/[{\w]/.test(s.save.pattern))return{step:'save',msg:'Give the saved photos a name pattern, e.g. {name}_5x7.'};
  if(s.remove.on&&(s.remove.model==='beta'||s.remove.model==='pro')){
    var ready=s.remove.model==='beta'?betaState==='ready':proState==='ready';
    if(!ready)return{modelMissing:s.remove.model,msg:MODELS[s.remove.model].short+' model is not on this PC yet. Download it in Background first, or use People+ for this run.'};
    if(s.remove.model==='pro'&&navigator.deviceMemory&&navigator.deviceMemory<=4)return{step:'remove',msg:'Pro needs 8 GB RAM — blocked on this small PC so it does not freeze. Use People+ or Beta.'};
  }
  return null;
}
function actionWarnings(a,queue){
  var s=a.steps,w=[],mb=batchEstimateMB();
  if(queue.length>30||mb>150)w.push(queue.length+' photos (about '+Math.round(mb)+' MB). On the shop PC split into batches of 30 or fewer. Finished photos stay in memory until ZIP download.');
  if(s.remove.on&&(s.remove.model==='beta'||s.remove.model==='pro'))w.push(MODELS[s.remove.model].short+' is slow/heavy — about '+(s.remove.model==='beta'?'20–50':'20')+'s per photo. Close Photoshop/Corel first.');
  if(s.remove.on&&s.remove.model==='peopleplus'&&queue.length>20)w.push('People+ on '+queue.length+' photos will take a while (2× People).');
  if(s.crop.on){var sz=cropSizePx(s.crop);
    var small=batchItems.filter(function(it){var d=(it.dims||'').split('×');return d.length===2&&(+d[0]<sz[0]*0.5||+d[1]<sz[1]*0.5)}).length;
    if(small)w.push(small+' photo(s) look small for '+sizeLabel(s.crop)+' and may print soft — they will be flagged CHECK.');}
  if(s.sheet.on&&(!s.crop.on||s.crop.size!=='413x531'))w.push('Sheet needs passport copies — a passport copy will be made for the sheet; your main photo is still saved.');
  if(s.blur&&s.blur.on&&s.blur.bg>0&&s.background.on&&s.background.bg!=='transparent'&&s.background.bg!=='image')
    w.push('Background blur with a plain colour background has nothing to blur — the colour stays flat. Pick Transparent (blurred original) or a background image for studio depth.');
  if(s.blur&&s.blur.on&&s.sheet.on)w.push('Passport sheets stay plain and sharp — Gaussian Blur applies to the main photo only.');
  if(s.polish.on&&(s.polish.values.skin>80||s.polish.values.noise>80))w.push('Skin/Noise over 80 can look plastic. Safe shop range is 30–60.');
  if(s.save.mode==='each'&&queue.length>10)w.push('Each-file saving: the browser will ask to allow many downloads. One ZIP is safer.');
  var estMB=queue.length*((s.crop.on&&cropSizePx(s.crop)[0]>=2400)?1.5:0.6)*(s.save.transparent?2.5:1)*(s.sheet.on?1.6:1);
  if(estMB>250)w.push('Finished files may hold about '+Math.round(estMB)+' MB in memory. Consider running 15, downloading ZIP, clearing finished, then the rest.');
  return w;
}

function loadImageFile(file){
  return new Promise(function(resolve,reject){
    var url=URL.createObjectURL(file),im=new Image();
    im.onload=function(){im._url=url;resolve(im)};
    im.onerror=function(){URL.revokeObjectURL(url);reject(new Error('could not open image'))};
    im.src=url;
  });
}
function releaseImage(im){if(im&&im._url)URL.revokeObjectURL(im._url)}
/* small thumb data-URL (max 120px) so the queue stays light */
function thumbOf(source,w,h){
  var sc=Math.min(1,120/Math.max(w,h));
  var cv=document.createElement('canvas');
  cv.width=Math.max(1,Math.round(w*sc));cv.height=Math.max(1,Math.round(h*sc));
  cv.getContext('2d').drawImage(source,0,0,cv.width,cv.height);
  return cv.toDataURL('image/jpeg',0.72);
}
var batchWarnShown=false;
function batchEstimateMB(){return batchItems.reduce(function(a,it){return a+(it.size||0)},0)/1048576}
function batchSafetyWarning(queue){
  var n=(queue||batchItems).length,mb=batchEstimateMB();
  if(n>30||mb>150)return n+' photos (about '+Math.round(mb)+' MB). On an old Windows 7 PC this can slow down or run out of memory — splitting into two batches of 30 or fewer is safer. Finished photos are held in memory until you download them all as one ZIP file.';
  return '';
}
function updateBatchWarn(){
  var w=$('batchWarn');if(!w)return;
  var msg=batchSafetyWarning();
  w.hidden=!msg;w.textContent=msg?'Large run warning: '+msg:'';
  if(msg&&!batchWarnShown){batchWarnShown=true;log('batch large warning count='+batchItems.length+' mb='+Math.round(batchEstimateMB()));toast('info','Large batch',batchItems.length+' photos — on an old PC, split into batches of 30 or fewer.')}
  if(!msg)batchWarnShown=false;
}
function addBatchFiles(files){
  var added=0;
  Array.prototype.forEach.call(files||[],function(f){
    if(!/^image\/(jpeg|png|webp)$/.test(f.type||'')&&!/\.(jpe?g|png|webp)$/i.test(f.name)){
      toast('error','Not added',f.name+' — only JPG, PNG or WebP photos.');log('automate rejected '+f.name+' type='+f.type);return}
    batchItems.push({id:++batchSeq,file:f,name:f.name,size:f.size,status:'queued',flagged:false,flagReason:'',attempts:0,warning:'',
      thumb:'',beforeThumb:'',afterThumb:'',error:'',seconds:0,featherOverride:'',
      recipe:autoActionLabel,bytes:null,sheetBytes:null,transparentBytes:null,outName:''});
    added++;
  });
  log('automate queued +'+added+' total='+batchItems.length);
  batchRender();updateBatchWarn();
  /* thumbs one at a time, releasing each full image */
  var chain=Promise.resolve();
  batchItems.forEach(function(it){
    if(it.thumb||it.thumbTried)return;it.thumbTried=true;
    chain=chain.then(function(){
      return loadImageFile(it.file).then(function(im){
        it.thumb=thumbOf(im,im.naturalWidth,im.naturalHeight);
        it.dims=im.naturalWidth+'×'+im.naturalHeight;
        releaseImage(im);batchRender();
      }).catch(function(){it.thumb='';batchRender()});
    });
  });
}
function batchCounts(){
  var c={done:0,failed:0,queued:0,flagged:0};
  batchItems.forEach(function(it){
    if(it.status==='done')c.done++;else if(it.status==='failed')c.failed++;else if(it.status==='queued')c.queued++;
    if(it.flagged)c.flagged++;
  });
  return c;
}
function batchRender(){
  var body=$('batchQueueBody');if(!body)return;
  body.innerHTML='';
  batchItems.forEach(function(it,i){
    var tr=document.createElement('tr');
    if(editingBatchId===it.id)tr.className='sel';
    var st=it.flagged&&it.status==='done'?'flagged':it.status;
    var stText=st==='done'?'✓ Done'+(it.seconds?' '+it.seconds.toFixed(1)+'s':'')
      :st==='working'?'● '+(it.stage||'Working')+'…':st==='failed'?'✕ Failed':st==='flagged'?'⚑ CHECK':'Waiting';
    tr.innerHTML='<td><button class="bw-thumbbtn" data-thumb="1" title="Compare before / after" aria-label="Preview '+it.name.replace(/"/g,'')+'">'+(it.thumb?'<img class="bw-thumb" alt="">':'<span class="bw-thumb"></span>')+'<span class="bw-expand">'+BATCH_ICONS.expand+'</span></button></td>'+
      '<td class="bw-name"></td><td class="bw-recipe"></td>'+
      '<td><input type="number" class="bw-feather" min="-10" max="12" placeholder="—" aria-label="Edge softness for this photo only"></td>'+
      '<td><span class="bw-st '+st+'">'+stText+'</span></td>'+
      '<td><span class="bw-act">'+
      '<button data-act="preview" title="Compare before / after">'+BATCH_ICONS.preview+'Preview</button>'+
      '<button data-act="edit" title="Open in editor">'+BATCH_ICONS.edit+'Edit</button>'+
      (it.status==='failed'?'<button data-act="retry" title="Retry this photo">'+BATCH_ICONS.redo+'Retry</button>':'<button data-act="redo" title="Redo this photo">'+BATCH_ICONS.redo+'Redo</button>')+
      '<button data-act="remove" class="danger-o" title="Remove from queue">'+BATCH_ICONS.remove+'Remove</button></span></td>';
    if(it.thumb)tr.querySelector('img').src=it.thumb;
    tr.querySelector('.bw-name').innerHTML='';
    tr.querySelector('.bw-name').appendChild(document.createTextNode((i+1)+'. '+it.name));
    var small=document.createElement('small');
    small.textContent=(it.dims?it.dims+' · ':'')+Math.round(it.size/1024)+' KB'+(it.attempts>1?' · tried '+it.attempts+' times':'')+(it.flagReason?' · ⚑ '+it.flagReason:'')+(it.warning?' · '+it.warning:'')+(it.error?' · '+it.error:'');
    tr.querySelector('.bw-name').appendChild(small);
    tr.querySelector('.bw-recipe').textContent=it.recipe||autoActionLabel;
    var fIn=tr.querySelector('.bw-feather');fIn.value=it.featherOverride;
    fIn.onchange=function(){
      it.featherOverride=fIn.value===''?'':Math.max(-10,Math.min(12,Math.round(+fIn.value)||0));
      fIn.value=it.featherOverride;
      log('batch feather override '+it.name+' = '+(it.featherOverride===''?'recipe':it.featherOverride));
    };
    tr.querySelector('[data-thumb]').addEventListener('click',function(){openLightbox(it)});
    tr.querySelector('.bw-act').addEventListener('click',function(e){
      var b=e.target.closest('[data-act]');if(!b)return;
      batchRowAction(it,b.getAttribute('data-act'));
    });
    body.appendChild(tr);
  });
  var c=batchCounts();
  $('batchQueueInfo').textContent=batchItems.length
    ?batchItems.length+' photo(s) · '+c.done+' done · '+c.failed+' failed · '+c.flagged+' flagged'
    :'No photos yet — add photos on the right.';
  $('batchStartBtn').disabled=batchRunning||!batchItems.some(function(it){return it.status==='queued'||it.status==='failed'});
  $('batchRetryBtn').disabled=batchRunning||!c.failed;
  $('batchZipBtn').disabled=!c.done;
  $('batchZipBtn').textContent=(batchRunning?'Download finished so far (ZIP)':'Download ZIP')+(c.done?' ('+c.done+')':'');syncAutoUI();
  $('batchRedoFlaggedBtn').disabled=batchRunning||!c.flagged;
  if($('batchClearBtn'))$('batchClearBtn').disabled=batchRunning||!batchItems.length;
  $('batchRedoFlaggedBtn').textContent='Redo flagged ('+c.flagged+')';
  batchRenderReview();updateBatchWarn();
}
function batchRenderReview(){
  var grid=$('batchReview');if(!grid)return;
  var done=batchItems.filter(function(it){return it.status==='done'}).sort(function(a,b){return (b.flagged?1:0)-(a.flagged?1:0)});
  grid.innerHTML=done.length?'':'<p class="small">Finished photos appear here for checking before you download them all as one ZIP file.</p>';
  done.forEach(function(it){
    var card=document.createElement('div');
    card.className='bw-rev'+(it.flagged?' flagged':'');
    card.innerHTML='<div class="bw-ba">'+
      '<figure class="before"><img alt=""><figcaption>Before</figcaption></figure>'+
      '<figure class="after"><img alt=""><figcaption>After</figcaption></figure></div>'+
      '<footer><b></b><button data-r="ok">'+BATCH_ICONS.ok+'OK</button><button data-r="flag" class="warn">'+BATCH_ICONS.flag+'Flag</button></footer>';
    card.querySelector('.before img').src=it.beforeThumb||it.thumb;
    card.querySelector('.after img').src=it.afterThumb||it.thumb;
    card.querySelector('b').textContent=it.name+(it.flagged&&it.flagReason?' — ⚑ '+it.flagReason:'');
    card.querySelector('.bw-ba').title='Compare before / after';
    card.querySelector('.bw-ba').addEventListener('click',function(){openLightbox(it)});
    card.querySelector('footer').addEventListener('click',function(e){
      var b=e.target.closest('[data-r]');if(!b)return;
      it.flagged=b.getAttribute('data-r')==='flag';
      log('batch review '+it.name+' '+(it.flagged?'FLAGGED':'ok'));
      batchRender();
    });
    grid.appendChild(card);
  });
}
function batchRowAction(it,act){
  if(act==='remove'){
    if(batchRunning){setStatus('Pause or cancel Automate before removing photos.');return}
    batchItems=batchItems.filter(function(x){return x.id!==it.id});
    it.bytes=it.sheetBytes=it.transparentBytes=null; /* release memory */
    log('batch removed '+it.name);batchRender();toast('info','Removed from queue',it.name);return;
  }
  if(act==='preview'){openLightbox(it);return}
  if(act==='edit'){
    editingBatchId=it.id;
    loadFile(it.file);
    showPanel('fix');
    $('batchEditBackBtn').hidden=false;
    setStatus('Editing '+it.name+' — fix, then “Save edit back to Automate”.');
    log('batch edit '+it.name);
    return;
  }
  if(act==='redo'||act==='retry'){
    if(batchRunning)return;
    it.status='queued';it.flagged=false;it.error='';
    runBatch([it]);
  }
}
/* ---------- Batch lightbox v2.7: before/after compare ---------- */
var lbIndex=-1,lbUrls=[],lbReturnFocus=null;
function lbRelease(){lbUrls.forEach(function(u){URL.revokeObjectURL(u)});lbUrls=[]}
function lbSetCompare(v){
  v=Math.max(0,Math.min(100,+v||0));
  $('lbBefore').style.clipPath='inset(0 '+(100-v)+'% 0 0)';
  $('lbHandle').style.left=v+'%';
  if(document.activeElement!==$('lbCompare'))$('lbCompare').value=v;
}
function lbRender(){
  var it=batchItems[lbIndex];if(!it){closeLightbox();return}
  lbRelease();
  var beforeUrl=URL.createObjectURL(it.file);lbUrls.push(beforeUrl);
  $('lbBefore').src=beforeUrl;
  var hasAfter=it.status==='done'&&it.bytes;
  if(hasAfter){
    var mime=/\.png$/i.test(it.outName||'')?'image/png':'image/jpeg';
    var afterUrl=URL.createObjectURL(new Blob([it.bytes],{type:mime}));lbUrls.push(afterUrl);
    $('lbAfter').src=afterUrl;$('lbAfter').hidden=false;
  }else{$('lbAfter').removeAttribute('src');$('lbAfter').hidden=true}
  $('lbEmpty').hidden=!!hasAfter;
  $('lbAfterTag').textContent=hasAfter?'AFTER':'AFTER — not yet';
  $('lbName').textContent=it.name;
  $('lbMeta').textContent=(lbIndex+1)+' of '+batchItems.length+
    (it.recipe?' · '+it.recipe:'')+
    (it.dims?' · '+it.dims:'')+(it.outName?' · '+it.outName:'')+
    (it.seconds?' · '+it.seconds.toFixed(1)+'s':'');
  var st=it.flagged&&it.status==='done'?'flagged':it.status;
  var chip=$('lbStatus');chip.className='bw-st '+st;
  chip.textContent=st==='done'?'✓ Done':st==='working'?'● Working':st==='failed'?'✕ Failed':st==='flagged'?'⚑ CHECK':'Waiting';
  $('lbPrev').disabled=lbIndex<=0;
  $('lbNext').disabled=lbIndex>=batchItems.length-1;
  $('lbFlag').disabled=it.status!=='done'||batchRunning;
  $('lbFlag').classList.toggle('on',!!it.flagged);
  $('lbFlag').querySelector('span').textContent=it.flagged?'Flagged — tap to clear':'Flag edge';
  $('lbRedo').disabled=batchRunning;
  $('lbRedo').lastChild.textContent=it.status==='failed'?'Retry this photo':'Redo this photo';
  $('lbOkNext').disabled=it.status!=='done';
  lbSetCompare(50);
}
function openLightbox(it){
  var i=batchItems.indexOf(it);if(i<0)return;
  lbIndex=i;lbReturnFocus=document.activeElement;
  $('lightboxBackdrop').hidden=false;
  lbRender();
  log('batch lightbox open '+it.name);
  $('lbClose').focus();
}
function closeLightbox(){
  if($('lightboxBackdrop').hidden)return;
  $('lightboxBackdrop').hidden=true;lbIndex=-1;lbRelease();
  $('lbBefore').removeAttribute('src');$('lbAfter').removeAttribute('src');
  if(lbReturnFocus&&lbReturnFocus.focus)lbReturnFocus.focus();
}
function lbStep(d){
  var n=lbIndex+d;
  if(n<0||n>=batchItems.length)return;
  lbIndex=n;lbRender();log('batch lightbox '+(d>0?'next ':'prev ')+batchItems[n].name);
}
function initLightbox(){
  $('lbClose').onclick=closeLightbox;
  $('lightboxBackdrop').addEventListener('pointerdown',function(e){if(e.target===this)closeLightbox()});
  $('lbPrev').onclick=function(){lbStep(-1)};
  $('lbNext').onclick=function(){lbStep(1)};
  $('lbCompare').oninput=function(){lbSetCompare(this.value)};
  var stage=$('lbStage'),dragging=false;
  function fromEvent(e){
    var r=stage.getBoundingClientRect();
    lbSetCompare((e.clientX-r.left)/r.width*100);
  }
  stage.addEventListener('pointerdown',function(e){dragging=true;stage.setPointerCapture(e.pointerId);fromEvent(e)});
  stage.addEventListener('pointermove',function(e){if(dragging)fromEvent(e)});
  ['pointerup','pointercancel'].forEach(function(ev){stage.addEventListener(ev,function(){dragging=false})});
  $('lbEdit').onclick=function(){
    var it=batchItems[lbIndex];closeLightbox();if(it)batchRowAction(it,'edit');
  };
  $('lbFlag').onclick=function(){
    var it=batchItems[lbIndex];if(!it||it.status!=='done')return;
    it.flagged=!it.flagged;
    log('batch review '+it.name+' '+(it.flagged?'FLAGGED':'ok')+' (lightbox)');
    batchRender();lbRender();
  };
  $('lbRedo').onclick=function(){
    var it=batchItems[lbIndex];closeLightbox();
    if(it)batchRowAction(it,it.status==='failed'?'retry':'redo');
  };
  $('lbOkNext').onclick=function(){
    var it=batchItems[lbIndex];if(!it)return;
    if(it.flagged){it.flagged=false;log('batch review '+it.name+' ok (lightbox)');batchRender()}
    if(lbIndex<batchItems.length-1)lbStep(1);
    else{closeLightbox();toast('success','Review complete','Download all as one ZIP file when ready.')}
  };
  document.addEventListener('keydown',function(e){
    if($('lightboxBackdrop').hidden)return;
    var t=e.target,typing=t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT');
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeLightbox()}
    else if(!typing&&e.key==='ArrowLeft'){e.preventDefault();lbStep(-1)}
    else if(!typing&&e.key==='ArrowRight'){e.preventDefault();lbStep(1)}
    else if(e.key==='Tab'){ /* focus trap */
      var f=Array.prototype.filter.call(
        document.querySelectorAll('#lightboxBackdrop button, #lightboxBackdrop input'),
        function(el){return el.offsetParent!==null&&!el.disabled});
      if(!f.length)return;
      var i=f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus();
    }
  },true);
}
function outputName(it,index,st,suffix,fmt,action){
  var pattern=(action&&action.steps?action.steps.save.pattern:$('batchNamePattern').value)||'{name}_photo';
  var base=it.name.replace(/\.[^.]+$/,'');
  var sz=st&&st.size&&st.size[0]?st.size:null;
  var sizeTok=sz?(PRINT_LABELS[sz.join('x')]||sz.join('x')).replace(/[^\w]+/g,''):'original';
  var name=pattern.replace(/\{name\}/g,base)
    .replace(/\{n\}/g,('0'+(index+1)).slice(-2))
    .replace(/\{size\}/g,sizeTok)
    .replace(/\{action\}/g,(action?action.label:autoActionLabel).replace(/[^\w]+/g,'-'));
  name=name.replace(/[\\\/:*?"<>|]+/g,'_').replace(/[^\w\- ]+/g,'_').trim()||base;
  return name+(suffix||'')+'.'+fmt;
}
function maskCoverage(m){
  var w=Math.min(160,m.width),h=Math.max(1,Math.round(m.height*w/m.width));
  var cv=document.createElement('canvas');cv.width=w;cv.height=h;
  var c=cv.getContext('2d');c.drawImage(m,0,0,w,h);
  var d=c.getImageData(0,0,w,h).data,n=0,on=0;
  for(var i=3;i<d.length;i+=4){n++;if(d[i]>128)on++}
  return n?on/n:0;
}
function processBatchItem(it,snap,index){
  var t0=Date.now(),s=snap.steps;
  it.attempts=(it.attempts||0)+1;it.warning='';
  var old={bytes:it.bytes,sheetBytes:it.sheetBytes,transparentBytes:it.transparentBytes,outName:it.outName,afterThumb:it.afterThumb};
  function stage(t){it.stage=t;batchStage=t;renderBatchOverlay();batchRender()}
  stage(s.remove.on?'Removing background':'Opening');
  return loadImageFile(it.file).then(function(im){
    it.beforeThumb=thumbOf(im,im.naturalWidth,im.naturalHeight);
    it.dims=im.naturalWidth+'×'+im.naturalHeight;
    if(im.naturalWidth*im.naturalHeight>50e6)throw new Error('Photo is very large for this PC — shrink it first, then retry.');
    var maskP;
    if(s.remove.on){selectModel(s.remove.model,true);maskP=aiMaskFor(im)}
    else{var full=document.createElement('canvas');full.width=im.naturalWidth;full.height=im.naturalHeight;
      var fc=full.getContext('2d');fc.fillStyle='#fff';fc.fillRect(0,0,full.width,full.height);maskP=Promise.resolve(full)}
    return maskP.then(function(m){
      stage(s.blur&&s.blur.on?'Gaussian Blur':s.polish.on?'Polish':'Crop & save');
      var pol=s.polish.on?(s.polish.mode==='auto'?computeAutoPolish(im,s.polish.values.skin,s.polish.values.noise):normPolish(s.polish.values)):normPolish({});
      pol.wholeBlur=(s.blur&&s.blur.on)?clampNum(s.blur.whole,0,40):0; /* Automate whole blur lives in the Blur step */
      var st={bg:s.background.on?s.background.bg:'transparent',bgImage:s.background.bg==='image'?autoBgImage:null,
        model:s.remove.model,feather:it.featherOverride!==''?+it.featherOverride:s.remove.feather,polish:pol,
        bgBlur:(s.blur&&s.blur.on)?clampNum(s.blur.bg,0,40):0,blurMask:null,blurMaskPainted:false,
        fmt:s.save.fmt,size:s.crop.on?cropSizePx(s.crop):[0,0],
        crop:{cx:0.5,cy:0.5,zoom:1,angle:0,auto:s.remove.on,fit:s.crop.fit,orient:s.crop.orient},autoFaceMask:s.remove.on?m:null};
      var flags=[];
      if(s.remove.on){var cov=maskCoverage(m);
        if(cov<0.01)flags.push('cut looks empty — nothing kept');
        else if(cov>0.97)flags.push('cut kept nearly whole photo — check background');}
      if(s.crop.on&&st.size[0]){var dpi=Math.min(im.naturalWidth/st.size[0],im.naturalHeight/st.size[1])*300;
        if(dpi<150)flags.push('may print soft at '+sizeLabel(s.crop)+' ('+Math.round(dpi)+' DPI)');}
      var out=exportCanvasFor(im,m,st);
      /* Passport head check only when the crop itself is passport size.
         Sheet framing is checked separately below. A 5x7/PC/8x10 run
         must never flag "passport head 0%". */
      var cropPx=s.crop.on?cropSizePx(s.crop):[0,0];
      var cropIsPassport=(cropPx[0]===413&&cropPx[1]===531)||(cropPx[0]===600&&cropPx[1]===600);
      if(cropIsPassport&&st._passport&&(st._passport.headPct<55||st._passport.headPct>80))flags.push('passport head '+Math.round(st._passport.headPct)+'% — check framing');
      st.autoFaceMask=null;
      var jobs=[];
      var wantMain=!(s.sheet.on&&s.sheet.single===false);
      if(wantMain)jobs.push(canvasBytes(out,st.fmt).then(function(b){
        it.bytes=b;it.outName=outputName(it,index,st,'',st.fmt,snap);it.afterThumb=thumbOf(out,out.width,out.height)}));
      else{it.bytes=null;it.outName='';it.afterThumb=thumbOf(out,out.width,out.height)}
      if(s.sheet.on){
        try{
          var pw=413,ph=531;
          var sheetSt={};for(var k2 in st)sheetSt[k2]=st[k2];
          sheetSt.bg=(st.bg==='transparent'?'#ffffff':st.bg);sheetSt.fmt=st.fmt;sheetSt.bgBlur=0;sheetSt.polish=normPolish(st.polish);sheetSt.polish.wholeBlur=0; /* paper is white; photo keeps its bg colour */sheetSt.size=[pw,ph];sheetSt.autoFaceMask=s.remove.on?m:null;
          sheetSt.crop={cx:0.5,cy:0.5,zoom:1,angle:0,auto:s.remove.on,fit:'fill',orient:'portrait'};
          var photo=exportCanvasFor(im,m,sheetSt,pw,ph);sheetSt.autoFaceMask=null;
          if(sheetSt._passport&&(sheetSt._passport.headPct<55||sheetSt._passport.headPct>80)&&
             !flags.some(function(f){return f.indexOf('passport head')===0}))
            flags.push('passport head '+Math.round(sheetSt._passport.headPct)+'% — check framing');
          var sheet=buildSheetCanvas(photo,s.sheet.count,s.sheet.paper,pw,ph);
          if(!sheet)throw new Error('sheet does not fit paper');
          jobs.push(canvasBytes(sheet,st.fmt).then(function(b){it.sheetBytes=b;it.sheetName=outputName(it,index,st,'-sheet',st.fmt,snap)}));
        }catch(e){it.warning='Photo saved, sheet failed.';log('automate sheet FAILED '+it.name+': '+(e&&e.message||e))}
      }else it.sheetBytes=null;
      if(s.save.transparent&&s.remove.on){
        var tSt={};for(var k3 in st)tSt[k3]=st[k3];
        tSt.bg='transparent';tSt.fmt='png';tSt.bgBlur=0;tSt.polish=normPolish(st.polish);tSt.polish.wholeBlur=0;tSt.autoFaceMask=s.remove.on?m:null;
        var tOut=exportCanvasFor(im,m,tSt);tSt.autoFaceMask=null;
        jobs.push(canvasBytes(tOut,'png').then(function(b){it.transparentBytes=b;it.transparentName=outputName(it,index,st,'-transparent','png',snap)}));
      }else it.transparentBytes=null;
      return Promise.all(jobs).then(function(){
        it.status='done';it.error='';it.seconds=(Date.now()-t0)/1000;it.recipe=snap.label;
        it.flagged=flags.length>0;it.flagReason=flags[0]||'';
        var _avgSec=Math.min(it.seconds,10);batchAvgSec=batchAvgSec?batchAvgSec*0.6+_avgSec*0.4:_avgSec;
        log('automate done '+it.name+' -> '+out.width+'x'+out.height+' '+(it.outName||'(sheet only)')+' in '+it.seconds.toFixed(1)+'s'+(flags.length?' CHECK: '+flags.join('; '):''));
        releaseImage(im);
      });
    }).catch(function(e){
      releaseImage(im);
      if(old.bytes){ /* redo failed: keep earlier good output */
        it.bytes=old.bytes;it.sheetBytes=old.sheetBytes;it.transparentBytes=old.transparentBytes;
        it.outName=old.outName;it.afterThumb=old.afterThumb;it.status='done';it.flagged=true;
        it.flagReason='redo failed, kept earlier photo';it.error='';
        log('automate redo FAILED kept old '+it.name+': '+(e&&e.message||e));return;
      }
      throw e;
    });
  });
}
function fmtElapsed(ms){
  var sec=Math.max(0,Math.round(ms/1000));
  if(sec<60)return sec+'s';
  return Math.floor(sec/60)+'m '+('0'+(sec%60)).slice(-2)+'s';
}
function batchQueueCounts(queue){
  var c={done:0,flagged:0,failed:0,left:0,working:null};
  (queue||[]).forEach(function(it){
    if(it.status==='done'){c.done++;if(it.flagged)c.flagged++}
    else if(it.status==='failed')c.failed++;
    else{c.left++;if(it.status==='working')c.working=it}
  });
  return c;
}
function renderBatchOverlay(){
  var ov=$('batchOverlay'),mini=$('batchMini');
  if(!ov||!mini)return;
  if(!batchRunning||!batchQueueRef){ov.hidden=true;mini.hidden=true;document.body.classList.remove('batch-mini-on');return}
  ov.hidden=batchMinimised;mini.hidden=!batchMinimised;
  document.body.classList.toggle('batch-mini-on',batchMinimised);
  var queue=batchQueueRef,total=queue.length,c=batchQueueCounts(queue);
  var finished=c.done+c.failed,pct=total?Math.round(finished/total*100):0;
  var etaSec=c.left?Math.max(1,Math.round(c.left*(batchAvgSec||3))):0;
  var etaText=batchPaused?'Paused — current photo finishes, then waiting'
    :c.left?'About '+etaSec+' second'+(etaSec===1?'':'s')+' left'+(batchAvgSec?' · '+batchAvgSec.toFixed(1)+'s per photo':'')
    :'Finishing…';
  $('batchOvTitle').textContent=batchPaused?'Automate paused':'Running action…';
  $('batchOvSub').textContent=(batchRecipeLabel?batchRecipeLabel+' · ':'')+MODELS[model].short+' model · keep this PC on';
  $('batchOvPct').textContent=pct+'%';
  $('batchOvCount').textContent=finished+' of '+total+' finished';
  $('batchOvBar').style.width=pct+'%';
  $('batchOvBarWrap').setAttribute('aria-valuenow',String(pct));
  $('batchOvMetaLeft').innerHTML='<b>'+finished+'</b> finished';
  $('batchOvEta').textContent=etaText;
  var cur=c.working||queue.filter(function(it){return it.status==='queued'})[0]||null;
  if(cur){
    var idx=batchItems.indexOf(cur)+1;
    $('batchNowName').textContent='Now: '+idx+'. '+cur.name;
    $('batchNowDetail').textContent=(cur.dims?cur.dims+' · ':'')+(cur.status==='working'?batchStage.toLowerCase():'waiting')+' — then review + download';
    var th=$('batchNowThumb');
    if(cur.thumb){th.src=cur.thumb;th.hidden=false;$('batchNowPlaceholder').hidden=true}
    else{th.hidden=true;$('batchNowPlaceholder').hidden=false}
  }else{
    $('batchNowName').textContent='Finishing…';$('batchNowDetail').textContent='';
    $('batchNowThumb').hidden=true;$('batchNowPlaceholder').hidden=false;
  }
  $('batchNowStage').textContent=batchStage==='Crop & save'?'Step 2–3 of 3':'Step 1 of 3';
  $('batchStatDone').textContent=c.done;
  $('batchStatFlagged').textContent=c.flagged;
  $('batchStatFailed').textContent=c.failed;
  $('batchStatLeft').textContent=c.left;
  $('batchStatElapsed').textContent=fmtElapsed(Date.now()-batchStartedAt);
  $('batchOvSpin').classList.toggle('paused',batchPaused);
  $('batchMiniSpin').classList.toggle('paused',batchPaused);
  $('batchOvPauseBtn').querySelector('span').textContent=batchPaused?'Resume':'Pause';
  $('batchMiniTitle').textContent=(batchPaused?'Automate paused':'Automate')+' · '+finished+' of '+total;
  $('batchMiniSub').textContent=(cur?cur.name+' · ':'')+(batchPaused?'paused':'about '+etaSec+'s left');
  $('batchMiniBar').style.width=pct+'%';
  $('batchMiniPauseBtn').setAttribute('aria-label',batchPaused?'Resume Automate':'Pause Automate');
}
function toggleBatchPause(){
  if(!batchRunning)return;
  batchPaused=!batchPaused;
  $('batchPauseBtn').textContent=batchPaused?'Resume':'Pause';
  log('batch '+(batchPaused?'paused':'resumed'));
  renderBatchOverlay();
}
function requestBatchCancel(){
  if(!batchRunning||batchCancel)return;
  confirmModal('Cancel Automate?','The current photo will finish, then it stops. Finished photos stay in the queue.','Cancel run',function(){
    batchCancel=true;batchPaused=false;$('batchPauseBtn').textContent='Pause';
    $('batchStatus').textContent='Cancelling after current photo…';log('batch cancel requested');
    renderBatchOverlay();
  });
}
function batchProgressUI(queue){
  var c=batchCounts();
  $('batchStatus').textContent='Automate: '+c.done+' done, '+c.failed+' failed, '+c.queued+' queued'+(c.flagged?', '+c.flagged+' flagged':'')+'.';
  renderBatchOverlay();
  batchRender();
}
function runBatch(only,confirmed,useSnapshot){
  if(batchRunning)return;
  var queue=only||batchItems.filter(function(it){return it.status==='queued'||it.status==='failed'});
  var snap=useSnapshot||JSON.parse(JSON.stringify(readAction()));
  if(!confirmed){
    var bad=validateAction(snap,queue);
    if(bad){
      if(bad.copyOnly){confirmModal('Copy only?',bad.msg,'Continue',function(){runBatch(only,true)});return}
      if(bad.modelMissing){confirmModal('Model not on this PC',bad.msg,'Use People+',function(){
        $('aModel').value='peopleplus';syncAutoUI();runBatch(only)});autoBlock('remove',bad.msg);return}
      autoBlock(bad.step,bad.msg);return;
    }
    $('autoError').hidden=true;
    Array.prototype.forEach.call(document.querySelectorAll('.auto-step'),function(c){c.classList.remove('err')});
    var warns=actionWarnings(snap,queue);
    if(warns.length){log('automate warnings: '+warns.join(' | '));
      confirmModal('Before running — check',warns.join('\n\n'),'Start anyway',function(){runBatch(only,true)});return}
  }
  lastSnapshot=snap;batchRecipeLabel=snap.label;
  batchRunning=true;batchPaused=false;batchCancel=false;setBusy(true);
  batchQueueRef=queue;batchStartedAt=Date.now();batchMinimised=false;batchStage='Removing background';
  $('batchPauseBtn').disabled=false;$('batchPauseBtn').textContent='Pause';
  $('batchCancelBtn').disabled=false;$('batchOpenBtn').disabled=true;
  $('autoSteps').disabled=true; /* settings locked: what you tick is what runs */
  if(batchTimer)clearInterval(batchTimer);
  batchTimer=setInterval(renderBatchOverlay,500);
  log('automate started count='+queue.length+' action='+snap.label+' '+actionSummary(snap));
  var idx=0;
  function waitWhilePaused(){
    return new Promise(function(resolve){
      (function check(){if(!batchPaused||batchCancel)resolve();else setTimeout(check,250)})();
    });
  }
  function next(){
    if(batchCancel||idx>=queue.length)return finish();
    return waitWhilePaused().then(function(){
      if(batchCancel)return finish();
      var it=queue[idx++];
      it.status='working';it.error='';
      log('automate '+(batchItems.indexOf(it)+1)+'/'+batchItems.length+' '+it.name);
      batchProgressUI(queue);
      return processBatchItem(it,snap,batchItems.indexOf(it)).catch(function(e){
        it.status='failed';
        it.error=/could not open/i.test(e&&e.message||'')?'Could not open this photo — file may be damaged. Ask customer to resend.':(e&&e.message||String(e));
        if(!it.bytes)it.bytes=null;
        log('automate FAILED '+it.name+': '+it.error+' (continuing)');
      }).then(function(){batchProgressUI(queue);
        return new Promise(function(r){setTimeout(r,30)}).then(next)}); /* yield: UI + GC on 2GB */
    });
  }
  function finish(){
    batchRunning=false;batchPaused=false;setBusy(false);
    if(batchTimer){clearInterval(batchTimer);batchTimer=null}
    batchQueueRef=null;batchMinimised=false;renderBatchOverlay();
    $('batchPauseBtn').disabled=true;$('batchPauseBtn').textContent='Pause';$('batchCancelBtn').disabled=true;$('batchOpenBtn').disabled=false;
    $('autoSteps').disabled=false;
    var c=batchCounts();
    $('batchStatus').textContent='Automate '+(batchCancel?'cancelled':'finished')+': '+c.done+' done, '+c.failed+' failed'+
      (c.done?'. Review below — flagged first — then Download ZIP.':'');
    toast(c.failed?'info':'success','Automate '+(batchCancel?'cancelled':'finished'),c.done+' done, '+c.failed+' failed'+(c.flagged?', '+c.flagged+' flagged CHECK.':'. Review, then Download ZIP.'));
    log('automate ended done='+c.done+' failed='+c.failed+' flagged='+c.flagged+' cancelled='+batchCancel);
    batchRender();
  }
  batchProgressUI(queue);
  next();
}
function downloadBatchZip(includeFlagged,confirmed){
  var c=batchCounts();
  if(c.flagged&&!confirmed){
    confirmModal('Flagged photos in ZIP?',c.flagged+' photo(s) are flagged CHECK (not yet approved). Include them in the ZIP? Cancel = download without flagged.',
      'Include flagged',function(){downloadBatchZip(true,true)},
      function(){downloadBatchZip(false,true)});
    return;
  }
  var snap=lastSnapshot||readAction();
  var files=[],used={};
  function push(name,bytes){
    if(!bytes||!name)return;
    var n=name,i=2;
    while(used[n]){n=name.replace(/(\.[^.]+)$/,'-'+(i++)+'$1')}
    used[n]=1;files.push({name:n,bytes:bytes});
  }
  batchItems.forEach(function(it){
    if(it.status!=='done')return;
    if(it.flagged&&!includeFlagged)return;
    push(it.outName,it.bytes);push(it.sheetName,it.sheetBytes);push(it.transparentName,it.transparentBytes);
  });
  if(!files.length){setStatus('No finished photos to download yet.');return}
  if(snap.steps.save.mode==='each'){
    files.forEach(function(f,i){setTimeout(function(){
      downloadBytes(f.bytes,f.name,/\.png$/i.test(f.name)?'image/png':'image/jpeg')},i*350)});
    toast('success','Downloading each file',files.length+' files.');log('automate each-file download files='+files.length);return;
  }
  if(snap.steps.save.readme){
    var lines=['Design Lab Automate — '+snap.label,actionSummary(snap),''];
    batchItems.forEach(function(it){
      lines.push(it.name+' -> '+(it.status==='done'?(it.outName||'(sheet only)')+(it.sheetName?' + '+it.sheetName:'')+(it.flagged?' [CHECK: '+it.flagReason+']':''):it.status.toUpperCase()+(it.error?' — '+it.error:'')));
    });
    push('00-read-me.txt',new TextEncoder().encode(lines.join('\r\n')));
  }
  var zip=zipStore(files);
  var a=document.createElement('a');a.href=URL.createObjectURL(zip);
  a.download='design-lab-'+snap.label.replace(/[^\w]+/g,'-').toLowerCase()+'-'+files.length+'-files.zip';a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href)},4000);
  $('batchStatus').textContent='Downloaded ZIP ('+files.length+' files'+(c.failed?', '+c.failed+' failed not included':'')+').';
  toast('success','Downloaded ZIP',files.length+' files in one ZIP file.');
  log('automate zip downloaded files='+files.length+' bytes='+zip.size+' includeFlagged='+!!includeFlagged);
}
function saveEditBackToBatch(){
  var it=batchItems.filter(function(x){return x.id===editingBatchId})[0];
  if(!it||!img)return;
  if(customSizeBad()){setStatus('Type a print size between 1 and 24 inches, e.g. 5 × 7.');toast('error','Check print size','Custom size must be between 1 and 24 inches.');return}
  var st=currentSettings();
  var out=exportCanvasFor(img,mask,st);
  canvasBytes(out,st.fmt).then(function(bytes){
    it.bytes=bytes;it.status='done';it.flagged=false;it.error='';
    it.outName=outputName(it,batchItems.indexOf(it),st,'',st.fmt);
    it.afterThumb=thumbOf(out,out.width,out.height);
    if(!it.beforeThumb)it.beforeThumb=thumbOf(img,img.naturalWidth,img.naturalHeight);
    editingBatchId=null;$('batchEditBackBtn').hidden=true;
    log('automate edit saved back '+it.name+' -> '+it.outName);
    showPanel('automate');batchRender();
    setStatus('Edit saved back to Automate: '+it.name);toast('success','Edit saved to Automate',it.name);
  }).catch(function(e){log('batch edit save FAILED '+(e&&e.message||e))});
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




/* ---------- v2.1 sound: generated tones + ambient loop / own file, off by default ---------- */
var audioCtx=null,sfxGain=null,musicGain=null,musicTimer=null,musicNodes=[],musicEl=null,musicFileUrl=null,musicPlaying=false,musicPaused=false;
function ensureAudio(){
  if(!audioCtx){
    var AC=window.AudioContext||window.webkitAudioContext;
    if(!AC){log('sound: no AudioContext in this browser');return null}
    audioCtx=new AC();
    sfxGain=audioCtx.createGain();sfxGain.connect(audioCtx.destination);
    musicGain=audioCtx.createGain();musicGain.connect(audioCtx.destination);
    applyVolumes();
    log('sound ctx created state='+audioCtx.state+' sampleRate='+audioCtx.sampleRate);
    if(audioCtx.addEventListener)audioCtx.addEventListener('statechange',function(){log('sound ctx state='+audioCtx.state)});
  }
  if(audioCtx.state==='suspended'){
    var p=audioCtx.resume();
    if(p&&p.then)p.then(function(){log('sound ctx resumed state='+audioCtx.state)},
      function(e){log('sound ctx resume failed: '+(e&&e.message))});
  }
  return audioCtx;
}
/* browsers may keep the ctx suspended until a real gesture — retry resume on every tap/key until running */
document.addEventListener('pointerdown',function(){if(audioCtx&&audioCtx.state==='suspended')ensureAudio()});
document.addEventListener('keydown',function(){if(audioCtx&&audioCtx.state==='suspended')ensureAudio()});
function applyVolumes(){
  if(sfxGain)sfxGain.gain.value=(dlSettings.muted?0:dlSettings.soundVol/100);
  if(musicGain&&!musicDucked)musicGain.gain.value=dlSettings.muted?0:dlSettings.musicVol/100*0.5;
  if(musicEl)musicEl.volume=dlSettings.muted?0:dlSettings.musicVol/100;
}
var musicDucked=false,duckTimer=null;
function duckMusic(){
  if(!musicPlaying||!musicGain)return;
  musicDucked=true;
  var base=dlSettings.muted?0:dlSettings.musicVol/100*0.5;
  musicGain.gain.cancelScheduledValues(audioCtx.currentTime);
  musicGain.gain.setTargetAtTime(base*0.25,audioCtx.currentTime,0.05);
  if(musicEl)musicEl.volume=(dlSettings.muted?0:dlSettings.musicVol/100)*0.25;
  clearTimeout(duckTimer);
  duckTimer=setTimeout(function(){musicDucked=false;applyVolumes()},1000);
}
function tone(freq,dur,type,vol,delay,slideTo){
  var t=audioCtx.currentTime+(delay||0);
  var o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type=type||'sine';o.frequency.setValueAtTime(freq,t);
  if(slideTo)o.frequency.exponentialRampToValueAtTime(slideTo,t+dur);
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(vol,t+0.012);
  g.gain.setValueAtTime(vol,t+dur*0.45);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g);g.connect(sfxGain);o.start(t);o.stop(t+dur+0.05);
}
function playSound(kind,force){
  if(!force&&(!dlSettings.sound||dlSettings.muted))return;
  if(!ensureAudio()){if(force)soundStatus('No audio support in this browser.');return}
  /* test buttons always play at the chosen volume, even if sounds are off or muted (M) */
  if(force&&sfxGain)sfxGain.gain.value=Math.max(dlSettings.soundVol,40)/100;
  if(kind==='click')tone(1150,0.09,'triangle',0.55,0,760);
  else if(kind==='success'){tone(659,0.18,'sine',0.7,0);tone(880,0.28,'sine',0.7,0.12);duckMusic()}
  else if(kind==='error'){tone(233,0.24,'sawtooth',0.42,0,155);tone(175,0.3,'sawtooth',0.36,0.14,117);duckMusic()}
  log('sound '+kind+(force?' (test)':'')+' ctx='+audioCtx.state+' gain='+sfxGain.gain.value.toFixed(2)+
      ' vol='+dlSettings.soundVol+' muted='+dlSettings.muted+' soundOn='+dlSettings.sound);
  if(force)soundStatus('Played '+kind+' test · audio '+audioCtx.state+' · volume '+dlSettings.soundVol+
    (dlSettings.muted?' · muted with M (test still plays)':'')+
    (audioCtx.state!=='running'?' · tap again to unlock audio':''));
}
function soundStatus(msg){var el=$('sndStatus');if(el)el.textContent=msg;log('sound status: '+msg)}
/* built-in ambient loop: slow Am-F-C-G pads, 3 oscillators per chord, no file */
var CHORDS=[[220,261.6,329.6],[174.6,220,261.6],[261.6,329.6,392],[196,246.9,293.7]],chordIdx=0;
function playChord(){
  if(!audioCtx||!musicPlaying||musicPaused)return;
  var notes=CHORDS[chordIdx%CHORDS.length];chordIdx++;
  notes.forEach(function(f,i){
    var t=audioCtx.currentTime;
    var o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.type=i===0?'sine':'triangle';o.frequency.value=f;
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(i===0?0.16:0.07,t+1.6);
    g.gain.setValueAtTime(i===0?0.16:0.07,t+3.2);
    g.gain.linearRampToValueAtTime(0,t+5.2);
    o.connect(g);g.connect(musicGain);o.start(t);o.stop(t+5.3);
    musicNodes.push(o);
  });
  musicNodes=musicNodes.slice(-12);
}
function syncMusicUI(){
  var np=$('nowPlaying');if(!np)return;
  np.hidden=!musicPlaying;
  $('nowPlayingName').textContent='♪ '+(dlSettings.musicSource==='file'?(dlSettings.musicFileName||'My music file'):'Built-in ambient loop')+(dlSettings.muted?' (muted — M)':'');
  $('musicPauseBtn').textContent=musicPaused?'Resume':'Pause';
  var mp=$('miniPlayer');
  if(mp){mp.hidden=!(musicPlaying||dlSettings.musicEver);
    $('miniTrackName').textContent=dlSettings.musicSource==='file'?(dlSettings.musicFileName||'My music file'):'Built-in loop';
    $('miniTrackState').textContent=(musicPlaying?(musicPaused?'Paused · tap to resume':'Playing · tap to pause'):'Stopped · tap ▶ to play')+(dlSettings.muted?' · muted':'');
    $('miniPauseBtn').textContent=(!musicPlaying||musicPaused)?'▶':'❚❚';
    $('miniPauseBtn').setAttribute('aria-label',musicPlaying?(musicPaused?'Resume music':'Pause music'):'Play music');
    $('miniVol').textContent=dlSettings.musicVol;
    mp.classList.toggle('paused',musicPaused||!musicPlaying);}
  var mf=$('musicFileName');
  if(mf)mf.textContent=dlSettings.musicFileName?dlSettings.musicFileName+(musicFileUrl?'':' — choose again after restart'):'No file chosen';
  Array.prototype.forEach.call(document.querySelectorAll('[data-music-source]'),function(b){
    var on=b.getAttribute('data-music-source')===dlSettings.musicSource;
    b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on?'true':'false');});
}
function startMusic(){
  if(!ensureAudio())return;
  stopMusic(true);
  if(dlSettings.musicSource==='file'){
    if(!musicFileUrl){log('music: no file chosen yet');setStatus('Choose a music file in Settings → Sound first.');syncMusicUI();return}
    if(!musicEl){musicEl=new Audio();musicEl.loop=true}
    musicEl.src=musicFileUrl;applyVolumes();
    var p=musicEl.play();if(p&&p.catch)p.catch(function(e){log('music play failed '+e.message)});
  }else{
    chordIdx=0;musicPlaying=true;musicPaused=false;playChord();
    musicTimer=setInterval(playChord,4200);
    syncMusicUI();log('music started builtin');return;
  }
  musicPlaying=true;musicPaused=false;syncMusicUI();log('music started '+dlSettings.musicSource);
}
function stopMusic(quiet){
  clearInterval(musicTimer);musicTimer=null;
  musicNodes.forEach(function(o){try{o.stop()}catch(e){}});musicNodes=[];
  if(musicEl){musicEl.pause()}
  musicPlaying=false;musicPaused=false;
  if(!quiet){syncMusicUI();log('music stopped')}
}
function pauseMusicToggle(){
  if(!musicPlaying)return;
  musicPaused=!musicPaused;
  if(dlSettings.musicSource==='file'&&musicEl){musicPaused?musicEl.pause():musicEl.play()}
  else if(audioCtx){
    if(musicPaused){clearInterval(musicTimer);musicTimer=null;
      musicNodes.forEach(function(o){try{o.stop()}catch(e){}});musicNodes=[];}
    else{playChord();musicTimer=setInterval(playChord,4200)}
  }
  syncMusicUI();log('music '+(musicPaused?'paused':'resumed'));
}
function toggleMute(){
  dlSettings.muted=!dlSettings.muted;saveSettings();applyVolumes();syncMusicUI();
  toast('info',dlSettings.muted?'Muted':'Sound on','Press M to '+(dlSettings.muted?'unmute.':'mute.'));
  log('sound muted='+dlSettings.muted);
}


/* ---------- v2.4 custom cursors + brush ring ---------- */
var zoomTool=false,lastBrushXY=null;
function cursorsOn(){return typeof dlSettings==='undefined'||dlSettings.cursors!==false}
function setBusy(on){document.body.classList.toggle('busy',!!on)}
function hideBrushRing(){var r=$('brushRing');if(r)r.hidden=true}
function syncCursor(){
  document.documentElement.setAttribute('data-cursors',cursorsOn()?'on':'off');
  var v=$('view');if(!v)return;
  v.classList.remove('cursor-brush','cursor-zoom','cursor-zoom-out','cursor-crop');
  if(!cursorsOn()){v.style.cursor=brush==='off'?'grab':'crosshair';hideBrushRing();return}
  v.style.cursor='';
  if(brush!=='off')v.classList.add('cursor-brush');
  else if(zoomTool)v.classList.add('cursor-zoom');
  else if(typeof currentPanel!=='undefined'&&(currentPanel==='size'||currentPanel==='crop')&&img)v.classList.add('cursor-crop');
  if(brush==='off')hideBrushRing();
}
function updateBrushRing(e){
  if(e)lastBrushXY={x:e.clientX,y:e.clientY};
  var r=$('brushRing');if(!r||!lastBrushXY)return;
  if(!cursorsOn()||brush==='off'){$('brushRing').hidden=true;return}
  var size=(brush==='blur'?+$('blurBrushSize').value:+$('brushSize').value)||36;
  var d=Math.max(8,Math.min(96,size)); /* cap visual ring; label shows true size past 96 */
  r.style.width=d+'px';r.style.height=d+'px';
  r.style.left=lastBrushXY.x+'px';r.style.top=lastBrushXY.y+'px';
  r.classList.toggle('restore',brush==='restore');
  $('brushRingLabel').textContent=size>96?String(size):'';
  r.hidden=false;
}
function activateZoomTool(){
  $('brushOffBtn').click();zoomTool=true;syncCursor();uiSync();
  setStatus('Zoom tool: click the photo to zoom in, Alt-click or right-click to zoom out. H returns to Pan.');
  log('zoom tool on');
}

/* ---------- v1.9 custom components (CSS + tiny JS, offline, Win7 safe) ---------- */
function toast(type,title,msg){
  var box=$('toastBox');if(!box)return;
  while(box.children.length>=4)box.removeChild(box.firstChild);
  var t=document.createElement('div');t.className='toast '+type;t.setAttribute('role',type==='error'?'alert':'status');
  var icon=type==='success'?'✓':(type==='error'?'!':'i');
  t.innerHTML='<span class="ticon"></span><div><b></b><p></p></div><button class="tx" aria-label="Dismiss">×</button><span class="tbar"></span>';
  t.querySelector('.ticon').textContent=icon;
  t.querySelector('b').textContent=title;
  t.querySelector('p').textContent=msg||'';
  if(!msg)t.querySelector('p').hidden=true;
  var life=type==='error'?7000:4500;
  t.querySelector('.tbar').style.animationDuration=life+'ms';
  function kill(){if(t.parentNode)t.parentNode.removeChild(t)}
  t.querySelector('.tx').onclick=kill;
  box.appendChild(t);setTimeout(kill,life);
  if(typeof playSound==='function')playSound(type==='success'?'success':(type==='error'?'error':'click'));
  log('toast '+type+': '+title);
}
var modalCb=null,modalReturnFocus=null;
var modalCancelCb=null;
function confirmModal(title,msg,confirmLabel,cb,cancelCb){modalCancelCb=cancelCb||null;
  $('modalTitle').textContent=title;$('modalMsg').textContent=msg;
  $('modalConfirm').textContent=confirmLabel||'Remove';
  modalCb=cb;modalReturnFocus=document.activeElement;
  $('modalBackdrop').hidden=false;
  $('modalCancel').focus();
  log('modal open: '+title);
}
function closeModal(ok){
  $('modalBackdrop').hidden=true;
  var cb=modalCb;modalCb=null;var ccb=modalCancelCb;modalCancelCb=null;
  if(modalReturnFocus&&modalReturnFocus.focus)modalReturnFocus.focus();
  if(ok&&cb)cb();else if(!ok&&ccb)ccb();
}
function initComponents(){
  /* modal wiring */
  if($('miniPauseBtn'))$('miniPauseBtn').onclick=function(){if(musicPlaying)pauseMusicToggle();else{dlSettings.music=true;dlSettings.musicEver=true;saveSettings();applySettings();startMusic()}};
  if($('miniStopBtn'))$('miniStopBtn').onclick=function(){dlSettings.music=false;saveSettings();applySettings();stopMusic()};
  if($('miniMuteBtn'))$('miniMuteBtn').onclick=function(){toggleMute()};
  $('modalCancel').onclick=function(){closeModal(false)};
  $('modalConfirm').onclick=function(){closeModal(true)};
  $('modalBackdrop').addEventListener('click',function(e){if(e.target===this)closeModal(false)});
  document.addEventListener('keydown',function(e){
    if($('modalBackdrop').hidden)return;
    if(e.key==='Escape'){e.preventDefault();closeModal(false)}
    else if(e.key==='Tab'){ /* keep focus inside modal */
      var f=[$('modalCancel'),$('modalConfirm')],i=f.indexOf(document.activeElement);
      e.preventDefault();f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus();
    }
    else if(e.key==='Enter'&&document.activeElement===$('modalConfirm')){e.preventDefault();closeModal(true)}
  },true);
  /* tooltips: title -> data-tip (no double native tooltip) */
  Array.prototype.forEach.call(document.querySelectorAll('[title]'),function(el){
    el.setAttribute('data-tip',el.getAttribute('title'));el.removeAttribute('title');
  });
  /* portal tooltip: fixed position, never clipped by rail/panel/top bar */
  var tipEl=$('tooltip');
  function showTip(el){
    if(!tipEl||!el.getAttribute('data-tip'))return;
    tipEl.textContent=el.getAttribute('data-tip');tipEl.hidden=false;
    var r=el.getBoundingClientRect(),tw=tipEl.offsetWidth,th=tipEl.offsetHeight,x,y;
    if(el.closest&&el.closest('.adjustbar')){x=r.left+r.width/2-tw/2;y=r.top-th-10;}
    else if(el.closest&&el.closest('.rail')){x=r.right+10;y=r.top+r.height/2-th/2;}
    else{x=r.left+r.width/2-tw/2;y=r.top-th-10;if(y<6)y=r.bottom+10;}
    x=Math.max(6,Math.min(x,window.innerWidth-tw-6));
    y=Math.max(6,Math.min(y,window.innerHeight-th-6));
    tipEl.style.left=x+'px';tipEl.style.top=y+'px';
  }
  function hideTip(){if(tipEl)tipEl.hidden=true}
  document.addEventListener('mouseover',function(e){var el=e.target.closest?e.target.closest('[data-tip]'):null;if(el)showTip(el);else hideTip()});
  document.addEventListener('focusin',function(e){var el=e.target.closest?e.target.closest('[data-tip]'):null;if(el)showTip(el)});
  document.addEventListener('focusout',hideTip);
  document.addEventListener('scroll',hideTip,true);
  /* slider fill */
  function paint(sl){
    var pct=(+sl.value-+sl.min)/((+sl.max-+sl.min)||1)*100;
    var ac=getComputedStyle(document.documentElement).getPropertyValue('--accent2')||'#22a876';var tr=document.documentElement.getAttribute('data-theme')==='light'?'#c9d4c6':'#2a3830';sl.style.background='linear-gradient(90deg,'+ac+' '+pct+'%,'+tr+' '+pct+'%)';
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[type=range]'),function(sl){
    paint(sl);sl.addEventListener('input',function(){paint(sl)});
    var num=$(sl.id+'Val');
    if(num)num.addEventListener('change',function(){setTimeout(function(){paint(sl)},0)});
  });
  setInterval(function(){Array.prototype.forEach.call(document.querySelectorAll('input[type=range]'),paint)},900);
  /* custom selects: native select stays source of truth (value/change unchanged) */
  var openWrap=null;
  function closeSelects(){Array.prototype.forEach.call(document.querySelectorAll('.csel.open'),function(w){
    w.classList.remove('open');w.querySelector('.csel-list').hidden=true;
    var cd=w.closest('.card');if(cd)cd.classList.remove('csel-open');
    w.querySelector('.csel-btn').setAttribute('aria-expanded','false');});openWrap=null}
  document.addEventListener('click',function(e){if(openWrap&&!openWrap.contains(e.target))closeSelects()});
  /* v2.29: no generic dropdowns. Short selects become segmented chips,
     Automate model/crop-size become cards/chips like the editor panels.
     Native select stays hidden as source of truth (value/change unchanged).
     Only the 13-option print-size list keeps the custom dropdown. */
  var CHIP_SELECTS={sheetCount:1,sheetPaper:1,aPolishMode:1,aOrient:1,aFit:1,aSheetCount:1,aSheetPaper:1,aFmt:1,aSaveMode:1,fmtSel:1,fmtSelSheet:1};
  var MODEL_CARDS={
    people:{name:'People',pill:'DEFAULT',desc:'Passport & people · clean hair edges',meta:'MODNet · Win 7 · ~2s'},
    peopleplus:{name:'People+',pill:'CLEANER',desc:'Run twice + averaged · complex photos',meta:'MODNet ×2 · Win 7 · ~4s'},
    objects:{name:'Objects',pill:'',desc:'Products, shoes, bags — not a person',meta:'U2Net lite · Win 7'},
    beta:{name:'Beta · BiRefNet 384',pill:'BETA',desc:'Near-Pro, experimental · single photos',meta:'47 MB pack · Win 7 · slow',cls:'beta'},
    pro:{name:'Pro · BiRefNet',pill:'OPTIONAL',desc:'Cleanest edges · strong PC only',meta:'94 MB · 8 GB RAM · ~20s',cls:'pro'}
  };
  Array.prototype.forEach.call(document.querySelectorAll('select'),function(sel){
    if(CHIP_SELECTS[sel.id]||sel.id==='aModel'||sel.id==='aCropSize'){
      var kind=sel.id==='aModel'?'model-cards':(sel.id==='aCropSize'?'size-chips':'chip-select');
      var box=document.createElement('div');box.className=kind;box.id=sel.id+'-ui';
      box.setAttribute('role','radiogroup');
      if(sel.getAttribute('aria-label'))box.setAttribute('aria-label',sel.getAttribute('aria-label'));
      sel.parentNode.insertBefore(box,sel);box.appendChild(sel);
      sel.classList.add('sel-hidden');sel.setAttribute('tabindex','-1');sel.setAttribute('aria-hidden','true');
      var lastVal=null,lastDis=null;
      function buildChips(){
        Array.prototype.forEach.call(box.querySelectorAll('button'),function(b){b.remove()});
        Array.prototype.forEach.call(sel.options,function(o,i){
          var b=document.createElement('button');b.type='button';b.setAttribute('role','radio');
          b.setAttribute('aria-checked',i===sel.selectedIndex?'true':'false');
          if(o.className)b.className=o.className;
          if(kind==='model-cards'){
            var m=MODEL_CARDS[o.value]||{name:o.textContent,desc:'',meta:''};
            b.classList.add('auto-model-card');if(m.cls)b.classList.add(m.cls);
            b.innerHTML='<span class="model-head"></span><span class="model-desc"></span><span class="model-meta"><span></span></span>';
            b.querySelector('.model-head').textContent=m.name+(m.pill?'  ':'');
            if(m.pill){var pill=document.createElement('span');pill.className='model-pill'+(m.cls?' gold':'');pill.textContent=m.pill;b.querySelector('.model-head').appendChild(pill)}
            b.querySelector('.model-desc').textContent=m.desc;
            b.querySelector('.model-meta span').textContent=m.meta;
          }else if(kind==='size-chips'){
            b.classList.add('size-chip');
            var px=/^(\d+)x(\d+)$/.exec(o.value);
            b.innerHTML='<b></b>'+(px?'<small></small>':'');
            b.querySelector('b').textContent=o.textContent;
            if(px)b.querySelector('small').textContent=px[1]+'×'+px[2]+' px';
          }else{
            b.classList.add('seg-btn');b.textContent=o.textContent;
          }
          if(i===sel.selectedIndex)b.classList.add('sel');
          b.disabled=sel.disabled;
          b.onclick=function(){
            if(sel.selectedIndex===i)return;
            sel.selectedIndex=i;buildChips();
            sel.dispatchEvent(new Event('change',{bubbles:true}));
            log('select '+sel.id+'='+sel.value);
          };
          box.appendChild(b);
        });
        lastVal=sel.value;lastDis=sel.disabled;
      }
      sel.addEventListener('change',buildChips);
      if(window.MutationObserver)new MutationObserver(buildChips).observe(sel,{childList:true});
      setInterval(function(){if(sel.value!==lastVal||sel.disabled!==lastDis)buildChips()},600);
      buildChips();
      return;
    }
    var wrap=document.createElement('span');wrap.className='csel';wrap.id=sel.id+'-wrap';
    sel.parentNode.insertBefore(wrap,sel);wrap.appendChild(sel);
    sel.setAttribute('tabindex','-1');sel.setAttribute('aria-hidden','true');
    var btn=document.createElement('button');btn.type='button';btn.className='csel-btn';
    btn.setAttribute('aria-haspopup','listbox');btn.setAttribute('aria-expanded','false');
    if(sel.getAttribute('aria-label'))btn.setAttribute('aria-label',sel.getAttribute('aria-label'));
    btn.innerHTML='<span class="csel-label"></span><span class="chev">▾</span>';
    var list=document.createElement('div');list.className='csel-list';list.setAttribute('role','listbox');list.hidden=true;
    wrap.appendChild(btn);wrap.appendChild(list);
    var active=sel.selectedIndex;
    function hintFor(o){
      if(sel.id==='sizeSel'){var m=/^(\d+)x(\d+)$/.exec(o.value);if(m&&+m[1])return m[1]+'×'+m[2]+' px'}
      return '';
    }
    function build(){
      list.innerHTML='';
      Array.prototype.forEach.call(sel.options,function(o,i){
        var d=document.createElement('div');d.className='csel-opt';d.id=sel.id+'-opt-'+i;
        d.setAttribute('role','option');d.setAttribute('aria-selected',i===sel.selectedIndex?'true':'false');
        if(i===active)d.classList.add('active');
        var h=hintFor(o);
        d.innerHTML='<span></span>'+(h?'<span class="hint"></span>':'');
        d.firstChild.textContent=o.textContent+(i===sel.selectedIndex?'  ✓':'');
        if(h)d.querySelector('.hint').textContent=h;
        d.onmouseenter=function(){active=i;mark()};
        d.onclick=function(){choose(i)};
        list.appendChild(d);
      });
      btn.querySelector('.csel-label').textContent=sel.options[sel.selectedIndex]?sel.options[sel.selectedIndex].textContent:'';
      btn.disabled=sel.disabled;
    }
    function mark(){
      Array.prototype.forEach.call(list.children,function(d,i){d.classList.toggle('active',i===active)});
      btn.setAttribute('aria-activedescendant',sel.id+'-opt-'+active);
    }
    function open(){
      closeSelects();active=sel.selectedIndex;build();mark();
      wrap.classList.add('open');list.hidden=false;var cd=wrap.closest('.card');if(cd)cd.classList.add('csel-open');btn.setAttribute('aria-expanded','true');openWrap=wrap;
      var cur=list.children[active];if(cur)cur.scrollIntoView({block:'nearest'});
    }
    function choose(i){
      sel.selectedIndex=i;active=i;build();closeSelects();btn.focus();
      sel.dispatchEvent(new Event('change',{bubbles:true}));
      log('select '+sel.id+'='+sel.value);
    }
    btn.onclick=function(){wrap.classList.contains('open')?closeSelects():open()};
    btn.onkeydown=function(e){
      var openNow=wrap.classList.contains('open');
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault();if(!openNow){open();return}
        active=Math.max(0,Math.min(sel.options.length-1,active+(e.key==='ArrowDown'?1:-1)));mark();
      }else if(e.key==='Home'&&openNow){e.preventDefault();active=0;mark()}
      else if(e.key==='End'&&openNow){e.preventDefault();active=sel.options.length-1;mark()}
      else if((e.key==='Enter'||e.key===' ')&&openNow){e.preventDefault();choose(active)}
      else if(e.key==='Escape'&&openNow){e.preventDefault();closeSelects()}
      else if(e.key&&e.key.length===1&&openNow){ /* typeahead */
        var k=e.key.toLowerCase();
        for(var j=1;j<=sel.options.length;j++){var i=(active+j)%sel.options.length;
          if(sel.options[i].textContent.toLowerCase().charAt(0)===k){active=i;mark();break}}
      }
    };
    sel.addEventListener('change',build);
    if(window.MutationObserver)new MutationObserver(build).observe(sel,{childList:true});
    setInterval(function(){ /* pick up programmatic value changes (presets/recipes) */
      var label=sel.options[sel.selectedIndex]?sel.options[sel.selectedIndex].textContent:'';
      if(btn.querySelector('.csel-label').textContent!==label||btn.disabled!==sel.disabled)build();
    },600);
    build();
  });
  log('custom components ready');
}


/* ---------- v2.8 draggable adjustment column ---------- */
function clampPanelW(w){
  var cap=Math.min(520,Math.max(260,window.innerWidth-76-360)); /* keep canvas usable at 1024 */
  return Math.round(Math.max(260,Math.min(cap,w)));
}
function syncPanelResizeAria(){
  var hd=$('panelResize'),pn=$('adjustPanel');if(!hd||!pn)return;
  hd.setAttribute('aria-valuenow',Math.round(pn.getBoundingClientRect().width));
}
function setPanelW(w,save){
  w=clampPanelW(w);
  document.documentElement.style.setProperty('--panel-w',w+'px');
  dlSettings.panelW=w;syncPanelResizeAria();
  if(save){saveSettings(true);log('panel width='+w)}
  return w;
}
function resetPanelW(){
  dlSettings.panelW=null;
  document.documentElement.style.removeProperty('--panel-w');
  saveSettings(true);syncPanelResizeAria();
  log('panel width reset');toast('info','Column width reset','Back to the default adjustment column width.');
}
function initPanelResize(){
  var hd=$('panelResize'),pn=$('adjustPanel');if(!hd||!pn)return;
  syncPanelResizeAria();
  hd.addEventListener('pointerdown',function(e){
    if(window.innerWidth<=900)return;
    e.preventDefault();
    var startX=e.clientX,startW=pn.getBoundingClientRect().width,moved=false;
    document.body.classList.add('panel-dragging');
    try{hd.setPointerCapture(e.pointerId)}catch(err){}
    function mv(ev){moved=true;setPanelW(startW-(ev.clientX-startX),false)}
    function up(ev){
      hd.removeEventListener('pointermove',mv);hd.removeEventListener('pointerup',up);hd.removeEventListener('pointercancel',up);
      document.body.classList.remove('panel-dragging');
      if(moved){saveSettings(true);log('panel width='+dlSettings.panelW+' (dragged)')}
    }
    hd.addEventListener('pointermove',mv);hd.addEventListener('pointerup',up);hd.addEventListener('pointercancel',up);
  });
  hd.addEventListener('dblclick',function(e){e.preventDefault();resetPanelW()});
  hd.addEventListener('keydown',function(e){
    var cur=pn.getBoundingClientRect().width,step=e.shiftKey?40:10;
    if(e.key==='ArrowLeft'){e.preventDefault();setPanelW(cur+step,true)}
    else if(e.key==='ArrowRight'){e.preventDefault();setPanelW(cur-step,true)}
    else if(e.key==='Home'){e.preventDefault();resetPanelW()}
  });
  window.addEventListener('resize',function(){
    if(dlSettings.panelW&&window.innerWidth>900)setPanelW(dlSettings.panelW,false);
    syncPanelResizeAria();
  });
}

/* ---------- v2.0 settings: theme/accent/size/checker/help/about/updates ---------- */
var DL_DEFAULTS={theme:'dark',accent:'green',uiscale:'normal',checker:true,cursors:true,beginner:false,sound:false,soundVol:10,music:false,musicEver:false,musicVol:20,musicSource:'builtin',musicFileName:'',muted:false,panelW:null};
var dlSettings=(function(){
  var out=Object.assign({},DL_DEFAULTS);
  try{var raw=JSON.parse(localStorage.getItem('dl_settings')||'{}');
    for(var k in out)if(raw[k]!==undefined)out[k]=raw[k];}catch(e){}
  return out;
})();
var ACCENT_NAMES={green:'Studio Green',gold:'Gold',blue:'Blue',coral:'Coral',purple:'Purple'};
function resolvedTheme(){
  if(dlSettings.theme==='system')
    return (window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches)?'light':'dark';
  return dlSettings.theme==='light'?'light':'dark';
}
function applySettings(){
  var h=document.documentElement;
  h.setAttribute('data-theme',resolvedTheme());
  h.setAttribute('data-accent',dlSettings.accent);
  h.setAttribute('data-uiscale',dlSettings.uiscale);
  if(dlSettings.panelW)h.style.setProperty('--panel-w',clampPanelW(dlSettings.panelW)+'px');
  else h.style.removeProperty('--panel-w');
  syncPanelResizeAria();
  /* sync controls */
  Array.prototype.forEach.call(document.querySelectorAll('[data-theme-pick]'),function(b){
    var on=b.getAttribute('data-theme-pick')===dlSettings.theme;
    b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on?'true':'false');});
  Array.prototype.forEach.call(document.querySelectorAll('[data-accent-pick]'),function(b){
    var on=b.getAttribute('data-accent-pick')===dlSettings.accent;
    b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on?'true':'false');});
  var an=$('accentName');if(an)an.textContent=ACCENT_NAMES[dlSettings.accent]||dlSettings.accent;
  Array.prototype.forEach.call(document.querySelectorAll('[data-uiscale-pick]'),function(b){
    var on=b.getAttribute('data-uiscale-pick')===dlSettings.uiscale;
    b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on?'true':'false');});
  var sc=$('setChecker');if(sc)sc.checked=!!dlSettings.checker;
  var sb=$('setBeginner');if(sb)sb.checked=!!dlSettings.beginner;
  var scu=$('setCursors');if(scu)scu.checked=dlSettings.cursors!==false;
  syncCursor();
  var ss=$('setSound');if(ss)ss.checked=!!dlSettings.sound;
  var sm=$('setMusic');if(sm)sm.checked=!!dlSettings.music;
  var sv=$('sndVol');if(sv&&+sv.value!==dlSettings.soundVol){sv.value=dlSettings.soundVol;$('sndVolVal').value=dlSettings.soundVol}
  var mv=$('musVol');if(mv&&+mv.value!==dlSettings.musicVol){mv.value=dlSettings.musicVol;$('musVolVal').value=dlSettings.musicVol}
  if(typeof syncMusicUI==='function')syncMusicUI();
  if(img)render();
}
function saveSettings(quiet){
  try{localStorage.setItem('dl_settings',JSON.stringify(dlSettings))}catch(e){}
  if(!quiet)log('settings saved '+JSON.stringify(dlSettings));
}
var settingsReturnFocus=null;
function fillAbout(){
  $('aboutMachine').textContent=machineId();
  if(licenceInfo){
    var days=Math.ceil((licenceInfo.expiry-Date.now())/864e5);
    $('aboutLicence').textContent='Active · '+days+' day'+(days===1?'':'s')+' left (expires '+new Date(licenceInfo.expiry).toDateString()+')';
  }else $('aboutLicence').textContent='Not activated on this desktop yet.';
}
function openSettings(tab){
  settingsReturnFocus=document.activeElement;
  fillAbout();applySettings();
  $('settingsBackdrop').hidden=false;
  if(tab)showSettingsTab(tab);
  var sel=document.querySelector('.stab.sel');if(sel)sel.focus();
  log('settings open');
}
function closeSettings(){
  $('settingsBackdrop').hidden=true;
  if(settingsReturnFocus&&settingsReturnFocus.focus)settingsReturnFocus.focus();
  log('settings closed theme='+dlSettings.theme+' accent='+dlSettings.accent+' uiscale='+dlSettings.uiscale+' checker='+dlSettings.checker);
}
function showSettingsTab(name){
  Array.prototype.forEach.call(document.querySelectorAll('.stab'),function(b){
    var on=b.getAttribute('data-stab')===name;
    b.classList.toggle('sel',on);b.setAttribute('aria-selected',on?'true':'false');});
  Array.prototype.forEach.call(document.querySelectorAll('.spanel'),function(pn){
    pn.classList.toggle('on',pn.getAttribute('data-spanel')===name);});
}

/* ---------- v2.5 detailed Help: 9 topics + search/highlight ---------- */
var HELP_TOPICS=[
{id:'start',label:'Start',title:'Start here — your first photo',key:'',
 what:'Design Lab removes photo backgrounds and finishes passport and enlargement photos, fully offline. Photos never leave this PC. The steps bar at the bottom always shows where you are: 1 Open, 2 Remove, 3 Fix, 4 Size, 5 Save.',
 steps:['Open the app with Start Design Lab.bat — never index.html directly, or the AI model cannot load from disk.','Pick a preset at the top if you know the job: Passport White, Passport Blue or Enlargement. It sets background and print size in one tap.','Click Open on the left rail (or press O, or drag the photo in) and choose the photo.','Click Remove Background in the action bar at the bottom right.','Fix edges if needed, check the size, then Save Photo. Saved files are 300 DPI for printing.'],
 tips:['Beginner mode (top right) hides pro panels for new staff; Pro shows everything.','Every slider number is also a type-in box — click it, type the exact figure, press Enter.','The action bar changes with the job: Editor shows Remove/Save, Sheet shows Make/Save Sheet, Batch shows Start/Pause/Download ZIP.'],
 mistake:'Opening index.html instead of Start Design Lab.bat. The app opens but Remove Background fails to load the model.'},
{id:'remove',label:'Remove',title:'Remove background',key:'R',
 what:'One click cuts the person or object out of the photo. The checkerboard means transparent — nothing is there. Then choose the new background in the Background panel: Transparent, White, Blue, Red, your own Colour, or a background Image.',
 steps:['Open the photo.','In the Background panel (top bar), pick the AI model: People (default, fast) for passport/people. People+ is cleaner on complex photos, about 2× slower, still Win 7. Objects for products. Beta (BiRefNet 384, optional 47 MB) is experimental near-Pro for single photos on the shop PC. Pro (BiRefNet, optional 94 MB download) for the cleanest edges on complex photos, 8 GB RAM + only.','Click Remove Background (or press R). First run takes longer while the model loads; after that it is a few seconds per photo.','Choose the background colour or image. Passport work is usually White or Blue.','Gaussian Blur (same panel): tap Studio or move the slider and only the background melts soft — person, face and headwear stay sharp. With Transparent it blurs your original background; with a background Image it blurs that image. A plain colour has nothing to blur.'],
 tips:['Hair looking rough or faded? Make sure People is selected and click Remove Background again — switching model alone does not re-cut the photo. On an 8 GB PC, Pro gives the cleanest edges.','Pro is slow (~20s/photo) and needs 8 GB RAM +. Never use Pro on the 2 GB shop PC — People/People+ are safe there. Beta is experimental: single photos, close Photoshop/Corel first.','A plain, well-lit original photo always cuts cleaner than a busy background.'],
 mistake:'Expecting the cut to change when you only switch model. You must click Remove Background again after switching.'},
{id:'fix',label:'Fix',title:'Fix Edges — feather and brush',key:'E / B',
 what:'Fix Edges cleans the cut line. Feather shrinks or softens the edge; the Eraser removes leftover background bits and the Restore brush brings back parts of the person that were cut away. The ring cursor shows the exact brush size.',
 steps:['Open Fix Edges from the top bar.','Feather: drag left (towards -10) to sharpen and shrink the edge and remove the faded halo; drag right to soften. Default is -2; passport photos often look best between -2 and -5.','Pick Eraser (E) for leftovers or Restore (B) for missing parts, set Brush size, then paint on the photo.','Press H or Brush Off to stop painting and pan the photo instead. Ctrl+Z undoes brush strokes.'],
 tips:['Zoom in (Z, then click the photo; Alt-click zooms out) before brush work on hair and shoulders.','Small brush for edges, big brush for clearing large leftover areas.','If the whole edge has a light halo, feather left first — it fixes most photos without any brushing.'],
 mistake:'Feather too far right. The person looks faded and ghostly at the edges. Move it back left.'},
{id:'touch',label:'Polish',title:'Polish — light, skin, noise (CS6 style)',key:'',
 what:'Polish fixes the photo itself, before or after removing the background, and is included when you save and in Batch recipes. Auto Enhance sets the sliders visibly (like CS6 Auto Tone/Color). Lighting: Exposure (Levels), Shadows (lift dark faces), Highlights, Contrast, Warm-Cool (bulb-light cast), Colour (Vibrance). Skin is Portraiture-style smoothing that protects eyes, hair and lips. Noise is CS6 Reduce Noise for grain and colour speckle. Finish: Sharpness (Unsharp Mask), Whole photo blur (Gaussian soft focus), Vignette, B&W/Sepia. The Blur brush (rail Blur tool or G) paints busy corners, signs and number plates soft while the rest stays sharp. Beginner shows Auto + Exposure + Skin only.',
 steps:['Open Polish from the top bar. Drag the gold split on the photo to compare Before and After.','Dark or dull photo? Tap Auto Enhance first, then pull any slider back if it is too much.','Skin 30-50 is a good portrait range; Noise 40-60 for grainy night phone photos. Double-click a slider to reset just that one.','Blur brush: set Brush size and strength, paint on the photo, Ctrl+Z undoes a stroke, Clear painted blur removes it all.','Reset Polish returns everything to normal. Preview is light for old PCs; Save applies full quality.'],
 tips:['Make small moves — 5 to 15 points at a time — and watch the face, not the background.','Skin and Noise caps stop plastic faces; if eyes go soft, lower Skin.','Use Automate > Use my current editor settings after polishing one good photo and the whole set gets the same fix.'],
 mistake:'Pushing Exposure until the face washes out white. If forehead detail disappears, lower Exposure or Highlights.'},
{id:'print',label:'Print',title:'Crop & Print, passport and sheet',key:'Ctrl+S',
 what:'Crop & Print sets the exact saved size at 300 DPI: PC 4x6 postcard (1200x1800), 5x7 (1500x2100, most asked), 8x10 (2400x3000), 10x12, 12x16, A6, A4, Passport 35x45 mm (413x531) or Custom. Drag the gold frame to compose, Portrait or Landscape, Fill crops edges or Fit cuts nobody. The DPI badge warns before a small WhatsApp photo prints big and soft. Passport Studio and Sheet (4/6/8-up) work as before.',
 steps:['Open Passport Studio and pick a size preset: 35x45 mm (NG/UK/EU), 2x2 in (US visa) or Custom. Pick White, Blue or Grey background.','After Remove Background, Auto centre face frames the head at 60-75% of the frame height — crown, eye line and chin guides show on the photo, and the Compliance check lists head %, eye line, crown space and shoulders. The small preview is the exact saved passport.','Crop & Print: tap a size chip (PC, 5x7, 8x10...), drag inside the gold frame to move it, drag a corner or scroll to zoom, Straighten if tilted. Keep the whole head including cap, gele or headtie inside the dashed safe margin. Fill crops edges; Fit keeps everybody in with background filling gaps. Check the DPI badge and exact preview, then Save.','Save Photo (Ctrl+S) saves one passport at 300 DPI as PNG or JPG.','For copies: open Sheet, choose 4/6/8-up and paper — the preview is the exact print. Save Sheet downloads it. Batch passport uses the same auto centre per photo.'],
 tips:['PC means postcard 4x6 in the shop; A6 is a separate chip (105x148 mm) — tap the one the customer asked for.','Print the sheet at 100% / Actual size in the printer dialog, never Fit to page, or passport photos come out the wrong size.','Transparent background on a sheet becomes white automatically.','If the size warning appears, the original photo is small for that enlargement — it may print soft. Ask for a bigger original if quality matters.'],
 mistake:'Printing with Fit to page. The sheet shrinks and every passport photo is undersized.'},
{id:'batch',label:'Batch',title:'Batch — many photos at once',key:'',
 what:'Automate (was Batch) repeats ticked steps on a whole queue, like CS6 Automate Batch: background, feather, Polish, size and format. You review before/after cards, flag bad edges, redo only the flagged ones, then download one ZIP. Passport sheet per person and a transparent PNG copy can be added per photo.',
 steps:['Open Automate from the top bar and click + Add photos.','Tap a preset (Passport Blue, 5×7 Polish, PC Quick…) or tick steps yourself: Remove, Background, Gaussian Blur, Polish, Crop, Sheet, Save — fields expand under each tick. Save as my action to reuse.','Check the run summary, then Run on N photos. Progress shows centre screen (percent, current photo, time left) with Pause, Minimise to corner and Cancel — minimise to keep editing while it runs; tap the corner pill to bring the card back.','Review the before/after cards — click a thumbnail or card to open the compare lightbox (drag the gold handle, Flag/Redo/OK-Next there, Edit opens the editor). Flag bad edges, then Redo flagged reprocesses only those. A corrupt photo is skipped and listed — the rest continue.','Set the filename pattern ({name}, {n}, {size}), tick sheet-per-person or transparent copy if needed, then Download ZIP. Over 30 photos (or about 150 MB) the app warns — split into smaller batches on old PCs.'],
 tips:['Per-photo feather: type a value in a queue row to override the action for that photo only.','Edit on a row opens that photo in the editor; Save edit back to Automate returns it to the queue.','Passport sizes auto-centre the face per photo in Automate; print sizes (PC/5x7/8x10) auto-centre the whole person, head + headwear inside.','Save your shop action once and reuse it every day. Old Batch recipes migrated automatically.'],
 mistake:'Downloading the ZIP before reviewing. Flag and redo bad edges first — the ZIP is made when you click Download ZIP, so fixes are included.'},
{id:'settings',label:'Settings',title:'Settings, sound and licence',key:'Ctrl+,',
 what:'Settings (gear on the left rail, or Ctrl+,) has Appearance, Sound, Help, About and Updates. Changes save automatically on this desktop. About shows your licence days left and Machine ID; Updates explains USB updating.',
 steps:['Appearance: Dark, Light or Match Windows theme, accent colour, interface size, Start in Beginner mode, checkerboard and custom cursors on/off.','Sound: app tones (click, success, error) and background music — built-in loop or your own MP3/WAV file. Everything is off by default; press M to mute. A mini player appears on the dashboard while music plays.','About: check licence expiry and copy the Machine ID when asking ZCODE Studio for a new activation code.','Updates: copy the new folder from USB, replace the old folder in the same location, keep .chrome-profile so licence and settings carry over.'],
 tips:['Sound defaults are quiet (sound 10, music 20). Test buttons in the Sound tab play even while app sounds are off.','A chosen music file must be picked again after restarting the app — that is browser security, not a fault.','Drag the left edge of the adjustment column to resize it (260-520px); double-click the edge to reset. The width is remembered on this desktop.','Reset to defaults only resets settings. Licence, saved actions and photos are not affected.'],
 mistake:'Replacing the app folder in a different location or deleting .chrome-profile. The licence then looks lost and a new activation code is needed.'},
{id:'shortcuts',label:'Shortcuts',title:'Keyboard shortcuts',key:'',
 what:'Shortcuts speed up repeated shop work. They work when you are not typing in a box.',
 steps:['O — Open photo. R — Remove background.','E — Eraser. B — Restore brush. G — Blur brush. H — Pan / brush off.','Z — Zoom tool: click photo to zoom in, Alt-click or right-click to zoom out.','Ctrl+S — Save (photo, sheet or ZIP, matching the action bar). Ctrl+Z — Undo.','Ctrl+, — Settings. M — Mute/unmute sound. Esc — Close dialog.'],
 tips:['The left rail shows each tool letter under its icon until the shortcuts are memorised.','Hover any top-bar tool and the gold pill names it.'],
 mistake:'Pressing shortcut letters while typing a filename or recipe name — they type letters instead, which is correct behaviour.'},
{id:'trouble',label:'Troubleshoot',title:'Troubleshooting',key:'',
 what:'Most problems are the launcher, the model choice, or the printer setting. The Log records what happened — Run Check, then Copy Log and send it to ZCODE Studio when you need help.',
 steps:['Remove Background fails to load: close the app and open Start Design Lab.bat, not index.html.','Cut edges rough or hair faded: use People model (or Pro on an 8 GB PC) and Remove again, or feather left in Fix Edges.','Very slow: use People model, close other programs, and avoid huge originals for passport size. Pro needs 8 GB RAM + and takes ~20s/photo.','No sound: check Windows volume and output device, then Settings, Sound, test buttons. The status line confirms the tone played.','Passport print wrong size: print at 100% / Actual size, not Fit to page.','Licence expired or new PC: open Settings, About, copy the Machine ID and send it to ZCODE Studio for a code. Each desktop has its own Machine ID. Always open Start Design Lab.bat — opening index.html directly can ask for a new code. If the PC date is wrong (e.g. 2010 after restart), fix the Windows date/time; your licence still works.'],
 tips:['Still stuck? Open Log from the left rail, click Run Check, Copy Log, and send the text with a screenshot of the problem.','Activation codes are locked to one desktop and expire — a code from another PC will not work here.'],
 mistake:'Reinstalling or deleting the folder to fix a small problem. That can lose the licence profile; check the Log first.'}
];
var helpState={topic:'remove',query:''};
function helpEsc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function helpHi(text,q){
  var out=helpEsc(text);if(!q)return out;
  var words=q.toLowerCase().split(/\s+/).filter(function(w){return w.length>1});
  words.forEach(function(w){
    var re=new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig');
    out=out.replace(re,'<mark>$1</mark>');
  });
  return out;
}
function helpTopicText(t){return (t.title+' '+t.what+' '+t.steps.join(' ')+' '+t.tips.join(' ')+' '+t.mistake).toLowerCase()}
function helpHits(t,q){
  if(!q)return 0;var text=helpTopicText(t),n=0;
  q.toLowerCase().split(/\s+/).filter(function(w){return w.length>1}).forEach(function(w){
    var i=0;while((i=text.indexOf(w,i))>=0){n++;i+=w.length}
  });
  return n;
}
function renderHelp(){
  var q=helpState.query.trim();
  $('helpTabs').innerHTML=HELP_TOPICS.map(function(t){
    var hits=helpHits(t,q);
    return '<button class="htab'+(t.id===helpState.topic&&!q?' sel':'')+'" role="tab" aria-selected="'+(t.id===helpState.topic)+'" data-htab="'+t.id+'">'+helpEsc(t.label)+(q&&hits?'<span class="hit">'+hits+'</span>':'')+'</button>';
  }).join('');
  Array.prototype.forEach.call($('helpTabs').querySelectorAll('[data-htab]'),function(b){
    b.onclick=function(){helpState.topic=b.getAttribute('data-htab');helpState.query='';$('helpSearch').value='';$('helpSearchClear').hidden=true;renderHelp();log('help topic '+helpState.topic)};
  });
  if(q){
    var results=[];
    HELP_TOPICS.forEach(function(t){
      var parts=[t.what].concat(t.steps,t.tips,[t.mistake]);
      parts.forEach(function(p){
        if(helpHits({title:'',what:p,steps:[],tips:[],mistake:''},q)>0)results.push({t:t,text:p});
      });
    });
    $('helpSearchInfo').textContent=results.length?results.length+' result'+(results.length===1?'':'s')+' for "'+q+'" — tap one to open its topic.':'No results for "'+q+'". Try hair, passport, batch, sound or licence.';
    $('helpTopic').innerHTML=results.map(function(r,i){
      return '<button class="help-result" data-hresult="'+r.t.id+'"><b>'+helpEsc(r.t.label)+'</b> — '+helpHi(r.text,q)+'</button>';
    }).join('')||'<p class="small">Nothing matched. Clear the search to browse all 9 topics.</p>';
    Array.prototype.forEach.call($('helpTopic').querySelectorAll('[data-hresult]'),function(b){
      b.onclick=function(){helpState.topic=b.getAttribute('data-hresult');renderHelpTopicOnly(q);log('help search open '+helpState.topic+' q='+q)};
    });
    return;
  }
  $('helpSearchInfo').textContent='9 topics · every topic: what it does, steps, tips, common mistake.';
  renderHelpTopicOnly('');
}
var HELP_IMGS={start:['help/editor.jpg','The Design Lab editor: tools left, adjustments top and right, steps at the bottom.'],remove:['help/editor.jpg','Remove Background lives in the action bar, bottom right.'],fix:['help/editor.jpg','Fix Edges panel: feather slider and eraser / restore brushes.'],print:['help/editor.jpg','Print Size panel with the gold passport crop box on the photo.'],batch:['help/batch.jpg','Batch centre progress card: percent, current photo, Pause / Minimise / Cancel.'],settings:['help/settings.jpg','Settings modal: Appearance, Sound, Help, About and Updates tabs.']};
function renderHelpTopicOnly(q){
  var t=HELP_TOPICS.filter(function(x){return x.id===helpState.topic})[0]||HELP_TOPICS[0];
  var idx=HELP_TOPICS.indexOf(t),next=HELP_TOPICS[(idx+1)%HELP_TOPICS.length];
  function list(items,tag){return '<'+tag+'>'+items.map(function(s){return '<li>'+helpHi(s,q)+'</li>'}).join('')+'</'+tag+'>'}
  $('helpTopic').innerHTML=
    '<div class="help-topic"><h3 class="help-title">'+helpHi(t.title,q)+(t.key?' <kbd>'+helpEsc(t.key)+'</kbd>':'')+'</h3>'+
    '<p class="help-what">'+helpHi(t.what,q)+'</p>'+(HELP_IMGS[t.id]?'<figure class="help-fig"><img src="'+HELP_IMGS[t.id][0]+'" alt="'+helpEsc(HELP_IMGS[t.id][1])+'"><figcaption>'+helpEsc(HELP_IMGS[t.id][1])+'</figcaption></figure>':'')+
    '<div class="help-card"><h4>Steps</h4>'+list(t.steps,'ol')+'</div>'+
    '<div class="help-card tips"><h4>Tips</h4>'+list(t.tips,'ul')+'</div>'+
    '<div class="help-card mistake"><h4>Common mistake</h4><ul><li>'+helpHi(t.mistake,q)+'</li></ul></div>'+
    '<div class="help-next"><button class="chip" id="helpNextBtn">Next topic: '+helpEsc(next.label)+' →</button></div></div>';
  $('helpNextBtn').onclick=function(){helpState.topic=next.id;helpState.query='';$('helpSearch').value='';$('helpSearchClear').hidden=true;renderHelp();log('help next '+next.id)};
  /* keep tab highlight in sync when arriving from search */
  Array.prototype.forEach.call($('helpTabs').querySelectorAll('[data-htab]'),function(b){
    b.classList.toggle('sel',b.getAttribute('data-htab')===t.id);
  });
}
function initHelp(){
  renderHelp();
  $('helpSearch').addEventListener('input',function(){
    helpState.query=this.value;
    $('helpSearchClear').hidden=!this.value;
    renderHelp();
  });
  $('helpSearchClear').onclick=function(){
    helpState.query='';$('helpSearch').value='';this.hidden=true;renderHelp();$('helpSearch').focus();
  };
  log('help ready topics='+HELP_TOPICS.length);
}

function initSettings(){
  applySettings();
  if(window.matchMedia){
    var mq=matchMedia('(prefers-color-scheme: light)');
    var onSys=function(){if(dlSettings.theme==='system'){applySettings();log('settings system theme -> '+resolvedTheme())}};
    if(mq.addEventListener)mq.addEventListener('change',onSys);
    else if(mq.addListener)mq.addListener(onSys);
  }
  $('railSettings').onclick=function(){openSettings()};
  $('settingsDone').onclick=closeSettings;
  $('settingsBackdrop').addEventListener('click',function(e){if(e.target===this)closeSettings()});
  Array.prototype.forEach.call(document.querySelectorAll('.stab'),function(b){
    b.onclick=function(){showSettingsTab(b.getAttribute('data-stab'))};});
  $('themeRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-theme-pick]');if(!b)return;
    dlSettings.theme=b.getAttribute('data-theme-pick');saveSettings();applySettings();
    toast('info','Theme: '+b.textContent.trim(),'Saved for this desktop.');});
  $('accentRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-accent-pick]');if(!b)return;
    dlSettings.accent=b.getAttribute('data-accent-pick');saveSettings();applySettings();});
  $('uiscaleRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-uiscale-pick]');if(!b)return;
    dlSettings.uiscale=b.getAttribute('data-uiscale-pick');saveSettings();applySettings();});
  $('setChecker').onchange=function(){dlSettings.checker=this.checked;saveSettings();applySettings()};
  $('setCursors').onchange=function(){dlSettings.cursors=this.checked;saveSettings();applySettings();log('custom cursors '+(this.checked?'on':'off'));toast('info','Custom cursors '+(this.checked?'on':'off'),this.checked?'Gold pointer + brush ring.':'Windows cursors restored.')};
  $('setBeginner').onchange=function(){
    dlSettings.beginner=this.checked;saveSettings();
    setMode(this.checked?'beginner':'pro');};
  $('settingsReset').onclick=function(){
    confirmModal('Reset settings?','Theme, accent, interface size and toggles go back to defaults. Licence, saved actions and photos are not affected.','Reset',function(){
      dlSettings=Object.assign({},DL_DEFAULTS);stopMusic();
      saveSettings();applySettings();setMode('pro');
      toast('success','Settings reset','Back to defaults.');log('settings reset to defaults');
    });};

  /* v2.1 sound wiring */
  $('setSound').onchange=function(){dlSettings.sound=this.checked;saveSettings();log('sound enabled='+this.checked);if(this.checked)playSound('success',true)};
  $('sndVol').oninput=function(){dlSettings.soundVol=+this.value;$('sndVolVal').value=this.value;saveSettings(true);applyVolumes()};
  $('musVol').oninput=function(){dlSettings.musicVol=+this.value;$('musVolVal').value=this.value;saveSettings(true);applyVolumes()};
  $('sndTestClick').onclick=function(){playSound('click',true)};
  $('sndTestSuccess').onclick=function(){playSound('success',true)};
  $('sndTestError').onclick=function(){playSound('error',true)};
  $('setMusic').onchange=function(){
    dlSettings.music=this.checked;if(this.checked)dlSettings.musicEver=true;saveSettings();log('music enabled='+this.checked);
    if(this.checked)startMusic();else stopMusic();
  };
  $('musicSourceRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-music-source]');if(!b)return;
    dlSettings.musicSource=b.getAttribute('data-music-source');saveSettings();syncMusicUI();
    log('music source='+dlSettings.musicSource);
    if(dlSettings.music)startMusic();
  });
  $('musicFileBtn').onclick=function(){$('musicFile').click()};
  $('musicFile').onchange=function(){
    var f=this.files&&this.files[0];if(!f)return;
    if(musicFileUrl)URL.revokeObjectURL(musicFileUrl);
    musicFileUrl=URL.createObjectURL(f);
    dlSettings.musicFileName=f.name;dlSettings.musicSource='file';saveSettings();syncMusicUI();
    log('music file chosen '+f.name+' '+f.size+' bytes');
    toast('success','Music file ready',f.name);
    if(dlSettings.music)startMusic();
  };
  $('musicPauseBtn').onclick=pauseMusicToggle;
  $('musicStopBtn').onclick=function(){dlSettings.music=false;saveSettings();applySettings();stopMusic()};
  /* button tap sounds (test buttons play their own tone instead) */
  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('button'):null;
    if(!b||b.disabled||/^sndTest/.test(b.id))return;
    playSound('click');
  });
  /* persisted music resumes on first interaction (browser autoplay rule) */
  if(dlSettings.music){
    var arm=function(){
      document.removeEventListener('pointerdown',arm);document.removeEventListener('keydown',arm);
      if(dlSettings.music&&!musicPlaying){log('music resume on first interaction');startMusic()}
    };
    document.addEventListener('pointerdown',arm);document.addEventListener('keydown',arm);
    log('music was on — will resume on first click/key');
  }
  syncMusicUI();
  $('settingsLogBtn').onclick=function(){
    closeSettings();$('logPanel').hidden=false;$('railLog').classList.add('sel');};
  $('copyMachineBtn').onclick=function(){
    var id=machineId();
    function done(){toast('success','Machine ID copied',id)}
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(id).then(done,function(){done()});
    else done();};
  document.addEventListener('keydown',function(e){
    if($('settingsBackdrop').hidden)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeSettings()}
    else if(e.key==='Tab'){ /* focus trap */
      var f=Array.prototype.filter.call(
        document.querySelectorAll('#settingsBackdrop button, #settingsBackdrop input'),
        function(el){return el.offsetParent!==null&&!el.disabled});
      if(!f.length)return;
      var i=f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus();
    }
  },true);
  log('settings ready theme='+dlSettings.theme+'('+resolvedTheme()+') accent='+dlSettings.accent);
}


/* ---------- Movable FABs v2.25: music player + Automate mini pill ---------- */
var FAB_KEY='dl_fab_positions_v1';
function fabPositions(){try{return JSON.parse(localStorage.getItem(FAB_KEY)||'{}')||{}}catch(e){return{}}}
function saveFabPosition(name,x,y){var all=fabPositions();all[name]={x:Math.round(x),y:Math.round(y)};try{localStorage.setItem(FAB_KEY,JSON.stringify(all))}catch(e){}}
function clampFab(el,x,y,snap){
  var m=8,w=el.offsetWidth||300,h=el.offsetHeight||56;
  x=Math.max(m,Math.min(x,Math.max(m,window.innerWidth-w-m)));
  y=Math.max(m,Math.min(y,Math.max(m,window.innerHeight-h-m)));
  if(snap){var s=28,edge=12;
    if(x<edge+s)x=edge; if(y<edge+s)y=edge;
    if(window.innerWidth-(x+w)<edge+s)x=window.innerWidth-w-edge;
    if(window.innerHeight-(y+h)<edge+s)y=window.innerHeight-h-edge;
    x=Math.max(m,Math.min(x,Math.max(m,window.innerWidth-w-m)));
    y=Math.max(m,Math.min(y,Math.max(m,window.innerHeight-h-m)));}
  return{x:x,y:y};
}
function applyFabPosition(el,x,y,snap){var p=clampFab(el,x,y,snap);el.classList.add('fab-custom');el.style.left=p.x+'px';el.style.top=p.y+'px';return p}
function initMovableFabs(){
  [['music','miniPlayer'],['automate','batchMini']].forEach(function(pair){
    var name=pair[0],el=$(pair[1]);if(!el)return;
    var handle=el.querySelector('[data-fab-handle="'+name+'"]');if(!handle)return;
    var saved=fabPositions()[name];
    if(saved&&isFinite(saved.x)&&isFinite(saved.y))applyFabPosition(el,+saved.x,+saved.y,false);
    function reclamp(){if(el.classList.contains('fab-custom')&&!el.hidden){var r=el.getBoundingClientRect();var p=applyFabPosition(el,r.left,r.top,false);saveFabPosition(name,p.x,p.y)}}
    if(window.MutationObserver)new MutationObserver(function(){if(!el.hidden){reclamp();setTimeout(reclamp,350)}}).observe(el,{attributes:true,attributeFilter:['hidden']});
    window.addEventListener('resize',reclamp);
    handle.addEventListener('dblclick',function(e){e.preventDefault();e.stopPropagation();var all=fabPositions();delete all[name];try{localStorage.setItem(FAB_KEY,JSON.stringify(all))}catch(err){}el.classList.remove('fab-custom');el.style.left='';el.style.top='';log('fab reset '+name);setStatus((name==='music'?'Music player':'Automate pill')+' position reset.')});
    handle.addEventListener('keydown',function(e){
      var step=e.shiftKey?24:8,dx=0,dy=0;
      if(e.key==='ArrowLeft')dx=-step;else if(e.key==='ArrowRight')dx=step;else if(e.key==='ArrowUp')dy=-step;else if(e.key==='ArrowDown')dy=step;else return;
      e.preventDefault();var r=el.getBoundingClientRect();var p=applyFabPosition(el,r.left+dx,r.top+dy,false);saveFabPosition(name,p.x,p.y);
    });
    handle.addEventListener('pointerdown',function(e){
      if(e.button!==undefined&&e.button!==0)return;
      var r=el.getBoundingClientRect(),startX=e.clientX,startY=e.clientY,origX=r.left,origY=r.top,moved=false;
      try{handle.setPointerCapture(e.pointerId)}catch(err){}
      function move(ev){
        var dx=ev.clientX-startX,dy=ev.clientY-startY;
        if(!moved&&Math.hypot(dx,dy)<5)return;
        moved=true;el.classList.add('fab-dragging');applyFabPosition(el,origX+dx,origY+dy,false);ev.preventDefault();
      }
      function up(ev){
        handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',up);handle.removeEventListener('pointercancel',up);
        el.classList.remove('fab-dragging');
        if(moved){var rr=el.getBoundingClientRect();var p=applyFabPosition(el,rr.left,rr.top,true);saveFabPosition(name,p.x,p.y);log('fab moved '+name+' '+Math.round(p.x)+','+Math.round(p.y));
          var suppress=function(ev2){ev2.preventDefault();ev2.stopPropagation();handle.removeEventListener('click',suppress,true)};
          handle.addEventListener('click',suppress,true);setTimeout(function(){handle.removeEventListener('click',suppress,true)},350);}
      }
      handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',up);handle.addEventListener('pointercancel',up);
    });
    /* A plain click on the handle must never trigger player/Automate actions. */
    handle.addEventListener('click',function(e){e.preventDefault();e.stopPropagation()});
  });
}

/* ---------- Wire UI ---------- */
function init(){
  document.querySelectorAll('[data-version]').forEach(function(el){el.textContent='v'+VERSION});
  log('Design Lab v'+VERSION+' started protocol='+location.protocol);
  log('browser='+navigator.userAgent);
  log('href='+location.href);
  $('diagBtn').onclick=runDiagnostics;
  $('copyLogBtn').onclick=function(){
    var text=logLines.join('\n');
    function done(){log('log copied');setStatus('Log copied — paste it to ZCODE Studio.');toast('success','Log copied','Paste it to ZCODE Studio.')}
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(done,function(){fallback()});
    else fallback();
    function fallback(){var t=document.createElement('textarea');t.value=text;document.body.appendChild(t);t.select();try{document.execCommand('copy')}catch(e){}document.body.removeChild(t);done()}
  };
  $('dlLogBtn').onclick=function(){
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([logLines.join('\n')],{type:'text/plain'}));
    a.download='design-lab-log.txt';a.click();log('log downloaded');
  };
  initLicence();
  initMovableFabs();
  initPanelResize();
  $('openBtn').onclick=function(){$('fileInput').click()};
  $('fileInput').onchange=function(){loadFile(this.files[0])};
  var drop=$('drop');
  ['dragover','dragleave','drop'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.toggle('over',ev==='dragover');if(ev==='drop')loadFile(e.dataTransfer.files[0])})});
  $('removeBtn').onclick=removeBg;
  $('beforeBtn').onclick=function(){showBefore=!showBefore;render()};
  $('saveBtn').onclick=save;
  $('sheetBtn').onclick=function(){makeSheet()};
  ['sheetCount','sheetPaper'].forEach(function(id){
    $(id).addEventListener('change',function(){if(img&&hasCut)makeSheet(true);else clearSheet('Remove background first, then Make Passport Sheet.')});
  });
  $('saveSheetBtn').onclick=saveSheet;
  $('batchOpenBtn').onclick=function(){$('batchInput').click()};
  $('batchInput').onchange=function(){addBatchFiles(this.files);this.value=''};
  $('batchStartBtn').onclick=function(){runBatch()};
  $('batchPauseBtn').onclick=toggleBatchPause;
  $('batchOvPauseBtn').onclick=toggleBatchPause;
  $('batchMiniPauseBtn').onclick=toggleBatchPause;
  $('batchCancelBtn').onclick=requestBatchCancel;
  $('batchOvCancelBtn').onclick=requestBatchCancel;
  $('batchOvMinBtn').onclick=function(){batchMinimised=true;log('batch progress minimised');renderBatchOverlay()};
  $('batchMiniExpandBtn').onclick=function(){batchMinimised=false;log('batch progress expanded');renderBatchOverlay()};
  $('batchClearBtn').onclick=function(){
    if(batchRunning||!batchItems.length)return;
    confirmModal('Clear queue?','Remove '+batchItems.length+' photo(s) from the Automate queue? Downloaded ZIPs are not affected.','Remove all',function(){
      batchItems.forEach(function(it){it.bytes=it.sheetBytes=it.transparentBytes=null});
      batchItems=[];log('automate queue cleared');batchRender();
      toast('info','Queue cleared','Add photos to start again.');
    });
  };
  $('batchRetryBtn').onclick=function(){ /* retry failed with same snapshot */
    var failed=batchItems.filter(function(it){return it.status==='failed'});
    failed.forEach(function(it){it.status='queued';it.error=''});
    runBatch(failed,true,lastSnapshot||undefined);
  };
  $('batchZipBtn').onclick=function(){downloadBatchZip()};
  $('batchRedoFlaggedBtn').onclick=function(){
    var flagged=batchItems.filter(function(it){return it.flagged&&it.status==='done'});
    flagged.forEach(function(it){it.status='queued';it.flagged=false});
    log('automate redo flagged count='+flagged.length+' (current settings)');
    runBatch(flagged);
  };
  $('batchEditBackBtn').onclick=saveEditBackToBatch;
  initLightbox();
  /* Automate checkbox actions wiring */
  migrateRecipes();refreshAutoPresets();applyAction(BUILTIN_ACTIONS['print-5x7-polish'],'5×7 Polish ★');
  $('autoSaveActionBtn').onclick=saveMyAction;
  $('autoFromEditorBtn').onclick=actionFromEditor;
  $('aPolishAuto').onclick=function(){autoPolishMode='auto';syncAutoUI()};
  $('aPolishManual').onclick=function(){autoPolishMode='manual';syncAutoUI()};
  $('aBgRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-abg]');if(!b)return;
    autoBg=b.getAttribute('data-abg');
    if(autoBg==='transparent'&&$('aFmt').value==='jpg'&&!($('aBlurOn').checked&&+$('aBgBlur').value>0)){$('aFmt').value='png';$('aBgNote').textContent='Transparent needs PNG — format switched to PNG.';toast('info','Format switched to PNG','JPG cannot hold transparency.')}
    else $('aBgNote').textContent='';
    syncAutoUI();
  });
  $('aBgCustom').oninput=function(){autoBg=this.value;$('aBgNote').textContent='Custom background '+this.value;syncAutoUI()};
  $('aBgImageBtn').onclick=function(){$('aBgImageInput').click()};
  $('aBgImageInput').onchange=function(){
    var f=this.files[0];this.value='';if(!f)return;
    loadImageFile(f).then(function(im){autoBgImage=im;autoBgImageName=f.name;autoBg='image';
      $('aBgNote').textContent='Background image: '+f.name;syncAutoUI()}).catch(function(){toast('error','Could not open background image',f.name)});
  };
  $('aFmt').addEventListener('change',function(){
    if(this.value==='jpg'&&autoBg==='transparent'&&!($('aBlurOn').checked&&+$('aBgBlur').value>0)){autoBg='#ffffff';$('aBgNote').textContent='JPG cannot hold transparency — background switched to White.';toast('info','Background switched to White','JPG cannot hold transparency.')}
    syncAutoUI();
  });
  /* dependencies: Background needs Remove */
  $('aBgOn').addEventListener('change',function(){
    if(this.checked&&!$('aRemoveOn').checked){$('aRemoveOn').checked=true;$('aBgNote').textContent='Remove ticked too — Background needs it.';toast('info','Remove ticked','Background needs Remove background.')}
    syncAutoUI();
  });
  $('aRemoveOn').addEventListener('change',function(){
    if(!this.checked&&$('aBgOn').checked){$('aBgOn').checked=false;toast('info','Background unticked','Background needs Remove background.')}
    if(!this.checked&&$('aBlurOn').checked&&+$('aBgBlur').value>0&&!(+$('aWholeBlur').value>0)){
      $('aBlurOn').checked=false;toast('info','Gaussian Blur unticked','Background blur needs Remove background. Whole photo blur can stay on without it.')}
    syncAutoUI();
  });
  $('aBlurOn').addEventListener('change',function(){
    if(this.checked&&+$('aBgBlur').value>0&&!$('aRemoveOn').checked){
      $('aRemoveOn').checked=true;toast('info','Remove ticked','Background blur needs Remove background.')}
    syncAutoUI();
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-ablur]'),function(b){
    b.onclick=function(){
      $('aBgBlur').value=b.getAttribute('data-ablur');
      if(+b.getAttribute('data-ablur')>0){$('aBlurOn').checked=true;
        if(!$('aRemoveOn').checked)$('aRemoveOn').checked=true;}
      syncAutoUI();log('automate bg blur preset='+b.getAttribute('data-ablur'));};
  });
  Array.prototype.forEach.call(document.querySelectorAll('#autoSteps input,#autoSteps select'),function(el){
    el.addEventListener('change',syncAutoUI);el.addEventListener('input',syncAutoUI);
  });
  ['batchNamePattern','autoActionName'].forEach(function(id){
    $(id).addEventListener('focus',function(){this.select()});
  });
  batchRender();syncAutoUI();
  $('bgRow').addEventListener('click',function(e){
    var b=e.target.closest('[data-bg]');if(!b)return;bg=b.getAttribute('data-bg');
    Array.prototype.forEach.call($('bgRow').querySelectorAll('.chip'),function(x){x.classList.remove('sel')});
    b.classList.add('sel');if(window.syncBgBlurUI)syncBgBlurUI();render();
  });
  $('bgColor').oninput=function(){bg=this.value;if(window.syncBgBlurUI)syncBgBlurUI();render()};
  $('modelRow').addEventListener('click',function(e){
    if(e.target.closest('#proDownloadBtn')||e.target.closest('#betaDownloadBtn'))return;
    var b=e.target.closest('[data-model]');if(!b)return;
    selectModel(b.getAttribute('data-model'));
  });
  if($('proDownloadBtn'))$('proDownloadBtn').onclick=function(){
    proDownload().then(function(ok){if(ok)selectModel('pro')});
  };
  selectModel('people',true);
  if($('betaDownloadBtn'))$('betaDownloadBtn').onclick=function(){
    betaDownload().then(function(ok){if(ok)selectModel('beta')});
  };
  betaCheck();
  proCheck();
  $('bgImageBtn').onclick=function(){$('bgImageInput').click()};
  $('bgImageInput').onchange=function(){
    var f=this.files[0];if(!f)return;
    loadImageFile(f).then(function(im){
      bgImage=im;bgImageName=f.name;bg='image';
      Array.prototype.forEach.call($('bgRow').querySelectorAll('.chip'),function(x){x.classList.remove('sel')});
      $('bgImageBtn').classList.add('sel');
      $('bgImageName').textContent='Background image: '+f.name+' ('+im.naturalWidth+'×'+im.naturalHeight+')';
      log('background image set '+f.name+' '+im.naturalWidth+'x'+im.naturalHeight);
      if(window.syncBgBlurUI)syncBgBlurUI();render();
    }).catch(function(e){log('background image FAILED '+(e&&e.message||e));setStatus('Could not open that background image.');toast('error','Background image failed','Try another image.')});
  };
  $('autoFaceBtn').onclick=applyAutoFace;
  $('cropResetBtn').onclick=function(){
    if(hasCut&&isPassportSize()){applyAutoFace();log('crop reset auto face')}
    else{setCrop(0.5,0.5,1,false,0);render();log('crop reset centre')}
  };
  document.querySelectorAll('[data-pp-size]').forEach(function(b){
    b.onclick=function(){
      $('sizeSel').value=b.getAttribute('data-pp-size');
      $('sizeSel').onchange();
      log('passport size preset '+b.getAttribute('data-pp-size'));
    };
  });
  document.querySelectorAll('[data-pp-bg]').forEach(function(b){
    b.onclick=function(){
      var v=b.getAttribute('data-pp-bg');
      var chip=$('bgRow').querySelector('[data-bg="'+v+'"]');
      if(chip)chip.click();else{bg=v;render()}
      log('passport bg '+v);
    };
  });
  /* Crop Studio v2.17 wiring */
  document.querySelectorAll('[data-crop-size]').forEach(function(b){
    b.onclick=function(){
      $('sizeSel').value=b.getAttribute('data-crop-size');
      $('sizeSel').onchange();
      log('crop size '+(PRINT_LABELS[b.getAttribute('data-crop-size')]||b.getAttribute('data-crop-size')));
      setStatus('Crop size: '+(PRINT_LABELS[b.getAttribute('data-crop-size')]||'Custom')+' — drag the gold frame, keep head + headwear inside the dashed line.');
    };
  });
  document.querySelectorAll('[data-crop-orient]').forEach(function(b){
    b.onclick=function(){
      cropOrient=b.getAttribute('data-crop-orient');crop.auto=false;
      log('crop orient '+cropOrient);render();updateCropStudio();
    };
  });
  document.querySelectorAll('[data-crop-fit]').forEach(function(b){
    b.onclick=function(){
      cropFit=b.getAttribute('data-crop-fit');crop.auto=false;
      log('crop fit '+cropFit);
      setStatus(cropFit==='fit'?'Fit — whole photo inside the frame, nobody cut. Background fills the gaps.':'Fill — photo fills the frame, edges cropped.');
      render();updateCropStudio();
    };
  });
  $('cropAutoBtn').onclick=applyAutoSubject;
  $('cropStudioResetBtn').onclick=function(){
    if(hasCut)applyAutoSubject();
    else{setCrop(0.5,0.5,1,false,0);render()}
    log('crop studio reset');
  };
  [['cropStudioZoom','zoom'],['cropStudioAngle','angle']].forEach(function(pair){
    $(pair[0]).oninput=function(){
      var n=$(pair[0]+'Val');if(document.activeElement!==n)n.value=this.value;
      crop[pair[1]]=pair[1]==='angle'?+this.value:+this.value/100;crop.auto=false;
      setCrop(crop.cx,crop.cy,crop.zoom,false,crop.angle);render();
    };
    $(pair[0]).onchange=function(){log('crop studio '+pair[1]+'='+crop[pair[1]].toFixed(2))};
  });
  [['cropCustomW','customW'],['cropCustomH','customH']].forEach(function(pair){
    $(pair[0]).oninput=function(){$(pair[1]).value=this.value;updateSizeWarn();render();updateCropStudio()};
    $(pair[1]).addEventListener('input',function(){$(pair[0]).value=this.value;updateCropStudio()});
  });
  [['cropX','cx'],['cropY','cy'],['cropZoom','zoom'],['cropAngle','angle']].forEach(function(pair){
    $(pair[0]).oninput=function(){
      var n=$(pair[0]+'Val');if(document.activeElement!==n)n.value=this.value;
      crop[pair[1]]=pair[1]==='angle'?+this.value:+this.value/100;crop.auto=false;render();scheduleSheetRefresh();
    };
    $(pair[0]).onchange=function(){log('crop '+pair[1]+'='+crop[pair[1]].toFixed(2))};
  });
  $('feather').oninput=function(){if(document.activeElement!==$('featherVal'))$('featherVal').value=this.value;render()};
  $('feather').onchange=function(){log('control feather='+this.value)};
  ['exposure','shadows','highlights','contrast','warmCool','colour','skin','noise','sharpness','vignette','wholeBlur'].forEach(function(id){
    $(id).oninput=function(){var n=$(id+'Val');if(document.activeElement!==n)n.value=this.value;
      if(id==='skin'||id==='noise'||id==='sharpness'||id==='wholeBlur')schedulePolishRender();else render();};
    $(id).onchange=function(){log('polish '+id+'='+this.value);render()};
    $(id).ondblclick=function(){this.value=POLISH_DEFAULTS[id];$(id+'Val').value=POLISH_DEFAULTS[id];render();log('polish reset '+id)};
  });
  $('polishSplit').oninput=function(){if(document.activeElement!==$('polishSplitVal'))$('polishSplitVal').value=this.value;render()};
  $('autoEnhanceBtn').onclick=autoEnhance;
  $('polishCompareBtn').onclick=function(){polishCompare=!polishCompare;this.classList.toggle('sel',polishCompare);
    log('polish compare '+(polishCompare?'on':'off'));render();};
  Array.prototype.forEach.call(document.querySelectorAll('[data-polish-mode]'),function(b){
    b.onclick=function(){var p=readPolish();p.mode=b.getAttribute('data-polish-mode');setPolish(p);
      log('polish mode='+polishMode);render();};});
  $('brushSize').oninput=function(){if(document.activeElement!==$('brushSizeVal'))$('brushSizeVal').value=this.value;updateBrushRing()};
  function setBrush(b){brush=b;zoomTool=false;$('eraseBtn').classList.toggle('sel',b==='erase');$('restoreBtn').classList.toggle('sel',b==='restore');$('brushOffBtn').classList.toggle('sel',b==='off');
    if($('blurBrushBtn'))$('blurBrushBtn').classList.toggle('sel',b==='blur');
    if(b==='blur')setStatus('Blur brush: paint areas soft. Size and strength are in Polish. H stops painting.');
    syncCursor();updateBrushRing();uiSync()}
  window.setBrushTool=setBrush;
  setBrush('off');
  $('eraseBtn').onclick=function(){setBrush('erase')};
  $('restoreBtn').onclick=function(){setBrush('restore')};
  $('brushOffBtn').onclick=function(){setBrush('off')};
  /* Gaussian Blur v2.28 wiring */
  function syncBgBlurUI(){
    $('bgBlur').value=bgBlur;$('bgBlurVal').value=bgBlur;
    Array.prototype.forEach.call(document.querySelectorAll('[data-bg-blur]'),function(b){
      b.classList.toggle('sel',+b.getAttribute('data-bg-blur')===bgBlur);});
    var note=$('bgBlurNote');
    if(bgBlur>0&&bg!=='transparent'&&bg!=='image')
      note.textContent='Background blur is on, but a plain colour has nothing to blur. Pick Transparent (blurs your original background) or a background Image.';
    else if(bgBlur>0&&!hasCut)
      note.textContent='Background blur '+bgBlur+' ready — click Remove Background and the background melts soft, person sharp.';
    else
      note.textContent='Remove Background first — blur uses the cut-out edge, feathered so there is no hard halo. With Transparent it blurs your original background; with a background Image it blurs that image. A plain colour has nothing to blur.';
  }
  window.syncBgBlurUI=syncBgBlurUI;
  $('bgBlur').oninput=function(){bgBlur=clampNum(+this.value,0,40);syncBgBlurUI();schedulePolishRender()};
  $('bgBlur').onchange=function(){log('bg blur='+bgBlur);render()};
  $('bgBlur').ondblclick=function(){bgBlur=0;syncBgBlurUI();render();log('bg blur reset')};
  Array.prototype.forEach.call(document.querySelectorAll('[data-bg-blur]'),function(b){
    b.onclick=function(){bgBlur=+b.getAttribute('data-bg-blur');syncBgBlurUI();log('bg blur preset='+bgBlur);
      setStatus(bgBlur?'Background blur '+bgBlur+(hasCut?' — background soft, person sharp.':' — Remove Background to see it.'):'Background blur off.');
      render();};
  });
  syncBgBlurUI();
  $('blurBrushSize').oninput=function(){if(document.activeElement!==$('blurBrushSizeVal'))$('blurBrushSizeVal').value=this.value;updateBrushRing()};
  $('blurBrushStrength').oninput=function(){if(document.activeElement!==$('blurBrushStrengthVal'))$('blurBrushStrengthVal').value=this.value;schedulePolishRender()};
  $('blurBrushStrength').onchange=function(){log('blur brush strength='+this.value);render()};
  $('blurBrushBtn').onclick=function(){setBrush(brush==='blur'?'off':'blur')};
  $('blurBrushClearBtn').onclick=function(){
    if(!blurMask||!blurMaskPainted){setStatus('No painted blur to clear.');return}
    pushUndo();blurMask.getContext('2d').clearRect(0,0,blurMask.width,blurMask.height);
    blurMaskPainted=false;log('blur brush cleared');setStatus('Painted blur cleared.');render();};
  $('resetTouch').onclick=function(){setPolish({});log('polish reset all');setStatus('Polish reset to normal.');render()};
  $('undoBtn').onclick=function(){if(!undoStack.length)return;redoStack.push(undoSnapshot());restoreMask(undoStack.pop());syncUndo()};
  $('redoBtn').onclick=function(){if(!redoStack.length)return;undoStack.push(undoSnapshot());restoreMask(redoStack.pop());syncUndo()};
  document.addEventListener('keydown',function(e){
    if(shortcutsBlocked(e))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();(e.shiftKey?$('redoBtn'):$('undoBtn')).click()}
  });
  var v=$('view');
  var panning=null,cropDrag=null,splitDrag=false;
  function viewToSource(e){
    var r=v.getBoundingClientRect();
    return {x:(e.clientX-r.left)/r.width*img.naturalWidth,
            y:(e.clientY-r.top)/r.height*img.naturalHeight};
  }
  v.addEventListener('pointerdown',function(e){
    if(currentPanel==='touchup'&&polishCompare&&img&&brush==='off'&&!zoomTool){
      e.preventDefault();splitDrag=true;
      var r0=v.getBoundingClientRect();
      $('polishSplit').value=Math.round(clampNum((e.clientX-r0.left)/r0.width*100,0,100));
      $('polishSplitVal').value=$('polishSplit').value;render();return;
    }
    if(currentPanel==='crop'&&brush==='off'&&!zoomTool&&img&&cropFit!=='fit'&&exportSize()[0]){
      var pt=viewToSource(e),sz=exportSize();
      var fr=cropRect(img.naturalWidth,img.naturalHeight,sz[0]/sz[1]);
      var tol=Math.max(img.naturalWidth,img.naturalHeight)*0.045;
      var corners=[[fr.x,fr.y],[fr.x+fr.w,fr.y],[fr.x,fr.y+fr.h],[fr.x+fr.w,fr.y+fr.h]];
      var corner=corners.some(function(c){return Math.abs(pt.x-c[0])<tol&&Math.abs(pt.y-c[1])<tol});
      var inside=pt.x>=fr.x-tol&&pt.x<=fr.x+fr.w+tol&&pt.y>=fr.y-tol&&pt.y<=fr.y+fr.h+tol;
      if(corner||inside){
        e.preventDefault();
        cropDrag={mode:corner?'zoom':'move',x:pt.x,y:pt.y,
          cx:crop.cx,cy:crop.cy,zoom:crop.zoom,
          dist:Math.max(10,Math.hypot(pt.x-(fr.x+fr.w/2),pt.y-(fr.y+fr.h/2))),
          fcx:fr.x+fr.w/2,fcy:fr.y+fr.h/2};
        return;
      }
    }
    if(zoomTool){e.preventDefault();setViewZoom(viewZoom*((e.altKey||e.button===2)?0.8:1.25));log('zoom tool '+(e.altKey||e.button===2?'out':'in')+' '+Math.round(viewZoom*100)+'%');return}
    if(brush==='blur'&&img){painting=true;lastBlurPoint=null;pushUndo();brushAt(e);return}
    if(brush!=='off'&&hasCut){painting=true;pushUndo();brushAt(e);return}
    panning={x:e.clientX,y:e.clientY,panX:panX,panY:panY};
    document.body.classList.add('panning');
  });
  v.addEventListener('contextmenu',function(e){if(zoomTool)e.preventDefault()});
  v.addEventListener('pointermove',function(e){
    updateBrushRing(e);
    if(zoomTool&&cursorsOn())v.classList.toggle('cursor-zoom-out',!!e.altKey);
  });
  v.addEventListener('pointerleave',hideBrushRing);
  window.addEventListener('pointermove',function(e){
    if(splitDrag&&img){var r1=v.getBoundingClientRect();
      $('polishSplit').value=Math.round(clampNum((e.clientX-r1.left)/r1.width*100,0,100));
      $('polishSplitVal').value=$('polishSplit').value;render();return;}
    if(cropDrag&&img){
      var pt=viewToSource(e);
      if(cropDrag.mode==='move'){
        setCrop(cropDrag.cx+(pt.x-cropDrag.x)/img.naturalWidth,
                cropDrag.cy+(pt.y-cropDrag.y)/img.naturalHeight,
                cropDrag.zoom,false,crop.angle);
      }else{
        var d=Math.max(10,Math.hypot(pt.x-cropDrag.fcx,pt.y-cropDrag.fcy));
        setCrop(cropDrag.cx,cropDrag.cy,cropDrag.zoom*cropDrag.dist/d,false,crop.angle);
      }
      render();return;
    }
    if(painting){brushAt(e);return}
    if(panning)setViewZoom(viewZoom,panning.panX+(e.clientX-panning.x),panning.panY+(e.clientY-panning.y));
  });
  window.addEventListener('pointerup',function(){if(splitDrag){log('polish split='+$('polishSplit').value);splitDrag=false}if(cropDrag){log('crop frame drag cx='+crop.cx.toFixed(3)+' cy='+crop.cy.toFixed(3)+' zoom='+crop.zoom.toFixed(2));cropDrag=null}painting=false;lastBlurPoint=null;panning=null;document.body.classList.remove('panning');syncCursor()});
  $('drop').addEventListener('wheel',function(e){
    if(!img)return;e.preventDefault();
    if(currentPanel==='crop'&&cropFit!=='fit'&&exportSize()[0]){
      setCrop(crop.cx,crop.cy,crop.zoom*(e.deltaY<0?1.08:0.93),false,crop.angle);
      render();return;
    }
    setViewZoom(viewZoom*(e.deltaY<0?1.15:0.87));
  },{passive:false});
  $('zoomInBtn').onclick=function(){setViewZoom(viewZoom*1.25)};
  $('zoomOutBtn').onclick=function(){setViewZoom(viewZoom/1.25)};
  $('zoomFitBtn').onclick=function(){setViewZoom(1,0,0);log('view zoom fit')};
  $('sizeSel').onchange=function(){updateSizeWarn();render();if(hasCut)applyAutoFaceIfPassport();updateCropStudio();uiSync()};$('customW').oninput=$('customH').oninput=function(){updateSizeWarn();render();updateCropStudio()};
  initSettings();
  initHelp();
  initComponents();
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
  if($('railBlur'))$('railBlur').classList.toggle('sel',brush==='blur');
  $('railPan').classList.toggle('sel',brush==='off'&&!zoomTool&&!!img);
  $('railZoom').classList.toggle('sel',zoomTool);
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
  else if(name==='print-5x7'||name==='print-8x10'||name==='print-pc'){
    cropOrient='portrait';cropFit='fill';$('fmtSel').value='jpg';
    pickSize(name==='print-5x7'?'1500x2100':name==='print-8x10'?'2400x3000':'1200x1800');
    showPanel('crop');
  }
  log('preset '+name+' bg='+bg+' size='+$('sizeSel').value);
  setStatus('Preset: '+({ 'passport-white':'Passport White','passport-blue':'Passport Blue','print-5x7':'5×7 Print','print-8x10':'8×10 Print','print-pc':'PC Print'}[name]||name)+'. '+(img?(hasCut?'Adjust, then Save Photo.':'Click Remove Background.'):'Open a photo to start.'));
  uiSync();
}
function setMode(m){
  document.body.classList.toggle('beginner',m==='beginner');
  Array.prototype.forEach.call($('modeRow').querySelectorAll('[data-mode]'),function(b){
    b.classList.toggle('sel',b.getAttribute('data-mode')===m);
  });
  try{localStorage.setItem('dl_mode',m)}catch(e){}
  var sb=$('setBeginner');if(sb)sb.checked=(m==='beginner');
  if(typeof dlSettings!=='undefined'){dlSettings.beginner=(m==='beginner');saveSettings(true)}
  log('mode '+m);
  var cur=document.querySelector('#adjustBar .adj.sel');
}
var currentPanel='fix';
var PANEL_TITLES={background:'Background',fix:'Fix Edges',touchup:'Polish',size:'Passport Studio',crop:'Crop & Print',sheet:'Passport Sheet',automate:'Automate'};
function showPanel(name){
  Array.prototype.forEach.call(document.querySelectorAll('#adjustBar .adj'),function(b){
    b.classList.toggle('sel',b.getAttribute('data-panel')===name);
  });
  Array.prototype.forEach.call(document.querySelectorAll('.card[data-panel]'),function(c){
    c.classList.toggle('open',c.getAttribute('data-panel')===name);
    c.classList.remove('collapsed');
    var ch=c.querySelector('.chev');if(ch)ch.textContent='▾';
  });
  $('panelTitle').textContent=PANEL_TITLES[name]||name;
  currentPanel=name;
  var dock=name==='automate'?'automate':(name==='sheet'?'sheet':'editor');
  Array.prototype.forEach.call(document.querySelectorAll('.dock-group'),function(g){
    g.classList.toggle('on',g.getAttribute('data-dock')===dock);
  });
  log('dock '+dock);
  var bw=name==='automate';
  $('batchWorkspace').hidden=!bw;$('drop').hidden=bw;$('stageBar').hidden=bw;
  if(bw){batchRender();syncAutoUI()}
  if(name==='sheet'){if(img&&hasCut)makeSheet(true);else clearSheet('Remove background first, then Make Passport Sheet.')}
  if(name==='crop'||name==='touchup')render();updateCropStudio();
  syncCursor();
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
  var savedMode='pro';try{savedMode=localStorage.getItem('dl_mode')||(dlSettings.beginner?'beginner':'pro')}catch(e){}
  setMode(savedMode==='beginner'?'beginner':'pro');
  /* rail proxies existing controls — single source of truth */
  $('railOpen').onclick=function(){$('fileInput').click()};
  $('railRemove').onclick=function(){if(!$('removeBtn').disabled)removeBg()};
  $('railErase').onclick=function(){showPanel('fix');$('eraseBtn').click();uiSync()};
  $('railRestore').onclick=function(){showPanel('fix');$('restoreBtn').click();uiSync()};
  $('railBlur').onclick=function(){showPanel('touchup');if(window.setBrushTool)setBrushTool('blur');uiSync()};
  $('railPan').onclick=function(){$('brushOffBtn').click();uiSync()};
  $('railZoom').onclick=function(){activateZoomTool()};
  $('railUndo').onclick=function(){$('undoBtn').click();uiSync()};
  $('railBatch').onclick=function(){showPanel('automate');$('batchOpenBtn').focus()};
  /* v2.11 steps open their panel */
  Array.prototype.forEach.call(document.querySelectorAll('.step'),function(s){
    s.onclick=function(){var n=+s.getAttribute('data-step');
      if(n===1)$('fileInput').click();
      else if(n===2)showPanel('background');
      else if(n===3)showPanel('fix');
      else if(n===4)showPanel('size');
      else if(n===5){if(currentPanel==='automate'){if(!$('batchZipBtn').disabled)downloadBatchZip()}else if(currentPanel==='sheet'){if(!$('saveSheetBtn').disabled)saveSheet()}else if(!$('saveBtn').disabled)save();else setStatus('Open and remove a photo first, then Save.')}
      log('step clicked '+n);};
  });
  $('railLog').onclick=function(){$('logPanel').hidden=!$('logPanel').hidden;$('railLog').classList.toggle('sel',!$('logPanel').hidden)};
  $('closeLogBtn').onclick=function(){$('logPanel').hidden=true;$('railLog').classList.remove('sel')};
  $('saveBtn').addEventListener('click',function(){uiSaved=true;setTimeout(uiSync,50)});
  $('fmtSel').addEventListener('change',function(){$('fmtSelSheet').value=this.value});
  $('fmtSelSheet').addEventListener('change',function(){$('fmtSel').value=this.value});
  /* keyboard shortcuts (ignore while typing) */
  document.addEventListener('keydown',function(e){
    if(shortcutsBlocked(e))return;
    if($('app').hidden)return;
    var k=(e.key||'').toLowerCase();
    if((e.ctrlKey||e.metaKey)&&k===','){e.preventDefault();openSettings();return}
    if((e.ctrlKey||e.metaKey)&&k==='s'){e.preventDefault();if(currentPanel==='automate'){if(!$('batchZipBtn').disabled)downloadBatchZip()}else if(currentPanel==='sheet'){if(!$('saveSheetBtn').disabled)saveSheet()}else if(!$('saveBtn').disabled)save();return}
    if(e.ctrlKey||e.metaKey||e.altKey)return; /* Ctrl+Z handled in init */
    if(k==='o'){$('fileInput').click()}
    else if(k==='r'){if(img&&!$('removeBtn').disabled)removeBg()}
    else if(k==='e'){$('eraseBtn').click();uiSync()}
    else if(k==='b'){$('restoreBtn').click();uiSync()}
    else if(k==='g'){showPanel('touchup');if(window.setBrushTool)setBrushTool('blur');uiSync()}
    else if(k==='h'){$('brushOffBtn').click();uiSync()}
    else if(k==='z'){activateZoomTool()}
    else if(k==='m'){toggleMute()}
  });
  setInterval(uiSync,600);
  uiSync();
}
document.addEventListener('DOMContentLoaded',init);
