import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boardingImage} from '../opening.js';
import {flotsam} from '../littoral.js';
import {hedgehog,concertina,rolledSteel} from '../shore-steel.js';

const oldImage=globalThis.Image;
try{
  globalThis.Image=class{};
  const timber=boardingImage('hull-plywood.webp');
  assert.equal(timber.fetchPriority,'high');
  assert.equal(timber.crossOrigin,'anonymous');
  assert.equal(timber,boardingImage('hull-plywood.webp'),'Share the source across both renderers');
  const deck=boardingImage('wet-deck.webp');
  assert.notEqual(timber,deck);
  deck.onerror();
  assert.notEqual(deck,boardingImage('wet-deck.webp'),'A failed prefetch must be retryable');
}finally{
  if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage;
}
const bars=hedgehog(),coil=concertina(),material=rolledSteel();
assert.equal(flotsam.filter(o=>['Steel','Debris'].includes(o.kind)).length,56);
for(const mesh of [bars,coil]){
  mesh.computeBoundingBox();
  const {min,max}=mesh.boundingBox;
  assert.ok(min.y<=.035&&min.y>-.18,'Feet stay planted');
  assert.ok(max.y>0&&max.y<1.76);
  assert.ok(mesh.boundingSphere.radius*1.28<3,'Fits the visibility sphere');
  for(const attr of Object.values(mesh.attributes))assert.ok(attr.array.every(Number.isFinite));
  assert.ok(Math.max(...mesh.index.array)<mesh.attributes.position.count);
}
assert.equal(bars.attributes.color.count,bars.attributes.position.count);
assert.ok(bars.index.count/3<1000&&coil.index.count/3<1800);
assert.ok(material.map.image.data.length===4*256*256);
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const imports=JSON.parse(index.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
for(const path of ['shore-steel','launch-render','campaign','strand-render','opening']){
  assert.equal(imports['./'+path+'.js'].split('?')[1],imports['./beach.js'].split('?')[1]);
}
console.log('Boarding map reuse, failed preload recovery and near-shore geometry passed.');
