const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Game=require('../table-tennis-engine.js');
const source=fs.readFileSync(require.resolve('../table-tennis.js'),'utf8');
function fixture(mode='success',reducedMotion=true,savedView=null){
  const nodes=new Map(),frames=new Map();let nextFrame=0,game,requests=0;
  class Target{
    constructor(){this.events={};this.dataset={};this.style={setProperty(){}};this.attrs={};this.textContent='';this.captures=new Set();}
    addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
    dispatchEvent(e){for(const fn of this.events[e.type]||[])fn(e);}
    fire(type,props={}){const e={type,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...props};this.dispatchEvent(e);return e;}
    setAttribute(k,v){this.attrs[k]=v;} getAttribute(k){return this.attrs[k];}
    querySelector(){return node('span');} querySelectorAll(){return [];}
    getAnimations(){return [];} animate(){} before(){} append(){}
    setPointerCapture(id){this.captures.add(id);} hasPointerCapture(id){return this.captures.has(id);} releasePointerCapture(id){this.captures.delete(id);}
  }
  const node=id=>{if(!nodes.has(id))nodes.set(id,new Target());return nodes.get(id);};
  const document=new Target(),window=new Target(),stage=node('ping-stage');
  const opponents=['malong','wang','xuxin','joo','ovtcharov','zhang'].map(id=>{const n=new Target();n.dataset.opponent=id;return n;});
  const views=['overview','first-person'].map(view=>{const n=new Target();n.dataset.view=view;return n;});
  const storage=new Map(savedView?[['table-tennis-view',savedView]]:[]);
  document.getElementById=node;document.querySelector=()=>null;
  document.querySelectorAll=selector=>selector==='.opponent-picker button[data-opponent]'?opponents:selector==='.view-picker button[data-view]'?views:[...opponents,...(stage.dataset.opponent?[stage]:[])];
  document.pointerLockElement=null;document.hidden=false;
  document.exitPointerLock=()=>{document.pointerLockElement=null;document.fire('pointerlockchange');};
  stage.requestPointerLock=()=>{requests++;if(mode==='error')return Promise.reject(Error('Denied'));document.pointerLockElement=stage;document.fire('pointerlockchange');return Promise.resolve();};
  node('rally-scene').getScreenCTM=()=>({inverse:()=>({a:.5,b:0,c:0,d:.5})});
  window.parent=window;
  window.TableTennisCourt=require('../table-tennis-court.js').TableTennisCourt;
  class TestGame extends Game{constructor(opts){super(opts);game=this;}}
  vm.runInNewContext(source,{localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},document,window,TableTennisGame:TestGame,matchMedia:()=>({matches:reducedMotion}),performance:{now:()=>1000},CustomEvent:class{constructor(type,opts){this.type=type;Object.assign(this,opts);}},DOMPoint:class{constructor(x,y){this.x=x;this.y=y;}matrixTransform(){return this;}},requestAnimationFrame:fn=>{frames.set(++nextFrame,fn);return nextFrame;},cancelAnimationFrame:id=>frames.delete(id),Math,Set,MutationObserver:class{observe(){}}});
  return {document,window,stage,node,opponents,views,storage,game,frames,requests:()=>requests};
}
(async()=>{
 // Camera side and hitting side are opposite. Force the grip across the body
 // and verify the key binding also works while pointer lock is active.
 for(const motion of [false,true]){
   const q=fixture('success',motion,'first-person');
   const response=q.node('swing-response'),target=q.game.playerTargetZ;
   response.value='70';response.fire('input');
   assert.equal(q.game.swingGain,.7);
   assert.equal(q.storage.get('table-tennis-sensitivity'),'70');
   assert.equal(q.game.playerTargetZ,target);
   q.stage.fire('keydown',{key:'b'});
   assert.equal(q.game.gripMode,'backhand');
   q.game.setPlayerPose(-.6,.4);q.game.step(.1);
   assert.equal(q.game.playerHand,'backhand');
   assert.equal(q.node('near-camera-face').getAttribute('fill'),'url(#red-face)');
   assert.equal(q.node('near-face').getAttribute('fill'),'url(#black-face)');
   q.node('reset-game').fire('click');
   assert.equal(q.game.gripMode,'backhand');
   q.stage.fire('click',{detail:1});
   q.document.fire('keydown',{key:'F'});
   assert.equal(q.stage.dataset.strikingFace,'red');
   assert.equal(q.node('near-camera-face').getAttribute('fill'),'url(#black-face)');
   q.document.fire('keydown',{key:'a'});
   assert.equal(q.game.gripMode,'auto');
   q.node('grip-choice').value='forehand';q.node('grip-choice').fire('change');
   assert.equal(q.storage.get('table-tennis-grip'),'forehand');
 }
 const attacks=['banana-flick','backhand-rip','backhand-loop'].map(strokeType=>{
   const q=fixture('success',false,'first-person'),g=q.game;
   g.setGrip('backhand');
   g.emit('hit','player',{x:0,y:2.45,z:.28,hand:'backhand',strokeType,brushTop:1,brushSide:.8,speed:5});
   const sample=t=>{
     g.time=t;q.views[1].fire('click');
     assert.equal(q.stage.dataset.playerStroke,strokeType);
     assert.equal(q.stage.dataset.strikingFace,'black');
     return [q.node('near-racket'),q.node('near-grip'),q.node('near-camera-face')].map(n=>n.getAttribute('transform'));
   };
   const contact=sample(0),roll=sample(.06);
   for(let i=0;i<3;i++)assert.notEqual(contact[i],roll[i]);
   return roll;
 });
 for(let i=0;i<3;i++)assert.equal(new Set(attacks.map(a=>a[i])).size,3);
 console.log('PASS: grip selection, reverse rubber, separate player flick/rip/loop wrist, pitch and follow-through.');
 // Player impact, load, directional follow-through and return to rest.
 for(const view of ['overview','first-person'])for(const hand of ['forehand','backhand']){
   for(const [kind,brush] of [['chop',-.85],['power-loop',.9]]){
     const q=fixture('success',false,view),g=q.game;
     g.playerHand=hand;
     g.emit('hit','player',{x:0,y:2.88,z:.4,hand,strokeType:kind,brushTop:brush,speed:6});
     q.views[view==='overview'?0:1].fire('click');
     const origin=g.project(0,2.88,.4);
     const pose=()=>q.node('near-racket').getAttribute('transform');
     assert.equal(q.stage.dataset.playerPhase,'contact');
     assert(pose().startsWith(`translate(${origin.x} ${origin.y})`),'impact must not jump');
     assert.equal(q.node('near-face').getAttribute('fill'),hand==='backhand'?'url(#black-face)':'url(#red-face)');
     assert.equal(!!q.node('player-arm').getAttribute('d'),view==='first-person');
     const initialGrip=q.node('near-grip').getAttribute('transform');
     q.stage.fire('keydown',{key:'ArrowUp'});q.stage.fire('keyup',{key:'ArrowUp'});
     let now=1000;
     const step=()=>{
       const [id,fn]=q.frames.entries().next().value;q.frames.delete(id);fn(now+=1000/120);
     };
     while(g.time<.06)step();
     assert.equal(q.stage.dataset.playerPhase,'follow-through');
     const [x,y]=pose().match(/translate\(([^ ]+) ([^)]+)/).slice(1).map(Number);
     assert.equal(x<origin.x,hand==='backhand');
     assert.equal(y>origin.y,kind==='chop');
     assert.notEqual(initialGrip,q.node('near-grip').getAttribute('transform'));
     while(g.time<.16)step();
     assert.equal(q.stage.dataset.playerPhase,'recover');
     while(q.frames.size&&g.time<.6)step();
     assert.equal(q.stage.dataset.playerPhase,'ready');
     assert(pose().startsWith(`translate(${origin.x} ${origin.y})`));
   }
   const mesh=require('../table-tennis-court.js').TableTennisCourt;
   const g=new Game({view}),scene=mesh(g.project.bind(g),view==='first-person',Game.constants);
   const left=scene.deflect(-.46,3),right=scene.deflect(.46,3),rest=scene.deflect();
   assert.notEqual(left.top,right.top);
   assert.equal(left.top.split('C')[0],rest.top.split('C')[0]);
   assert.equal(right.top.split(' ').slice(-2).join(' '),rest.top.split(' ').slice(-2).join(' '));
   assert(!JSON.stringify(scene).includes('NaN'));
 }
 console.log('PASS: contact alignment, directional follow-through, wrist recovery, first-person arm and anchored net in both cameras.');
 // Sample the production animation at contact, during wrist release and at rest.
 for(const hand of ['forehand','backhand'])for(const reduced of [false,true]){
   const traces=[];
   for(const [kind,vx,vz] of [['short-push',0,-.5],['long-push',0,-1.5],['chop',0,-3.2],['side-chop',2.2,-3.2]]){
     const q=fixture('success',reduced,'first-person'),g=q.game;
     g.playerHand=hand;
     g.emit('hit','player',{x:0,y:2.88,z:.4,hand,strokeType:kind,motionX:vx,motionZ:vz,speed:4});
     q.views[1].fire('click');
     const pose=()=>q.node('near-racket').getAttribute('transform');
     const xy=()=>pose().match(/translate\(([^ ]+) ([^)]+)/).slice(1).map(Number);
     const initial=xy();
     assert.equal(q.stage.dataset.playerStroke,kind);
     q.stage.fire('keydown',{key:'ArrowUp'});q.stage.fire('keyup',{key:'ArrowUp'});
     let now=1000;
     const advance=()=>{const [id,fn]=q.frames.entries().next().value;q.frames.delete(id);fn(now+=1000/120);};
     while(g.time<.06)advance();
     const [x,y]=xy();
     traces.push([x-initial[0],y-initial[1]]);
     assert.equal(q.node('near-grip').getAttribute('transform'),q.node('near-fingers').getAttribute('transform'));
     while(q.frames.size&&g.time<.6)advance();
     assert.deepEqual(xy(),initial);assert.equal(q.stage.dataset.playerStroke,'');
   }
   if(reduced)assert(traces.every(([x,y])=>!x&&!y));
   else{
     assert(traces[0][1]<0&&traces[2][1]>10,'push reaches forward, chop finishes down');
     assert(Math.abs(traces[1][0])>Math.abs(traces[0][0]));
     assert(traces[3][0]>traces[2][0]+4,'side cut moves toward brush direction');
   }
 }
 const camera=fixture();
 assert.equal(camera.stage.dataset.view,'overview');
 camera.stage.fire('click',{detail:0});camera.game.scores.player=3;
 camera.game.setPlayerPose(.4,.8);camera.game.step(.03);
 const before={ball:{...camera.game.ball},phase:camera.game.phase,opponent:camera.game.opponentProfile};
 const table=camera.node('table-top').getAttribute('d');
 camera.views[1].fire('click');
 assert.equal(camera.stage.dataset.view,'first-person');assert.equal(camera.views[1].getAttribute('aria-pressed'),'true');
 assert.equal(camera.views[0].getAttribute('aria-pressed'),'false');assert.equal(camera.game.scores.player,3);
 assert.deepEqual({...camera.game.ball},before.ball);assert.equal(camera.game.phase,before.phase);assert.equal(camera.game.opponentProfile,before.opponent);
 assert.equal(camera.game.playerVelocity,0);assert.equal(camera.game._paddleVZ,0);
 assert.notEqual(camera.node('table-top').getAttribute('d'),table);assert.equal(camera.node('paddle-trail').getAttribute('d'),'');
 assert.equal(camera.storage.get('table-tennis-view'),'first-person');
 camera.node('reset-game').fire('click');assert.equal(camera.game.view,'first-person','new matches retain the chosen view');
 assert.equal(fixture('success',true,'first-person').stage.dataset.view,'first-person');
 assert.equal(fixture('success',true,'invalid').stage.dataset.view,'overview');
 const touchCamera={pointerType:'touch',pointerId:22,button:0,clientX:200,clientY:220};
 camera.stage.fire('pointerdown',touchCamera);
 const oldZ=camera.game.playerTargetZ;
 camera.stage.fire('pointermove',{...touchCamera,clientX:250,clientY:200});
 assert(Math.abs(camera.game.playerTarget-camera.game.unprojectPaddle(250,200).x)<1e-9);
 assert(Math.abs(camera.game.playerTargetZ-oldZ-camera.game.paddleInputDelta(0,-20).z)<1e-9);
 camera.stage.fire('pointerup',{...touchCamera,clientX:250,clientY:200});

 let f=fixture();f.stage.fire('click',{detail:1});assert.equal(f.requests(),1);assert.equal(f.game.phase,'tossing');assert.equal(f.stage.dataset.pointerLocked,'true');
 assert.equal(f.game.time,0);assert.equal(f.game.scores.player,0);
 const x=f.game.playerTarget,z=f.game.playerTargetZ;
 f.document.fire('mousemove',{movementX:50,movementY:-30});assert(f.game.playerTarget>x);assert(f.game.playerTargetZ>z);
 f.document.fire('mousemove',{movementX:100000,movementY:100000});assert.equal(f.game.playerTarget,.92);assert.equal(f.game.playerTargetZ,Game.constants.manualMinZ);
 f.document.fire('mousemove',{movementX:-10,movementY:-10});assert(f.game.playerTarget<.92);assert(f.game.playerTargetZ>Game.constants.manualMinZ,'reverse immediately after reaching an edge');
 const escape=f.document.fire('keydown',{key:'Escape'});assert(escape.stopped);assert.equal(f.document.pointerLockElement,null);assert.equal(f.node('pause-game').textContent,'Resume');assert.equal(f.frames.size,0);
 const frozen=f.game.playerTarget;f.document.fire('mousemove',{movementX:100,movementY:0});assert.equal(f.game.playerTarget,frozen);
 f.stage.fire('click',{detail:1});assert.equal(f.requests(),2);assert.equal(f.node('pause-game').textContent,'Pause');assert.equal(f.game.phase,'tossing');
 f.document.exitPointerLock();assert.equal(f.node('pause-game').textContent,'Resume','native Escape unlock also pauses');
 f.opponents[2].fire('click');assert.equal(f.stage.dataset.opponent,'xuxin');assert.equal(f.game.phase,'ready');
 f.stage.fire('click',{detail:1});assert.equal(f.game.phase,'tossing','stage must not also invoke opponent reset');
 f.window.fire('blur');assert.equal(f.document.pointerLockElement,null);assert.equal(f.node('pause-game').textContent,'Resume');
 f=fixture('error');f.stage.fire('click',{detail:1});await Promise.resolve();assert.equal(f.game.phase,'tossing');assert.match(f.node('pointer-lock-hint').textContent,/unavailable/);
 f=fixture();f.stage.fire('click',{detail:0});assert.equal(f.requests(),0,'keyboard activation stays unlocked');assert.equal(f.game.phase,'tossing');
 f=fixture();const touch={pointerType:'touch',pointerId:2,button:0,clientX:200,clientY:240};f.stage.fire('pointerdown',touch);f.stage.fire('pointerup',touch);f.stage.fire('click',{detail:1});assert.equal(f.requests(),0);assert.equal(f.game.phase,'tossing');
 f=fixture();assert.equal(f.node('opponent-hint').hidden,false);assert.match(f.node('opponent-hint').textContent,/umpire checks service visibility/);
 f.opponents[3].fire('click');assert.equal(f.game.opponentProfile,'joo');assert.equal(f.stage.dataset.opponent,'joo');
 assert.equal(f.node('opponent-name').textContent,'Joo Sae-hyuk');assert.equal(f.node('opponent-hint').hidden,false);
 assert.equal(f.stage.getAttribute('aria-describedby'),'pointer-lock-hint opponent-hint');
 assert.equal(f.opponents[3].getAttribute('aria-pressed'),'true');assert.equal(f.opponents.filter(n=>n.getAttribute('aria-pressed')==='true').length,1);
 const pose=()=>{f.stage.fire('keydown',{key:'ArrowRight'});const [id,draw]=f.frames.entries().next().value;f.frames.delete(id);draw(1016);f.stage.fire('keyup',{key:'ArrowRight'});return f.node('far-racket').getAttribute('transform');};
 const feedback=(strokeType,spinTop,faceOpen=0)=>f.game.emit('hit','opponent',{x:0,y:0,z:.3,strokeType,spinTop,faceOpen});
 feedback('chop',-.8,.7);assert.match(f.node('shot-label').textContent,/Opponent · Chop · Backspin/);assert.match(f.node('rally-status').textContent,/Chop/);const chopPose=pose();
 feedback('float',0,.7);assert.match(f.node('shot-label').textContent,/Float · Flat/);const floatPose=pose();assert.notEqual(chopPose,floatPose,'chop and float strokes have distinct gestures');
 feedback('counter',.6);assert.match(f.node('shot-label').textContent,/Counterattack · Topspin/);assert.notEqual(pose(),chopPose,'counterattack gesture differs from a chop');
 feedback('chop',-.8,0);assert.notEqual(pose(),chopPose,'an open racket face is visible');
 for(const [strokeType,label] of [['high-loop','High loop'],['power-loop','Power loop']]){
   f.game.emit('hit','player',{x:0,y:2.7,z:.3,spinTop:.8,strokeType});assert.equal(f.node('shot-label').textContent,`You · ${label} · Topspin`);
 }
 f.node('reset-game').fire('click');assert.equal(f.game.opponentProfile,'joo');assert.equal(f.node('opponent-hint').hidden,false);assert.equal(f.node('shot-label').textContent,'Ready when you are');
 f.opponents[0].fire('click');assert.equal(f.stage.dataset.opponent,'malong');assert.equal(f.node('opponent-hint').hidden,true);
 assert.equal(f.stage.getAttribute('aria-describedby'),'pointer-lock-hint');
 for(const button of f.opponents.slice(0,5)){
   button.fire('click');assert.equal(f.game.opponentProfile,button.dataset.opponent);assert.equal(f.stage.dataset.opponent,button.dataset.opponent);
   assert.equal(button.getAttribute('aria-pressed'),'true');assert.equal(f.opponents.filter(n=>n.getAttribute('aria-pressed')==='true').length,1);
 }
 assert.equal(f.node('opponent-name').textContent,'Dimitrij Ovtcharov');assert.equal(f.node('opponent-hint').hidden,false);
 assert.match(f.node('opponent-hint').textContent,/chop and submarine backhand serves/);
 assert.match(f.node('opponent-hint').textContent,/topspin or heavy backspin, plus sidespin/);
 assert.match(f.node('opponent-hint').textContent,/lift.*adjust sideways/);
 assert.equal(f.stage.getAttribute('aria-describedby'),'pointer-lock-hint opponent-hint');
 f.opponents[5].fire('click');assert.equal(f.game.opponentProfile,'zhang');assert.equal(f.node('opponent-name').textContent,'Zhang Jike');
 assert.match(f.node('opponent-hint').textContent,/reverse serves.*topspin and backspin/);assert.match(f.node('opponent-hint').textContent,/banana flicks/);
 f.game.emit('hit','opponent',{x:0,y:0,z:.3,spinTop:.8,spinSide:1,strokeType:'banana-flick'});
 assert.match(f.node('shot-label').textContent,/Banana flick/);
 for(const reducedMotion of [false,true]){
   f=fixture('success',reducedMotion);f.opponents[4].fire('click');
   const poses={};
   for(const [serveType,label] of [['chop','Chop serve'],['backhand','Submarine backhand serve']]){
     f.node('reset-game').fire('click');
     f.game.phase='tossing';f.game.server='opponent';f.game.serveType=serveType;f.game.serveProgress=.45;
     f.game._tossStart=f.game.time-.3;Object.assign(f.game.ball,{z:.6,vz:2});
     f.game.emit('toss','opponent',{serveType});
     assert.equal(f.node('rally-status').textContent,`Preparing · ${label}`);
     assert.match(f.node('game-hint').textContent,/Read the spin after contact/);
     poses[serveType]=pose();assert.equal(f.stage.dataset.serveType,serveType);
     f.game.phase='playing';
     f.game.emit('serve','opponent',{serveType,spinTop:-.8,spinSide:.65});
     assert.equal(f.node('shot-label').textContent,`Opponent · ${label} · Right sidespin · Backspin`);
     assert.equal(f.node('rally-status').textContent,`Opponent · ${label}`);
     const sweep=pose();assert.notEqual(sweep,poses[serveType],'serve follow-through differs from preparation');
     f.node('reset-game').fire('click');assert.equal(f.stage.dataset.serveType,'');
     assert.equal(f.node('shot-label').textContent,'Ready when you are');
     assert.equal(f.node('opponent-hint').hidden,false);assert.equal(f.game.opponentProfile,'ovtcharov');
     const rest=f.node('far-racket').getAttribute('transform');assert.notEqual(rest,sweep,'new match clears the serve gesture');
     f.game.emit('serve','opponent',{serveType,spinTop:-.8,spinSide:.65});pose();
     f.opponents[0].fire('click');assert.equal(f.stage.dataset.serveType,'');assert.equal(f.node('opponent-hint').hidden,true);
     assert.equal(f.node('far-racket').getAttribute('transform'),rest,'changing player clears the serve gesture');
     f.opponents[4].fire('click');
   }
   assert.notEqual(poses.chop,poses.backhand,'chop and submarine preparation are distinct, including reduced motion');
   const height=transform=>Number(transform.match(/translate\([^ ]+ ([^)]+)\)/)[1]);
   assert(height(poses.backhand)>height(poses.chop),'submarine backhand visibly crouches below the chop preparation');
 }
 for(const [random,serveType,label] of [[.25,'chop','Chop serve'],[.75,'backhand','Submarine backhand serve']]){
   f=fixture('success',false);f.opponents[4].fire('click');f.game.random=()=>random;
   f.game.scores.player=2;f.stage.fire('click',{detail:0});
   assert.equal(f.stage.dataset.serveType,serveType,'an actual opponent toss starts the matching preparation');
   let now=1000;
   const advance=()=>{const [id,draw]=f.frames.entries().next().value;f.frames.delete(id);draw(now+=1000/60);};
   for(let i=0;i<80&&f.game.phase==='tossing';i++)advance();
   assert.equal(f.game.phase,'playing');assert.equal(f.game.lastServeContact.serveType,serveType);
   assert(f.node('shot-label').textContent.includes(label),'the actual serve exposes its style');
   assert.equal(f.stage.dataset.serveType,serveType);
   for(let i=0;i<25;i++)advance();
   assert.equal(f.stage.dataset.serveType,'','the follow-through recovers before the rally');
 }
 for(const reducedMotion of [false,true])for(const [random,decision] of [[.3,null],[.75,'warning'],[.95,'fault']]){
   f=fixture('success',reducedMotion);f.game.random=()=>random;f.game.scores.player=2;
   f.stage.fire('click',{detail:0});let now=1000,sawHead=false;
   const advance=()=>{const next=f.frames.entries().next().value;if(!next)return;const [id,draw]=next;f.frames.delete(id);draw(now+=1000/60);};
   for(let i=0;i<80&&f.game.phase==='tossing';i++){advance();sawHead ||= f.node('far-serve-head').getAttribute('opacity')==='1';}
   assert.equal(sawHead,!!decision,'head obstruction appears only when the actual serve is doubtful or hidden');
   if(decision){
     assert.equal(f.node('umpire-panel').dataset.decision,decision);assert.equal(f.game.scores.player,decision==='warning'?2:3);
     assert.match(f.node('umpire-call').textContent,decision==='warning'?/Warning.*replay/:/Hidden serve/);
     assert.equal(f.stage.dataset.serveConcealed,'false','the ruling clears the obstructing pose');
     if(decision==='warning'){
       f.stage.fire('click',{detail:0});for(let i=0;i<80&&f.game.phase==='tossing';i++)advance();
       assert.equal(f.node('umpire-panel').dataset.decision,'fault');assert.equal(f.game.scores.player,3,'a repeated doubtful serve loses a point');
     }
   }else {assert.equal(f.game.phase,'playing');assert.equal(f.game.lastServeContact.serveType,'hook');}
   f.node('reset-game').fire('click');assert.equal(f.node('umpire-call').textContent,'Ready to play');
   assert.equal(f.node('umpire-player-score').textContent,'0');assert.equal(f.node('far-serve-head').getAttribute('opacity'),'0');
 }
 // The preparation clock starts after the break, pauses, and penalizes only once.
 f=fixture();f.game.phase='playing';f.game.award('player','miss');f.stage.fire('keydown',{key:'ArrowRight'});f.stage.fire('keyup',{key:'ArrowRight'});
 let clockNow=1000;
 const runFrames=count=>{for(let i=0;i<count;i++){const next=f.frames.entries().next().value;if(!next)break;const [id,draw]=next;f.frames.delete(id);draw(clockNow+=1000/60);}};
 runFrames(130);assert(f.game.serveClockActive);assert.equal(f.game.server,'player');assert.equal(f.node('pause-game').disabled,false);
 f.node('pause-game').fire('click');const timeLeft=f.game.serveClockRemaining;runFrames(100);assert.equal(f.game.serveClockRemaining,timeLeft);assert.equal(f.node('serve-clock-label').textContent,'Clock paused');
 f.node('pause-game').fire('click');runFrames(650);assert.equal(f.game.scores.opponent,1);assert.equal(f.game.lastRuling.reason,'serve-timeout');assert.equal(f.game.serveClockActive,false);
 runFrames(900);assert.equal(f.game.scores.opponent,1);assert.match(f.node('stage-prompt').textContent,/Click to restart/);
 assert.equal(f.node('serve-clock-label').textContent,'Time expired');assert.equal(f.node('serve-clock-value').textContent,'0s');
 f.stage.fire('click',{detail:0});assert.equal(f.game.phase,'tossing');assert.equal(f.node('serve-clock-label').textContent,'Game serve clock');assert.equal(f.node('serve-clock-value').textContent,'10s');
 // Opponents prepare automatically, so waiting cannot force an AI timeout.
 f=fixture();f.game.scores.player=1;f.game.phase='playing';f.game.award('player','miss');f.stage.fire('keydown',{key:'ArrowRight'});f.stage.fire('keyup',{key:'ArrowRight'});
 clockNow=1000;runFrames(190);assert.equal(f.game.server,'opponent');assert.equal(f.game.phase,'tossing');
 for(const reducedMotion of [false,true]){
   f=fixture('success',reducedMotion);f.opponents[4].fire('click');const poses={};
   for(const [strokeType,label] of [['backhand-rip','Backhand rip'],['backhand-loop','Backhand loop']]){
     f.game.emit('hit','opponent',{x:0,y:0,z:.3,spinTop:.8,strokeType});assert.match(f.node('shot-label').textContent,new RegExp(label));poses[strokeType]=pose();
   }
   assert.notEqual(poses['backhand-rip'],poses['backhand-loop'],'rip and loop have different actual paddle gestures');
 }
 const wangPreparation=[];
 for(const [profile,random,serveSpin,label] of [
   ['wang',.1,'sidespin','Heavy sidespin'],['wang',.5,'topspin','Fast topspin'],['wang',.9,'backspin','Slow heavy backspin'],
   ['ovtcharov',.1,'topspin','Fast topspin'],['ovtcharov',.8,'backspin','Slow heavy backspin']
 ]){
   f=fixture('success',false);f.opponents.find(button=>button.dataset.opponent===profile).fire('click');
   f.game.random=()=>random;f.game.scores.player=2;f.stage.fire('click',{detail:0});
   f.game.serveVisibility='legal';
   assert.equal(f.game.serveSpin,serveSpin);
   assert.equal(f.node('shot-label').textContent,'Ready when you are','the selected spin is not announced during the toss');
   assert(!/Heavy sidespin|Fast topspin|Slow heavy backspin/.test(f.node('rally-status').textContent));
   assert(!/Heavy sidespin|Fast topspin|Slow heavy backspin/.test(f.node('game-hint').textContent));
   let now=1000,lastPreparation;
   for(let i=0;i<80&&f.game.phase==='tossing';i++){
     lastPreparation=f.node('far-racket').getAttribute('transform');
     const [id,draw]=f.frames.entries().next().value;f.frames.delete(id);draw(now+=1000/60);
   }
   if(profile==='wang')wangPreparation.push(lastPreparation);
   assert.equal(f.game.lastServeContact.serveSpin,serveSpin);
   assert(f.node('shot-label').textContent.includes(label),'the struck serve names its actual spin variation');
   assert(f.node('rally-status').textContent.includes(label));
   assert.match(f.node('game-hint').textContent,serveSpin==='topspin'?/controlled/:serveSpin==='backspin'?/Lift firmly/:/sharp change/);
 }
 assert.equal(new Set(wangPreparation).size,1,'Wang uses the same legal preparation for every spin variation');
 // Each hand winds up before impact, meets the actual ball center, and recovers.
 const gestureTrace=(profile,hand,type='drive',reducedMotion=false)=>{
   const g=fixture('success',reducedMotion);g.opponents.find(button=>button.dataset.opponent===profile).fire('click');
   g.game.opponentHand=hand;g.game.phase='playing';g.game.shot={side:'player',receiver:'opponent',bounceCount:0,expected:['opponent']};
   Object.assign(g.game.ball,{x:0,y:.4,z:1.8,vx:0,vy:-2,vz:0});g.views[0].fire('click');
   assert.equal(g.stage.dataset.opponentHand,hand);assert.equal(g.stage.dataset.strokePhase,'prepare');
   const preparation=g.node('far-wrist').getAttribute('transform');
   const handedness=['wang','xuxin'].includes(profile)?'left':'right';
   const contact={x:g.game.opponentX,y:g.game.opponentY??-.14,z:g.game.opponentZ};
   const projected=g.game.project(contact.x,contact.y,contact.z);
   g.game.emit('hit','opponent',{...contact,spinTop:.8,strokeType:type,hand,handedness});
   // Draw the contact frame without advancing the ball or resetting the opponent.
   g.views[0].fire('click');
   assert(g.node('far-racket').getAttribute('transform').startsWith(`translate(${projected.x} ${projected.y})`),'impact is centered on the real contact');
   assert.match(g.node('shot-label').textContent,new RegExp(hand==='backhand'?'Backhand':'Forehand'));
   const contactPose=g.node('far-racket').getAttribute('transform'),contactWrist=g.node('far-wrist').getAttribute('transform');
   g.game.phase='ready';g.stage.fire('keydown',{key:'ArrowRight'});g.stage.fire('keyup',{key:'ArrowRight'});
   let now=1000;const poses=[],wrists=[],phases=[],trails=[];
   const advance=()=>{const next=g.frames.entries().next().value;if(!next)return;const [id,draw]=next;g.frames.delete(id);draw(now+=1000/120);};
   for(let i=0;i<65;i++){advance();if([2,8,18,30,45,64].includes(i)){poses.push(g.node('far-racket').getAttribute('transform'));wrists.push(g.node('far-wrist').getAttribute('transform'));phases.push(g.stage.dataset.strokePhase);trails.push(g.node('far-stroke-trail').getAttribute('opacity'));}}
   assert(phases.includes('follow-through')&&phases.includes('recover'));assert.equal(phases.at(-1),'ready');
   assert.equal(wrists.at(-1),'rotate(0)');assert.equal(g.node('far-stroke-trail').getAttribute('opacity'),'0');
   if(reducedMotion){assert(trails.every(value=>value==='0'));assert.equal(new Set(poses.slice(0,4)).size,1,'reduced motion keeps one compact pose');}
   else {assert(new Set(poses.slice(0,5)).size>=4,'continuous swing advances across multiple distinct poses');assert(new Set(wrists.slice(0,5)).size>=4,'the wrist turns throughout the swing');}
   return {g,preparation,contactPose,contactWrist,poses,wrists};
 };
 for(const profile of ['malong','wang','xuxin','joo','ovtcharov','zhang']){
   const fore=gestureTrace(profile,'forehand'),back=gestureTrace(profile,'backhand');
   assert.notEqual(fore.preparation,back.preparation);assert.notEqual(fore.poses[2],back.poses[2]);
 }
 const banana=gestureTrace('zhang','backhand','banana-flick'),ordinary=gestureTrace('zhang','backhand','drive');
 assert.notEqual(banana.contactWrist,ordinary.contactWrist);assert.notEqual(banana.wrists[2],ordinary.wrists[2]);
 assert(banana.poses.some(pose=>pose!==ordinary.poses[2]));
 const right=gestureTrace('malong','backhand'),left=gestureTrace('wang','backhand');
 assert.equal(Number(right.wrists[2].match(/rotate\(([^)]+)/)[1]),-Number(left.wrists[2].match(/rotate\(([^)]+)/)[1]),'left-hand wrist movement mirrors right-hand movement');
 for(const type of ['banana-flick','backhand-rip','backhand-loop'])gestureTrace('zhang','backhand',type,true);
 f=fixture('success',false);f.game.phase='playing';f.game.shot={side:'player',receiver:'opponent',bounceCount:0,expected:['opponent']};Object.assign(f.game.ball,{y:.8,z:1.8,vx:0,vy:0,vz:0});
 f.game.emit('hit','opponent',{x:0,y:0,z:.4,hand:'backhand',handedness:'right',strokeType:'banana-flick'});pose();
 f.node('pause-game').fire('click');const frozenWrist=f.node('far-wrist').getAttribute('transform');assert.equal(f.frames.size,0);
 f.views[0].fire('click');assert.equal(f.node('far-wrist').getAttribute('transform'),frozenWrist,'paused redraw does not advance the wrist');
 f.node('reset-game').fire('click');assert.equal(f.node('far-wrist').getAttribute('transform'),'rotate(0)');assert.equal(f.stage.dataset.strokePhase,'ready');assert.equal(f.node('far-stroke-trail').getAttribute('opacity'),'0');
 // The player's left hand changes grip without moving or reshaping the paddle face.
 f=fixture('success',false);const playerGrips={},playerFaces={};
 for(const hand of ['forehand','backhand']){
   f.game.playerHand=hand;f.game.emit('hit','player',{x:0,y:2.88,z:.4,hand,handedness:'left',spinTop:.8});f.views[0].fire('click');
   playerGrips[hand]=f.node('near-grip').getAttribute('transform');playerFaces[hand]=f.node('near-racket').getAttribute('transform');
   assert.equal(f.stage.dataset.playerHand,hand);assert.match(playerGrips[hand],/^scale\(-1 1\)/);assert.match(f.node('shot-label').textContent,new RegExp(hand==='forehand'?'Forehand':'Backhand'));
 }
 assert.notEqual(playerGrips.forehand,playerGrips.backhand);assert.equal(playerFaces.forehand,playerFaces.backhand,'hand changes leave the rendered paddle ellipse and collision footprint unchanged');
 console.log('PASS: camera switch preserves rally, input mapping, stored preference, lock/relock, relative movement and edge recovery, Escape/native unlock pause, blur release, six profile choices, Joo guidance and stroke feedback, Ovtcharov mixed spin serves, strict visible/doubtful/hidden rulings, replay and repeat fault, preparation clock pause/timeout/AI preparation, six-player forehand/backhand windup, contact alignment, multi-frame wrist/follow-through/recovery, left/right mirror, left-handed player grip, pause/reset/reduced motion, rip versus loop gestures, three unannounced spin variations, reset, reduced motion, denial fallback, keyboard and touch.');
})().catch(e=>{console.error(e);process.exitCode=1;});
