/* Regression: a preparatory raise must not turn a real down-cut into topspin. */
const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
function advance(g,seconds,fps){let remaining=seconds;while(remaining>1e-9){const dt=Math.min(1/fps,remaining);g.step(dt);remaining-=dt;}}
function raisedThenCut(fps){
  const events=[],g=new Game({assisted:true,random:()=>.5,onEvent:event=>events.push(event)});
  g.setPlayerPose(0,.4);advance(g,.125,fps);
  g.setPlayerPose(0,.65);advance(g,1/30,fps);
  assert(g.playerVelocityZ>0,'preparatory raise has positive recent velocity');
  // The already-bounced incoming ball reaches the paddle as the down-cut starts.
  g.phase='playing';g.ball={x:0,y:2.88,z:.59,vx:0,vy:1,vz:0,spinTop:0,spinSide:0,rotation:0};
  g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player'],spinTop:0,spinSide:0,spin:'flat'};
  g.setPlayerPose(0,.25);advance(g,1/30,fps);
  const hit=events.find(e=>e.type==='hit'&&e.side==='player');
  assert(hit,`down-cut should contact the ball at ${fps} fps`);
  assert(hit.motionZ<0,`preparatory raise contaminated contact velocity at ${fps}: ${hit.motionZ}`);
  assert(hit.spinTop<-.12,`real down-cut must produce backspin at ${fps}: ${hit.spinTop}`);
  return hit;
}
const cuts=[30,60,120,144,240].map(raisedThenCut);
for(const cut of cuts)assert(Math.abs(cut.spinTop-cuts[0].spinTop)<.04,'frame-rate-stable chop strength');
console.log('PASS: raise-then-cut returns produce backspin from actual contact velocity at 30–240 fps.');

// Keep aim, ordinary errors and dive selection neutral. Change only whether
// the receiver correctly reads the incoming backspin, then simulate the flight.
function backspinReception(profile,response,fps){
  const draws=[.5,...(profile==='wang'?[.5]:[]),.5,.5,response==='lift'?0:1,.5];
  const events=[],g=new Game({assisted:true,opponentProfile:profile,random:()=>draws.shift()??.5,onEvent:e=>events.push(e)});
  g.phase='playing';g.ball={x:0,y:-.14,z:.4,vx:0,vy:-3,vz:0,spinTop:-.5,spinSide:0,rotation:0};
  g.returnBall('opponent');
  const hit=events.find(e=>e.type==='hit');
  assert.equal(hit.backspinResponse,response,profile);
  if(response==='lift')assert(hit.brushTop>=Math.abs(hit.incomingTop)*.75,'successful read must produce an actual lifting stroke');
  else assert(hit.brushTop<=.04,'misread cannot secretly receive full lifting compensation');
  let elapsed=0;
  while(g.phase==='playing'&&g.hits===1&&elapsed<2){g.step(1/fps);elapsed+=1/fps;}
  if(response==='misread'){
    assert.equal(g.pointReason,'net',`${profile} should net an unlifted heavy-backspin return`);
    assert.equal(g.scores.player,1);
    assert(events.some(e=>e.type==='net'),'score follows a physical net collision');
  }else{
    assert(events.some(e=>e.type==='bounce'&&e.side==='player'),`${profile} can return a correctly read chop`);
    assert(!events.some(e=>e.type==='net'),'a successful lift should clear the net');
  }
}
for(const profile of ['malong','wang','xuxin'])for(const fps of [30,60,120,144,240])for(const response of ['lift','misread'])backspinReception(profile,response,fps);
console.log('PASS: all three opponents can lift a read chop or physically net a misread chop; backspin is not an automatic point.');
