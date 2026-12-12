const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const advance=(g,seconds,fps=240)=>{let left=seconds;while(left>1e-9){const dt=Math.min(1/fps,left);g.step(dt);left-=dt;}};
// Stroke-control fixtures need a neutral incoming ball, independent of Wang's hook serve.
function neutralServe(g){const profile=g.opponentProfile;g.setOpponent('malong');g.serve();g.setOpponent(profile);}
function firstHit(x=0,z=0,speed=1){let events=[],g=new Game({random:()=>.5,onEvent:e=>events.push(e)});neutralServe(g);let start;for(let i=0;i<600&&g.hits<1&&g.phase==='playing';i++){if(g.ball.y>2.55&&g.shot.bounceCount===2){start??=g.time;const f=Math.min(1,(g.time-start)/(.1/speed));g.setPlayerPose(x*f,.4+z*f);}g.step(1/240);}assert.equal(g.phase,'playing');assert.equal(g.hits,1);return {g,events};}
let {g:flat,events}=firstHit();assert.equal(typeof flat.setSpin,'undefined');assert.equal(flat.selectedSpin,undefined);
assert.deepEqual(events.slice(0,4).map(e=>[e.type,e.side]),[['serve','opponent'],['bounce','opponent'],['bounce','player'],['hit','player']]);assert.equal(flat.ball.spinTop,0);assert.equal(flat.ball.spinSide,0);
const up=firstHit(0,.12).g,down=firstHit(0,-.12).g,right=firstHit(.12,0).g,left=firstHit(-.12,0).g,mixed=firstHit(.08,.08).g;
assert(up.ball.spinTop>.4);assert(down.ball.spinTop<-.4);assert(right.ball.spinSide>.3);assert(left.ball.spinSide<-.3);assert(mixed.ball.spinTop>.2&&mixed.ball.spinSide>.2);assert.equal(mixed.ball.spinMode,'top-right');
const gentle=firstHit(0,.04).g;assert(gentle.ball.spinTop<up.ball.spinTop*.5);
// Identical return geometry: trajectories change continuously through Magnus force.
const snapshot=(g)=>({z:g.ball.z,vz:g.ball.vz,vy:g.ball.vy,vx:g.ball.vx});
const a=snapshot(up),d=snapshot(down),r=snapshot(right),l=snapshot(left);advance(up,.05);advance(down,.05);advance(right,.05);advance(left,.05);
assert(up.ball.vz-a.vz<down.ball.vz-d.vz);assert(right.ball.vx>r.vx);assert(left.ball.vx<l.vx);
// Early hand motion must not leak into a much later, stationary contact.
let stopped=new Game({random:()=>.5});neutralServe(stopped);advance(stopped,.25);stopped.setPlayerPose(.02,.48);advance(stopped,.3);assert.equal(stopped.playerVelocity,0);assert.equal(stopped.playerVelocityZ,0);advance(stopped,.6);assert.equal(stopped.lastContact.spinTop,0);assert.equal(stopped.lastContact.spinSide,0);
let cancelled=new Game({random:()=>.5});cancelled.setPlayerPose(.3,.65);advance(cancelled,.025);assert(cancelled.playerVelocityZ>0);cancelled.resetPaddleMotion();assert.equal(cancelled.playerVelocityZ,0);assert.equal(cancelled.playerVelocity,0);const pose=[cancelled.playerX,cancelled.playerZ];advance(cancelled,.15);assert.deepEqual([cancelled.playerX,cancelled.playerZ],pose);
// Reversing the paddle before contact uses the new brush, not the earlier one.
let reverse=new Game({random:()=>.5});neutralServe(reverse);advance(reverse,.85);reverse.setPlayerPose(.14,.4);advance(reverse,.13);reverse.setPlayerPose(-.06,.4);advance(reverse,.08);assert(reverse.lastContact.spinSide<-.7);
// Actual surface collisions change forward speed with signed top/back spin.
function bounceRatio(direction){const g=firstHit(0,direction*.12).g;let previous;while(g.phase==='playing'&&g.shot.bounceCount===0){previous=Math.abs(g.ball.vy);g.step(1/240);}assert.equal(g.shot.bounceCount,1);return Math.abs(g.ball.vy)/previous;}
assert(bounceRatio(1)>1.02);assert(bounceRatio(-1)<.98);
// Same timestamped input sequence, different rendering-frame divisions.
function frameTrial(fps){let g=new Game({random:()=>.5});neutralServe(g);advance(g,.99,fps);g.setPlayerPose(.08,.5);advance(g,.10,fps);assert(g.lastContact);return g;}
const frames=[30,60,120,144].map(frameTrial);for(const g of frames){assert(Math.abs(g.lastContact.spinTop-frames[0].lastContact.spinTop)<.025);assert(Math.abs(g.lastContact.spinSide-frames[0].lastContact.spinSide)<.025);}
// Legal stationary rally remains playable, but height is no longer ignored.
let rally=new Game({random:()=>.5});neutralServe(rally);advance(rally,12);assert.equal(rally.phase,'playing');assert(rally.hits>=12);
let heightMiss=new Game({random:()=>.5});heightMiss.setPlayerPose(0,.85);neutralServe(heightMiss);advance(heightMiss,2);assert.equal(heightMiss.pointReason,'miss');assert.equal(heightMiss.scores.opponent,1);
function fixture(ball,shot){let g=new Game();g.phase='playing';g.ball={rotation:0,spinMode:'flat',spinTop:0,spinSide:0,...ball};g.shot=shot;return g;}
const shot={side:'player',receiver:'opponent',serve:false,bounceCount:0,expected:['opponent'],spin:'flat',spinTop:0,spinSide:0};
let net=fixture({x:0,y:1.4,z:.1,vx:0,vy:-3,vz:0},{...shot});net.step(.03);assert.equal(net.pointReason,'net');assert.equal(net.scores.opponent,1);
let out=fixture({x:.9,y:.5,z:.01,vx:0,vy:-1,vz:-1},{...shot});out.step(.03);assert.equal(out.pointReason,'out');assert.equal(out.scores.opponent,1);
let double=fixture({x:0,y:.5,z:.01,vx:0,vy:-.1,vz:-1},{...shot,bounceCount:1});double.step(.03);assert.equal(double.pointReason,'double-bounce');assert.equal(double.scores.player,1);
// Eleven-point games require a two-point margin. Both starting-server modes
// keep two serves per turn until 10-all, then alternate after every point.
for(const assisted of [false,true]){
  const score=new Game({assisted}),first=assisted?'player':'opponent',second=assisted?'opponent':'player';
  for(const [player,opponent,server] of [
    [0,0,first],[1,0,first],[1,1,second],[2,1,second],[2,2,first],
    [4,4,first],[5,4,first],[5,5,second],[9,8,first],[9,9,second],
    [10,9,second],[9,10,second],[10,10,first],[11,10,second],
    [10,11,second],[11,11,first],[12,11,second],[11,12,second],[12,12,first]
  ]){
    score.scores={player,opponent};
    assert.equal(score.serverForScore(),server,`server at ${player}:${opponent}, assisted=${assisted}`);
  }
  for(const winner of ['player','opponent']){
    const loser=winner==='player'?'opponent':'player';
    for(const [before,against,finished] of [[4,0,false],[5,4,false],[9,0,false],[10,0,true],[10,9,true],[10,10,false],[11,11,false],[11,10,true],[12,12,false],[13,12,true]]){
      score.reset();score.scores={[winner]:before,[loser]:against};score.phase='playing';
      score.award(winner,'miss');
      assert.equal(score.scores[winner],before+1);
      assert.equal(score.phase,finished?'finished':'point',`${winner} at ${before+1}:${against}`);
      assert.equal(score.winner,winner);assert.equal(score.lastEvent.finished,finished);
      assert.equal(score.server,score.serverForScore());
      if(finished){
        assert.equal(score.serve(),false);assert.equal(score.toss(),false);
        score.award(loser,'miss');assert.equal(score.scores[loser],against);
      }else assert.equal(score.serve(),true);
    }
  }
  score.reset();score.scores={player:9,opponent:9};
  for(const [winner,server,finished] of [
    ['player',second,false],['opponent',first,false],['player',second,false],
    ['opponent',first,false],['opponent',second,false],['opponent',first,true]
  ]){
    score.phase='playing';score.award(winner,'miss');
    assert.equal(score.server,server);assert.equal(score.lastEvent.finished,finished);
  }
  assert.deepEqual(score.scores,{player:11,opponent:13});assert.equal(score.phase,'finished');
  score.reset();assert.deepEqual(score.scores,{player:0,opponent:0});assert.equal(score.server,first);assert.equal(score.phase,'ready');
}
console.log('PASS: eleven-point win-by-two for either side; no early finish; two serves before 10-all; every-point serving after deuce; extended deuce; finished-game guard and reset in both control modes.');
console.log('PASS: actual up/down/left/right/mixed paddle-motion spin; strength; no stationary/cancelled residual; 30/60/120/144fps consistency; physical curve; legal serve/rallies; height miss; net/out/double bounce; scoring.');
console.log('First-hit spin values:',{up:firstHit(0,.12).g.lastContact.spinTop,down:firstHit(0,-.12).g.lastContact.spinTop,right:firstHit(.12,0).g.lastContact.spinSide,mixed:firstHit(.08,.08).g.lastContact});

