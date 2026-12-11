const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
function backhand({fps=240,spinTop=.3,z=.4,x=.1,random=()=>.5}={}){
  const events=[],path=[];
  const g=new Game({opponentProfile:'ovtcharov',random,onEvent:e=>events.push(e)});
  g.phase='playing';g.ball={x,y:-.14,z,vx:0,vy:-3,vz:-.3,spinTop,spinSide:.3,rotation:0};
  g.returnBall('opponent');const contact=events.find(e=>e.type==='hit');
  for(let frame=0;frame<fps*2&&g.phase==='playing';frame++){
    if(events.some(e=>e.type==='bounce'&&e.side==='player'))break;
    path.push({...g.ball});g.step(1/fps);
  }
  return {g,events,path,contact,bounce:events.find(e=>e.type==='bounce'&&e.side==='player')};
}
for(const fps of rates)for(const z of [.25,.4,.65]){
  const rip=backhand({fps,z}),loop=backhand({fps,z,spinTop:-.55});
  assert.equal(rip.contact.strokeType,'backhand-rip');assert.equal(loop.contact.strokeType,'backhand-loop');
  for(const shot of [rip,loop]){
    assert(shot.bounce,'both backhand strokes finish a complete legal flight');
    assert(!shot.events.some(e=>e.type==='net'||e.type==='point'));
    assert(Math.abs(shot.bounce.x)<.76&&Math.abs(shot.bounce.y-2.43)<.025);
    assert(shot.contact.motionZ>1.8,'contact supplies a real brush signal for sound and animation');
    assert(shot.contact.speed>6.3,'both backhand strokes are fast');
  }
  assert(rip.contact.speed>loop.contact.speed*1.15,'compact rip has distinctly higher ball speed');
  assert(loop.contact.spinTop>rip.contact.spinTop*1.8,'upward loop has distinctly heavier topspin');
  assert(loop.contact.motionZ>rip.contact.motionZ*1.3,'loop animation receives the longer upward brush');
  assert(loop.path.length>rip.path.length,'loop creates a longer, more arcing flight');
}
for(const fps of rates){
  const low=backhand({fps,z:.12});assert.equal(low.contact.strokeType,'backhand-loop');assert(low.bounce,'low balls need lift even without chop');
  const forehand=backhand({fps,x:-.2});assert(!['backhand-rip','backhand-loop'].includes(forehand.contact.strokeType),'right-hand forehand-side contact does not pretend to be a backhand');
}

// Start before the incoming table bounce, let the finite AI paddle meet the
// ball at its real receiving line, then follow the entire outgoing stroke.
for(const fps of rates)for(const spinTop of [-.6,.3]){
  const events=[],g=new Game({opponentProfile:'ovtcharov',random:()=>.5,onEvent:e=>events.push(e)});
  g.phase='playing';g.ball={x:0,y:1.4,z:.4,vx:0,vy:-3,vz:-.5,spinTop,spinSide:0,rotation:0};
  g.shot={side:'player',receiver:'opponent',serve:false,bounceCount:0,expected:['opponent']};
  for(let frame=0;frame<fps*2&&g.phase==='playing';frame++){
    if(events.some(e=>e.type==='bounce'&&e.side==='player'))break;g.step(1/fps);
  }
  assert.equal(events[0].type,'bounce');assert.equal(events[0].side,'opponent');
  const hit=events.find(e=>e.type==='hit');
  assert.equal(hit?.strokeType,spinTop<0?'backhand-loop':'backhand-rip');
  assert.equal(hit.y,Game.constants.far,'real collision triggers the special stroke');
  assert(events.some(e=>e.type==='bounce'&&e.side==='player'),'live backhand makes a legal return');
}

// A strong cut still needs a correct read and lift. Numerical aiming is never
// allowed to repair the low launch from a misread quick drive.
for(const fps of rates){
  const read=backhand({fps,spinTop:-1.4,random:()=>.2});
  assert.equal(read.contact.backspinResponse,'lift');assert.equal(read.contact.strokeType,'backhand-loop');assert(read.bounce);
  const missed=backhand({fps,spinTop:-1.4,random:()=>.99});
  assert.equal(missed.contact.backspinResponse,'misread');assert.equal(missed.contact.strokeType,'backhand-rip');
  assert(!missed.bounce);assert(['net','wrong-half'].includes(missed.g.pointReason));
}
let seed=1921;const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
let legal=0,errors=0;
for(let i=0;i<200;i++){
  const shot=backhand({fps:120,spinTop:i%2?-.4:.3,random});
  if(shot.bounce)legal++;else errors++;
}
assert(legal>145&&errors>8&&errors<55,'fast backhands preserve finite skill and real misses');
console.log('PASS: Ovtcharov fast backhand rip and heavier upward loop, sensible hand/height/spin selection, complete legal flights and live receiving collisions, distinct speed/spin, and physical heavy-chop misreads at 30–240 fps.');
