const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const near=Game.constants.near;
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const overview=new Game({assisted:true}),first=new Game({assisted:true,view:'first-person'});
assert.equal(overview.view,'overview');assert.equal(first.view,'first-person');
assert(first.project(0,0).y>overview.project(0,0).y+50,'lower eye line raises the far end toward the horizon');
assert(first.project(0,2.74).y-first.project(0,0).y<overview.project(0,2.74).y-overview.project(0,0).y,'the tabletop is foreshortened');
assert(first.project(0,near,.4).scale>overview.project(0,near,.4).scale*1.25,'near objects are visibly larger');
for(const game of [overview,first]){
 for(const x of [-.7,0,.7])for(const z of [-.15,.4,1.2,1.85]){
  const p=game.project(x,near,z),world=game.unprojectPaddle(p.x,p.y);close(world.x,x);close(world.z,z);
 }
 for(const y of [-.14,0,1.37,2.74,near])for(const z of game.view==='first-person'?[.4,1.2,1.85]:[.4,1.2]){
  const p=game.project(0,y,z);assert(p.y>5&&p.y<350,'normal high balls remain inside the court view');
 }
 const p=game.project(.2,near,.4),delta=game.paddleInputDelta(30,-24),q=game.project(.2+delta.x,near,.4+delta.z);
 close(q.x-p.x,30);close(q.y-p.y,-24);
 game.phase='playing';game.scores={player:6,opponent:4};game.hits=8;game.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player']};
 game.setPlayerPose(.4,.8);game.step(.01);
 const snapshot={ball:{...game.ball},shot:{...game.shot},scores:{...game.scores},phase:game.phase,hits:game.hits,opponent:game.opponentProfile};
 assert.equal(game.setView(game.view==='overview'?'first-person':'overview'),true);
 assert.deepEqual({ball:{...game.ball},shot:{...game.shot},scores:{...game.scores},phase:game.phase,hits:game.hits,opponent:game.opponentProfile},snapshot);
 assert.equal(game._paddleVX,0);assert.equal(game._paddleVZ,0);assert.equal(game.playerVelocity,0);assert.equal(game.playerVelocityZ,0);
 assert.equal(game.setView('invalid'),false);const chosen=game.view;game.reset();assert.equal(game.view,chosen);
}
for(const view of ['overview','first-person'])for(const fps of [30,60,120,240]){
 for(const miss of [false,true]){
  const g=new Game({assisted:true,view,random:()=>.5});g._heightAssist=false;g.playerZ=g.playerTargetZ=.4;
  g.phase='playing';g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player']};
  Object.assign(g.ball,{x:miss?.65:0,y:2.87,z:.4,vx:0,vy:4,vz:0});
  let projected=0;const projection=g.project.bind(g);g.project=(...args)=>{projected++;return projection(...args);};
  for(let i=0;i<fps/3&&g.phase==='playing'&&!g.lastContact;i++)g.step(1/fps);
  assert(projected>0,'swept contact uses the same projection as the scene');
  assert.equal(g.lastContact?.side,miss?undefined:'player',`${view} at ${fps} fps: visible overlap decides contact`);
 }
 const events=[],g=new Game({assisted:true,view,random:()=>.5,onEvent:e=>events.push(e)});g.setPlayerPose(0,.4);g.toss();
 for(let i=0;i<fps*2&&g.phase==='tossing';i++){
  const elapsed=g.time;
  if(elapsed>.1)g.setPlayerPose(0,.53-4*.12+Math.max(0,elapsed-.49)*4);
  g.step(1/fps);
 }
 assert(events.some(e=>e.type==='serve'&&e.side==='player'),`${view} at ${fps} fps: an upward pointer stroke can strike the toss`);
}
console.log('PASS: overview/first-person geometry, high-ball headroom, exact input inverse, unchanged rally/score/opponent, cleared swing momentum, persistent view on reset, live serve and swept hit/miss at 30–240 fps.');
