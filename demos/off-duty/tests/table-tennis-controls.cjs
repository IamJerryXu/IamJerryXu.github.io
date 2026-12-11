const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Game=require('../table-tennis-engine.js');
const source=fs.readFileSync(require.resolve('../table-tennis.js'),'utf8');
function fixture(mode='success',reducedMotion=true){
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
  const opponents=['malong','wang','xuxin','joo','ovtcharov'].map(id=>{const n=new Target();n.dataset.opponent=id;return n;});
  document.getElementById=node;document.querySelector=()=>null;
  document.querySelectorAll=selector=>selector==='.opponent-picker button[data-opponent]'?opponents:[...opponents,...(stage.dataset.opponent?[stage]:[])];
  document.pointerLockElement=null;document.hidden=false;
  document.exitPointerLock=()=>{document.pointerLockElement=null;document.fire('pointerlockchange');};
  stage.requestPointerLock=()=>{requests++;if(mode==='error')return Promise.reject(Error('Denied'));document.pointerLockElement=stage;document.fire('pointerlockchange');return Promise.resolve();};
  node('rally-scene').getScreenCTM=()=>({inverse:()=>({a:.5,b:0,c:0,d:.5})});
  window.parent=window;
  class TestGame extends Game{constructor(opts){super(opts);game=this;}}
  vm.runInNewContext(source,{document,window,TableTennisGame:TestGame,matchMedia:()=>({matches:reducedMotion}),performance:{now:()=>1000},CustomEvent:class{constructor(type,opts){this.type=type;Object.assign(this,opts);}},DOMPoint:class{constructor(x,y){this.x=x;this.y=y;}matrixTransform(){return this;}},requestAnimationFrame:fn=>{frames.set(++nextFrame,fn);return nextFrame;},cancelAnimationFrame:id=>frames.delete(id),Math,Set,MutationObserver:class{observe(){}}});
  return {document,window,stage,node,opponents,game,frames,requests:()=>requests};
}
(async()=>{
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
 f=fixture();assert.equal(f.node('opponent-hint').hidden,false);assert.match(f.node('opponent-hint').textContent,/hides his racket behind his head/);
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
 for(const button of f.opponents){
   button.fire('click');assert.equal(f.game.opponentProfile,button.dataset.opponent);assert.equal(f.stage.dataset.opponent,button.dataset.opponent);
   assert.equal(button.getAttribute('aria-pressed'),'true');assert.equal(f.opponents.filter(n=>n.getAttribute('aria-pressed')==='true').length,1);
 }
 assert.equal(f.node('opponent-name').textContent,'Dimitrij Ovtcharov');assert.equal(f.node('opponent-hint').hidden,false);
 assert.match(f.node('opponent-hint').textContent,/chop and submarine backhand serves/);
 assert.match(f.node('opponent-hint').textContent,/topspin or heavy backspin, plus sidespin/);
 assert.match(f.node('opponent-hint').textContent,/lift.*adjust sideways/);
 assert.equal(f.stage.getAttribute('aria-describedby'),'pointer-lock-hint opponent-hint');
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
 for(const reducedMotion of [false,true]){
   f=fixture('success',reducedMotion);f.game.random=()=>.3;f.game.scores.player=2;
   assert.match(f.node('opponent-hint').textContent,/wide angles and body placements/);
   f.stage.fire('click',{detail:0});assert.equal(f.stage.dataset.serveType,'hook');
   assert.equal(f.node('rally-status').textContent,'Preparing · Hook serve');
   let now=1000,concealedBeforeContact=false,preparePose;
   const advance=()=>{const [id,draw]=f.frames.entries().next().value;f.frames.delete(id);draw(now+=1000/60);};
   for(let i=0;i<80&&f.game.phase==='tossing';i++){
     advance();
     if(f.game.phase==='tossing'&&f.game.serveConcealed){
       concealedBeforeContact=true;assert.equal(f.stage.dataset.serveConcealed,'true');
       assert.equal(f.node('far-serve-head').getAttribute('opacity'),'1');
       preparePose=f.node('far-racket').getAttribute('transform');
     }
   }
   assert(concealedBeforeContact,'the lowered head blocks the racket path before the hook serve');
   assert.equal(f.game.lastServeContact.serveType,'hook');assert.match(f.node('shot-label').textContent,/Hook serve/);
   assert.equal(f.stage.dataset.serveConcealed,'true');
   assert.notEqual(f.node('far-racket').getAttribute('transform'),preparePose,'hook brush follows its preparation');
   const ballAtContact=f.node('rally-ball').getAttribute('transform');
   for(let i=0;i<9;i++)advance();
   assert.equal(f.stage.dataset.serveConcealed,'false');assert.equal(f.node('far-serve-head').getAttribute('opacity'),'0');
   assert.notEqual(f.node('rally-ball').getAttribute('transform'),ballAtContact,'the live ball continues moving after contact');
   assert.notEqual(f.node('rally-ball').getAttribute('opacity'),'0','concealment never makes the ball disappear');
   assert.equal(f.node('rally-ball').style.opacity,undefined);
   f.node('reset-game').fire('click');assert.equal(f.node('far-serve-head').getAttribute('opacity'),'0');
   assert.equal(f.stage.dataset.serveConcealed,'false');assert.equal(f.stage.dataset.serveType,'');
   f.game.scores.player=2;f.stage.fire('click',{detail:0});
   for(let i=0;i<80&&!f.game.serveConcealed;i++)advance();
   assert.equal(f.stage.dataset.serveConcealed,'true');
   f.opponents[3].fire('click');assert.equal(f.stage.dataset.serveConcealed,'false');
   assert.equal(f.node('far-serve-head').getAttribute('opacity'),'0');assert.match(f.node('opponent-hint').textContent,/Joo mixes/);
 }
 const wangPreparation=[];
 for(const [profile,random,serveSpin,label] of [
   ['wang',.1,'sidespin','Heavy sidespin'],['wang',.5,'topspin','Fast topspin'],['wang',.9,'backspin','Slow heavy backspin'],
   ['ovtcharov',.1,'topspin','Fast topspin'],['ovtcharov',.8,'backspin','Slow heavy backspin']
 ]){
   f=fixture('success',false);f.opponents.find(button=>button.dataset.opponent===profile).fire('click');
   f.game.random=()=>random;f.game.scores.player=2;f.stage.fire('click',{detail:0});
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
 assert.equal(new Set(wangPreparation).size,1,'Wang uses the same concealed preparation for every spin variation');
 console.log('PASS: lock/relock, relative movement and edge recovery, Escape/native unlock pause, blur release, five profile choices, Joo guidance and stroke feedback, Ovtcharov mixed spin serves, Wang head concealment and three unannounced spin variations, reset, reduced motion, denial fallback, keyboard and touch.');
})().catch(e=>{console.error(e);process.exitCode=1;});
