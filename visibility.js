import * as T from './vendor/three.module.min.js';

// Static shore decorations share materials. Only upload new instance lists when visibility changes.
export function shoreVisibility(scene){
  const groups=[],sphere=new T.Sphere(),frustum=new T.Frustum(),clip=new T.Matrix4();
  const matrix=new T.Matrix4();
  function add(mesh){
    if(!mesh.isInstancedMesh||!mesh.userData.shoreRadius)return;
    const matrices=mesh.instanceMatrix.array.slice(),colors=mesh.instanceColor?.array.slice();
    mesh.userData.originalSlots=matrices;
    const previous=new Int32Array(mesh.count).fill(-1);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor?.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;
    groups.push({mesh,matrices,colors,previous,casts:mesh.castShadow});
  }
  scene.children.forEach(add);
  const attached=e=>add(e.child);
  scene.addEventListener('childadded',attached);
  function update(camera,lite=false){
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const {mesh,matrices,colors,previous,casts} of groups){
      if(!mesh.visible)continue;
      let changed=false,kept=0,nearest=Infinity;
      const radius=mesh.userData.shoreRadius,range=lite?(mesh.userData.shoreRange?22:72):(mesh.userData.shoreRange??260);
      const dest=mesh.instanceMatrix.array;
      sphere.radius=radius;
      for(let i=0;i<previous.length;i++){
        const off=16*i;
        sphere.center.fromArray(matrices,off+12);
        const d2=sphere.center.distanceToSquared(camera.position);
        const {nearBand,farBand}=mesh.userData;
        if(nearBand&&d2>=nearBand.radius**2||farBand&&d2<farBand.radius**2)continue;
        if(d2>range*range||!frustum.intersectsSphere(sphere))continue;
        if(previous[kept]!==i){
          matrix.fromArray(matrices,off).toArray(dest,16*kept);
          if(colors)for(let k=0;k<3;k++)mesh.instanceColor.array[3*kept+k]=colors[3*i+k];
          previous[kept]=i;changed=true;
        }
        nearest=Math.min(nearest,d2);kept++;
      }
      mesh.count=kept;
      // Batches bypass Three's object culling. Skip entire distant batches
      // outside the camera-following 44 m shadow square, including a margin
      // for the snapped centre, height, sun angle and the object extent.
      if(casts)mesh.castShadow=nearest<(48+radius)**2;
      if(changed){
        mesh.instanceMatrix.needsUpdate=true;
        if(colors)mesh.instanceColor.needsUpdate=true;
      }
    }
  }
  return {update,dispose(){scene.removeEventListener('childadded',attached);groups.length=0;}};
}
