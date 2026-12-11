const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
function contact({side='opponent',z=.4,spin=.6,velocity=-4,motion=0,random=.2}={}){
 const events=[],g=new Game({assisted:true,opponentProfile:'joo',random:()=>random,onEvent:e=>events.push(e)});
 g.phase='playing';g.setPlayerPose(0,z);g._lastPoseTime=g.time;
 g.ball={x:0,y:side==='player'?2.88:-.14,z,vx:0,vy:velocity,vz:0,spinTop:spin,spinSide:.2,rotation:0};
 g.returnBall(side,{x:0,z:motion});return {g,events,hit:g.lastContact};
}
function flight(f,fps){let peak=f.g.ball.z;for(let t=0;t<1.4&&f.g.phase==='playing'&&f.g.hits===1;t+=1/fps){f.g.step(1/fps);peak=Math.max(peak,f.g.ball.z);}return peak;}
for(const fps of rates){
 for(const incoming of [0,.6,1]){
  const chop=contact({spin:incoming}),float=contact({spin:incoming,random:.8});
  assert.equal(chop.hit.strokeType,'chop');assert(chop.hit.spinTop<-.95);
  assert.equal(float.hit.strokeType,'float');assert(Math.abs(float.hit.spinTop)<.04);
  for(const shot of [chop,float]){flight(shot,fps);assert(shot.events.some(e=>e.type==='bounce'&&e.side==='player'));assert(!shot.events.some(e=>e.type==='net'));}
 }
 for(const z of [.3,.45,.6]){
  const flat=contact({side:'player',z,spin:-.55,velocity:3}),loop=contact({side:'player',z,spin:-.55,velocity:3,motion:1.2}),drive=contact({side:'player',z,spin:-.55,velocity:3,motion:3.5});
  flight(flat,fps);assert.equal(flat.g.scores.opponent,1,'passive heavy-spin return must fail');
  assert(['net','wrong-half'].includes(flat.g.pointReason));
  const loopPeak=flight(loop,fps),drivePeak=flight(drive,fps);
  assert.equal(loop.hit.strokeType,'high-loop');assert.equal(drive.hit.strokeType,'power-loop');
  assert(loopPeak>drivePeak+.1,'high loop should visibly arc above the fast drive');
  assert(loop.hit.power<drive.hit.power,'upward speed produces a faster power loop');
  for(const shot of [loop,drive])assert(shot.events.some(e=>e.type==='bounce'&&e.side==='opponent'),'lifting must produce a legal return');
 }
 const counter=contact({z:.7,spin:.1,velocity:-3});assert.equal(counter.hit.strokeType,'counter');assert(counter.hit.spinTop>.5);assert(counter.hit.power>1.2);flight(counter,fps);assert(counter.events.some(e=>e.type==='bounce'&&e.side==='player'));
 for(const args of [{z:.3},{z:.7,velocity:-6},{z:.7,spin:-.5}])assert.notEqual(contact(args).hit.strokeType,'counter','do not attack low/fast/heavy-backspin balls');
 const opened=contact({spin:-.5});assert.equal(opened.hit.backspinResponse,'open-face');assert(opened.hit.faceOpen>0);assert(opened.hit.spinTop<-.95);flight(opened,fps);assert(opened.events.some(e=>e.type==='bounce'&&e.side==='player'));
 const missed=contact({spin:-.5,random:.99});assert.equal(missed.hit.backspinResponse,'misread');assert.equal(missed.hit.faceOpen,0);flight(missed,fps);assert.equal(missed.g.scores.player,1,'Joo can misread backspin too');
}
let seed=17;const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
const counts={chop:0,float:0,counter:0};
for(let i=0;i<500;i++){
 const g=new Game({opponentProfile:'joo',random});g.phase='playing';g.ball={x:0,y:-.14,z:.7,vx:0,vy:-3,vz:0,spinTop:.1,spinSide:0};g.returnBall('opponent');counts[g.lastContact.strokeType]++;
}
assert(counts.chop>30&&counts.float>20&&counts.counter>150,'all shot choices must occur');
const g=new Game();assert(g.setOpponent('joo'));g.reset();assert.equal(g.opponentProfile,'joo');
console.log('PASS: Joo heavy chop / float / conditional counter, open-face defense and mistakes, high-loop vs power-loop recovery at 30–240 fps.',counts);
