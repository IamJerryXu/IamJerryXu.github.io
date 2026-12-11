const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
function reverseServe({fps=240,x=0,topspin=false,strength=.5}={}){
  const draws=[topspin?.1:.9,strength,strength,strength],events=[],path=[];
  let before,bounceVelocity;
  const g=new Game({opponentProfile:'zhang',random:()=>draws.shift()??.5,onEvent:e=>{
    events.push(e);
    if(e.type==='bounce'&&e.serve&&e.side==='player')bounceVelocity={before:before.vx,after:g.ball.vx};
  }});
  g.opponentX=x;g.playerX=g.playerTarget=.92;
  assert(g.serve());assert.equal(g.phase,'tossing');assert.equal(g.serveType,'reverse');
  let peak=0;
  for(let frame=0;frame<fps*4&&['tossing','playing'].includes(g.phase);frame++){
    if(g.phase==='tossing')peak=Math.max(peak,g.ball.z);
    else path.push({...g.ball});
    before={...g.ball};g.step(1/fps);
  }
  const serve=events.find(e=>e.type==='serve'),bounces=events.filter(e=>e.type==='bounce');
  assert(peak>.8,'reverse serve begins with a visible legal toss');
  assert.equal(serve.serveType,'reverse');assert.equal(serve.serveSpin,topspin?'topspin':'backspin');
  assert.equal(serve.serveConcealed,false,'standard reverse preparation does not hide the ball');
  assert(serve.spinTop*(topspin?1:-1)>=1.65&&serve.spinSide<=-2.3);
  assert(Math.abs(serve.motionX)>6&&Math.abs(serve.motionZ)>3,'friction audio receives the actual strong brush');
  assert.deepEqual(bounces.map(e=>e.side),['opponent','player','player']);
  assert.equal(g.pointReason,'double-bounce','untouched short serves must really double-bounce on the receiving half');
  assert(bounces.every(e=>Math.abs(e.x)<.76&&e.y>0&&e.y<2.74));
  assert(bounces[1].y>1.60&&bounces[1].y<1.95);
  assert(bounces[2].y>2.43&&bounces[2].y<2.71,'second receiving bounce leaves time for the visible paddle to reach it');
  assert(!events.some(e=>e.type==='net'));
  assert(bounceVelocity.after-bounceVelocity.before<-.17,'receiver table contact physically kicks left');
  const a=path[0],b=path.at(-1);
  const deviation=Math.max(...path.map(p=>Math.abs(p.x-a.x-(b.x-a.x)*(p.y-a.y)/(b.y-a.y))));
  assert(deviation>.18,'the actual airborne curve must be plainly visible');
  return {g,events};
}
for(const fps of rates)for(const x of [-.5,0,.5])for(const topspin of [false,true])for(const strength of [0,.5,1])reverseServe({fps,x,topspin,strength});

// Receive the complete toss/serve with only ordinary pointer targets. Both
// cameras use their visible paddle footprint, with an upward stroke for chop.
for(const view of ['overview','first-person'])for(const fps of rates)for(const topspin of [false,true])for(const serverX of [-.4,0,.4]){
  const draws=[topspin?.1:.9,.5,.5,.5],events=[];
  const g=new Game({assisted:true,view,opponentProfile:'zhang',random:()=>draws.shift()??.5,onEvent:e=>events.push(e)});
  g.setPlayerPose(0,.3);g.opponentX=serverX;g.scores.player=2;g.serve();let stroke;
  for(let frame=0;frame<fps*4&&['tossing','playing'].includes(g.phase);frame++){
    if(events.some(e=>e.type==='bounce'&&!e.serve&&e.side==='opponent'))break;
    if(g.phase==='playing'&&g.shot.receiver==='player'){
      const p=g.project(g.ball.x,g.ball.y,g.ball.z),target=g.unprojectPaddle(p.x,p.y);
      if(g.ball.y>1.72&&!stroke)stroke={time:g.time,z:target.z-.50};
      g.setPlayerPose(target.x,stroke?stroke.z+3.5*(g.time-stroke.time):.3);
    }
    g.step(1/fps);
  }
  const contact=events.find(e=>e.type==='hit'&&e.side==='player');
  assert(contact&&contact.y>1.75&&contact.y<2.1,`${view}, ${fps} fps: a visible short receive must work over the table, before the old 2.4m gate`);
  assert(events.some(e=>e.type==='bounce'&&!e.serve&&e.side==='opponent'),'a deliberate receive makes a legal return');
  assert(!events.some(e=>e.type==='net'));
}

