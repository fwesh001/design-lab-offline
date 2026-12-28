'use strict';
/* Design Lab Beta runner (iframe). Receives model bytes once + input tensor,
   returns raw logits. Any failure is reported; main app falls back to People. */
var session=null,sessionPromise=null;
function ensureSession(modelBuf){
  if(session)return Promise.resolve({s:session,loadMs:0});
  if(sessionPromise)return sessionPromise;
  var t0=Date.now();
  ort.env.wasm.numThreads=1;
  ort.env.wasm.simd=true;
  ort.env.wasm.wasmPaths=location.href.replace(/[^\/]*(\?.*)?$/,'')+'lib-beta/';
  sessionPromise=ort.InferenceSession.create(modelBuf,{executionProviders:['wasm'],graphOptimizationLevel:'basic'})
    .then(function(s){session=s;return {s:s,loadMs:Date.now()-t0}});
  return sessionPromise;
}
window.addEventListener('message',function(e){
  var d=e.data;if(!d||d.type!=='beta-run')return;
  var reply=function(msg,transfer){msg.type='beta-result';msg.id=d.id;parent.postMessage(msg,'*',transfer||[])};
  if(!d.model&&!session&&!sessionPromise){reply({error:'Beta model not sent to runner'});return}
  ensureSession(d.model).then(function(r){
    var feeds={};feeds[r.s.inputNames[0]]=new ort.Tensor('float32',d.input,[1,3,d.H,d.W]);
    var t0=Date.now();
    return r.s.run(feeds).then(function(out){
      var o=out[Object.keys(out)[0]].data;
      var mask=new Float32Array(o);
      reply({mask:mask,ms:Date.now()-t0,loadMs:r.loadMs},[mask.buffer]);
    });
  }).catch(function(err){sessionPromise=null;reply({error:'Beta runner: '+((err&&err.message)||err)})});
});
parent.postMessage({type:'beta-ready'},'*');
