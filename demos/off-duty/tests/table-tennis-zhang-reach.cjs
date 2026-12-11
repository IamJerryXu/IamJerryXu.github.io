const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const FAR=Game.constants.far;
function incoming({fps=60,profile='zhang',late=false,wide=false,deep=false}={}){
  const events=[];
  const game=new Game({assisted:true,opponentProfile:profile,random:()=>.5,onEvent:e=>events.push(e)});
  game.phase='playing';game.aiDelay=late?.25:.065;
  game.shot={side:'player',receiver:'opponent',serve:false,bounceCount:late?1:0,expected:['opponent']};
  game.ball={x:wide?.72:0,y:late?.4:1.5,z:late?.08:.3,vx:0,vy:deep?-5:-1.5,vz:late?-.5:0,spinTop:0,spinSide:0,rotation:0};
  if(wide)game.opponentX=-.74;
  let maxDepth=FAR,maxStep=0;
  for(let i=0;i<fps*3&&game.phase==='playing'&&!events.some(e=>e.type==='hit');i++){
    const before=game.opponentY;game.step(1/fps);
    maxDepth=Math.max(maxDepth,game.opponentY);maxStep=Math.max(maxStep,Math.abs(game.opponentY-before));
    assert(game.opponentY>=FAR-1e-9&&game.opponentY<=.8+1e-9);
  }
  return {game,events,maxDepth,maxStep};
}
const contactDepths=[];
for(const fps of [30,60,120,144,240]){
  const {game,events,maxStep}=incoming({fps});
  const hit=events.find(e=>e.type==='hit');
  assert(hit,'reachable short ball must be intercepted');
  const bounce=events.find(e=>e.type==='bounce');
  assert(bounce&&bounce.side==='opponent'&&bounce.time<hit.time,'must bounce before any flick');
  assert(hit.y>.12&&hit.y<.8,'actual contact must occur over the table');
  assert.equal(hit.strokeType,'banana-flick');
  assert(maxStep<=1.4/fps+1e-8,'approach cannot teleport');
  contactDepths.push(hit.y);
  const before=game.opponentY;game.step(1/fps);
  assert(game.opponentY<before&&before-game.opponentY<=1.4/fps+1e-8,'recovery must also take time');
  for(let i=0;i<fps&&game.phase==='playing';i++)game.step(1/fps);
  assert(events.some(e=>e.type==='bounce'&&e.side==='player'),'the actual flick must clear the net and land');
}
assert(Math.max(...contactDepths)-Math.min(...contactDepths)<.003);
for(const fps of [30,60,120,144,240]){
  const {game,events}=incoming({fps,late:true,wide:true});
  assert(!events.some(e=>e.type==='hit'),'late, unreachable short ball must remain a miss');
  assert.equal(game.pointReason,'double-bounce');
  assert.equal(game.scores.player,1);
  const deep=incoming({fps,deep:true});
  assert.equal(deep.maxDepth,FAR,'a deep drive should not trigger a short-ball approach');
}
for(const profile of ['malong','wang','xuxin','joo','ovtcharov']){
  const {game,maxDepth}=incoming({profile});
  assert.equal(maxDepth,FAR,`${profile} depth behavior must stay unchanged`);
  assert.equal(game.pointReason,'double-bounce');
}
console.log('PASS: Zhang finite short-ball approach, legal bounce-before-flick, real receiving-half landing, continuous recovery, frame-rate consistency, unreachable misses and unchanged other profiles.');
