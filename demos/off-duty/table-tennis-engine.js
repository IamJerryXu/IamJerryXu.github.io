/* Small, deterministic table-tennis simulation. Coordinates are metres;
   the table is x [-.76,.76], y [0,2.74], its surface is z=0. */
(function (root) {
  'use strict';
  const G = 9.8, NET_Y = 1.37, NET_HEIGHT = .1525, HALF_WIDTH = .76, NET_HALF_WIDTH = HALF_WIDTH + .1525;
  const NEAR = 2.88, FAR = -.14, RESTITUTION = .9, PADDLE_RADIUS = .23;
  const MANUAL_MIN_Z=-.45, MANUAL_MAX_Z=1.85;
  const TOP_MAGNUS=.65, SIDE_MAGNUS=.70, TOP_TRANSFER=.45, SIDE_TRANSFER=.55;
  const OPPONENTS={
    zhang:{handedness:'right',move:1.55,reaction:.065,aim:.028,power:1.23,spin:2.5,read:.96,error:.06,dive:0},
    malong:{handedness:'right',move:1.5,reaction:.07,aim:.045,power:1.12,spin:1.05,read:.94,error:.055,dive:0},
    wang:{handedness:'left',move:.95,reaction:.15,aim:.15,power:.97,spin:.85,read:.62,error:.24,dive:.22},
    xuxin:{handedness:'left',move:1.25,reaction:.10,aim:.075,power:1.04,spin:2.1,read:.88,error:.10,dive:0},
    joo:{handedness:'right',move:1.35,reaction:.09,aim:.055,power:.90,spin:1.2,read:.93,error:.065,dive:0},
    ovtcharov:{handedness:'right',move:1.38,reaction:.085,aim:.065,power:1.36,spin:2.35,read:.91,error:.085,dive:0}
  };
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const other = side => side === 'player' ? 'opponent' : 'player';
  const spinName = (top,side) => {
    const t=Math.abs(top)>.12?(top>0?'top':'back'):'';
    const s=Math.abs(side)>.12?(side>0?'right':'left'):'';
    return t&&s?t+'-'+s:t||s||'flat';
  };
  // Flight and table friction are shared by live play and the serve aim solver.
  // The solver chooses only launch velocity; every visible bounce remains live.
  function advanceBall(b,direction,dt) {
    b.spinTop=(b.spinTop||0)*Math.exp(-.45*dt);b.spinSide=(b.spinSide||0)*Math.exp(-.45*dt);
    const wx=-direction*TOP_MAGNUS*b.spinTop,wz=-direction*SIDE_MAGNUS*b.spinSide;
    const ax=-wz*b.vy,ay=wz*b.vx-wx*b.vz,az=wx*b.vy-G;
    b.x+=b.vx*dt+.5*ax*dt*dt;b.y+=b.vy*dt+.5*ay*dt*dt;b.z+=b.vz*dt+.5*az*dt*dt;
    b.vx+=ax*dt;b.vy+=ay*dt;b.vz+=az*dt;
  }
  function bounceBall(b) {
    b.vz=Math.abs(b.vz)*RESTITUTION;
    b.vy*=1+b.spinTop*.18;b.vx+=b.spinSide*.22;
    b.vz*=1-.12*Math.max(0,b.spinTop)+.04*Math.max(0,-b.spinTop);
    b.spinTop*=.7;b.spinSide*=.8;
  }
  function serveLandings(start,velocity,count=2) {
    const b={...start,vx:velocity[0],vy:velocity[1],vz:velocity[2]},landings=[];let netHeight=Infinity;
    for(let i=0;i<720&&landings.length<count;i++){
      const prev={x:b.x,y:b.y,z:b.z};advanceBall(b,1,1/240);
      if(prev.y<NET_Y&&b.y>=NET_Y)netHeight=prev.z+(b.z-prev.z)*(NET_Y-prev.y)/(b.y-prev.y);
      if(b.z<=0&&b.vz<0){
        const t=prev.z/(prev.z-b.z);
        b.x=prev.x+(b.x-prev.x)*t;b.y=prev.y+(b.y-prev.y)*t;b.z=.001;
        landings.push({x:b.x,y:b.y});bounceBall(b);
      }
    }
    if(landings.length!==count)return null;
    const result=[landings[0].y,landings[1].y,landings[1].x];result.netHeight=netHeight;result.landings=landings;return result;
  }
  function aimHeavyServe(ball,targetX,{direction=1,firstDepth=.58,secondDepth=2.36}={}) {
    // Reflect only court depth for a near-side server. Spin axes are defined
    // relative to travel, so their signed brushing direction is unchanged.
    const live=ball;
    if(direction<0)ball={...ball,y:2.74-ball.y};
    const ratio=(secondDepth-ball.y)/(firstDepth-ball.y);
    const firstFlight=Math.sqrt(2*RESTITUTION*ball.z/(G*(ratio-1-RESTITUTION)));
    const velocity=[(targetX-ball.x)/(firstFlight*ratio)-.65*ball.spinSide,(firstDepth-ball.y)/firstFlight,
      (.5*G*firstFlight*firstFlight-ball.z)/firstFlight];
    const target=[firstDepth,secondDepth,targetX];
    for(let iteration=0;iteration<24;iteration++){
      const landing=serveLandings(ball,velocity);if(!landing)break;
      const error=target.map((value,i)=>value-landing[i]);
      if(Math.max(...error.map(Math.abs))<.0015)break;
      // Three-variable Newton correction: two depths and the receiving width.
      const columns=velocity.map((value,j)=>{
        const probe=velocity.slice(),low=velocity.slice();probe[j]+=.035;low[j]-=.035;
        const result=serveLandings(ball,probe),lower=serveLandings(ball,low);
        return result&&lower?result.map((v,i)=>(v-lower[i])/.07):[0,0,0];
      });
      const rows=error.map((v,i)=>[...columns.map(column=>column[i]),v]);
      let singular=false;
      for(let j=0;j<3;j++){
        let pivot=j;for(let i=j+1;i<3;i++)if(Math.abs(rows[i][j])>Math.abs(rows[pivot][j]))pivot=i;
        [rows[j],rows[pivot]]=[rows[pivot],rows[j]];
        if(Math.abs(rows[j][j])<1e-7){singular=true;break;}
        const divisor=rows[j][j];for(let k=j;k<4;k++)rows[j][k]/=divisor;
        for(let i=0;i<3;i++)if(i!==j){const factor=rows[i][j];for(let k=j;k<4;k++)rows[i][k]-=factor*rows[j][k];}
      }
      if(singular)break;
      const correction=rows.map(row=>clamp(row[3],-.65,.65));
      const loss=error.reduce((sum,v)=>sum+v*v,0);
      let improved=false;
      for(const scale of [1,.5,.25,.125]){
        const candidate=velocity.map((v,j)=>v+correction[j]*scale),result=serveLandings(ball,candidate);
        if(result&&result.reduce((sum,v,i)=>sum+(v-target[i])**2,0)<loss){
          velocity.splice(0,3,...candidate);improved=true;break;
        }
      }
      if(!improved)break;
    }
    [live.vx,live.vy,live.vz]=[velocity[0],direction*velocity[1],velocity[2]];
    return serveLandings(ball,velocity);
  }
  function aimShortReverseServe(ball,targetX) {
    // Short means an untouched ball really bounces twice on the receiver's
    // half. Check all three ordinary table impacts, including sideways drift.
    const top=ball.spinTop>0,first=top?.65:.55,second=top?1.73:1.80+.08*ball.x;
    let best=null,bestLoss=Infinity;
    for(const [df,ds] of [[0,0],[-.025,-.025],[.025,0],[0,-.04],[-.05,-.04],[.05,0],[.025,.025],[-.075,-.06]]){
      aimHeavyServe(ball,targetX,{firstDepth:first+df,secondDepth:second+ds});
      const velocity=[ball.vx,ball.vy,ball.vz],prediction=serveLandings(ball,velocity,3);
      if(!prediction)continue;
      const [a,b,c]=prediction.landings;
      const loss=Math.max(0,.205-prediction.netHeight)*20+
        prediction.landings.reduce((sum,p)=>sum+Math.max(0,Math.abs(p.x)-.72)*20,0)+
        Math.max(0,2.43-c.y)*10+Math.max(0,c.y-2.70)*10+
        Math.abs(a.y-first-df)+Math.abs(b.y-second-ds);
      if(loss<bestLoss){bestLoss=loss;best=velocity;}
      if(loss<.004)break;
    }
    if(best)[ball.vx,ball.vy,ball.vz]=best;
  }
  function aimSpinningReturn(ball,direction,landingX,landingY,flight) {
    // Aim the actual curved flight; strong corner attacks must land inside
    // the lines rather than merely nominate an in-bounds straight-line aim.
    for(let iteration=0;iteration<8;iteration++){
      const probe={...ball};let elapsed=0;
      while(elapsed<flight-1e-9){const dt=Math.min(1/240,flight-elapsed);advanceBall(probe,direction,dt);elapsed+=dt;}
      const error=[landingX-probe.x,landingY-probe.y,-probe.z];
      if(Math.max(...error.map(Math.abs))<.0002)break;
      ball.vx+=error[0]/flight;ball.vy+=error[1]/flight;ball.vz+=error[2]/flight;
    }
  }
  // Distinguish a short touch, a forward push and a chopping stroke by the
  // actual downward component. Keep a mostly lateral swipe as a sidespin shot.
  function cutStroke(vx,vz) {
    const down=-vz;
    if(down<.16||down<Math.abs(vx)*.36)return null;
    const sideways=Math.abs(vx)>=Math.max(1.1,down*.47);
    const kind=down<1.32?'short-push':down<2.5?'long-push':sideways?'side-chop':'chop';
    const strength=clamp((down-.16)/3.6,0,1);
    // Depth varies continuously as the player adds forward pressure. High
    // chopping speed increases rotation without becoming a forward smash.
    const length=clamp((down-.65)/1.85,0,1);
    return {kind,strength,depth:1.04-.79*length,open:.64+.16*strength,
      brush:Math.min(1.65,.09+down*.56)};
  }
  // One classifier drives the receiving face, the shot and follow-through.
  // Positive z is an upward brush. A sideways reach alone is not a flick.
  const pitchByStroke={'short-push':.30,'long-push':.24,chop:.19,'side-chop':.22,
    'banana-flick':.24,'backhand-rip':.29,'backhand-loop':.13};
  const wristByStroke={'banana-flick':34,'backhand-rip':13,'backhand-loop':21};
  function playerTechnique(hand,ball,vx,vz){
    const cut=cutStroke(vx,vz);
    if(cut)return cut.kind;
    const back=hand==='backhand',side=Math.abs(vx),top=ball.spinTop||0;
    if(back&&ball.y<2.48&&ball.z<=.42&&ball.vz>-.85&&
       vz>=.58&&side>=.55&&side>=.24*vz&&side<3.5*vz)return 'banana-flick';
    if(top<-.32&&vz>.65)return back?'backhand-loop':vz<1.8?'high-loop':'power-loop';
    if(back&&ball.y>=2.35&&ball.y<=3.03&&ball.z>=.12&&ball.vz>=-.55&&
       top>=-.16&&vz>=1.45&&vz<=4.6&&(side>.55||top>.14||vz>2.3))return 'backhand-rip';
    if(vz>1.85)return back?'backhand-loop':'forehand-loop';
    return vz>.44?'drive':'block';
  }
  // Keep the low end soft. A full swing still reaches the attacking range.
  function effort(speed){
    const t=clamp(speed/5.8,0,1);
    return t*(.06+.94*t*(3-2*t));
  }
  class TableTennisGame {
    constructor(options = {}) {
      this.random = options.random || Math.random;
      this.onEvent = options.onEvent || (() => {});
      this.assisted = options.assisted === true;
      this.swingGain=1;
      this.umpire=options.umpire===true;
      this.serveClockSeconds=Number.isFinite(options.serveClockSeconds)?clamp(options.serveClockSeconds,3,60):10;
      this.view=options.view==='first-person'?'first-person':'overview';
      this.opponentProfile=Object.hasOwn(OPPONENTS,options.opponentProfile)?options.opponentProfile:'wang';
      this.reset();
    }
    setView(view) {
      if(!['overview','first-person'].includes(view))return false;
      if(this.view!==view){this.view=view;this.resetPaddleMotion();}
      return true;
    }
    project(x,y,z=0) {
      // The deck uses the two baked pinhole cameras. Blend to the game
      // height scale for lobs and keep paddle input linear at the end line.
      const t=y/2.74;
      const weight=Math.max(0,4*t*(1-t))**2;
      const lift=(scale,tape)=>z*scale+weight*(tape-NET_HEIGHT*scale)*
        Math.tanh(Math.max(0,z)/.18)/Math.tanh(NET_HEIGHT/.18);
      if(this.view==='first-person'){
        const depth=1.66/Math.max(.65,4.4-y);
        return {x:200+x/.76*178*depth,y:95+190*depth-lift(125*depth,19.214),scale:1.24*depth};
      }
      const u=95*t/Math.max(65,178-83*t);
      return {x:200+x/.76*(95+83*u),y:98+194*u-lift(85*(.72+.28*t),23.359),scale:.66+.34*t};
    }
    unprojectPaddle(x,y) {
      const origin=this.project(0,NEAR,0),right=this.project(1,NEAR,0),up=this.project(0,NEAR,1);
      return {x:(x-origin.x)/(right.x-origin.x),z:(origin.y-y)/(origin.y-up.y)};
    }
    paddleInputDelta(dx,dy) {
      const origin=this.unprojectPaddle(200,0),point=this.unprojectPaddle(200+dx,dy);
      return {x:point.x-origin.x,z:point.z-origin.z};
    }
    setOpponent(id) {
      if(!Object.hasOwn(OPPONENTS,id))return false;
      this.opponentProfile=id;this._stanceShot=null;return true;
    }
    reset() {
      this.phase = 'ready'; this.scores = {player:0, opponent:0};
      this.serveClockActive=false;this.serveClockRemaining=this.serveClockSeconds;
      this.serviceWarnings={player:0,opponent:0};this.serveVisibility='legal';this.lastRuling=null;
      this.playerX = 0; this.playerTarget = 0; this.playerVelocity = 0;
      this.gripMode=this.gripMode||'auto';
      this.playerHand=this.gripMode==='backhand'?'backhand':'forehand';
      this.playerZ=.4; this.playerTargetZ=.4; this.playerVelocityZ=0;
      this._heightAssist=this.assisted;
      this._paddleVX=0;this._paddleVZ=0;this._inputVelocityZ=0;this._inputSampleTime=-Infinity;this._lastPoseTime=-Infinity;
      this._motionHistory=[{time:0,x:0,z:.4}];
      this.opponentX = 0; this.opponentTarget = 0;
      this.opponentStanceX=0;this.opponentHand='backhand';this._stanceShot=null;
      this.opponentZ=.4;this.opponentY=FAR;this._reachShot=null;this._reachPlan=null;
      this.ball = {x:0, y:this.assisted?NEAR:FAR, z:.403, vx:0, vy:0, vz:0, spinMode:'flat', spinTop:0,spinSide:0,rotation:0};
      this.hits = 0; this.time = 0; this.eventId = 0; this.lastEvent = null;
      this.server = this.assisted?'player':'opponent'; this.shot = null; this.aiDelay = 0;
      this._tossStart=0;this.serveType=null;this.serveSpin=null;this.serveProgress=0;this.serveConcealed=false;this._serveConcealedUntil=0;
      this.winner = null; this.pointReason = '';
      this.lastContact=null;
      this.lastServeContact=null;
    }
    setGrip(mode){
      if(!['auto','forehand','backhand'].includes(mode))return;
      this.gripMode=mode;
      this.playerHand=this.chooseHand(this.playerX,0,0);
    }
    chooseHand(x,vx,drift){
      if(this.gripMode!=='auto')return this.gripMode;
      if(Math.abs(x)>.12)return x<0?'forehand':'backhand';
      if(Math.abs(vx)>.45)return vx>0?'forehand':'backhand';
      if(Math.abs(drift)>.5)return drift<0?'forehand':'backhand';
      return this.playerHand;
    }
    batAngle(){
      return -12+clamp(this.playerVelocity*7,-22,22)-clamp(this.playerVelocityZ*9,-16,16);
    }
    receivingBlade(){
      const motion=this.contactStroke(),ball=this.ball;
      const hand=this.chooseHand((this.playerX+ball.x)*.5,motion.x,ball.vx);
      const kind=playerTechnique(hand,ball,motion.x,motion.z);
      const curl=(wristByStroke[kind]||0)*(kind==='banana-flick'?Math.sign(motion.x):-1);
      return {hand,kind,motion,curl,angle:this.batAngle()-curl,face:1-(pitchByStroke[kind]||0)};
    }
    setPlayerTarget(x) {
      if(!this.assisted){this.setPlayerPose(x,this.playerTargetZ);return;}
      this._heightAssist=true;
      const nextX=Number.isFinite(x)?clamp(x,-.92,.92):this.playerTarget;
      if(Math.abs(nextX-this.playerTarget)>1e-7)this._lastPoseTime=this.time;
      this.playerTarget=nextX;
      this.playerVelocityZ=0;
    }
    setPlayerPose(x,z) {
      if(this._heightAssist){
        // Automatic height tracking is never an intentional brushing gesture.
        this._heightAssist=false;this._paddleVZ=this.playerVelocityZ=this._inputVelocityZ=0;
        for(const sample of this._motionHistory)sample.z=this.playerZ;
      }
      const nextX=Number.isFinite(x)?clamp(x,-.92,.92):this.playerTarget;
      const nextZ=Number.isFinite(z)?clamp(z,this.assisted?MANUAL_MIN_Z:.08,this.assisted?MANUAL_MAX_Z:.85):this.playerTargetZ;
      if(Math.abs(nextX-this.playerTarget)>1e-7||Math.abs(nextZ-this.playerTargetZ)>1e-7){
        // Coalesced pointer events share one simulation time. Accumulate
        // their target displacement instead of treating each as a fresh frame.
        if(this._inputSampleTime!==this.time){
          this._inputSampleTime=this.time;this._inputSampleBaseZ=this.playerTargetZ;
          this._inputSampleElapsed=clamp(this.time-this._lastPoseTime,1/240,.06);
        }
        this._inputVelocityZ=(nextZ-this._inputSampleBaseZ)/this._inputSampleElapsed;
        this._lastPoseTime=this.time;
      }
      this.playerTarget=nextX;this.playerTargetZ=nextZ;
    }
    resetPaddleMotion() {
      this.playerTarget=this.playerX;this.playerTargetZ=this.playerZ;
      this._paddleVX=this._paddleVZ=this.playerVelocity=this.playerVelocityZ=this._inputVelocityZ=0;
      this._lastPoseTime=-Infinity;this._inputSampleTime=-Infinity;
      this._motionHistory=[{time:this.time,x:this.playerX,z:this.playerZ}];
    }
    emit(type, side, extra = {}) {
      if(type==='serve'||type==='point')this.serveClockActive=false;
      this.lastEvent = {id:++this.eventId, time:this.time, type, side, ...extra};
      this.onEvent(this.lastEvent);
    }
    serverForScore() {
      const {player:p, opponent:o} = this.scores, total = p + o;
      const turn = p >= 10 && o >= 10 ? total - 20 : Math.floor(total / 2);
      return turn % 2 ? (this.assisted?'opponent':'player') : (this.assisted?'player':'opponent');
    }
    armServeClock() {
      if(!this.umpire||!['ready','point'].includes(this.phase))return false;
      if(this.serveClockActive)return true;
      this.server=this.serverForScore();
      this.serveClockRemaining=this.serveClockSeconds;this.serveClockActive=true;
      return true;
    }
    ruleService(side,reason) {
      if(!this.umpire||!['ready','point','tossing','playing'].includes(this.phase))return false;
      if(['ready','point'].includes(this.phase)&&!(reason==='serve-timeout'&&this.serveClockActive))return false;
      const doubtful=reason==='doubtful-serve';
      const warning=doubtful&&this.serviceWarnings[side]===0;
      if(warning)this.serviceWarnings[side]++;
      this.serveClockActive=false;this.serveConcealed=false;this._serveConcealedUntil=0;
      this.ball.vx=this.ball.vy=this.ball.vz=0;
      const ruling={decision:warning?'warning':'fault',reason,beneficiary:warning?null:other(side)};
      if(warning){
        this.phase='ready';this.shot=null;this.pointReason=reason;this.server=side;
      }else{
        // Service faults may occur before a live rally (including the game
        // preparation timer). Use the ordinary scoring and service rotation.
        this.phase='playing';this.award(other(side),reason);
      }
      this.lastRuling={side,...ruling};this.emit('referee',side,ruling);
      return true;
    }
    serve() {
      if(this.assisted||['ovtcharov','wang','zhang'].includes(this.opponentProfile)&&this.serverForScore()==='opponent')return this.toss();
      if (this.phase === 'playing' || this.phase === 'finished') return false;
      this.server = this.serverForScore();
      const side = this.server, receiver = other(side), direction = side === 'opponent' ? 1 : -1;
      this.serveType=null;this.serveSpin=null;this.serveProgress=0;this.serveConcealed=false;this._serveConcealedUntil=0;
      const x = clamp(side === 'player' ? this.playerX : this.opponentX, -.5, .5);
      if(side==='player'){this.playerX=x;this.playerZ=.4028;this.resetPaddleMotion();}else this.opponentX=x;
      // Bounce after .2s on the server's half, then .55s later on the far half.
      // Both are actual gravity/restitution collisions, not waypoints.
      const target = side === 'opponent' ? (this.random() - .5) * .46 : -x * .5;
      this.ball = {x, y:side === 'opponent' ? FAR : NEAR, z:.4028,
        vx:(target-x)/1.04, vy:direction*2.9, vz:-1.034, spinMode:'flat', spinTop:0,spinSide:0,rotation:0};
      this.shot = {side, receiver, serve:true, bounceCount:0, expected:[side,receiver],spin:'flat',spinTop:0,spinSide:0};
      this.phase = 'playing'; this.hits = 0; this.winner = null; this.pointReason = '';
      this.aiDelay = OPPONENTS[this.opponentProfile].reaction;
      this.emit('serve', side); return true;
    }
    toss() {
      if(this.phase==='playing'||this.phase==='tossing'||this.phase==='finished')return false;
      this.server=this.serverForScore();
      let x=clamp(this.server==='player'?this.playerX:this.opponentX,-.5,.5);
      if(this.server==='opponent'&&this.opponentProfile==='zhang'){x=clamp(x,-.4,.28);this.opponentX=x;}
      this.ball={x,y:this.server==='player'?NEAR:FAR,z:.28,vx:0,vy:0,vz:3.4,spinMode:'flat',spinTop:0,spinSide:0,rotation:0};
      this.phase='tossing';this._tossStart=this.time;this.shot=null;this.lastContact=null;this.lastServeContact=null;
      this.hits=0;this.winner=null;this.pointReason='';
      this.serveType=this.server!=='opponent'?null:this.opponentProfile==='ovtcharov'?(this.random()<.5?'chop':'backhand'):this.opponentProfile==='wang'?'hook':this.opponentProfile==='zhang'?'reverse':null;
      this.serveSpin=this.server!=='opponent'?null:this.opponentProfile==='ovtcharov'?(this.random()<.35?'topspin':'backspin'):this.opponentProfile==='wang'?['sidespin','topspin','backspin'][Math.min(2,Math.floor(this.random()*3))]:this.opponentProfile==='zhang'?(this.random()<.5?'topspin':'backspin'):null;
      this.serveVisibility='legal';
      if(this.umpire&&this.serveType==='hook'){
        // Fictional match pressure changes attempts, not the legal standard.
        const pressure=clamp((this.scores.player-this.scores.opponent)/4,0,1);
        const visibility=this.random();
        this.serveVisibility=visibility<.65-.35*pressure?'legal':visibility<.9-.20*pressure?'doubtful':'hidden';
      }
      this.serveProgress=0;this.serveConcealed=false;this._serveConcealedUntil=0;
      this.emit('toss',this.server,this.serveType?{serveType:this.serveType,...(this.serveSpin?{serveSpin:this.serveSpin}:{})}:{});return true;
    }
    // A serve has a shorter contact window than a rally stroke.
    strikeServe(stroke) {
      const b=this.ball,side=this.server,receiver=other(side),direction=side==='player'?-1:1;
      if(side==='opponent'&&['ovtcharov','wang','zhang'].includes(this.opponentProfile)){this.strikeHeavyServe();return;}
      const fresh=side==='player'&&this.time-this._lastPoseTime<=.12;
      let motionX=fresh?(stroke?.x??this.playerVelocity):0,motionZ=fresh&&!this._heightAssist?(stroke?.z??this.playerVelocityZ):0;
      const clean=v=>Math.abs(v)<.06?0:v;
      // A soft brush stays soft; a fast real stroke can match the strong AI
      // serves. Smooth saturation avoids turning every tiny gesture into spin.
      let spinTop=side==='player'?(motionZ<0?1.8:1.5)*Math.tanh(clean(motionZ)/2.2):.12;
      let spinSide=side==='player'?1.8*Math.tanh(clean(motionX)/2.7):-.10;
      const strength=Math.hypot(spinTop,spinSide);
      const maxServeSpin=2.4;
      if(strength>maxServeSpin){spinTop*=maxServeSpin/strength;spinSide*=maxServeSpin/strength;}
      const spin=spinName(spinTop,spinSide);
      // A fast forward brush makes a deeper, faster serve. The smaller power
      // range keeps the required two table bounces inside the table's length.
      const power=1+.28*effort(motionZ);
      // Solve from the actual contact height: first bounce .58m ahead, then
      // 1.74m farther after restitution. Both bounces remain normal physics.
      const firstFlight=Math.sqrt(2*RESTITUTION*b.z/(G*(3-RESTITUTION)));
      const target=side==='opponent'?(this.random()-.5)*.46:-b.x*.5;
      b.vx=(target-b.x)/(firstFlight*4);b.vy=direction*.58/firstFlight*power;
      b.vz=(.5*G*firstFlight*firstFlight-b.z)/firstFlight;
      const totalFlight=firstFlight*4,averageDecay=(1-Math.exp(-.45*totalFlight))/(.45*totalFlight);
      b.vx-=.5*SIDE_MAGNUS*spinSide*Math.abs(b.vy)*totalFlight*averageDecay;
      b.vz+=.5*TOP_MAGNUS*spinTop*Math.abs(b.vy)*firstFlight;
      b.spinTop=spinTop;b.spinSide=spinSide;b.spinMode=spin;
      if(side==='player'){
        // Low contacts need a steeper first bounce to clear the net. Increasing
        // forward brush aims deeper, while numerical aiming preserves spin.
        let firstDepth=.25+.33*clamp((b.z-.16)/.25,0,1);
        for(let attempt=0;attempt<5;attempt++){
          const predicted=aimHeavyServe(b,target,{direction,firstDepth,secondDepth:2.30+(power-1)*.9});
          if(predicted&&predicted.netHeight>.20)break;
          firstDepth=Math.max(.07,firstDepth-.06);
        }
      }
      this.shot={side,receiver,serve:true,bounceCount:0,expected:[side,receiver],spin,spinTop,spinSide};
      this.phase='playing';this.aiDelay=OPPONENTS[this.opponentProfile].reaction;
      const speed=Math.hypot(b.vx,b.vy,b.vz);
      this.lastServeContact={side,motionX,motionZ,spinTop,spinSide,spin,power,speed,time:this.time};
      this.emit('serve',side,{x:b.x,y:b.y,z:b.z,direction,spin,spinTop,spinSide,motionX,motionZ,power,speed});
    }
    strikeHeavyServe() {
      if(this.opponentProfile==='zhang'){this.strikeReverseServe();return;}
      const b=this.ball,serveType=this.serveType||(this.opponentProfile==='wang'?'hook':'chop'),sign=serveType==='chop'?1:-1;
      const concealed=serveType==='hook'&&(!this.umpire||this.serveVisibility!=='legal');
      if(this.umpire&&concealed){
        // An occasional missed call leaves the same visibly concealed serve
        // playable. A detected fault still follows the ordinary penalty rules.
        const missedCallChance=this.serveVisibility==='hidden'?.12:.24;
        if(this.random()>=missedCallChance){
          this.ruleService('opponent',this.serveVisibility==='hidden'?'hidden-serve':'doubtful-serve');return;
        }
      }
      const hook=serveType==='hook',topspin=this.serveSpin==='topspin',sideHook=hook&&this.serveSpin==='sidespin';
      const spinTop=hook?(topspin?1.65+this.random()*.25:sideHook?-(.25+this.random()*.25):-(2+this.random()*.25)):topspin?1.65:-1.65;
      let spinSide=hook?(sideHook?2.5+this.random()*.30:.25+this.random()*.25):sign*1.45;
      let targetX;
      if(hook){
        // The same compact preparation hides a change of width or a body serve.
        const placement=Math.min(2,Math.floor(this.random()*3));
        const center=placement===0?-.62:placement===1?.62:clamp(this.playerX,-.4,.4);
        targetX=center+(this.random()-.5)*.04;
      }else targetX=(this.random()-.5)*.28;
      if(sideHook)spinSide*=Math.sign(targetX||b.x||1);
      const spin=spinName(spinTop,spinSide);
      b.spinTop=spinTop;b.spinSide=spinSide;b.spinMode=spin;
      // The receiving target stays inside the table even from either service edge.
      if(topspin||sideHook){
        let firstDepth=sideHook?.25:.58;
        for(let attempt=0;attempt<8;attempt++){
          const predicted=aimHeavyServe(b,targetX,{firstDepth,secondDepth:topspin?2.54:2.36});
          if(predicted&&predicted.netHeight>.20)break;
          firstDepth=Math.max(.07,firstDepth-.075);
        }
      }else aimHeavyServe(b,targetX);
      const motionX=spinSide*2.8,motionZ=spinTop*2.1,power=topspin?1.42:hook&&!sideHook?.78:1.12,speed=Math.hypot(b.vx,b.vy,b.vz);
      this.shot={side:'opponent',receiver:'player',serve:true,bounceCount:0,expected:['opponent','player'],spin,spinTop,spinSide,serveType,serveSpin:this.serveSpin};
      this.phase='playing';this.serveProgress=1;this.serveConcealed=concealed;this._serveConcealedUntil=concealed?this.time+.045:0;this.aiDelay=OPPONENTS[this.opponentProfile].reaction;
      this.lastServeContact={side:'opponent',serveType,serveSpin:this.serveSpin,serveConcealed:concealed,motionX,motionZ,spinTop,spinSide,spin,power,speed,time:this.time};
      this.emit('serve','opponent',{x:b.x,y:b.y,z:b.z,direction:1,serveType,serveSpin:this.serveSpin,serveConcealed:concealed,spin,spinTop,spinSide,motionX,motionZ,power,speed});
    }
    strikeReverseServe() {
      const b=this.ball,topspin=this.serveSpin==='topspin';
      const spinTop=(topspin?1:-1)*(1.65+this.random()*.10),spinSide=-(2.30+this.random()*.15);
      const spin=spinName(spinTop,spinSide),targetX=.23+.3*b.x+(this.random()-.5)*.05;
      b.spinTop=spinTop;b.spinSide=spinSide;b.spinMode=spin;
      aimShortReverseServe(b,targetX);
      const motionX=spinSide*2.8,motionZ=spinTop*2.1,power=topspin?1.18:.86,speed=Math.hypot(b.vx,b.vy,b.vz);
      const metadata={serveType:'reverse',serveSpin:this.serveSpin,serveConcealed:false,spin,spinTop,spinSide,motionX,motionZ,power,speed};
      this.shot={side:'opponent',receiver:'player',serve:true,bounceCount:0,expected:['opponent','player'],...metadata};
      this.phase='playing';this.serveProgress=1;this.serveConcealed=false;this._serveConcealedUntil=0;this.aiDelay=OPPONENTS.zhang.reaction;
      this.lastServeContact={side:'opponent',...metadata,time:this.time};
      this.emit('serve','opponent',{x:b.x,y:b.y,z:b.z,direction:1,...metadata});
    }
    integrateToss(dt,previousPaddle) {
      const b=this.ball,previousZ=b.z;
      b.z+=b.vz*dt-.5*G*dt*dt;b.vz-=G*dt;b.rotation+=3*dt;
      const elapsed=this.time-this._tossStart;
      const contactHeight=this.server==='opponent'&&this.serveType==='backhand'?.23:.42;
      const contactTime=(3.4+Math.sqrt(3.4*3.4+2*G*(.28-contactHeight)))/G;
      this.serveProgress=clamp(elapsed/contactTime,0,1);
      this.serveConcealed=this.serveType==='hook'&&(!this.umpire||this.serveVisibility!=='legal')&&this.serveProgress>=.86;
      if(b.vz<0&&b.z>=.14&&b.z<=1.25){
        if(this.server==='opponent'&&b.z<=(this.serveType?contactHeight:.43)){this.strikeServe();return;}
        const speed=Math.hypot((this.playerX-previousPaddle.x)/dt,this._heightAssist?0:(this.playerZ-previousPaddle.z)/dt);
        const strokeSpeed=Math.hypot(this.playerVelocity,this._heightAssist?0:this.playerVelocityZ);
        if(this.server==='player'&&elapsed>.16&&this._lastPoseTime>this._tossStart&&this.time-this._lastPoseTime<.12&&speed>.12&&strokeSpeed>.18){
          const p0=this.project(previousPaddle.x,NEAR,previousPaddle.z),p1=this.project(this.playerX,NEAR,this.playerZ);
          const b0=this.project(b.x,b.y,previousZ),b1=this.project(b.x,b.y,b.z);
          const rx=38*p1.scale/(.66+.34*NEAR/2.74),ry=27*p1.scale/(.66+.34*NEAR/2.74);
          const x0=(b0.x-p0.x)/rx,z0=(b0.y-p0.y)/ry;
          const dx=(b1.x-p1.x)/rx-x0,dz=(b1.y-p1.y)/ry-z0;
          const length=dx*dx+dz*dz,t=length>1e-12?clamp(-(x0*dx+z0*dz)/length,0,1):0;
          if((x0+dx*t)**2+(z0+dz*t)**2<=1){b.z=previousZ+(b.z-previousZ)*t;this.strikeServe({x:this.limitedSwipe(this._paddleVX,'x',.02),z:this.limitedSwipe(this._paddleVZ,'z',.02)});return;}
        }
      }
      if(b.z<=.06){
        if(this.umpire){this.ruleService(this.server,'toss-miss');return;}
        b.z=.28;b.vx=b.vy=b.vz=0;this.phase='ready';this.pointReason='toss-miss';
        this.emit('toss-miss',this.server);
      }
    }
    award(winner, reason) {
      if (this.phase !== 'playing') return;
      this.scores[winner]++; this.winner = winner; this.pointReason = reason;
      const p = this.scores.player, o = this.scores.opponent;
      this.phase = Math.max(p,o) >= 11 && Math.abs(p-o) >= 2 ? 'finished' : 'point';
      this.ball.vx = this.ball.vy = this.ball.vz = 0;
      this.server = this.serverForScore();
      this.emit('point', winner, {reason, finished:this.phase === 'finished'});
    }
    returnBall(side,stroke) {
      const ball = this.ball, direction = side === 'opponent' ? 1 : -1;
      // A manually reached short ball is drawn at a different depth from the
      // near bat. Measure its offset in the same projected paddle plane used
      // by swept contact, rather than mistaking perspective for an edge hit.
      const contactX=side==='player'&&this.assisted&&!this._heightAssist&&ball.y<2.4
        ?this.unprojectPaddle(this.project(ball.x,ball.y,ball.z).x,0).x:ball.x;
      const contact = contactX - (side === 'player' ? this.playerX : this.opponentX);
      // Off-centre human contact changes the shot angle; an extreme edge can go out.
      let landingX = side === 'player'
        ? clamp(-this.playerX * .55 + contact * 2.6 + this.playerVelocity * .035, -.91, .91)
        : (this.random() - .5) * 1.08;
      // Brushing direction and strength come from recent *actual paddle motion*.
      // No pointer distance, held mode, or earlier stroke is reused on contact.
      const fresh=side==='player'&&this.time-this._lastPoseTime<=.12;
      let motionX=fresh?(stroke?.x??this.playerVelocity):0,motionZ=fresh&&!this._heightAssist?(stroke?.z??this.playerVelocityZ):0;
      const clean=v=>Math.abs(v)<.06?0:v;
      const incomingTop=ball.spinTop||0,incomingSide=ball.spinSide||0;
      const opponent=OPPONENTS[this.opponentProfile];
      const handedness=side==='opponent'?opponent.handedness:'left';
      const playerPosition=(ball.x+this.playerX)*.5;
      // The near player holds the bat in the left hand. Outside the body lane
      // position decides; in the middle, a real sideways stroke wins over the
      // incoming drift, then the previous hand keeps a quiet bat stable.
      const playerHand=this.chooseHand(playerPosition,motionX,ball.vx);
      const hand=side==='opponent'
        ?((ball.x-this.opponentStanceX)*(handedness==='left'?-1:1)>=-.04?'backhand':'forehand')
        :playerHand;
      if(side==='opponent')this.opponentHand=hand;else this.playerHand=hand;
      const cut=side==='player'?cutStroke(motionX,motionZ):null;
      const dive=side==='opponent'&&opponent.dive>0&&this.random()<opponent.dive;
      // The spin coordinates follow travel direction. A retained world-space
      // rotation therefore changes sign when the shot reverses. Paddle friction
      // then adds its own rotation: brushing can cancel or reinforce that spin.
      let brushTop=clamp(clean(motionZ)/2.1,-1,1),brushSide=clamp(clean(motionX)/2.8,-1,1);
      let backspinResponse=null,strokeType=null,faceOpen=0,zhangError=false;
      if(side==='player')strokeType=playerTechnique(hand,ball,motionX,motionZ);
      const flick=strokeType==='banana-flick',rip=strokeType==='backhand-rip';
      const backLoop=strokeType==='backhand-loop';
      if(flick){
        // Short, side-up wrist action. Use the direction of the actual swipe.
        brushTop=.54+.75*Math.tanh(motionZ/2.1);
        brushSide=Math.sign(motionX)*(.54+1.26*Math.tanh(Math.abs(motionX)/1.65));
      }else if(rip){
        brushTop=.44+.76*Math.tanh(motionZ/2.4);
        brushSide*=.46;
      }else if(backLoop){
        brushTop=1.32*Math.tanh(motionZ/1.8);
      }
      if(cut){
        faceOpen=cut.open;
        brushTop=-cut.brush;
      }
      if(side==='opponent'){
        // AI reads the incoming rotation and compensates most, not all, of it.
        // Its own varied brush is separate from the remaining passive transfer.
        const variation=this.hits%4;
        brushTop=[.22,.14,-.38,.28][variation]*opponent.spin+incomingTop*.32;
        brushSide=[.12,-.16,.10,-.12][variation]*opponent.spin+incomingSide*.42;
        strokeType=incomingTop<-.18||ball.z<.24?'loop':'drive';
        if(hand==='forehand'){
          brushTop*=1.12;
          brushSide+=(handedness==='left'?1:-1)*.10;
        }
        landingX+=(this.random()-.5)*opponent.aim*2;
        if(this.random()<(dive?.46:opponent.error)){zhangError=true;landingX=(this.random()<.5?-1:1)*(1.03+this.random()*.12);}
        if(dive)this.emit('opponent-action',side,{action:'dive',direction:ball.x>=this.opponentX?1:-1});
        if(this.opponentProfile==='joo'){
          // Defend most balls; attack only a high, reachable, weak return.
          const opportunity=ball.z>.68&&Math.abs(ball.vy)<4.3&&Math.abs(incomingTop)<.2&&Math.abs(contact)<.18;
          strokeType=opportunity&&this.random()<.62?'counter':this.random()<.74?'chop':'float';
          const targetTop=strokeType==='chop'?-(1.45+this.random()*.20):strokeType==='float'?(this.random()-.5)*.06:.62;
          // Compensate inherited rotation with an actual stroke so the float
          // remains unspun even after a heavy incoming topspin.
          brushTop=targetTop+incomingTop*TOP_TRANSFER;
          brushSide=incomingSide*SIDE_TRANSFER;
        }
        if(this.opponentProfile==='zhang'){
          const shortLow=ball.y>.12&&ball.z<.58;
          // A wrist-led, upward side brush is selected mainly over the table.
          // Deep balls use a compact drive; high loose balls invite a counter.
          strokeType=hand==='backhand'&&shortLow&&this.random()<.88?'banana-flick':ball.z>.65?'counter':incomingTop<-.18||ball.z<.24?'loop':'drive';
          const corner=this.playerX>.12?-1:this.playerX<-.12?1:(this.random()<.5?-1:1);
          if(!zhangError)landingX=corner*(.665+this.random()*.045);
          const targetTop=strokeType==='banana-flick'?1.35:strokeType==='loop'?1.50:1.10;
          const targetSide=corner*(strokeType==='banana-flick'?2.1:1.45);
          brushTop=targetTop+incomingTop*TOP_TRANSFER;
          brushSide=targetSide+incomingSide*SIDE_TRANSFER;
        }
        if(this.opponentProfile==='ovtcharov'){
          // A right-hander facing the near player has the backhand on screen
          // right. Low balls and cuts need a longer upward brushing stroke.
          const lifting=incomingTop<-.18||ball.z<.24;
          strokeType=hand==='backhand'?(lifting?'backhand-loop':'backhand-rip'):(lifting?'forehand-loop':'forehand-drive');
          const targetTop=hand==='backhand'?(lifting?1.80:.88):(lifting?1.30:.95);
          brushTop=targetTop+incomingTop*TOP_TRANSFER;
          brushSide=(this.hits%2?.28:-.28)+incomingSide*SIDE_TRANSFER;
        }
        const backspin=Math.max(0,-incomingTop);
        if(backspin>.12){
          // Reading spin selects an actual lifting stroke, not an invisible
          // exemption from rubber friction. A late flat drive can hit the net.
          const readChance=opponent.read*(dive?.45:1)/(1+Math.max(0,backspin-.3)*.6);
          const readsSpin=this.random()<readChance;
          backspinResponse=readsSpin?'lift':'misread';
          if(readsSpin&&this.opponentProfile==='joo'&&strokeType!=='counter'){
            // An opened defensive face supplies lift while a downward brush
            // retains the chop. The renderer shows this angle at contact.
            backspinResponse='open-face';faceOpen=clamp(backspin/1.15,0,1);
          }else if(readsSpin)brushTop=Math.max(brushTop,backspin*(.75+.15*this.random()));
          else{
            brushTop=Math.min(brushTop,.04);
            if(strokeType==='backhand-loop')strokeType='backhand-rip';
            if(strokeType==='forehand-loop')strokeType='forehand-drive';
          }
        }
      }
      const zhang=side==='opponent'&&this.opponentProfile==='zhang';
      const ovtStroke=side==='opponent'&&this.opponentProfile==='ovtcharov';
      const ovtBackhand=side==='opponent'&&['backhand-rip','backhand-loop'].includes(strokeType);
      const maxTop=flick||backLoop?1.5:cut?1.7:ovtStroke?1.9:zhang?1.65:side==='opponent'&&strokeType==='chop'?1.7:1.15;
      let spinTop=clamp(brushTop-incomingTop*TOP_TRANSFER,-maxTop,zhang||ovtStroke||flick||backLoop?maxTop:1.15);
      const sideLimit=zhang?2.2:flick?1.85:1.15;
      let spinSide=clamp(brushSide-incomingSide*SIDE_TRANSFER,-sideLimit,sideLimit);
      const magnitude=Math.hypot(spinTop,spinSide);
      const maxMagnitude=flick?2.1:ovtStroke?2:zhang?2.55:maxTop>1.15?1.8:1.25;
      if(magnitude>maxMagnitude){spinTop*=maxMagnitude/magnitude;spinSide*=maxMagnitude/magnitude;}
      const spin=spinName(spinTop,spinSide);
      const incomingBackspin=Math.max(0,-incomingTop);
      const powerMotionZ=fresh&&!this._heightAssist?(stroke?.powerZ??motionZ):0;
      const force=effort(powerMotionZ);
      const resistance=clamp(incomingBackspin/.4,0,1);
      const normalPower=.91+.09*resistance*(1-force)+1.02*force;
      const playerPower=backLoop?.91+.81*force:normalPower;
      const aiPower=strokeType==='backhand-rip'?1.95:strokeType==='backhand-loop'?1.55:strokeType==='counter'?1.28:opponent.power;
      const requestedPower=side==='player'?playerPower:aiPower*(dive?1.4:1);
      const attack=side==='player'&&strokeType!=='high-loop'?clamp((requestedPower-1.5)/.9,0,1):0;
      const landingY=cut?cut.depth:side==='opponent'?(zhang?2.48:ovtBackhand?2.43:2.19)
        :flick?.38:rip?.34:strokeType==='high-loop'?.55:.68-.13*resistance*(1-force)-.17*force-.26*attack;
      const height=Math.max(.02,ball.z);
      let flight=strokeType==='high-loop'?.75:clamp(.65/requestedPower,side==='player'?.34:ovtBackhand?.32:.43,.75);
      // Keep a wrist flick compact. Using the full end-line flight time on
      // a short ball turns the same brush into a high, slow lob.
      if(flick)flight=Math.min(flight,.445-.055*force);
      if(rip)flight=Math.min(flight,.46-.085*force);
      if(cut){
        // Select flight time from the height at the net. A slower stroke
        // keeps the ball close to the net, a chop travels deeper and faster.
        const f=clamp((ball.y-NET_Y)/(ball.y-landingY),.05,.95);
        const clearance=NET_HEIGHT+.073+cut.strength*.045;
        const length=ball.y-landingY;
        const speedLimit=2.74+cut.strength*1.72;
        flight=clamp(Math.max(length/speedLimit,
          Math.sqrt(2*Math.max(0,clearance-height*(1-f))/(G*f*(1-f)))),.25,.8);
      }
      if(attack>0||flick||rip||backLoop||zhang||ovtStroke){
        // A low contact needs time to arc over the net. Limit only the speed
        // that geometry cannot support; don't grant extra lift against spin.
        const fraction=clamp((NET_Y-ball.y)/(landingY-ball.y),.05,.95);
        const clearance=NET_HEIGHT+(zhang?.12:.075);
        const denominator=.5*G*fraction*(1-fraction);
        flight=Math.max(flight,Math.sqrt(Math.max(0,(clearance-height*(1-fraction))/denominator)));
      }
      const power=cut?1:.65/flight;
      ball.vx = (landingX - ball.x) / flight;
      ball.vy = (landingY - ball.y) / flight;
      ball.vz = (.5 * G * flight * flight - height) / flight;
      // Aim the initial stroke against the expected curve rather than allowing
      // every strong brush to drift out. Curvature remains visible in flight.
      const averageDecay=(1-Math.exp(-.45*flight))/(.45*flight);
      ball.vx-=.5*SIDE_MAGNUS*spinSide*Math.abs(ball.vy)*flight*averageDecay;
      ball.vz+=.5*TOP_MAGNUS*spinTop*Math.abs(ball.vy)*flight*averageDecay;
      // Backspin drags the rebound down at the rubber. The automatic landing
      // solution above must not erase this contact error. A deliberate upward
      // brush provides lift. Both sides must make that stroke to compensate.
      const lift=Math.max(0,brushTop)*1.5+faceOpen*1.15;
      const unhandledBackspin=Math.max(0,incomingBackspin-lift);
      // Heavy cuts need more frictional lift; a high contact point alone must
      // not let the pre-aimed landing arc erase the incoming spin.
      const spinDrag=3+clamp((incomingBackspin-.6)*5,0,2.5);
      ball.spinTop=spinTop;ball.spinSide=spinSide;ball.spinMode=spin;
      if(cut||flick||rip||backLoop)aimSpinningReturn(ball,direction,landingX,landingY,flight);
      // Preserve net errors when the incoming spin beats the open face.
      ball.vz-=unhandledBackspin*spinDrag;
      if(side==='opponent'){
        motionX=brushSide*2.8;motionZ=brushTop*2.1;
        if((zhang||ovtStroke)&&backspinResponse!=='misread')aimSpinningReturn(ball,direction,landingX,landingY,flight);
      }
      const speed=Math.hypot(ball.vx,ball.vy,ball.vz);
      this.lastContact={side,hand,handedness,motionX,motionZ,spinTop,spinSide,incomingTop,incomingSide,brushTop,brushSide,power,speed,dive,backspinResponse,strokeType,faceOpen,powerMotionZ,time:this.time};
      this.shot = {side, receiver:other(side), serve:false, bounceCount:0, expected:[other(side)],spin,spinTop,spinSide,strokeType};
      this.hits++; this.aiDelay = opponent.reaction;
      this.emit('hit', side, {x:ball.x, y:ball.y, z:ball.z, direction,hand,handedness,edge:Math.min(1,Math.abs(contact)/.13),spin,spinTop,spinSide,motionX,motionZ,incomingTop,incomingSide,brushTop,brushSide,power,speed,dive,backspinResponse,strokeType,faceOpen,powerMotionZ});
    }
    // A tiny pointer step can momentarily give the spring a huge velocity.
    // Bound that spike by the directional travel in the last 60 ms. Use the
    // turning point on reversals so a wind-up never cancels a real cut.
    limitedSwipe(speed,axis,window=.06){
      const target=axis==='x'?this.playerTarget:this.playerTargetZ;
      let travel=0;
      for(let i=this._motionHistory.length-1;i>=0;i--){
        const sample=this._motionHistory[i];
        const distance=(target-sample[axis])*Math.sign(speed);
        if(distance<0)break;
        travel=Math.max(travel,distance);
      }
      // Sensitivity affects the brush, not reach or the cursor-to-bat mapping.
      return this.swingGain*Math.sign(speed)*Math.min(Math.abs(speed),travel/window);
    }
    contactStroke() {
      // Preserve stable strength between sparse mouse events, but never let a
      // preparatory stroke override the direction of a reversal at contact.
      const currentDirection=(recent,current)=>Math.abs(current)>.06&&recent*current<=0?current:recent;
      let z=currentDirection(this.playerVelocityZ,this._paddleVZ);
      // Catch a quick downward snap before the 60 ms average catches up.
      // Both the input and the bat must still be moving downward.
      if(z<0&&this.time-this._inputSampleTime<.06)
        z=Math.min(z,Math.max(this._inputVelocityZ,this._paddleVZ));
      // Sparse pointer events can make a slow stroke briefly accelerate the
      // spring. Cap the extra power by both input speed and actual paddle speed.
      const drive=Math.max(0,Math.min(this._inputVelocityZ,this._paddleVZ));
      const x=currentDirection(this.playerVelocity,this._paddleVX);
      if(!this.assisted)return {x,z,powerZ:z>0?Math.max(z,drive):z};
      const powerZ=this.limitedSwipe(z>0?Math.max(z,drive):z,'z');
      // An upward flick can also begin inside this simulation step.
      const brush=z>0?Math.max(z,Math.min(drive,2.1)):z;
      return {x:this.limitedSwipe(x,'x'),z:this.limitedSwipe(brush,'z'),powerZ};
    }
    movePaddles(dt) {
      // Exact critically damped integration avoids frame-rate-dependent motion.
      const follow=(value,velocity,target,w=65)=>{const e=value-target,c=velocity+w*e,d=Math.exp(-w*dt);return [target+(e+c*dt)*d,(velocity-w*c*dt)*d];};
      if(this._heightAssist){
        const incoming=this.phase==='playing'&&this.shot?.receiver==='player'&&this.ball.vy>0&&this.shot.bounceCount===this.shot.expected.length;
        const flight=incoming?Math.max(0,(NEAR-this.ball.y)/this.ball.vy):0;
        this.playerTargetZ=incoming?clamp(this.ball.z+this.ball.vz*flight-.5*G*flight*flight,.08,.85):.4;
      }
      [this.playerX,this._paddleVX]=follow(this.playerX,this._paddleVX,this.playerTarget,this.assisted?150:65);
      [this.playerZ,this._paddleVZ]=follow(this.playerZ,this._paddleVZ,this.playerTargetZ,this.assisted&&!this._heightAssist?150:65);
      // Show the left-handed preparation before contact, retaining the last
      // comfortable grip through the body lane instead of flickering there.
      this.playerHand=this.chooseHand(this.playerX,0,0);
      this._motionHistory.push({time:this.time,x:this.playerX,z:this.playerZ});
      const since=this.time-.06;
      while(this._motionHistory.length>2&&this._motionHistory[1].time<since)this._motionHistory.shift();
      const a=this._motionHistory[0],b=this._motionHistory[1]||a;
      const fraction=b.time>a.time?clamp((since-a.time)/(b.time-a.time),0,1):0;
      const startTime=a.time+(b.time-a.time)*fraction,elapsed=this.time-startTime;
      if(elapsed>1e-6&&this.time-this._lastPoseTime<=.12){
        this.playerVelocity=(this.playerX-a.x-(b.x-a.x)*fraction)/elapsed;
        this.playerVelocityZ=(this.playerZ-a.z-(b.z-a.z)*fraction)/elapsed;
      }else this.playerVelocity=this.playerVelocityZ=0;
      if(this._heightAssist)this.playerVelocityZ=0;
      this.aiDelay = Math.max(0, this.aiDelay - dt);
      const receiving=this.phase==='playing'&&this.shot?.receiver==='opponent';
      const reaching=this.opponentProfile==='zhang'||(receiving&&this.shot.strokeType==='short-push');
      if(reaching&&receiving&&this.aiDelay===0&&this._reachShot!==this.shot){
        // Forecast ordinary flight and table friction. This chooses where to
        // move; it never moves the live ball or guarantees a reachable contact.
        const probe={...this.ball},path=[];let count=this.shot.bounceCount,lastBounce=null;
        for(let i=0;i<480;i++){
          const prev={...probe};advanceBall(probe,-1,1/240);
          if(probe.z<=0&&probe.vz<0){
            const t=prev.z/(prev.z-probe.z);
            probe.x=prev.x+(probe.x-prev.x)*t;probe.y=prev.y+(probe.y-prev.y)*t;probe.z=.001;
            if(count===this.shot.expected.length){lastBounce={...probe};break;}
            count++;bounceBall(probe);
          }
          if(count===this.shot.expected.length&&probe.z>.02)path.push({...probe});
        }
        let depth=FAR;
        if(lastBounce&&lastBounce.y>0&&lastBounce.y<NET_Y&&Math.abs(lastBounce.x)<HALF_WIDTH&&path.length){
          depth=clamp(Math.min(path[0].y-.08,lastBounce.y+.22),FAR,.8);
        }
        const target=path.reduce((best,p)=>!best||Math.abs(p.y-depth)<Math.abs(best.y-depth)?p:best,null);
        this._reachShot=this.shot;this._reachPlan={depth,x:target?.x??this.ball.x,z:target?.z??.4};
      }
      const reachDepth=reaching&&receiving&&this.aiDelay===0?(this._reachPlan?.depth??FAR):FAR;
      // Stepping in and recovering take real time, including between strokes.
      this.opponentY+=clamp(reachDepth-this.opponentY,-1.4*dt,1.4*dt);
      if (receiving && this.aiDelay === 0) {
        const t = (this.opponentY-this.ball.y)/this.ball.vy;
        this.opponentTarget = clamp(reaching&&this._reachPlan?this._reachPlan.x:this.ball.x + this.ball.vx * Math.max(0,t), -.74, .74);
      } else if (this.phase !== 'playing' || this.shot?.receiver !== 'opponent') this.opponentTarget *= Math.exp(-dt*2);
      // Opponent is a finite-speed paddle, not an automatic teleporting return.
      const opponentSpeed=OPPONENTS[this.opponentProfile].move;
      this.opponentX += clamp(this.opponentTarget-this.opponentX, -opponentSpeed*dt, opponentSpeed*dt);
      // Feet/body and racket are separate. A racket that has tracked the ball
      // to its centre must not erase which side of the body the ball arrived on.
      let stanceTarget=this.opponentX;
      if(receiving&&this.aiDelay===0){
        const mirror=OPPONENTS[this.opponentProfile].handedness==='left'?-1:1;
        if(this._stanceShot!==this.shot){
          this._stanceShot=this.shot;
          this.opponentHand=(this.opponentTarget-this.opponentStanceX)*mirror>=-.04?'backhand':'forehand';
        }
        const reachOffset=mirror*(this.opponentHand==='backhand'?.16:-.22);
        stanceTarget=clamp(this.opponentTarget-reachOffset,-.78,.78);
      }
      this.opponentStanceX+=clamp(stanceTarget-this.opponentStanceX,-opponentSpeed*.8*dt,opponentSpeed*.8*dt);
      const flight=this.ball.vy<0?Math.max(0,(this.opponentY-this.ball.y)/this.ball.vy):0;
      const height=this.shot?.receiver==='opponent'&&this.shot.bounceCount===this.shot.expected.length
        ?clamp(reaching&&this._reachPlan?this._reachPlan.z:this.ball.z+this.ball.vz*flight-.5*G*flight*flight,.1,.8):.4;
      this.opponentZ+=clamp(height-this.opponentZ,-2*dt,2*dt);
    }
    step(delta) {
      if (!Number.isFinite(delta) || delta <= 0) return;
      let remaining = Math.min(delta,.1);
      while (remaining > 1e-8) {const dt=Math.min(remaining,1/240); this.integrate(dt); remaining-=dt;}
    }
    integrate(dt) {
      const previousPaddle={x:this.playerX,z:this.playerZ,opponentX:this.opponentX,opponentZ:this.opponentZ,opponentY:this.opponentY};
      this.time += dt;
      // This optional ten-second preparation clock is a game setting, not a
      // fixed WTT service-time rule. Pausing the simulation pauses the clock.
      if(this.serveClockActive){
        this.serveClockRemaining=Math.max(0,this.serveClockRemaining-dt);
        if(this.serveClockRemaining<=1e-9){this.serveClockRemaining=0;this.ruleService(this.server,'serve-timeout');return;}
      }
      this.movePaddles(dt);
      if(this.phase!=='tossing')this.serveConcealed=this.phase==='playing'&&this.time<this._serveConcealedUntil;
      if(this.phase==='tossing'){this.integrateToss(dt,previousPaddle);return;}
      if (this.phase !== 'playing') {
        if (this.phase === 'ready') this.ball.x = this.server==='player'?clamp(this.playerX,-.5,.5):this.opponentX;
        return;
      }
      const b=this.ball, prev={x:b.x,y:b.y,z:b.z};
      const shot=this.shot;
      // Angular velocity crossed with travel velocity produces the curve.
      advanceBall(b,shot.side==='player'?-1:1,dt);
      const rotationSign=Math.abs(b.spinTop)>Math.abs(b.spinSide)?Math.sign(b.spinTop):Math.sign(b.spinSide);
      b.rotation+=(rotationSign||1)*(4+30*Math.hypot(b.spinTop,b.spinSide))*dt;
      // Test the height at the actual crossing, independent of frame rate.
      if ((prev.y-NET_Y)*(b.y-NET_Y) <= 0 && prev.y !== b.y) {
        const t=(NET_Y-prev.y)/(b.y-prev.y), z=prev.z+(b.z-prev.z)*t, x=prev.x+(b.x-prev.x)*t;
        if (Math.abs(x) <= NET_HALF_WIDTH && z <= NET_HEIGHT+.02) {
          b.x=x;b.y=NET_Y;b.z=Math.max(.02,z); this.emit('net',shot.side,{x,y:NET_Y,z:b.z,speed:Math.hypot(b.vx,b.vy,b.vz)});
          this.award(other(shot.side),'net'); return;
        }
      }
      let bouncedThisStep=false;
      if (b.z <= 0 && b.vz < 0) {
        const fraction=prev.z/(prev.z-b.z);
        const x=prev.x+(b.x-prev.x)*fraction, y=prev.y+(b.y-prev.y)*fraction;
        b.x=x;b.y=y;b.z=.001;
        if (Math.abs(x)>HALF_WIDTH || y<0 || y>2.74) {
          this.award(shot.bounceCount >= shot.expected.length ? shot.side : other(shot.side), 'out'); return;
        }
        const side=y<NET_Y?'opponent':'player', impactSpeed=Math.abs(b.vz);
        if (shot.bounceCount >= shot.expected.length) {this.emit('bounce',side,{x,y,z:0,speed:impactSpeed});this.award(shot.side,'double-bounce');return;}
        if (side!==shot.expected[shot.bounceCount]) {this.award(other(shot.side),'wrong-half');return;}
        shot.bounceCount++;bounceBall(b);bouncedThisStep=true;
        this.emit('bounce',side,{x,y,z:0,serve:shot.serve,speed:impactSpeed});
      }
      const near = shot.receiver==='player';
      // Manual strokes can reach a short ball anywhere on the receiving half.
      // The visible swept bat must still overlap it after a legal bounce; the
      // legacy automatic-height helper stays at the end line.
      const receiveStartY=this._heightAssist?2.4:NET_Y+.06;
      if(near&&this.assisted&&!bouncedThisStep&&b.vy>0&&shot.bounceCount===shot.expected.length&&b.y>=receiveStartY&&prev.y<=3.28){
        // Match the visible table perspective. Sweep both the ball and paddle,
        // so a horizontal stroke can meet an incoming ball between frames.
        const p0=this.project(previousPaddle.x,NEAR,previousPaddle.z),p1=this.project(this.playerX,NEAR,this.playerZ);
        const b0=this.project(prev.x,prev.y,prev.z),b1=this.project(b.x,b.y,b.z);
        // Use the rendered paddle's tilt and dimensions, plus the ball radius.
        // A fixed upright ellipse misses the tip of a fast, visibly tilted bat.
        const blade=this.receivingBlade(),tilt=blade.angle*Math.PI/180;
        const cosine=Math.cos(tilt),sine=Math.sin(tilt),paddleScale=p1.scale;
        const ballRadius=7*Math.max(.55,b1.scale);
        const rx=27*paddleScale+ballRadius+2,ry=18*paddleScale*blade.face+ballRadius+2;
        const local=(x,y)=>({x:(x*cosine+y*sine)/rx,y:(-x*sine+y*cosine)/ry});
        const start=local(b0.x-p0.x,b0.y-p0.y),end=local(b1.x-p1.x,b1.y-p1.y);
        const x0=start.x,y0=start.y,dx=end.x-x0,dy=end.y-y0;
        const low=clamp((receiveStartY-prev.y)/(b.y-prev.y),0,1),high=clamp((3.28-prev.y)/(b.y-prev.y),0,1);
        const length=dx*dx+dy*dy;
        const t=clamp(length>1e-12?-(x0*dx+y0*dy)/length:low,low,high);
        const z=prev.z+(b.z-prev.z)*t;
        if((x0+dx*t)**2+(y0+dy*t)**2<=1&&z>.02&&z<=MANUAL_MAX_Z+.3){
          b.x=prev.x+(b.x-prev.x)*t;b.y=prev.y+(b.y-prev.y)*t;b.z=z;
          this.returnBall('player',blade.motion);return;
        }
      }
      const line=near?(this.assisted?3.30:NEAR):this.opponentY;
      const previousLine=near?line:previousPaddle.opponentY;
      const crosses=near?(prev.y<line&&b.y>=line):(prev.y>previousLine&&b.y<=line);
      // An approaching paddle cannot volley a serve before its legal bounce.
      // Relative motion gives the actual meeting time of ball and moving bat.
      if (crosses&&(near||line<=0||shot.bounceCount===shot.expected.length)) {
        const t=(previousLine-prev.y)/(b.y-prev.y-line+previousLine);b.x=prev.x+(b.x-prev.x)*t;b.z=prev.z+(b.z-prev.z)*t;b.y=previousLine+(line-previousLine)*t;
        if (shot.bounceCount!==shot.expected.length) {this.award(other(shot.side),'out');return;}
        if(near&&this.assisted){this.award(shot.side,'miss');return;}
        const paddle=near?previousPaddle.x+(this.playerX-previousPaddle.x)*t:previousPaddle.opponentX+(this.opponentX-previousPaddle.opponentX)*t;
        const paddleZ=near?previousPaddle.z+(this.playerZ-previousPaddle.z)*t:previousPaddle.opponentZ+(this.opponentZ-previousPaddle.opponentZ)*t;
        if (Math.abs(b.x-paddle)<=PADDLE_RADIUS && Math.abs(b.z-paddleZ)<=.30 && b.z>.02 && b.z<.95) this.returnBall(shot.receiver,near?this.contactStroke():undefined);
        else this.award(shot.side,'miss');
      }
      if (this.phase==='playing' && (Math.abs(b.x)>1.7 || b.y < -.5 || b.y > (this.assisted?3.42:3.24))) this.award(shot.bounceCount >= shot.expected.length ? shot.side : other(shot.side),'out');
    }
  }
  TableTennisGame.constants={gravity:G,netY:NET_Y,netHeight:NET_HEIGHT,netHalfWidth:NET_HALF_WIDTH,halfWidth:HALF_WIDTH,near:NEAR,far:FAR,paddleRadius:PADDLE_RADIUS,manualMinZ:MANUAL_MIN_Z,manualMaxZ:MANUAL_MAX_Z};
  TableTennisGame.opponents=OPPONENTS;
  TableTennisGame.cutStroke=cutStroke;
  TableTennisGame.pitchByStroke=pitchByStroke;
  TableTennisGame.wristByStroke=wristByStroke;
  TableTennisGame.playerTechnique=playerTechnique;
  if (typeof module!=='undefined'&&module.exports) module.exports=TableTennisGame;
  root.TableTennisGame=TableTennisGame;
})(typeof window!=='undefined'?window:globalThis);
