import * as T from 'three';
// Measured from CarConcept.glb: front wheels are modelled turned 30°, rears are straight.
const BAKED=Math.PI/6, AXIS=new T.Vector3(0,-.342,.94).normalize(), WHEEL_AT=new T.Vector3(0,.64,.93);
export const EYE=new T.Vector3(0,1.02,.2), LOOK=new T.Vector3(0,.84,1.6);
export function rig(model,gauge){
  const car=new T.Group(),body=new T.Group(),holder=new T.Group();
  car.add(body);body.add(holder);holder.add(model);
  const get=n=>{const o=model.getObjectByName(n);if(!o)throw new Error('Car part missing: '+n);return o};
  model.traverse(o=>{if(o.isMesh)o.castShadow=true});
  const nodes=['FrontL','FrontR','RearL','RearR'].map(k=>({k,node:get('Wheel'+k),front:k.startsWith('F')}));
  const column=new T.Group();column.position.copy(WHEEL_AT);model.add(column);model.updateMatrixWorld(true);
  for(const n of ['InteriorSteeringWheel01','InteriorSteeringWheel02','InteriorSteeringWheel03','InteriorSteeringWheel04','InteriorSteeringEmblem'])column.attach(get(n));
  if(gauge){
    const panel=new T.Mesh(new T.PlaneGeometry(.29,.085),new T.MeshBasicMaterial({map:gauge,toneMapped:false}));
    panel.position.set(0,.773,1.19);panel.rotation.set(.18,Math.PI,0);model.add(panel);
  }
  const bounds=o=>{car.updateMatrixWorld(true);return new T.Box3().setFromObject(o,true)};
  holder.scale.setScalar(4.5/bounds(holder).getSize(new T.Vector3()).z);
  const b=bounds(holder),c=b.getCenter(new T.Vector3());holder.position.set(-c.x,-b.min.y,-c.z);
  car.updateMatrixWorld(true);
  // Pivots live in car space: the model's own wheel nodes are tilted, so their local axes are not used.
  for(const w of nodes){
    const steer=new T.Group(),spin=new T.Group(),align=new T.Group(),fixed=new T.Group();
    car.add(steer);w.node.getWorldPosition(steer.position);steer.add(spin,fixed);spin.add(align);car.updateMatrixWorld(true);
    for(const c of [...w.node.children])(/BrakePad/.test(c.name)?fixed:align).attach(c);
    align.rotation.y=fixed.rotation.y=w.front?BAKED:0;
    Object.assign(w,{steer,spin});w.radius=bounds(spin).getSize(new T.Vector3()).y/2;
  }
  return{car,body,holder,wheels:nodes,
    update(s,dt){
      for(const w of nodes){w.spin.rotation.x+=s.u/w.radius*dt;if(w.front)w.steer.rotation.y=s.steer}
      column.quaternion.setFromAxisAngle(AXIS,-s.steer*4);
    }};
}
