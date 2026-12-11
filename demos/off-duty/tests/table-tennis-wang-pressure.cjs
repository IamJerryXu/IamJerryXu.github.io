const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
function serve(draws,scores={player:0,opponent:0},fps=240){
 const events=[],g=new Game({umpire:true,opponentProfile:'wang',random:()=>draws.shift()??.5,onEvent:e=>events.push(e)});
 g.scores={...scores};g.playerX=g.playerTarget=.92;g.toss();
 for(let t=0;t<1&&g.phase==='tossing';t+=1/fps)g.step(1/fps);
 return {g,events};
}
for(const fps of [30,60,120,144,240])for(const visibility of [.75,.95]){
 const miss=serve([.5,visibility,0],undefined,fps);
 assert.equal(miss.g.phase,'playing');assert.equal(miss.g.lastRuling,null);
 assert.equal(miss.g.serviceWarnings.opponent,0,'an unseen attempt cannot consume the warning');
 assert(miss.events.some(e=>e.type==='serve'&&e.serveConcealed),'missed call preserves the actual hidden serve');
 assert.deepEqual(miss.g.scores,{player:0,opponent:0});
 const called=serve([.5,visibility,.99],undefined,fps);
 assert(called.g.lastRuling);assert.equal(called.g.lastRuling.decision,visibility===.75?'warning':'fault');
}
// The same ambiguous attempt is more likely only while this fictional opponent trails.
assert.equal(serve([.5,.45,.99]).g.serveVisibility,'legal');
assert.equal(serve([.5,.45,.99],{player:4,opponent:0}).g.serveVisibility,'doubtful');
assert.equal(serve([.5,.45,.99],{player:0,opponent:4}).g.serveVisibility,'legal');
const counts=[];
for(const scores of [{player:0,opponent:0},{player:4,opponent:0},{player:0,opponent:4}]){
 let concealed=0,missed=0,called=0;
 for(let i=0;i<500;i++){
  // Independently cover visibility and referee attention without relying on RNG luck.
  const r=serve([.5,(i+.5)/500,((i*173)%500+.5)/500],scores);
  if(r.g.serveVisibility!=='legal'){
   concealed++;
   if(r.events.some(e=>e.type==='serve'))missed++;else if(r.g.lastRuling)called++;
  }
 }
 assert(missed>0&&called>missed,'occasional missed calls cannot make the umpire always blind');
 counts.push({concealed,missed,called});
}
assert(counts[1].concealed>counts[0].concealed*1.7);
assert.equal(counts[0].concealed,counts[2].concealed,'leading does not increase pressure');
console.log('PASS: trailing changes concealment attempts, occasional missed calls retain a playable visible serve, detected faults keep normal penalties.',counts);
