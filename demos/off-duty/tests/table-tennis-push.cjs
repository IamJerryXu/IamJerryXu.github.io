/* Test the actual downstroke filter, legal contact, flight and first bounce. */
const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
function receive(view,fps,vx,vz,hand){
  const events=[],g=new Game({assisted:true,view,random:()=>.5,onEvent:e=>events.push(e)});
  const x=hand==='forehand'?-.21:.21;
  g.setPlayerPose(x,.72);
  for(let i=0;i<120;i++)g.step(1/240);
  for(let i=0;i<Math.ceil(fps*.08);i++){
    g.setPlayerPose(g.playerTarget+vx/fps,g.playerTargetZ+vz/fps);
    g.step(1/fps);
  }
  g.phase='playing';
  g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player']};
  Object.assign(g.ball,{x:g.playerX,y:2.88,z:g.playerZ,vx:0,vy:3,vz:-.3});
  g.setPlayerPose(g.playerTarget+vx/fps,g.playerTargetZ+vz/fps);
  for(let i=0;i<fps&&g.phase==='playing'&&!events.some(e=>e.type==='bounce');i++)g.step(1/fps);
  const [hit,bounce]=events;
  assert.equal(hit.type,'hit');assert.equal(hit.hand,hand);
  assert.equal(bounce?.type,'bounce');assert.equal(bounce.side,'opponent');
  return {hit,bounce};
}
for(const view of ['overview','first-person'])for(const fps of [30,60,120,144,240])for(const hand of ['forehand','backhand']){
  const play=(vx,vz)=>receive(view,fps,vx,vz,hand);
  const soft=play(0,-.5),long=play(0,-1.5),hard=play(0,-3.2);
  assert.deepEqual([soft,long,hard].map(e=>e.hit.strokeType),['short-push','long-push','chop']);
  assert(soft.bounce.y>long.bounce.y+.22&&long.bounce.y>hard.bounce.y+.17);
  assert(hard.hit.spinTop<long.hit.spinTop&&long.hit.spinTop<soft.hit.spinTop&&soft.hit.spinTop<0);
  const side=play(hand==='forehand'?-2:2,-3.2);
  assert.equal(side.hit.strokeType,'side-chop');
  assert(Math.abs(side.hit.spinSide)>.45&&side.hit.spinTop<-1);
  assert.equal(side.hit.spinSide>0,hand==='backhand');
}
for(const [vx,vz] of [[0,0],[1,-.1],[3,-.4],[0,2]])assert.equal(Game.cutStroke(vx,vz),null);
// A gentle over-table push should draw a defender forward, with a legal
// bounce before the reply and finite movement in both directions.
for(const profile of Object.keys(Game.opponents)){
  const events=[],g=new Game({assisted:true,opponentProfile:profile,random:()=>.5,onEvent:e=>events.push(e)});
  g.phase='playing';g.setPlayerPose(0,.6);
  Object.assign(g.ball,{x:0,y:1.8,z:.18,vy:2.2});
  g.returnBall('player',{x:0,z:-.5});
  for(let i=0;i<360&&g.phase==='playing'&&g.hits===1;i++)g.step(1/240);
  assert.equal(events[1]?.type,'bounce');assert.equal(events[2]?.type,'hit');
  assert(events[2].y>.1&&events[2].side==='opponent');
  const y=g.opponentY;g.step(1/240);
  assert(g.opponentY<y&&y-g.opponentY<=1.4/240+1e-8);
}
console.log('PASS: forehand and backhand pushes, deep cuts, sideways friction, legal landings and six finite-speed short receives, 30–240 fps.');