// A full outgoing flick follows gravity, air curvature, net clearance, and a
// real corner bounce. Deep/high contacts must select another actual stroke.
for(const fps of rates)for(const x of [-.35,.35])for(const z of [.08,.22,.45])for(const playerX of [-.3,.3]){
  const events=[],path=[];let before,bounceKick;
  const g=new Game({opponentProfile:'zhang',random:()=>.5,onEvent:e=>{
    events.push(e);if(e.type==='bounce'&&e.side==='player')bounceKick=g.ball.vx-before.vx;
  }});
  g.phase='playing';g.playerX=g.playerTarget=playerX;g.opponentX=x;g.opponentStanceX=x-.16;
  g.ball={x,y:.55,z,vx:.2,vy:-2,vz:-.5,spinTop:-.45,spinSide:.6,rotation:0};
  g.returnBall('opponent');const hit=events.find(e=>e.type==='hit');
  assert.equal(hit.strokeType,'banana-flick');assert(hit.spinTop>1.3&&Math.abs(hit.spinSide)>2);
  assert(Math.abs(hit.motionX)>4.8&&hit.motionZ>2,'wrist brush is available to animation and sound');
  for(let frame=0;frame<fps*2&&g.phase==='playing';frame++){
    if(events.some(e=>e.type==='bounce'&&e.side==='player'))break;
    before={...g.ball};path.push(before);g.step(1/fps);
  }
  const bounce=events.find(e=>e.type==='bounce'&&e.side==='player');
  assert(bounce,'flick completes a legal outgoing flight');
  assert(Math.abs(bounce.x)>.66&&Math.abs(bounce.x)<.73&&bounce.x*playerX<0,'attacks find the unguarded corner inside the lines');
  assert(bounce.y>2.43&&bounce.y<2.53);assert(!events.some(e=>e.type==='net'));
  assert(bounceKick*Math.sign(hit.spinSide)>.27,'the corner bounce has a pronounced signed sideways kick');
  const a=path[0],b=path.at(-1);
  assert(Math.max(...path.map(p=>Math.abs(p.x-a.x-(b.x-a.x)*(p.y-a.y)/(b.y-a.y))))>.07,'flick also curves before the bounce');
}
for(const [y,z,expected] of [[-.14,.3,'drive'],[.4,.8,'counter']]){
  const g=new Game({opponentProfile:'zhang',random:()=>.5});g.phase='playing';Object.assign(g.ball,{y,z,vy:-3});g.returnBall('opponent');assert.equal(g.lastContact.strokeType,expected);
}
let seed=73;const random=()=>((seed=(1664525*seed+1013904223)>>>0)/2**32);
let flicks=0,errors=0;
for(let i=0;i<220;i++){
  const events=[],g=new Game({opponentProfile:'zhang',random,onEvent:e=>events.push(e)});
  g.phase='playing';Object.assign(g.ball,{x:0,y:.45,z:.23,vy:-2,spinTop:-.25,spinSide:0});g.returnBall('opponent');
  if(g.lastContact.strokeType==='banana-flick')flicks++;
  for(let t=0;t<1.3&&g.phase==='playing'&&!events.some(e=>e.type==='bounce');t+=1/120)g.step(1/120);
  if(!events.some(e=>e.type==='bounce'&&e.side==='player'))errors++;
}
assert(flicks>170&&flicks<215,'short low balls frequently, but not invariably, invite the banana flick');
assert(errors>4&&errors<40,'elite corner attacks retain occasional real misses');
assert(Game.opponents.zhang.move<2&&Game.opponents.zhang.reaction>0&&Game.opponents.zhang.error>.04);
const profile=new Game();assert(profile.setOpponent('zhang'));profile.reset();assert.equal(profile.opponentProfile,'zhang');
console.log('PASS: Zhang legal reverse short serves, both strong spin variations, actual third bounce, playable manual receives in both views, frequent low-ball banana flicks, legitimate corner landings, airborne curve, sideways table kick and occasional errors at 30–240 fps.');
