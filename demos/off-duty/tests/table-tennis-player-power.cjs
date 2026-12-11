const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
function advance(g,seconds,fps){while(seconds>1e-9){const dt=Math.min(seconds,1/fps);g.step(dt);seconds-=dt;}}
function returnShot({z=.4,y=2.88,motion=0,spin=0}={}){
 const events=[],g=new Game({assisted:true,random:()=>.5,onEvent:e=>events.push(e)});
 g.phase='playing';g.setPlayerPose(0,z);g._lastPoseTime=0;
 g.ball={x:0,y,z,vx:0,vy:3,vz:0,spinTop:spin,spinSide:0,rotation:0};
 g.returnBall('player',{x:0,z:motion});return {g,events,hit:g.lastContact,v:Math.abs(g.ball.vy)};
}
function land(f,fps){for(let t=0;t<1.5&&f.g.phase==='playing'&&f.g.hits===1;t+=1/fps)f.g.step(1/fps);return f.events.some(e=>e.type==='bounce'&&e.side==='opponent');}
const speeds=[0,.8,3,6].map(motion=>returnShot({motion}).v);
for(let i=1;i<speeds.length;i++)assert(speeds[i]>speeds[i-1],'stronger forward swings must have distinct speeds');
assert(speeds[3]>6.5&&speeds[3]<8,'full attack should remain distinct while allowing reaction time');
assert(speeds[0]<4,'soft touch must remain controllable');
for(const fps of rates)for(const z of [.025,.08,.4,.9])for(const y of [2.4,2.88,3.28]){
 assert(land(returnShot({z,y,motion:6}),fps),`fast low/high return must clear the net and land legally: ${fps}/${z}/${y}`);
}
// An actual sudden mouse stroke meets the ball before its 60ms average catches up.
for(const fps of rates)for(const start of [.1,.3]){
 const events=[],g=new Game({assisted:true,random:()=>.5,onEvent:e=>events.push(e)});
 g.setPlayerPose(0,start);advance(g,.5,fps);g.phase='playing';
 g.ball={x:0,y:2.88,z:.3,vx:0,vy:2,vz:0,spinTop:0,spinSide:0,rotation:0};
 g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player']};
 g.setPlayerPose(0,.7);
 for(let t=0;t<.2&&g.hits===0;t+=1/fps)g.step(1/fps);
 const hit=events.find(e=>e.type==='hit'&&e.side==='player');assert(hit,'real paddle contact must occur');
 assert(hit.powerMotionZ>6&&hit.speed>6.5&&hit.speed<8.5,'quick contact must remain strong without the previous excessive speed');
 for(let t=0;t<1&&g.phase==='playing'&&g.hits===1;t+=1/fps)g.step(1/fps);
 assert(events.some(e=>e.type==='bounce'&&e.side==='opponent'),'actual quick stroke must stay playable');
}
// Repeated small mouse samples should not turn the spring acceleration into a smash.
for(const fps of rates){
 const g=new Game({assisted:true});g.setPlayerPose(0,.2);advance(g,.3,fps);
 for(let t=0;t<.3;t+=1/fps){g.setPlayerPose(0,g.playerTargetZ+1.2/fps);g.step(1/fps);assert(g.contactStroke().powerZ<1.6,'slow lift must stay slow at sparse/high-frequency input');}
 g.resetPaddleMotion();assert.equal(g.contactStroke().powerZ,0);
 g.setPlayerPose(0,.1);g.step(1/fps);assert(g.contactStroke().powerZ<=0,'reversal into a chop must discard forward power');
}
for(const fps of rates){
 const passive=returnShot({spin:-.75}),loop=returnShot({spin:-.75,motion:1.2}),drive=returnShot({spin:-.75,motion:3.5});
 land(passive,fps);assert.equal(passive.g.scores.opponent,1,'speed correction must not automatically handle incoming heavy backspin');
 assert.equal(loop.hit.strokeType,'high-loop');assert.equal(drive.hit.strokeType,'power-loop');
 assert(drive.v>loop.v*1.7);assert(land(loop,fps));assert(land(drive,fps));
 const chop=returnShot({motion:-5});assert.equal(chop.hit.power,1,'a down-cut must not accidentally become a drive');
}
console.log('PASS: soft-to-fast speed range, real rapid contact, low-net clearance, slow sampled lifts and heavy-backspin handling at 30–240 fps.',speeds.map(v=>v.toFixed(2)));
// Browser event coalescing must not change the strength of the same movement.
function batchedMotion(parts){
 const events=[],g=new Game({assisted:true,random:()=>.5,onEvent:e=>events.push(e)});
 g.setPlayerPose(0,.1);advance(g,.5,60);g.phase='playing';
 g.ball={x:0,y:2.88,z:.5,vx:0,vy:.2,vz:0,spinTop:0,spinSide:0,rotation:0};
 g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player']};
 for(let frame=0;frame<12&&g.hits===0;frame++){
  for(let part=0;part<parts;part++)g.setPlayerPose(0,g.playerTargetZ+.1/parts);
  g.step(1/60);
 }
 const hit=events.find(e=>e.type==='hit');assert(hit);return hit;
}
const batches=[1,4,8,16].map(batchedMotion);
for(const hit of batches){assert(Math.abs(hit.speed-batches[0].speed)<1e-6);assert(Math.abs(hit.powerMotionZ-batches[0].powerMotionZ)<1e-6);}
console.log('PASS: splitting mouse movement into multiple same-frame events preserves return strength.');
