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
  const done=job.then(()=>{},()=>{
    // Allow a later play gesture to retry failed speculative requests.
    if(pending.get(path)===job){pending.delete(path);started.delete(path);}
  });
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
// The same decoded pixels feed the immediately playable Canvas view and
// the permanent 3D rails, floor and bow. Retry a failed speculative image.
const images=new Map();
export function boardingImage(name){
  let image=images.get(name);
  if(!image){
    image=new Image();
    image.crossOrigin='anonymous';image.fetchPriority='high';image.decoding='async';
    image.onerror=()=>images.delete(name);
    image.src=new URL('./assets/'+name,import.meta.url).href;
    images.set(name,image);
  }
  return image;
}
export function primeCast(){
  if(typeof Image!=='undefined'){
    for(const name of ['hull-plywood.webp','wet-deck.webp','crew-views.webp'])boardingImage(name);
  }
  if(typeof WebAssembly==='object')getDecoder();
  // Avoid filling every HTTP/1.1 slot with large textures before the
  // basic crew can appear. On HTTP/2 this also protects shared bandwidth.
  return Promise.all(['craft','ally','guard'].map(key=>prime(modelPath(key),'high')));
}
export function primeOpening(q,playing=false){
  const base=primeCast();
  // The caller excludes hidden tabs, Data Saver and 2G during warm-up.
  // Do not fetch the wreck speculatively on slower connections.
  const network=globalThis.navigator?.connection;
  if(playing)prime(modelPath('fighter'),'high');
  else if(typeof document!=='undefined'&&(!network?.effectiveType||network.effectiveType==='4g'))
    prime(modelPath('fighter'),'auto');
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

// The Canvas handoff and the first WebGL frames can precede the GLB.
// A shared, short-lived silhouette keeps the nose and smoke registered
// without delaying input or downloading another model.
export const wreckFaces=[];
{
  const point=(u,y,v)=>({x:-24+.9*u-.436*v,y,z:.436*u+.9*v});
  function panel(color,...corners){
    wreckFaces.push({color,points:corners.map(p=>point(...p))});
  }
  const skin='#575849',trim='#353931';
  const sections=[[-4,1.47,.53],[-3.6,1.47,.75],[-.5,1.25,.78],[1.4,1,.64],[4.85,.62,.20]];
  const ring=([u,y,r],i)=>[u,y+r*Math.sin(i*Math.PI/4),r*Math.cos(i*Math.PI/4)];
  for(let i=0;i<8;i++){
    for(let j=1;j<sections.length;j++){
      const a=sections[j-1],b=sections[j];
      panel(i<4?skin:trim,ring(a,i),ring(a,i+1),ring(b,i+1),ring(b,i));
    }
    panel(trim,[-4,1.47,0],ring(sections[0],i),ring(sections[0],i+1));
  }
  for(const side of [-1,1]){
    panel(skin,[-1.9,1,0],[-1.1,1.38,side*5.6],[.26,1.32,side*5.6],[1,1,0]);
    panel(trim,[-1.1,1.38,side*5.6],[.26,1.32,side*5.6],[1,.8,0],[-1.9,.8,0]);
    panel(skin,[3.18,.74,0],[4.1,.75,side*2.4],[4.85,.72,side*2.4],[4.9,.69,0]);
    panel('#343f40',[-1.4,1.65,side*.34],[-.76,2.36,side*.25],[.06,2.33,side*.25],[1.1,1.36,side*.34]);
    panel(trim,[-4.04,1.47,-.08],[-4.04,1.47,.08],[-4.04,1.47+side*1.4,.1*side]);
  }
  panel(skin,[2.9,.7,0],[4.27,2.6,0],[4.78,2.58,0],[4.95,.62,0]);
}
