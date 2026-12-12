const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const Game=require('../table-tennis-engine.js');
const {TableTennisCourt}=require('../table-tennis-court.js');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name));
const glb=read('court-assets/Off-Duty-Court.glb');
assert.equal(glb.toString('ascii',0,4),'glTF');
assert.equal(glb.readUInt32LE(4),2);
assert.equal(glb.readUInt32LE(8),glb.length);
const end=20+glb.readUInt32LE(12);
const model=JSON.parse(glb.toString('utf8',20,end));
assert.equal(model.buffers[0].byteLength,glb.length-end-8);
function values(id){
  const a=model.accessors[id],v=model.bufferViews[a.bufferView];
  assert(v.byteOffset+v.byteLength<=model.buffers[0].byteLength);
  const ArrayType=a.componentType===5126?Float32Array:Uint32Array;
  return new ArrayType(glb.buffer,glb.byteOffset+end+8+v.byteOffset,v.byteLength/4);
}
for(const mesh of model.meshes)for(const p of mesh.primitives){
  const xyz=values(p.attributes.POSITION),n=values(p.attributes.NORMAL),idx=values(p.indices);
  assert(xyz.every(Number.isFinite)&&n.every(Number.isFinite));
  assert.equal(n.length,xyz.length);
  assert.equal(idx.length%3,0);
  assert(idx.every(i=>i<xyz.length/3));
  for(let k=0;k<n.length;k+=3)assert(Math.abs(Math.hypot(n[k],n[k+1],n[k+2])-1)<1e-5);
}
const near=(a,b)=>assert(Math.abs(a-b)<.005,`${a} vs ${b}`);
for(const [index,view] of ['overview','first-person'].entries()){
  const game=new Game({view});
  const scene=TableTennisCourt(game.project.bind(game),index===1,Game.constants);
  const plate=read(scene.room.match(/href="([^"]+)"/)[1]);
  assert.equal(plate.toString('ascii',8,12),'WEBP');
  const cam=model.nodes.find(node=>node.camera===index);
  const [,cz,cy]=cam.translation;
  const tilt=-2*Math.asin(cam.rotation[0]);
  const c=Math.cos(tilt),s=Math.sin(tilt);
  const f=220/Math.tan(model.cameras[index].perspective.yfov/2);
  function pinhole(x,y,z){
    const scale=f/((cy-y)*c+(cz-z)*s);
    return [200+x*scale,220+((cz-z)*c-(cy-y)*s)*scale];
  }
  for(const y of [0,.4,1.37,2,2.74]){
    const [x0,y0]=pinhole(.76,y,0),p=game.project(.76,y);
    near(p.x,x0);near(p.y,y0);
  }
  const {netHalfWidth,netY,netHeight}=Game.constants;
  const [right,tape]=pinhole(netHalfWidth,netY,netHeight);
  near(tape,game.project(0,netY,netHeight).y);
  const [left,top]=scene.deflect().top.split('C')[0].slice(1).split(' ').map(Number);
  near(left,200-right);
  near(top+game.project(0,netY).y,tape);
}
console.log('PASS: both GLB cameras match the game deck, net posts and tape. Mesh buffers, indices and normals are valid.');
