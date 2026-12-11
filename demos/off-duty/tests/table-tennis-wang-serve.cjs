const assert=require('node:assert/strict');
const Game=require('../table-tennis-engine.js');
const rates=[30,60,120,144,240];
function hook({fps=240,x=0,top=.5,side=.5,placement=.5,jitter=.5,assisted=false,playerX=0}={}){
  const draws=[top,side,placement,jitter],events=[];let incoming;
  const g=new Game({assisted,opponentProfile:'wang',random:()=>draws.shift()??.5,onEvent:e=>{events.push(e);if(e.type==='bounce'&&e.serve)incoming={...g.ball};}});
  if(assisted)g.scores.player=2;
  g.opponentX=x;g.playerX=g.playerTarget=playerX;
  assert(g.serve());assert.equal(g.phase,'tossing');assert.equal(g.serveType,'hook');assert.equal(g.serveConcealed,false);
  assert.equal(events[0].type,'toss');assert.equal(events[0].serveType,'hook');
  let peak=.28,hiddenPrep=0,visiblePrep=0,contact;
  for(let frame=0;frame<fps*4;frame++){
    if(g.phase==='tossing'){
      peak=Math.max(peak,g.ball.z);
      if(g.serveConcealed){hiddenPrep++;assert(g.serveProgress>=.86,'concealment is limited to the final preparation');}
      else visiblePrep++;
    }
    if(g.phase==='playing'&&!contact)contact=events.find(e=>e.type==='serve');
    if(events.filter(e=>e.type==='bounce'&&e.serve).length===2||g.phase==='point')break;
    g.step(1/fps);
  }
  assert(peak>.80,'hook serve must start with a real high toss');
  assert(hiddenPrep>0&&visiblePrep>hiddenPrep*3,'ball should be visible for most of the toss');
  assert.equal(contact?.serveType,'hook');assert.equal(contact.serveConcealed,true);
  assert(contact.z>.39&&contact.z<=.43);
  assert(Math.abs(contact.spinTop+(.65+top*.6))<1e-9,'backspin varies with the chosen brush');
  assert(Math.abs(contact.spinSide-(1+side*.4))<1e-9,'hook brushing applies strong variable sidespin');
  assert(contact.motionX>2.7&&contact.motionZ<-1.3,'friction sound receives real brush strength');
  const bounces=events.filter(e=>e.type==='bounce'&&e.serve);
  assert.deepEqual(bounces.map(e=>e.side),['opponent','player']);
  assert(!events.slice(0,events.indexOf(bounces[1])).some(e=>e.type==='net'||e.type==='point'));
  assert(bounces.every(e=>Math.abs(e.x)<=.76));
  const center=placement<1/3?-.62:placement<2/3?.62:Math.max(-.4,Math.min(.4,playerX));
  assert(Math.abs(bounces[1].x-center-(jitter-.5)*.04)<.025,'hook serve must reach its chosen sideline or body placement');
  assert(bounces[1].y>2.25&&bounces[1].y<2.47);
  assert(incoming.spinTop<-.20&&incoming.spinSide>.4,'rotation must survive real table friction');
  assert.equal(g.serveConcealed,false,'the ball cannot stay concealed in flight');
  return {g,events,contact};
}
for(const fps of rates)for(const x of [-.5,0,.5])for(const top of [0,1])for(const side of [0,1])for(const placement of [0,.5,.99])for(const jitter of [0,1])hook({fps,x,top,side,placement,jitter});
for(const fps of rates)for(const placement of [0,.5,.99])for(const playerX of [-.35,.35])hook({fps,placement,playerX,assisted:true});

// The brief body/arm overlap ends immediately after contact, even before the
// first bounce. The launch continues through normal physics during that time.
const conceal=hook().contact;
assert(conceal.serveConcealed);
const timed=new Game({opponentProfile:'wang',random:()=>.5});timed.serve();
while(timed.phase==='tossing')timed.step(1/240);
assert(timed.serveConcealed);const startY=timed.ball.y;
for(let i=0;i<12;i++)timed.step(1/240);
assert.equal(timed.serveConcealed,false);assert(timed.ball.y>startY+.1);

// A hook belongs only to Wang's service turn. Both control modes preserve
// two services per turn and one per turn after deuce; human strokes stay human.
for(const assisted of [false,true]){
  const g=new Game({assisted,opponentProfile:'wang',random:()=>.5});
  for(const scores of [{player:0,opponent:0},{player:1,opponent:0},{player:2,opponent:0},{player:3,opponent:0},{player:10,opponent:10},{player:11,opponent:10}]){
    g.reset();g.scores={...scores};const server=g.serverForScore();assert(g.serve());
    assert.equal(g.server,server);
    if(server==='opponent'){
      assert.equal(g.phase,'tossing');assert.equal(g.serveType,'hook');
      while(g.phase==='tossing')g.step(1/240);
      assert.equal(g.lastServeContact.serveType,'hook');
    }else{
      assert.equal(g.serveType,null);assert.equal(g.serveConcealed,false);
      assert.equal(g.phase,assisted?'tossing':'playing');
      if(assisted){for(let i=0;i<240;i++)g.step(1/240);assert.equal(g.pointReason,'toss-miss');assert.equal(g.lastServeContact,null);}
      else assert.equal(g.ball.spinTop,0);
    }
    if(g.phase==='playing'){g.award('player','miss');assert.equal(g.scores.player,scores.player+1);assert.equal(g.server,g.serverForScore());}
  }
  g.reset();assert.equal(g.opponentProfile,'wang');assert.equal(g.serveConcealed,false);
}
console.log('PASS: Wang hook serves reach both sidelines and the body, use varied heavy sidespin/backspin, conceal only contact preparation, preserve human service and scoring, and complete legal bounces at 30–240 fps.');
