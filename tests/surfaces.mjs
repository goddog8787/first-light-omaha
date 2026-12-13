import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {flight,horizon} from '../airspace.js';

const read=name=>readFileSync(new URL('../assets/surface/'+name,import.meta.url));
let total=0,bytes=0;
for(const [key,count] of Object.entries({tank:49792,car:48858,bags:14016,wire:14060,steel:14230,teeth:14350,craft:10277})){
  const packed=read(key+'.bin'),g=gunzipSync(packed),textures=read(key+'.pbr');
  const n=g.readUInt32LE(0),m=g.readUInt32LE(4);
  assert.equal(m,count*3);
  assert.equal(g.length,8+n*14+m*2);
  for(let t=0;t<m;t+=3){
    let x=0,z=0;
    for(let k=0;k<3;k++){
      const i=g.readUInt16LE(8+n*14+2*(t+k));
      assert.ok(i<n);
      if(key==='craft'){
        x+=g.readInt16LE(8+14*i)/(3*32760);
        z+=g.readInt16LE(12+14*i)/(3*32760);
      }
    }
    assert.ok(!(z>.345&&(Math.abs(x)<.196||z>.425)),'The ramp must remain clear');
  }
  const offset=textures.readUInt32LE(0)+4;
  for(const i of [4,offset]){
    assert.equal(textures.toString('ascii',i,i+4),'RIFF');
    assert.equal(textures.toString('ascii',i+8,i+12),'WEBP');
  }
  bytes+=packed.length+textures.length;total+=count;
}
for(let f=0;f<240*60;f++){
  const t=f/60,a=flight(t),h=horizon(t);
  if(a)assert.ok(a.y>=14&&Number.isFinite(a.x+a.z));
  assert.ok(Number.isFinite(h.x+h.z+h.age));
}
console.log({triangles:total,streamedBytes:bytes});
