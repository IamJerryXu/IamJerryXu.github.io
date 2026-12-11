const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
function advance(g,seconds,fps=60){while(seconds>1e-9){const dt=Math.min(seconds,1/fps);g.step(dt);seconds-=dt;}}
function fixture(random=.5,options={}){
 const events=[];
 const game=new Game({umpire:true,opponentProfile:'wang',random:()=>random,onEvent:e=>events.push(e),...options});
 return {game,events};
}
for(const fps of rates){
 // No timers before entering a game, or repeated point deductions while idle.
 const {game:g,events}=fixture(.5,{assisted:true});
 advance(g,12,fps);assert.deepEqual(g.scores,{player:0,opponent:0});assert.equal(g.serveClockActive,false);
 assert(g.armServeClock());advance(g,4,fps);assert(Math.abs(g.serveClockRemaining-6)<1e-7);
 const paused=g.serveClockRemaining;g.step(0);g.step(NaN);assert.equal(g.serveClockRemaining,paused,'paused simulation cannot consume service time');
 assert(g.armServeClock());assert.equal(g.serveClockRemaining,paused,'repeat clicks cannot reset a running timer');
 advance(g,5.9,fps);assert.equal(g.scores.opponent,0);advance(g,.2,fps);
 assert.equal(g.scores.opponent,1);assert.equal(g.phase,'point');assert.equal(g.serveClockActive,false);assert.equal(g.serveClockRemaining,0);
 assert.equal(g.lastRuling.reason,'serve-timeout');assert.equal(g.lastRuling.side,'player');
 advance(g,30,fps);assert.equal(g.scores.opponent,1,'expiry must not loop and deduct additional points');
 assert.equal(g.ruleService('player','serve-timeout'),false,'duplicate fault cannot score again');
 assert(g.armServeClock());assert.equal(g.serveClockRemaining,10);advance(g,10.1,fps);
 assert.equal(g.scores.opponent,2);assert.equal(g.server,'opponent','service rotates after two genuine scored points');
 assert.equal(events.filter(e=>e.type==='referee').length,2);
}
for(const fps of rates){
 const {game:g,events}=fixture(.75);
 g.armServeClock();assert(g.toss());assert.equal(g.serveVisibility,'doubtful');
 let visibleConceal=false;
 for(let t=0;t<1&&g.phase==='tossing';t+=1/fps){g.step(1/fps);visibleConceal ||= g.serveConcealed;}
 assert(visibleConceal,'doubtful service needs an actual obscured contact preparation');
 assert.equal(g.phase,'ready');assert.deepEqual(g.scores,{player:0,opponent:0});
 assert.equal(g.serviceWarnings.opponent,1);assert.equal(g.lastRuling.decision,'warning');assert.equal(g.server,'opponent');
 assert.equal(events.some(e=>e.type==='serve'),false,'warning interrupts contact before a playable serve is launched');
 advance(g,15,fps);assert.deepEqual(g.scores,{player:0,opponent:0});
 assert(g.armServeClock());g.toss();advance(g,1,fps);
 assert.equal(g.phase,'point');assert.equal(g.scores.player,1);assert.equal(g.lastRuling.decision,'fault');
 assert.equal(g.server,'opponent','warning does not consume a serve; only the second suspicious serve scores');
 assert.equal(g.serviceWarnings.opponent,1);
 g.reset();assert.deepEqual(g.serviceWarnings,{player:0,opponent:0});assert.equal(g.lastRuling,null);
}
for(const fps of rates){
 const hidden=fixture(.95);hidden.game.toss();advance(hidden.game,1,fps);
 assert.equal(hidden.game.scores.player,1);assert.equal(hidden.game.lastRuling.reason,'hidden-serve');
 assert.equal(hidden.game.lastRuling.decision,'fault');assert.equal(hidden.game.serviceWarnings.opponent,0,'clearly illegal serve does not get a free warning');
 const legal=fixture(.5);legal.game.armServeClock();legal.game.toss();
 for(let t=0;t<.72;t+=1/fps){legal.game.step(1/fps);assert.equal(legal.game.serveConcealed,false,'legal hook must stay visible');}
 assert(legal.events.some(e=>e.type==='serve'));assert.equal(legal.events.some(e=>e.type==='referee'),false);
 assert.equal(legal.game.serveClockActive,false);
 const missed=fixture(.5,{assisted:true});missed.game.armServeClock();missed.game.toss();advance(missed.game,1,fps);
 assert.equal(missed.game.scores.opponent,1);assert.equal(missed.game.lastRuling.reason,'toss-miss');
 assert.equal(missed.game.serveClockActive,false,'missed toss ends the point instead of allowing endless retries');
}
const practice=new Game({assisted:true});practice.armServeClock();assert.equal(practice.serveClockActive,false);
practice.toss();advance(practice,1);assert.equal(practice.phase,'ready');assert.deepEqual(practice.scores,{player:0,opponent:0});
// Deuce faults follow the same two-point lead and every-point service rotation.
const deuce=fixture(.5,{assisted:true}).game;deuce.scores={player:10,opponent:10};
deuce.armServeClock();advance(deuce,10.1);assert.deepEqual(deuce.scores,{player:10,opponent:11});assert.equal(deuce.phase,'point');assert.equal(deuce.server,'opponent');
deuce.armServeClock();advance(deuce,10.1);assert.deepEqual(deuce.scores,{player:11,opponent:11});assert.equal(deuce.phase,'point');
console.log('PASS: optional umpire, no idle clock, pause-safe single-expiry preparation timer, service rotation, first doubtful warning/replay, later doubtful fault, immediate clear-hidden fault, visibly legal hooks, missed-toss faults, deuce and unchanged practice at 30–240 fps.');
