const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Game=require('../table-tennis-engine.js');
const source=fs.readFileSync(require.resolve('../table-tennis.js'),'utf8');
function fixture(mode='success'){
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
  const opponents=['malong','wang','xuxin'].map(id=>{const n=new Target();n.dataset.opponent=id;return n;});
  document.getElementById=node;document.querySelector=()=>null;
  document.querySelectorAll=selector=>selector==='.opponent-picker button[data-opponent]'?opponents:[...opponents,...(stage.dataset.opponent?[stage]:[])];
  document.pointerLockElement=null;document.hidden=false;
  document.exitPointerLock=()=>{document.pointerLockElement=null;document.fire('pointerlockchange');};
  stage.requestPointerLock=()=>{requests++;if(mode==='error')return Promise.reject(Error('Denied'));document.pointerLockElement=stage;document.fire('pointerlockchange');return Promise.resolve();};
  node('rally-scene').getScreenCTM=()=>({inverse:()=>({a:.5,b:0,c:0,d:.5})});
  window.parent=window;
  class TestGame extends Game{constructor(opts){super(opts);game=this;}}
  vm.runInNewContext(source,{document,window,TableTennisGame:TestGame,matchMedia:()=>({matches:true}),performance:{now:()=>1000},CustomEvent:class{constructor(type,opts){this.type=type;Object.assign(this,opts);}},DOMPoint:class{constructor(x,y){this.x=x;this.y=y;}matrixTransform(){return this;}},requestAnimationFrame:fn=>{frames.set(++nextFrame,fn);return nextFrame;},cancelAnimationFrame:id=>frames.delete(id),Math,Set,MutationObserver:class{observe(){}}});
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
 console.log('PASS: lock/relock, relative movement and edge recovery, Escape/native unlock pause, blur release, profile clicks, denial fallback, keyboard and touch.');
})().catch(e=>{console.error(e);process.exitCode=1;});
