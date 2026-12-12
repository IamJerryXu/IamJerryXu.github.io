const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
function play({view='overview',fps=120,vx=0,vz=0,by=2.7,bz=.28,x=.23,top=.2,rise=.36,mode='backhand'}={}){
 const events=[],g=new Game({assisted:true,view,random:()=>.5,onEvent:e=>events.push(e)});g.setGrip(mode);
 const p=g.project(x,by,bz),pose=g.unprojectPaddle(p.x,p.y);
 const steps=Math.ceil(fps*.08);
 g.setPlayerPose(pose.x-steps*vx/fps,pose.z-steps*vz/fps);
 for(let i=0;i<130;i++)g.step(1/240);
 for(let i=0;i<steps;i++){g.setPlayerPose(g.playerTarget+vx/fps,g.playerTargetZ+vz/fps);g.step(1/fps);}
 g.phase='playing';g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player']};
 Object.assign(g.ball,{x,y:by,z:bz,vy:2,vz:rise,vx:0,spinTop:top});
 g.setPlayerPose(g.playerTarget+vx/fps,g.playerTargetZ+vz/fps);
 let net=0;
 for(let i=0;i<360&&g.hits<=1&&g.phase==='playing';i++){g.step(1/240);if(g.ball.y>=1.37)net=g.ball.z;}

 return {g,events,net};
}

for(const view of ['overview','first-person'])for(const fps of [30,60,120,144,240]){
  const hit=opts=>{
    const {events,net}=play({...opts,view,fps});
    const [strike,bounce]=events;
    assert.equal(strike.type,'hit');
    assert.equal(strike.hand,opts.mode==='forehand'?'forehand':'backhand');
    assert.equal(bounce.type,'bounce');
    assert.equal(bounce.side,'opponent');
    assert(net>Game.constants.netHeight);
    return {strike,bounce,net};
  };
  const short={by:1.94,bz:.19,top:-.62,vx:1.6,vz:1.4};
  const inside=hit(short),outside=hit({...short,vx:-1.6});
  for(const shot of [inside,outside]){
    assert.equal(shot.strike.strokeType,'banana-flick');
    assert(shot.strike.spinTop>.8&&Math.abs(shot.strike.spinSide)>1);
    assert(shot.net<.46,'a short flick must not balloon into a lob');
  }
  assert(inside.strike.spinSide*outside.strike.spinSide<0);
  assert.notEqual(hit({...short,mode:'forehand'}).strike.strokeType,'banana-flick');
  assert.notEqual(hit({...short,vx:0}).strike.strokeType,'banana-flick');
  const swing={vx:1.4,vz:2.4};
  const rip=hit(swing),loop=hit({...swing,top:-.54});
  assert.equal(rip.strike.strokeType,'backhand-rip');
  assert.equal(loop.strike.strokeType,'backhand-loop');
  assert(rip.strike.speed>loop.strike.speed+.4&&rip.net<loop.net-.06);
  assert(rip.strike.spinTop>0&&loop.strike.spinTop>rip.strike.spinTop);
  assert.notEqual(hit({...swing,mode:'forehand'}).strike.strokeType,'backhand-rip');
  assert.notEqual(hit({...swing,rise:-1.1}).strike.strokeType,'backhand-rip');
  assert.equal(hit({vz:-.5}).strike.strokeType,'short-push');
  assert.equal(hit({vz:-1.5}).strike.strokeType,'long-push');
  const chop=hit({vz:-3.2});
  assert.equal(chop.strike.strokeType,'chop');assert(chop.strike.spinTop<-1.35);
}
console.log('PASS: actual swept backhand contacts, legal landings, brush direction, spin, net clearance and forehand exclusions in both cameras at 30–240 fps.');

// Split a tiny movement into many events at the same simulation time.
// Include the case where a horizontal mouse sample just preceded it.
function swipe(pixels,parts=1,previous=false,gain=1){
  const g=new Game({assisted:true});g.swingGain=gain;g.setPlayerPose(0,.4);
  for(let i=0;i<60;i++)g.step(1/120);
  if(previous){g.setPlayerPose(.001,.4);g.step(1/240);}
  Object.assign(g.ball,{x:0,y:2.88,z:.4,vy:2,vz:0});
  g.phase='playing';g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player']};
  for(let i=0;i<parts;i++)g.setPlayerPose(0,g.playerTargetZ+g.paddleInputDelta(0,-pixels*.6/parts).z);
  g.step(1/240);
  return {...g.lastContact,forward:-g.ball.vy};
}
for(const previous of [false,true])for(const parts of [1,4,16]){
  const slow=swipe(12,parts,previous),fast=swipe(60,parts,previous);
  assert(swipe(12,parts,previous,.7).forward<slow.forward);
  assert(slow.forward<3.8&&fast.forward>6.5);
  assert.equal(swipe(-10,parts,previous).strokeType,'short-push');
  assert.equal(swipe(-30,parts,previous).strokeType,'chop');
}
console.log('PASS: gentle swipes, coalesced inputs, short pushes and full attacks stay separated.');
