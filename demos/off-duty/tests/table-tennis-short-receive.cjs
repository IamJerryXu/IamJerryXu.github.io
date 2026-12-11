const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
function fixture({view,y,z=.18,bounced=true,gap=0,vy=.8,vz=0}={}){
 const events=[],g=new Game({assisted:true,view,random:()=>.5,onEvent:e=>events.push(e)});
 const p=g.project(0,y,z),pose=g.unprojectPaddle(p.x,p.y);
 g.setPlayerPose(pose.x+gap,pose.z);for(let i=0;i<120;i++)g.step(1/240);
 g.phase='playing';g.ball={x:0,y,z,vx:0,vy,vz,spinTop:0,spinSide:0,rotation:0};
 g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:bounced?1:0,expected:['player']};
 return {g,events};
}
for(const view of ['overview','first-person'])for(const fps of rates){
 for(const y of [1.48,1.75,2.1,2.39]){
  const {g,events}=fixture({view,y});g.step(1/fps);
  const hit=events.find(e=>e.type==='hit');
  assert(hit&&hit.side==='player'&&hit.y<2.4,`${view}/${fps}/${y}: visible legal short contact must register`);
 }
 for(const options of [{y:1.2},{y:1.8,bounced:false},{y:1.8,gap:.65}]){
  const {g,events}=fixture({view,...options});g.step(1/fps);
  assert(!events.some(e=>e.type==='hit'),`${view}/${fps}: no across-net, pre-bounce or remote catch`);
 }
 // If the required bounce occurs this step, do not retroactively sweep the
 // visible pre-bounce path as a legal contact. The rising ball is next step.
 const f=fixture({view,y:1.8,z:.004,bounced:false,vz:-1});
 f.g.step(1/240);assert.equal(f.g.shot.bounceCount,1);
 assert(!f.events.some(e=>e.type==='hit'),'no contact before the required table impact');
}
console.log('PASS: visible over-table manual receives, both views and 30–240 fps; legal bounce required, no cross-net/remote catches or pre-impact sweep.');
// A short ball centered on the visible rubber must not be interpreted as an
// edge contact solely because the ball and bat use different perspective depth.
for(const view of ['overview','first-person'])for(const x of [-.74,.74]){
 const events=[],g=new Game({assisted:true,view,random:()=>.5,onEvent:e=>events.push(e)});
 const p=g.project(x,1.48,.18),pose=g.unprojectPaddle(p.x,p.y);
 g.setPlayerPose(pose.x,pose.z);for(let i=0;i<120;i++)g.step(1/240);
 g.phase='playing';g.ball={x,y:1.48,z:.18,vx:0,vy:.8,vz:0,spinTop:0,spinSide:0,rotation:0};
 g.shot={side:'opponent',receiver:'player',serve:false,bounceCount:1,expected:['player']};
 for(let i=0;i<240&&g.phase==='playing'&&!events.some(e=>e.type==='bounce');i++)g.step(1/240);
 const bounce=events.find(e=>e.type==='bounce');
 assert(bounce&&bounce.side==='opponent','a centered short return lands legally');
 assert(Math.abs(bounce.x+pose.x*.55)<.015,'visible central contact has no fabricated edge offset');
}
console.log('PASS: centered short contacts use the visible bat plane rather than perspective-induced edge offsets.');
