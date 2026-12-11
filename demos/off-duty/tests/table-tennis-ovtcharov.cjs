const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
function serve({fps=240,type='chop',x=0,target=.5,assisted=false,serveSpin='backspin'}={}){
  let draws=0;
  const events=[],path=[];
  const g=new Game({assisted,opponentProfile:'ovtcharov',random:()=>++draws===1?(type==='chop'?.1:.9):draws===2?(serveSpin==='topspin'?.1:.9):target,onEvent:e=>events.push(e)});
  if(assisted)g.scores.player=2;
  g.opponentX=x;g.playerX=g.playerTarget=.92;
  assert(g.serve());
  let peak=g.ball.z,progress=0,launch=null;
  for(let frame=0;frame<fps*4;frame++){
    if(g.phase==='tossing'){
      peak=Math.max(peak,g.ball.z);
      assert(g.serveProgress>=progress,'toss animation progress must be monotonic');progress=g.serveProgress;
    }
    if(g.phase==='playing'){
      if(!launch)launch={...g.ball};
      path.push({...g.ball});
      if(g.shot.bounceCount===2)break;
    }
    if(g.phase==='point'||g.phase==='finished')break;
    g.step(1/fps);
  }
  const toss=events.find(e=>e.type==='toss'),contact=events.find(e=>e.type==='serve'),bounces=events.filter(e=>e.type==='bounce');
  assert.equal(toss.serveType,type);assert.equal(contact?.serveType,type);assert.equal(g.serveType,type);
  assert.equal(toss.serveSpin,serveSpin);assert.equal(contact.serveSpin,serveSpin);
  const topSign=serveSpin==='topspin'?1:-1;
  assert(peak>.80,'both serves must use a real legal high toss');
  assert.equal(g.serveProgress,1);
  assert(type==='backhand'?contact.z>=.20&&contact.z<=.26:contact.z>=.39&&contact.z<=.43,'actual contact height must match the animation');
  assert(contact.spinTop*topSign>1.5&&Math.abs(contact.spinSide)>1.3,'both serves need heavy combined spin');
  assert(contact.motionZ*topSign>3&&Math.abs(contact.motionX)>3,'brush velocity must drive the friction sound');
  assert.deepEqual(bounces.map(e=>e.side),['opponent','player'],'serve must bounce on both halves');
  assert(!events.some(e=>e.type==='net'||e.type==='point'),'launch must clear the net without awarding a point');
  assert(bounces[0].y>(serveSpin==='topspin'?.1:.45)&&bounces[0].y<.7);
  assert(bounces[1].y>2.25&&bounces[1].y<(serveSpin==='topspin'?2.60:2.47));
  assert(bounces.every(e=>Math.abs(e.x)<.76));
  assert(g.ball.spinTop*topSign>.48&&Math.abs(g.ball.spinSide)>.55,'strong backspin and sidespin must survive both bounces');
  const sign=type==='chop'?1:-1;
  assert(sign*(g.ball.vx-launch.vx)>1.1,'opposite angular acceleration must visibly bend each serve');
  const a=path[0],b=path[path.length-1];
  const curve=Math.max(...path.map(p=>Math.abs(p.x-(a.x+(b.x-a.x)*(p.y-a.y)/(b.y-a.y)))));
  assert(curve>.10,'trajectory must visibly curve instead of moving along a straight chord');
  return {g,events,contact,path};
}
for(const fps of rates)for(const type of ['chop','backhand'])for(const x of [-.5,0,.5])for(const target of [0,.5,.99])for(const serveSpin of ['backspin','topspin'])serve({fps,type,x,target,serveSpin});
for(const fps of rates)for(const type of ['chop','backhand'])serve({fps,type,assisted:true});

