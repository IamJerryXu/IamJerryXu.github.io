const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
const advance=(g,seconds,fps)=>{let remaining=seconds;while(remaining>1e-9){const dt=Math.min(remaining,1/fps);g.step(dt);remaining-=dt;}};
const gestures=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
function gesture(dx,dz,{speed=4,fps=240,x=0,low=false}={}){
  const events=[],path=[];let received;
  const g=new Game({assisted:true,random:()=>.5,onEvent:e=>{events.push(e);if(e.type==='bounce'&&e.serve&&e.side==='opponent')received={...g.ball};}});
  g.setPlayerPose(x,low?.28:.4);advance(g,.2,fps);assert(g.toss());const start=g.time;
  if(low){
    // A real late pointer sweep reaches the falling toss near table height.
    advance(g,.7,fps);g.setPlayerPose(x+dx*.3,.28+dz*.3);
    for(let i=0;i<fps&&g.phase==='tossing';i++)g.step(1/fps);
  }else{
    // Move back while the toss rises, then brush through its descending path.
    const initialX=x-dx*speed*.12,initialZ=.53-dz*speed*.12;
    for(let i=0;i<fps*2&&g.phase==='tossing';i++){
      const elapsed=g.time-start;
      if(elapsed>.1){const stroke=Math.max(0,elapsed-.49)*speed;g.setPlayerPose(initialX+dx*stroke,initialZ+dz*stroke);}
      g.step(1/fps);
    }
  }
  const contact=events.find(e=>e.type==='serve');
  assert(contact,`actual pointer gesture must reach toss: ${JSON.stringify({dx,dz,speed,fps,x,low})}`);
  assert.equal(contact.side,'player');
  if(dx)assert(contact.spinSide*dx>.08);else assert.equal(contact.spinSide,0);
  if(dz)assert(contact.spinTop*dz>.08);else assert.equal(contact.spinTop,0);
  assert(Math.abs(contact.spinSide)<=1.8&&Math.abs(contact.spinTop)<=1.8&&Math.hypot(contact.spinSide,contact.spinTop)<=2.4+1e-9);
  if(low)assert(contact.z>.14&&contact.z<.27,'low gesture must contact the actual low toss');
  for(let i=0;i<fps*3&&!received&&g.phase==='playing';i++){path.push({...g.ball});g.step(1/fps);}
  const bounces=events.filter(e=>e.type==='bounce'&&e.serve);
  assert.deepEqual(bounces.map(e=>e.side),['player','opponent'],'strong spin must preserve both legal serve bounces');
  assert(!events.slice(0,events.indexOf(bounces[1])).some(e=>e.type==='net'||e.type==='point'));
  assert(bounces.every(e=>Math.abs(e.x)<.76));
  assert(received);
  if(dx)assert(received.spinSide*dx>Math.abs(contact.spinSide)*.30,'side spin must survive the full flight and both bounces');
  if(dz)assert(received.spinTop*dz>Math.abs(contact.spinTop)*.23,'vertical spin must survive the full flight and both bounces');
  const a=path[0],b=received;
  const curve=Math.max(...path.map(p=>Math.abs(p.x-a.x-(b.x-a.x)*(p.y-a.y)/(b.y-a.y))));
  return {g,events,contact,received,curve};
}
const results=[];
for(const fps of rates)for(const x of [-.5,0,.5])for(const [dx,dz] of gestures){
  results.push(gesture(dx,dz,{fps,x}));
  gesture(dx,dz,{fps,x,low:true});
}
for(const fps of rates)for(const [dx,dz] of gestures){
  const soft=gesture(dx,dz,{speed:.4,fps}),strong=gesture(dx,dz,{speed:4,fps});
  const softSpin=Math.hypot(soft.contact.spinTop,soft.contact.spinSide),strongSpin=Math.hypot(strong.contact.spinTop,strong.contact.spinSide);
  assert(strongSpin>softSpin*2.5,'fast gestures must make much more spin than gentle gestures');
  assert(softSpin<.8,'small actual movement cannot be forced to maximum spin');
  if(dx){assert(strong.curve>.15,'strong brushing needs a plainly visible curve');assert(strong.curve>soft.curve*2,'the curve must grow with the actual brush');}
  if(dz>0){assert(strong.contact.power>soft.contact.power);assert(strong.contact.speed>soft.contact.speed*1.15,'fast upward serves must really launch faster');}
}
// Holding or moving far from the toss remains a miss, not an automatic serve.
for(const fps of rates){
  for(const distant of [false,true]){
    const g=new Game({assisted:true});g.toss();
    if(distant){advance(g,.4,fps);g.setPlayerPose(.92,.4);}
    advance(g,1,fps);assert.equal(g.lastServeContact,null);assert.equal(g.pointReason,'toss-miss');
  }
}
const mixed=results.filter(r=>r.contact.spinTop<0&&r.contact.spinSide!==0);
const range=values=>[Math.min(...values),Math.max(...values)].map(v=>Number(v.toFixed(3)));
console.log('PASS: actual human soft/strong/low/edge toss gestures in eight directions at 30–240 fps; strong signed curves, both legal bounces, retained rotation, and no automatic serve.',{
  mixedSide:range(mixed.map(r=>Math.abs(r.contact.spinSide))),mixedBack:range(mixed.map(r=>-r.contact.spinTop)),
  mixedCurveMetres:range(mixed.map(r=>r.curve)),retainedSide:range(mixed.map(r=>Math.abs(r.received.spinSide))),retainedBack:range(mixed.map(r=>-r.received.spinTop))
});
