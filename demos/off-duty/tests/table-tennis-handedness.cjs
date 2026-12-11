const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
const handedness={malong:'right',wang:'left',xuxin:'left',joo:'right',ovtcharov:'right',zhang:'right'};
function incoming({profile,fps=240,x,stance=0,short=false,spinTop=.3}={}){
  const events=[],poses=[];let atContact;
  const g=new Game({opponentProfile:profile,random:()=>.5,onEvent:e=>{
    events.push(e);if(e.type==='hit'&&e.side==='opponent')atContact={stance:g.opponentStanceX,paddle:g.opponentX,hand:g.opponentHand};
  }});
  g.phase='playing';g.opponentX=g.opponentTarget=g.opponentStanceX=stance;
  g.ball={x,y:short?1.5:1.4,z:short?.3:.4,vx:0,vy:short?-1.5:-3,vz:short?-.3:-.5,spinTop:short?0:spinTop,spinSide:0,rotation:0};
  g.shot={side:'player',receiver:'opponent',serve:false,bounceCount:0,expected:['opponent']};
  for(let frame=0;frame<fps*3&&g.phase==='playing';frame++){
    if(events.some(e=>e.type==='bounce'&&e.side==='player'))break;
    const before=g.opponentStanceX;g.step(1/fps);
    assert(Math.abs(g.opponentStanceX-before)<=Game.opponents[profile].move*.8/fps+1e-8,'stance changes at a finite walking speed');
    poses.push({stance:g.opponentStanceX,paddle:g.opponentX,hand:g.opponentHand});
  }
  const hit=events.find(e=>e.type==='hit'&&e.side==='opponent');
  assert(hit,`${profile} receives the real incoming ball`);
  assert.equal(events[0].type,'bounce');assert.equal(events[0].side,'opponent');
  assert(events.some(e=>e.type==='bounce'&&e.side==='player'),`${profile} makes a legal return after choosing the hand`);
  assert.equal(hit.handedness,handedness[profile]);assert.equal(atContact.hand,hit.hand);
  const relative=(hit.x-atContact.stance)*(handedness[profile]==='left'?-1:1);
  assert.equal(hit.hand,relative>=-.04?'backhand':'forehand','contact hand follows the real ball relative to body stance');
  assert(poses.some(p=>Math.abs(p.paddle-p.stance)>.08),'body stance is distinct from the tracking racket centre');
  assert.equal(g.lastContact.hand,hit.hand);
  return {g,hit,poses,atContact};
}
for(const profile of Object.keys(handedness))for(const fps of rates){
  const left=incoming({profile,fps,x:-.36}),right=incoming({profile,fps,x:.36});
  const mirror=handedness[profile]==='left';
  assert.equal(left.hit.hand,mirror?'backhand':'forehand');
  assert.equal(right.hit.hand,mirror?'forehand':'backhand');
  assert(Math.abs(left.atContact.paddle-left.hit.x)<.04&&Math.abs(right.atContact.paddle-right.hit.x)<.04,'both rackets can track the ball centre without collapsing hand selection');
  if(profile==='joo')assert.equal(left.hit.strokeType,'chop','defensive stroke meaning remains independent of hand');
  if(profile==='ovtcharov'){
    assert.equal(left.hit.strokeType,'forehand-drive');assert.equal(right.hit.strokeType,'backhand-rip');
    assert(right.hit.speed>left.hit.speed*1.25,'backhand speciality is stronger than the ordinary forehand');
  }
  if(['malong','wang','xuxin'].includes(profile)){
    assert.notEqual(left.hit.spinSide,right.hit.spinSide,'normal forehand/backhand also changes the physical brush');
  }
}
// The same central ball requires opposite hands when the player has moved to
// opposite sides. A fixed court-half label cannot satisfy this comparison.
for(const profile of Object.keys(handedness))for(const stance of [-.42,.42]){
  const result=incoming({profile,x:0,stance});
  const expected=stance*(handedness[profile]==='left'?-1:1)>0?'forehand':'backhand';
  assert.equal(result.hit.hand,expected,`${profile}: current body position changes the appropriate hand`);
}
for(const fps of rates){
  const fore=incoming({profile:'zhang',fps,x:-.35,short:true});
  const back=incoming({profile:'zhang',fps,x:.35,short:true});
  assert.equal(fore.hit.hand,'forehand');assert.equal(fore.hit.strokeType,'loop');
  assert.equal(back.hit.hand,'backhand');assert.equal(back.hit.strokeType,'banana-flick');
  assert(Math.abs(back.hit.spinSide)>Math.abs(fore.hit.spinSide)*1.3,'banana wrist brush is stronger than a normal short forehand');
  const long=incoming({profile:'zhang',fps,x:.35});
  assert.equal(long.hit.hand,'backhand');assert.equal(long.hit.strokeType,'drive','deep backhands do not automatically banana-flick');
  const foreLoop=incoming({profile:'ovtcharov',fps,x:-.36,spinTop:-.6});
  const backLoop=incoming({profile:'ovtcharov',fps,x:.36,spinTop:-.6});
  assert.equal(foreLoop.hit.strokeType,'forehand-loop');assert.equal(backLoop.hit.strokeType,'backhand-loop');
  assert(backLoop.hit.spinTop>foreLoop.hit.spinTop,'the strong backhand loop is distinct from an ordinary forehand loop');
}
// Human handedness only describes the visible stroke. It must never change
// the existing motion-driven spin or power calculations.
function playerContact({x=0,motionX=0,incomingVX=0,lastHand='forehand'}={}){
  const g=new Game({assisted:true,random:()=>.5});g.phase='playing';g.playerHand=lastHand;
  g.playerX=g.playerTarget=x;g._heightAssist=false;g._lastPoseTime=g.time;
  Object.assign(g.ball,{x,y:2.8,z:.4,vx:incomingVX,vy:3,spinTop:0,spinSide:0});
  g.returnBall('player',{x:motionX,z:1.2,powerZ:1.2});return g;
}
for(const [x,expected] of [[-.4,'forehand'],[.4,'backhand']]){
  const g=playerContact({x});assert.equal(g.lastContact.hand,expected);assert.equal(g.lastContact.handedness,'left');
  assert.equal(g.playerHand,expected);
}
for(const previous of ['forehand','backhand']){
  const stable=playerContact({lastHand:previous,motionX:.02,incomingVX:.04});
  assert.equal(stable.playerHand,previous,'quiet middle contact retains the previous hand');
}
assert.equal(playerContact({motionX:1.2,lastHand:'backhand'}).playerHand,'forehand');
assert.equal(playerContact({motionX:-1.2,lastHand:'forehand'}).playerHand,'backhand');
assert.equal(playerContact({incomingVX:.8}).playerHand,'backhand');
assert.equal(playerContact({incomingVX:-.8,lastHand:'backhand'}).playerHand,'forehand');
assert.equal(playerContact({motionX:1.2,incomingVX:1}).playerHand,'forehand','actual swing takes priority over central incoming drift');
const fore=playerContact({lastHand:'forehand'}),back=playerContact({lastHand:'backhand'});
assert.notEqual(fore.lastContact.hand,back.lastContact.hand);
for(const key of ['vx','vy','vz','spinTop','spinSide'])assert.equal(fore.ball[key],back.ball[key],'hand metadata must not alter human ball physics');
console.log('PASS: all six opponents use real forehand/backhand body geometry and mirrored left-handed profiles at 30–240 fps; Zhang/Ovt specialties remain conditional; the left-handed human uses screen side and stable central swing cues without changing ball physics.');

// Preparation follows the left-handed side before the next ball is struck.
{const g=new Game({assisted:true});for(const [x,hand] of [[-.5,'forehand'],[.5,'backhand']]){g.setPlayerPose(x,.4);for(let i=0;i<60;i++)g.step(1/240);assert.equal(g.playerHand,hand);}}