// Receive the actual spun ball from the full toss/bounce sequence. Passive
// rubber contact must lose the point, whereas deliberate upward brushes work.
for(const fps of rates)for(const type of ['chop','backhand']){
  const {g}=serve({fps,type});
  while(g.phase==='playing'&&g.ball.y<2.65)g.step(1/240);
  const incoming={...g.ball};
  for(const motionZ of [0,1.2,3.5]){
    const events=[],receiver=new Game({assisted:true,onEvent:e=>events.push(e),random:()=>.5});
    receiver.phase='playing';receiver.ball={...incoming};
    receiver.setPlayerPose(incoming.x,incoming.z);receiver.playerX=incoming.x;receiver.playerZ=incoming.z;
    receiver._lastPoseTime=receiver.time;
    receiver.returnBall('player',{x:0,z:motionZ});
    for(let t=0;t<2&&receiver.phase==='playing'&&receiver.hits===1;t+=1/fps)receiver.step(1/fps);
    if(motionZ===0){
      assert.equal(receiver.scores.opponent,1,'passive contact must not erase incoming backspin');
      assert(['net','wrong-half'].includes(receiver.pointReason),'failure must follow the physical low trajectory');
    }else{
      assert(events.some(e=>e.type==='bounce'&&e.side==='opponent'),'active lift must make a legal return');
      assert(!events.some(e=>e.type==='net'));
    }
  }
}
let seed=1729;const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
const choices={chop:0,backhand:0,topspin:0,backspin:0};
for(let i=0;i<80;i++){const g=new Game({opponentProfile:'ovtcharov',random});g.toss();choices[g.serveType]++;choices[g.serveSpin]++;}
assert(choices.chop>20&&choices.backhand>20,'seeded toss selection must produce both serve types');
assert(choices.topspin>10&&choices.backspin>25,'both spin variations must occur independently of preparation');
for(const type of ['chop','backhand']){
  const slow=serve({type}),fast=serve({type,serveSpin:'topspin'});
  assert(fast.contact.speed>slow.contact.speed*1.05,'topspin variation must actually leave the paddle faster');
  assert(fast.contact.power>slow.contact.power);
  assert(fast.g.ball.vy>slow.g.ball.vy*1.7,'topspin must reach the receiver markedly faster after its natural kick');
}
for(const serveSpin of ['topspin','backspin']){
  const values=[.1,serveSpin==='topspin'?.1:.9,.5];
  const match=new Game({opponentProfile:'ovtcharov',random:()=>values.shift()??.5});match.serve();
  while(match.phase==='tossing')match.step(1/240);
  let before;while(match.phase==='playing'&&match.shot.bounceCount===0){before=Math.abs(match.ball.vy);match.step(1/240);}
  const ratio=Math.abs(match.ball.vy)/before;
  assert(serveSpin==='topspin'?ratio>1.15:ratio<.85,'topspin kicks forward after the bounce, backspin slows down');
}
const g=new Game();assert(g.setOpponent('ovtcharov'));g.reset();assert.equal(g.opponentProfile,'ovtcharov');
assert.equal(g.serveType,null);assert.equal(g.serveProgress,0);
assert(Game.opponents.ovtcharov.power>Game.opponents.malong.power*1.2);
assert(Game.opponents.ovtcharov.power>Game.opponents.wang.power*1.4,'ordinary European power exceeds the occasional diving attack');
assert(Game.opponents.ovtcharov.spin>Game.opponents.xuxin.spin);
assert(Game.opponents.ovtcharov.error>.05,'the powerful opponent must still make mistakes');
let legal=0,errors=0;
for(let i=0;i<200;i++){
  const events=[],rally=new Game({opponentProfile:'ovtcharov',random,onEvent:e=>events.push(e)});
  rally.phase='playing';rally.hits=i%4;
  rally.ball={x:0,y:-.14,z:.4,vx:0,vy:-3,vz:0,spinTop:0,spinSide:0,rotation:0};
  rally.returnBall('opponent');
  assert(rally.lastContact.power>1.3,'rally attacks must use the high-power profile');
  const hits=rally.hits;
  for(let t=0;t<1.5&&rally.phase==='playing'&&rally.hits===hits;t+=1/120)rally.step(1/120);
  if(events.some(e=>e.type==='bounce'&&e.side==='player'))legal++;
  else errors++;
}
assert(legal>150&&errors>3&&errors<40,'powerful rally shots must be playable but still show occasional errors');
console.log('PASS: Ovtcharov full toss, opposite curved heavy-spin serves, both legal bounces, low backhand contact, active lifting, seeded variation and profile persistence at 30–240 fps.',choices);