// The return-control fixtures begin with the deterministic legacy opponent serve.
function incomingServe(g){const assisted=g.assisted;g.assisted=false;neutralServe(g);g.assisted=assisted;}
// Casual horizontal input tracks height, but its automatic movement adds no spin.
function assistedHit({height=.4,direction=0,fps=240}={}){
  const g=new Game({assisted:true,random:()=>.5});
  g.setPlayerPose(0,height);advance(g,.3);g.setPlayerTarget(-.094*direction);incomingServe(g);
  let start;
  for(let i=0;i<fps*2&&g.phase==='playing'&&!g.lastContact;i++){
    if(direction&&g.ball.y>2.12){start??=g.time;const fraction=Math.min(1,(g.time-start)/.18);g.setPlayerTarget(direction*(-.094+.188*fraction));}
    g.step(1/fps);
  }
  assert(g.lastContact,'horizontal control should reach the incoming ball');
  assert.equal(g.lastContact.side,'player');assert.equal(g.lastContact.spinTop,0);assert.equal(g.lastContact.motionZ,0);
  return g;
}
for(const height of [.08,.4,.85]){const g=assistedHit({height});assert(g.playerZ>.2&&g.playerZ<.5);}
for(const fps of [30,60,120,144,240])for(const direction of [-1,1]){
  const g=assistedHit({direction,fps});assert(g.lastContact.spinSide*direction>.2);
}
let casualRally=new Game({assisted:true,random:()=>.5});incomingServe(casualRally);advance(casualRally,12);assert.equal(casualRally.phase,'playing');assert(casualRally.hits>=12);
let casualMiss=new Game({assisted:true,random:()=>.5});casualMiss.setPlayerTarget(.92);incomingServe(casualMiss);advance(casualMiss,1.3);assert.equal(casualMiss.pointReason,'miss');assert.equal(casualMiss.hits,0);
const incoming={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player'],spin:'flat',spinTop:0,spinSide:0};
function assistedFixture(ball,shot=incoming){const g=fixture(ball,{...shot,expected:[...shot.expected]});g.assisted=true;g.setPlayerTarget(0);return g;}
// Screen overlap alone is insufficient: both near-table distance and a legal
// first bounce are mandatory. There is no attraction or remote interception.
let farOverlap=assistedFixture({x:0,y:2.2,z:.04,vx:0,vy:1,vz:1});advance(farOverlap,.02);assert.equal(farOverlap.hits,0);assert.equal(farOverlap.phase,'playing');
let noBounce=assistedFixture({x:0,y:2.6,z:.3,vx:0,vy:1,vz:1},{...incoming,bounceCount:0});advance(noBounce,.04);assert.equal(noBounce.hits,0);
// A genuine visible sweep still counts after the old fixed y=2.88 hit plane.
let late=assistedFixture({x:0,y:2.95,z:.4,vx:0,vy:2,vz:0});late.playerX=late.playerTarget=.3;late._motionHistory=[{time:0,x:.3,z:.4}];late.setPlayerTarget(0);advance(late,.05);assert.equal(late.hits,1);assert(late.lastContact.spinSide<0);
// Switching to manual brushing drops assisted height history, while a new
// deliberate vertical stroke still produces signed topspin/backspin.
// Compare a continuing 0.9 m/s brush with the same motion stopped at
// 50 ms. Perspective shifts screen overlap later on this incoming serve.
for(const direction of [-1,1])for(const stopEarly of [false,true]){
  let manual=new Game({assisted:true,random:()=>.5});incomingServe(manual);advance(manual,.79);
  const x=manual.playerX,z=manual.playerZ;manual.setPlayerPose(x,z);
  assert.equal(manual._heightAssist,false);assert.equal(manual.playerVelocityZ,0);
  assert(manual._motionHistory.every(sample=>sample.z===z));
  for(let i=0;i<80&&!manual.lastContact&&manual.phase==='playing';i++){manual.setPlayerPose(0,z+direction*.9*(stopEarly?Math.min(i,12):i)/240);manual.step(1/240);}
  assert(manual.lastContact);
  if(stopEarly)assert.equal(manual.lastContact.spinTop,0);
  else assert(manual.lastContact.spinTop*direction>.1);
  manual.setPlayerTarget(0);assert.equal(manual._heightAssist,true);assert.equal(manual.playerVelocityZ,0);
}
console.log('PASS: assisted horizontal returns at 30/60/120/144/240fps; height recovery; no automatic topspin; deliberate brushing; visible late sweep; no remote/unbounced catch; edge misses; sustained rally.');
// Manual backswing has a larger range; automatic recovery must not add spin.
const wideStroke=new Game({assisted:true});
wideStroke.setPlayerPose(0,5);advance(wideStroke,.2);
assert(Math.abs(wideStroke.playerZ-Game.constants.manualMaxZ)<.001);
wideStroke.setPlayerPose(0,-5);advance(wideStroke,.2);
assert(Math.abs(wideStroke.playerZ-Game.constants.manualMinZ)<.001);
assert((Game.constants.manualMaxZ-Game.constants.manualMinZ)*85*(.72+.28*2.88/2.74)>170);
wideStroke.setPlayerTarget(0);advance(wideStroke,.3);
assert(Math.abs(wideStroke.playerZ-.4)<.001);assert.equal(wideStroke.playerVelocityZ,0);
console.log('PASS: expanded manual stroke limits and recovery without artificial spin.');

// Click launches a visible vertical toss, not the serve itself. A stationary
// paddle or distant gesture cannot turn the toss into an automatic serve.
let tossEvents=[],tossIdle=new Game({assisted:true,onEvent:e=>tossEvents.push(e)});
assert.equal(tossIdle.server,'player');assert(tossIdle.toss());assert.equal(tossIdle.phase,'tossing');assert(!tossIdle.toss());
advance(tossIdle,.25);assert(tossIdle.ball.z>.75);assert.equal(tossIdle.ball.vy,0);assert.equal(tossIdle.phase,'tossing');
advance(tossIdle,.7);assert.equal(tossIdle.phase,'ready');assert.equal(tossIdle.pointReason,'toss-miss');assert.deepEqual(tossIdle.scores,{player:0,opponent:0});
assert.deepEqual(tossEvents.map(e=>e.type),['toss','toss-miss']);assert(tossIdle.toss());tossIdle.reset();assert.equal(tossIdle.phase,'ready');assert.equal(tossIdle.server,'player');
function tossedServe(axis='x',direction=1,fps=240){
  const events=[],g=new Game({assisted:true,random:()=>.5,onEvent:e=>events.push(e)});
  if(axis==='z')g.setPlayerPose(0,direction>0?.35:.9);else g.setPlayerPose(-.14*direction,.4);advance(g,.2);
  g.toss();const tossedAt=g.time;
  for(let i=0;i<fps*2&&g.phase==='tossing';i++){
    const strokeAt=axis==='x'?.55:.47;
    if(g.time-tossedAt>strokeAt){
      const stroke=(g.time-tossedAt-strokeAt)*2;
      if(axis==='x')g.setPlayerPose(direction*(-.14+stroke),.4);
      else g.setPlayerPose(0,direction>0?.35+stroke:.9-stroke);
    }
    g.step(1/fps);
  }
  assert.equal(g.phase,'playing');const served=events.find(e=>e.type==='serve'&&e.side==='player');assert(served);
  assert(served[axis==='x'?'spinSide':'spinTop']*direction>.05,JSON.stringify({axis,direction,fps,served}));
  assert.equal(served[axis==='x'?'spinTop':'spinSide'],0);assert(Math.hypot(served.spinTop,served.spinSide)<=2.4+1e-9);
  const serveBall={...g.ball},serveShot={...g.shot,expected:[...g.shot.expected]};
  assert(g.ball.z>.24);assert(g.ball.vy<0);assert.deepEqual(g.shot.expected,['player','opponent']);
  assert(!g.toss());
  for(let i=0;i<fps*2&&g.phase==='playing'&&g.hits===0;i++)g.step(1/fps);
  assert.deepEqual(events.filter(e=>e.type==='bounce').slice(0,2).map(e=>e.side),['player','opponent']);
  assert.equal(events.find(e=>e.type==='hit')?.side,'opponent');return {g,events,served,serveBall,serveShot};
}
for(const fps of [30,60,120,144,240])for(const axis of ['x','z'])for(const direction of [-1,1])tossedServe(axis,direction,fps);
let tossAway=new Game({assisted:true});tossAway.toss();advance(tossAway,.4);tossAway.setPlayerPose(.92,.4);advance(tossAway,.5);assert.equal(tossAway.pointReason,'toss-miss');
let aiTossEvents=[],aiToss=new Game({assisted:true,random:()=>.5,onEvent:e=>aiTossEvents.push(e)});aiToss.scores.player=2;assert(aiToss.toss());assert.equal(aiToss.server,'opponent');advance(aiToss,.3);assert.equal(aiToss.phase,'tossing');advance(aiToss,.4);assert.equal(aiToss.phase,'playing');advance(aiToss,1);
assert.deepEqual(aiTossEvents.slice(0,4).map(e=>[e.type,e.side]),[['toss','opponent'],['serve','opponent'],['bounce','opponent'],['bounce','player']]);
console.log('PASS: visible click-to-toss; no stationary/distant auto-serve; retry/reset; four-direction real strokes at five frame rates; valid two-bounce serve; opponent toss and serve.');

// Spin belongs to the ball, not only to the last chosen player gesture.
function transfer(top=.8,side=.8,brushTop=0,brushSide=0,receiver='player'){
  const g=fixture({x:0,y:receiver==='player'?2.88:-.14,z:.4,vx:0,vy:receiver==='player'?3:-3,vz:0,spinTop:top,spinSide:side},{...incoming,receiver,side:otherSide(receiver)});
  g._lastPoseTime=0;g.playerVelocityZ=brushTop*2.1;g.playerVelocity=brushSide*2.8;g.returnBall(receiver);return g;
}
function otherSide(side){return side==='player'?'opponent':'player';}
const passive=transfer(),counter=transfer(.8,.8,.36,.44),reinforced=transfer(.8,.8,-.36,-.44);
assert(Math.abs(passive.ball.spinTop+.36)<1e-10);assert(Math.abs(passive.ball.spinSide+.44)<1e-10);
assert(Math.abs(counter.ball.spinTop)<1e-10);assert(Math.abs(counter.ball.spinSide)<1e-10);
assert(Math.abs(reinforced.ball.spinTop)>Math.abs(passive.ball.spinTop)*1.9);assert(Math.abs(reinforced.ball.spinSide)>Math.abs(passive.ball.spinSide)*1.9);
const aiFlat=transfer(0,0,0,0,'opponent'),aiRotating=transfer(.8,.8,0,0,'opponent');
assert(Math.abs(aiFlat.ball.spinTop)>.1);assert(Math.abs(aiFlat.ball.spinSide)>.05);
assert(Math.abs(aiFlat.ball.spinTop-aiRotating.ball.spinTop)>.05);assert(Math.abs(aiFlat.ball.spinSide-aiRotating.ball.spinSide)>.05);
let aiVariation=[];for(let i=0;i<4;i++){const g=transfer(0,0,0,0,'opponent');g.hits=i;g.ball.spinTop=g.ball.spinSide=0;g.returnBall('opponent');aiVariation.push(g.ball.spinTop);}
assert(aiVariation.some(v=>v<0)&&aiVariation.some(v=>v>0));
function airborne(top,side){const g=fixture({x:0,y:2.5,z:1,vx:0,vy:-3,vz:0,spinTop:top,spinSide:side},{...shot});advance(g,.3);return g.ball;}
assert(airborne(0,1).x-airborne(0,-1).x>.15);assert(airborne(-1,0).z-airborne(1,0).z>.14);
function spinBounce(top,side){const g=fixture({x:0,y:2,z:.01,vx:0,vy:3,vz:-1,spinTop:top,spinSide:side},{...incoming,bounceCount:0});advance(g,.02);assert.equal(g.shot.bounceCount,1);return g.ball;}
const bounceTop=spinBounce(.8,0),bounceBack=spinBounce(-.8,0),bounceRight=spinBounce(0,.8),bounceLeft=spinBounce(0,-.8);
assert(bounceTop.vy-bounceBack.vy>.7);assert(bounceBack.vz>bounceTop.vz);assert(bounceRight.vx-bounceLeft.vx>.3);
console.log('PASS: inherited spin survives passive returns; deliberate cancellation/reinforcement; AI compensates and alternates brushes; visible airborne curves and signed table-bounce changes.');

// Actual tossed serves carry signed rotation into flight and both real bounces.
for(const axis of ['x','z'])for(const direction of [-1,1]){
  const result=tossedServe(axis,direction),rotating=fixture({...result.serveBall},{...result.serveShot,expected:[...result.serveShot.expected]}),flat=fixture({...result.serveBall,spinTop:0,spinSide:0},{...result.serveShot,expected:[...result.serveShot.expected]});
  advance(rotating,.1);advance(flat,.1);
  if(axis==='x')assert((rotating.ball.vx-flat.ball.vx)*direction>.003);
  else assert((flat.ball.vz-rotating.ball.vz)*direction>.003);
  let before;
  while(rotating.phase==='playing'&&rotating.shot.bounceCount===0){before={...rotating.ball};rotating.step(1/240);}
  assert.equal(rotating.shot.bounceCount,1);
  if(axis==='x')assert((rotating.ball.vx-before.vx)*direction>.01);
  else assert((Math.abs(rotating.ball.vy)-Math.abs(before.vy))*direction>.01);
  assert.deepEqual(result.events.filter(e=>e.type==='bounce').slice(0,2).map(e=>e.side),['player','opponent']);
}
console.log('PASS: real four-direction toss serves have corresponding spin, airborne force and bounce changes, while both legal table bounces remain intact.');

// Opponent choice is durable, and each profile makes observably different shots.
let choice=new Game();assert.equal(choice.opponentProfile,'wang');assert(choice.setOpponent('xuxin'));choice.reset();assert.equal(choice.opponentProfile,'xuxin');assert.equal(choice.setOpponent('invalid'),false);assert.equal(choice.opponentProfile,'xuxin');
function aiShot(profile,random=()=>.5){const events=[],g=fixture({x:0,y:-.14,z:.4,vx:0,vy:-3,vz:0},{...shot,bounceCount:1});g.setOpponent(profile);g.random=random;g.onEvent=e=>events.push(e);g.returnBall('opponent');return {g,events};}
const dragon=aiShot('malong').g,wang=aiShot('wang').g,xu=aiShot('xuxin').g;
assert(dragon.lastContact.speed>wang.lastContact.speed);assert(Math.hypot(xu.ball.spinTop,xu.ball.spinSide)>Math.hypot(dragon.ball.spinTop,dragon.ball.spinSide)*1.8);
for(const [a,b] of [['malong','xuxin'],['xuxin','wang']]){
  const fast=aiShot(a).g,slow=aiShot(b).g;
  for(const g of [fast,slow]){g.opponentX=-.6;g.opponentTarget=.6;g.shot.receiver='opponent';g.aiDelay=1;g.movePaddles(.05);}
  assert(fast.opponentX>slow.opponentX);assert(Game.opponents[a].reaction<Game.opponents[b].reaction);
}
let sequence=[.5,.1,.5,.1,.9,.5],n=0;const diving=aiShot('wang',()=>sequence[n++]??.5);assert(diving.g.lastContact.dive);assert(diving.g.lastContact.power>wang.lastContact.power*1.3);assert.equal(diving.events[0].type,'opponent-action');assert.equal(diving.events[0].action,'dive');assert.equal(diving.events[1].type,'hit');
function seeded(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function mistakes(profile){const random=seeded(8293);let errors=0,dives=0;for(let i=0;i<240;i++){
  const {g}=aiShot(profile,random);if(g.lastContact.dive)dives++;
  while(g.phase==='playing'&&g.shot.bounceCount===0)g.step(1/240);
  if(g.phase!=='playing')errors++;
}return {errors,dives};}
const errorStats={malong:mistakes('malong'),wang:mistakes('wang'),xuxin:mistakes('xuxin')};
assert(errorStats.malong.errors>0&&errorStats.malong.errors<35);assert(errorStats.wang.errors>errorStats.malong.errors*2);assert(errorStats.wang.dives>20);assert.equal(errorStats.malong.dives,0);assert.equal(errorStats.xuxin.dives,0);
function poweredReturn(velocity){const g=fixture({x:0,y:2.88,z:.4,vx:0,vy:3,vz:0},{...incoming});g._lastPoseTime=0;g.playerVelocityZ=velocity;g.returnBall('player');return g;}
const powers=[0,.8,3].map(poweredReturn);assert(powers[0].lastContact.power<powers[1].lastContact.power&&powers[1].lastContact.power<powers[2].lastContact.power);assert(powers[0].lastContact.speed<powers[1].lastContact.speed&&powers[1].lastContact.speed<powers[2].lastContact.speed);
function poweredServe(velocity){const events=[],g=new Game({assisted:true,random:()=>.5,onEvent:e=>events.push(e)});g._heightAssist=false;g.phase='tossing';g.server='player';g.ball={x:0,y:2.88,z:.65,vx:0,vy:0,vz:-1,spinTop:0,spinSide:0,rotation:0};g._lastPoseTime=0;g.playerVelocityZ=velocity;g.strikeServe();while(g.phase==='playing'&&g.hits===0)g.step(1/240);assert.deepEqual(events.filter(e=>e.type==='bounce').slice(0,2).map(e=>e.side),['player','opponent']);return events.find(e=>e.type==='serve');}
const servePowers=[0,.8,3].map(poweredServe);assert(servePowers[0].power<servePowers[1].power&&servePowers[1].power<servePowers[2].power);assert(servePowers[0].speed<servePowers[1].speed&&servePowers[1].speed<servePowers[2].speed);
console.log('PASS: profile persistence, distinct movement/reaction/power/spin, probabilistic errors and dive event, forward-stroke return/serve speed, legal powered serves.',errorStats);


// Down-cut serves use contact-time paddle velocity rather than a diluted
// 60 ms average. The same real gesture works across render frame rates.
for(const fps of [30,60,120,144,240]){
  const cut=tossedServe('z',-1,fps);
  assert(cut.served.spinTop<-.5,`weak chop at ${fps}: ${cut.served.spinTop}`);
}
let lowCutEvents=[],lowCut=new Game({assisted:true,random:()=>.5,onEvent:e=>lowCutEvents.push(e)});
lowCut.setPlayerPose(0,.28);advance(lowCut,.2);lowCut.toss();const lowCutStart=lowCut.time;
while(lowCut.phase==='tossing'){
  const elapsed=lowCut.time-lowCutStart;
  if(elapsed>.7)lowCut.setPlayerPose(0,.28-(elapsed-.7)*2);
  lowCut.step(1/240);
}
const lowContact=lowCutEvents.find(e=>e.type==='serve');
assert(lowContact&&lowContact.z<.24&&lowContact.z>.14&&lowContact.spinTop<-.6);
// Holding the paddle still against a heavy backspin ball now hits the net;
// a deliberate upward brush clears it, with the same incoming trajectory.
for(const fps of [30,60,120,144,240]){
  const passiveCut=transfer(-.5,0),liftedCut=transfer(-.5,0,.55,0);
  const passiveEvents=[],liftedEvents=[];
  passiveCut.onEvent=e=>passiveEvents.push(e);liftedCut.onEvent=e=>liftedEvents.push(e);
  while(passiveCut.phase==='playing'&&passiveCut.hits===1)passiveCut.step(1/fps);
  while(liftedCut.phase==='playing'&&liftedCut.hits===1)liftedCut.step(1/fps);
  assert.equal(passiveCut.pointReason,'net');assert.equal(passiveCut.scores.opponent,1);
  assert(liftedEvents.some(e=>e.type==='bounce'&&e.side==='opponent'));
  assert(!liftedEvents.some(e=>e.type==='net'));
}
// A real Xu Xin chop survives flight and the bounce strongly enough to punish
// a passive block, instead of relying on an artificially placed spinning ball.
const xuCutEvents=[],xuCut=assistedFixture({x:0,y:-.14,z:.4,vx:0,vy:-3,vz:0,spinTop:0,spinSide:0,rotation:0},{...shot,bounceCount:1});
xuCut.setOpponent('xuxin');xuCut.random=()=>.5;xuCut.hits=2;xuCut.onEvent=e=>xuCutEvents.push(e);xuCut.returnBall('opponent');
advance(xuCut,1.4);assert.equal(xuCut.pointReason,'net');assert.equal(xuCut.scores.opponent,1);
assert(xuCutEvents.some(e=>e.type==='hit'&&e.side==='player'&&e.incomingTop<-.35));
console.log('PASS: strong real down-cut serves, low contact, heavy-backspin net error, upward-lift recovery, and Xu Xin chop through a full rally.');

// Contact follows the visible tilted paddle, including high balls and fast
// sweeps. Clear gaps and pre-bounce/remote overlaps remain misses above.
function visualFixture(kind){
  const g=assistedFixture({x:kind==='outside'?.32:kind==='tilted'?.094:0,y:kind==='sweep'?2.95:2.88,z:kind==='tilted'?.7:1.2,vx:0,vy:.1,vz:0,spinTop:0,spinSide:0,rotation:0});
  g._heightAssist=false;g.playerZ=g.playerTargetZ=kind==='tilted'?.4:1.2;
  g.playerX=kind==='sweep'?-.2:0;g.playerTarget=kind==='sweep'?.2:0;
  g._motionHistory=kind==='tilted'?[{time:-.06,x:.18,z:.28},{time:0,x:0,z:.4}]:[{time:0,x:g.playerX,z:g.playerZ}];
  g._lastPoseTime=0;return g;
}
for(const kind of ['high','tilted']){const g=visualFixture(kind);g.step(1/240);assert.equal(g.hits,1,kind);}
const visibleGap=visualFixture('outside');visibleGap.step(1/240);assert.equal(visibleGap.hits,0);
for(const fps of [30,60,120,144,240]){const sweep=visualFixture('sweep');advance(sweep,.05,fps);assert.equal(sweep.hits,1);}
console.log('PASS: high visible contacts, tilted-paddle tip, fast swept hits at five frame rates, and genuine gap misses.');

// A short late-reach window behind the end line should not award a miss while
// the drawn ball is still crossing the paddle. It still has a finite cutoff.
const behind=assistedFixture({x:0,y:3.18,z:.7,vx:0,vy:2,vz:0});
behind._heightAssist=false;behind.playerZ=behind.playerTargetZ=.4;
behind._motionHistory=[{time:0,x:0,z:.4}];behind.step(1/240);assert.equal(behind.hits,1);
const tooLate=assistedFixture({x:0,y:3.29,z:.7,vx:0,vy:2,vz:0});
tooLate._heightAssist=false;tooLate.playerZ=tooLate.playerTargetZ=.4;
advance(tooLate,.02);assert.equal(tooLate.hits,0);assert.equal(tooLate.pointReason,'miss');
console.log('PASS: visible late reach behind end line, with a finite miss boundary.');
