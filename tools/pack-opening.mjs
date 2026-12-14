// Run with Node and meshoptimizer@0.24.0 installed. Keep the original GLBs
// available for browsers without WASM. Never reorder vertices (AO lookup).
import meshoptimizer from 'meshoptimizer';
import {readFileSync,writeFileSync} from 'node:fs';
const encoder=meshoptimizer.MeshoptEncoder;
await encoder.ready;
const extension='EXT_meshopt_compression';
for(const key of ['ally','guard','craft','ally-detail','guard-detail','ally-portrait','guard-portrait']){
  const src=readFileSync(new URL('../assets/tripo/'+key+'.glb',import.meta.url));
  const end=20+src.readUInt32LE(12);
  const doc=JSON.parse(src.subarray(20,end)),bin=src.subarray(end+8);
  doc.extensionsUsed.push(extension);doc.extensionsRequired.push(extension);
  let size=0,decoded=0;
  const parts=[];
  for(const view of doc.bufferViews){
    let bytes=bin.subarray(view.byteOffset,view.byteOffset+view.byteLength);
    if(view.target){
      const indices=view.target===34963;
      const byteStride=view.byteStride??(indices?2:4);
      const count=bytes.length/byteStride,mode=indices?'TRIANGLES':'ATTRIBUTES';
      bytes=encoder.encodeGltfBuffer(bytes,count,byteStride,mode);
      view.extensions={[extension]:{buffer:0,byteOffset:size,byteLength:bytes.length,byteStride,count,mode}};
      view.buffer=1;view.byteOffset=decoded;decoded+=Math.ceil(view.byteLength/4)*4;
    }else view.byteOffset=size;
    const pad=Buffer.alloc((4-bytes.length%4)%4);
    parts.push(bytes,pad);size+=bytes.length+pad.length;
  }
  doc.buffers=[{byteLength:size},{byteLength:decoded,extensions:{[extension]:{fallback:true}}}];
  const json=Buffer.from(JSON.stringify(doc));
  const chunk=Buffer.alloc(Math.ceil(json.length/4)*4,32);json.copy(chunk);
  const header=Buffer.from(src.subarray(0,20)),data=Buffer.from(src.subarray(end,end+8));
  header.writeUInt32LE(28+chunk.length+size,8);header.writeUInt32LE(chunk.length,12);
  data.writeUInt32LE(size);
  const out=Buffer.concat([header,chunk,data,...parts]);
  writeFileSync(new URL('../assets/packed/'+key+'.glb',import.meta.url),out);
  console.log(key,src.length,out.length);
}
