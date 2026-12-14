// Only prefetch the first view. The promises are consumed once, so a second
// scene never inherits a disposed geometry or a material from a previous run.
const pending=new Map();
// Completion signals hold no references to the downloaded buffers.
const started=new Map();
const packed=new Set(['ally','guard','craft','ally-detail','guard-detail','ally-portrait','guard-portrait']);
let decoder;
export function getDecoder(){
  return decoder??=import('./vendor/meshopt/meshopt_decoder.module.js')
    .then(async({MeshoptDecoder:m})=>{if(!m.supported)return null;await m.ready;return m;})
    .catch(()=>null);
}
function read(path,priority){
  return fetch(new URL('./assets/'+path,import.meta.url),{priority}).then(r=>{
    if(!r.ok)throw Error('Missing '+path);
    return r.arrayBuffer();
  });
}
function prime(path,priority,after){
  if(started.has(path))return started.get(path);
  const job=after?after.then(()=>read(path,priority)):read(path,priority);
  pending.set(path,job);
  const done=job.then(()=>{},()=>{});
  started.set(path,done);
  return done;
}
export function take(path,priority='auto'){
  const job=pending.get(path);
  pending.delete(path);
  return job??read(path,priority);
}
export function modelPath(key){
  return (packed.has(key)&&typeof WebAssembly==='object'?'packed/':'tripo/')+key+'.glb';
}
export function primeOpening(q,playing=false){
  if(typeof WebAssembly==='object')getDecoder();
  // Avoid filling every HTTP/1.1 slot with large textures before the
  // basic crew can appear. On HTTP/2 this also protects shared bandwidth.
  const base=Promise.all(['ally','craft','guard'].map(key=>prime(modelPath(key),'high')));
  if(q==='fast')return;
  const rich=q==='high'||q==='ultra';
  const variant=rich?'-detail':'-portrait';
  const near=prime(modelPath('ally'+variant),'auto',base);
  if(rich){
    if(globalThis.DecompressionStream)prime('surface/craft.bin','low',base);
    if(globalThis.createImageBitmap)prime('surface/craft.pbr','low',base);
  }
  // Opposite-shore portraits are not visible until after the landing.
  if(playing)prime(modelPath('guard'+variant),'low',near);
}
