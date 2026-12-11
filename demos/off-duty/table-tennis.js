(() => {
  'use strict';
  const $=id=>document.getElementById(id), stage=$('ping-stage');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  // Embedded games use the surrounding Blog's already-unlocked audio context.
  // A second iframe context can stay suspended after the parent sound switch is used.
  let soundDocument=document;
  try { if(window!==window.parent&&parent.location.origin===location.origin){soundDocument=parent.document;} } catch {}
  const sound=(kind,contact={})=>soundDocument.dispatchEvent(new CustomEvent('blog:game-sound',{detail:{kind,side:contact.side,x:contact.x,speed:contact.speed,brush:Math.min(1,Math.hypot(contact.brushTop??(contact.motionZ||0)/2.1,contact.brushSide??(contact.motionX||0)/3.2))}}));
  const gameSound=$('game-sound-toggle'), sharedSound=soundDocument.querySelector('#sound-toggle');
  function reflectGameSound(){
    const enabled=sharedSound?.getAttribute('aria-pressed')==='true';
    gameSound.setAttribute('aria-pressed',String(enabled));
    gameSound.setAttribute('aria-label',enabled?'Turn game sound off':'Turn game sound on');
    gameSound.querySelector('span').textContent=enabled?'Sound on':'Sound off';
  }
  gameSound.addEventListener('click',()=>{sharedSound?.click();reflectGameSound();});
  if(sharedSound)new MutationObserver(reflectGameSound).observe(sharedSound,{attributes:true,attributeFilter:['aria-pressed']});
  reflectGameSound();
  stage.addEventListener('pointerdown',()=>sound('unlock'));
  stage.addEventListener('keydown',event=>{if(!event.repeat&&['Enter',' '].includes(event.key))sound('unlock');});
  let frame=0,last=0,paused=false,readyDelay=null,serveTimedOut=false;
  let farStroke=0,farDive=0,farDiveSign=1,farLift=false,farStrokeType='',farFaceOpen=0;
  let farServeType='',farServeSweep=0,farGesture=null;
  const opponentNames={malong:'Ma Long',wang:'Wang Chuqin',xuxin:'Xu Xin',joo:'Joo Sae-hyuk',ovtcharov:'Dimitrij Ovtcharov',zhang:'Zhang Jike'};
  const opponentHints={
    zhang:'Zhang keeps reverse serves short, mixing heavy topspin and backspin. Read the bounce, lift against backspin and watch for wide banana flicks on your short returns.',
    wang:'In this game, Wang mixes sharply curving sidespin, fast topspin and slow, heavy backspin. When trailing, he attempts more concealed serves; the umpire checks service visibility but occasionally misses a call. Watch the ball after contact; expect wide angles and body placements.',
    joo:'Joo mixes heavy backspin with float balls and counterattacks loose returns. Use a high loop or a powerful upward brush against heavy backspin; ease off against float.',
    ovtcharov:'Ovtcharov mixes chop and submarine backhand serves with topspin or heavy backspin, plus sidespin. Read the bounce: lift against backspin, control topspin and adjust sideways. Expect a quick, low backhand rip on high balls and an upward backhand loop against low balls or backspin.'
  };
  const serveNames={chop:'Chop serve',backhand:'Submarine backhand serve',hook:'Hook serve',reverse:'Reverse serve'};
  const serveSpinNames={sidespin:'Heavy sidespin',topspin:'Fast topspin',backspin:'Slow heavy backspin'};
  let nearHand='forehand',nearKick=0,farKick=0,ripple=null,spark=null,settleUntil=0;
  const trail=[], paddleTrail=[], keys=new Set();
  let pointer=null,press=null,suppressClick=false;
  let lastPointerType='mouse',lockPending=false,wasLocked=false,releasedAt=-Infinity;
  const locked=()=>document.pointerLockElement===stage;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const {manualMinZ,manualMaxZ}=TableTennisGame.constants;

  function shotName(event){
    const top=event.spinTop||0,side=event.spinSide||0;
    const vertical=Math.abs(top)>.12?(top>0?'Topspin':'Backspin'):'';
    const lateral=Math.abs(side)>.12?(side>0?'Right sidespin':'Left sidespin'):'';
    const name=vertical&&lateral?`${lateral} · ${vertical}`:vertical||lateral||'Flat';
    if(serveNames[event.serveType]){
      const variation=event.type==='serve'&&serveSpinNames[event.serveSpin];
      return `${serveNames[event.serveType]} · ${variation||name}`;
    }
    const strokeNames={chop:'Chop',float:'Float',counter:'Counterattack','high-loop':'High loop','power-loop':'Power loop','banana-flick':'Banana flick','backhand-rip':'Backhand rip','backhand-loop':'Backhand loop','forehand-drive':'Forehand drive','forehand-loop':'Forehand loop',drive:'Drive',loop:'Loop'};
    const label=strokeNames[event.strokeType]||(event.backspinResponse==='lift'?'Lift vs backspin':'');
    const hand=event.hand==='forehand'?'Forehand':event.hand==='backhand'?'Backhand':'';
    const prefix=hand&& !label.toLowerCase().startsWith(hand.toLowerCase())?`${hand}${label?' · '+label:''}`:label;
    return prefix?`${prefix} · ${name}`:name;
  }
  function resetMotion(){pointer=null;press=null;keys.clear();game.resetPaddleMotion();paddleTrail.length=0;}
  function clearShot(){ $('shot-label').textContent='Ready when you are';$('shot-strength').style.setProperty('--strength','0'); }
  const reasons={net:'Net',out:'Out',miss:'Miss','double-bounce':'Double bounce','wrong-half':'Wrong side','hidden-serve':'Hidden serve','doubtful-serve':'Repeated doubtful serve','serve-timeout':'Serve timeout','toss-miss':'Missed toss'};
  const game=new TableTennisGame({assisted:true,umpire:true,serveClockSeconds:10,onEvent:event=>{
    if(event.type==='opponent-action'&&event.action==='dive'){farDive=1;farDiveSign=event.direction<0?-1:1;}
    if(event.type==='hit'){
      if(event.side==='player'){
        nearKick=1;nearHand=event.hand||game.playerHand||'forehand';
      }else{
        farServeType='';farServeSweep=0;
        farKick=1;farLift=event.backspinResponse==='lift';farStrokeType=event.strokeType||'';
        farFaceOpen=clamp(event.faceOpen||0,0,1);
        farStroke=(event.spinSide||0)*25-(event.spinTop||0)*22;
        farGesture={time:game.time,hand:event.hand||game.opponentHand||'backhand',handedness:event.handedness||(['wang','xuxin'].includes(game.opponentProfile)?'left':'right'),type:farStrokeType,faceOpen:farFaceOpen,contact:{x:event.x,y:event.y,z:event.z}};
      }
      $('shot-label').textContent=`${event.side==='player'?'You':'Opponent'} · ${shotName(event)}`;
      $('shot-strength').style.setProperty('--strength',String(Math.min(1,Math.hypot(event.spinTop||0,event.spinSide||0))));
      spark={...project(event.x,event.y,event.z),life:1};
      $('rally-status').textContent=`${game.hits} ${game.hits===1?'shot':'shots'} · ${event.side==='player'?shotName(event):'Opponent · '+(farDive?'Dive smash · ':'')+shotName(event)}`;
      sound('paddle',event);
    }
    if(event.type==='bounce'){ripple={...project(event.x,event.y,0),life:1};sound('table',event);}
    if(event.type==='net'){sound('net',event);}
    if(event.type==='toss'){
      farGesture=null;trail.length=0;paused=false;readyDelay=null;serveTimedOut=false;clearShot();$('umpire-panel').dataset.decision='ready';$('umpire-call').textContent='Watching the serve';
      farServeType=event.side==='opponent'&&serveNames[event.serveType]?event.serveType:'';farServeSweep=0;
      $('game-hint').textContent=event.side==='player'?'Ball’s up. Move your paddle to strike it.':farServeType==='hook'?'Hook serve. Keep an eye on service visibility and read the spin after contact.':farServeType?`${serveNames[farServeType]}. Read the spin after contact; be ready to lift or control the return.`:'Your opponent is tossing. Get ready.';
      $('rally-status').textContent=event.side==='player'?'Swing to serve':farServeType?`Preparing · ${serveNames[farServeType]}`:'Opponent getting ready';
    }
    if(event.type==='toss-miss'){
      $('game-hint').textContent='Missed that toss. Click to try again.';
      $('stage-prompt').textContent='Click to toss again';trail.length=0;
    }
    if(event.type==='serve'){
      farGesture=null;trail.length=0;paused=false;
      if(event.side==='player')nearKick=1;else{
        farKick=1;farStrokeType='';farFaceOpen=0;farLift=false;
        farServeType=serveNames[event.serveType]?event.serveType:'';farServeSweep=farServeType?1:0;
      }
      $('shot-label').textContent=`${event.side==='player'?'You':'Opponent'} · ${shotName(event)}`;
      $('shot-strength').style.setProperty('--strength',String(Math.min(1,Math.hypot(event.spinTop||0,event.spinSide||0))));
      const returnHint=event.serveSpin==='topspin'?'Fast topspin. Keep the return controlled and adjust sideways.':event.serveSpin==='backspin'?'Slow, heavy backspin. Lift firmly and adjust sideways.':event.serveSpin==='sidespin'?'Heavy sidespin. Watch the sharp change after the bounce and adjust sideways.':'Read the bounce and adjust your return for the spin.';
      $('game-hint').textContent=event.side==='player'?'Serve’s away. Get ready for the return.':farServeType?`Let it bounce on your side. ${returnHint}`:'Opponent’s serve. Let it bounce on your side, then return it.';
      $('rally-status').textContent=event.side==='player'?'Your serve':farServeType?`Opponent · ${serveNames[farServeType]}${serveSpinNames[event.serveSpin]?' · '+serveSpinNames[event.serveSpin]:''}`:'Opponent’s serve';sound('paddle',event);
    }
    if(event.type==='point'){
      farGesture=null;farServeType='';farServeSweep=0;readyDelay=event.finished?null:2;
      $('umpire-panel').dataset.decision='point';$('umpire-call').textContent=`${event.side==='player'?'Point to you':'Point to opponent'} · ${reasons[event.reason]||'Point'}`;
      const who=event.side==='player'?'Your point':'Opponent’s point';
      $('game-hint').textContent=`${who} · ${reasons[event.reason]||'Point over'}. ${event.finished?(event.side==='player'?'You win the match!':'Your opponent wins the match.'):'Click to toss for the next point.'}`;
      $('stage-prompt').textContent=event.finished?(event.side==='player'?'You win! Play again?':'Another game?'):'Click for the next point';
      if(!reduce.matches){const score=$(event.side==='player'?'player-score':'opponent-score');score.getAnimations().forEach(a=>a.cancel());score.animate([{transform:'scale(1)'},{transform:'scale(1.24)',offset:.35},{transform:'scale(1)'}],{duration:300});}
      settleUntil=performance.now()+400;
    }
    if(event.type==='referee'){
      farGesture=null;serveTimedOut=event.reason==='serve-timeout';
      const who=event.side==='player'?'You':opponentNames[game.opponentProfile];
      const warning=event.decision==='warning';
      $('umpire-panel').dataset.decision=event.decision;
      $('umpire-call').textContent=warning?`${who}: doubtful serve. Warning — replay.`:`${who}: ${reasons[event.reason]||'Service fault'}. Point to ${event.beneficiary==='player'?'you':'opponent'}.`;
      $('game-hint').textContent=warning?'Service warning. Replay at the same score; a later doubtful serve loses the point. Click to toss again.':`${reasons[event.reason]||'Service fault'}. ${event.beneficiary==='player'?'Your':'Opponent’s'} point. Click to continue.`;
      $('stage-prompt').textContent=warning?'Warning · Replay serve':event.reason==='serve-timeout'?'Time · Click to restart':game.phase==='finished'?'Match over · Play again?':'Service fault · Next point';
      readyDelay=warning?2:event.reason==='serve-timeout'||game.phase==='finished'?null:2;
      farServeType='';farServeSweep=0;trail.length=0;ripple=spark=null;
      resetMotion();
    }
    reflectState();
  }});
  game.setPlayerPose(0,.4);
  reflectOpponent();
  try {game.setView(localStorage.getItem('table-tennis-view'));} catch {}
  reflectView();
  function reflectOpponent(){
    stage.dataset.opponent=game.opponentProfile;
    $('opponent-name').textContent=opponentNames[game.opponentProfile];
    const hint=opponentHints[game.opponentProfile];
    $('opponent-hint').hidden=!hint;
    $('opponent-hint').textContent=hint||'';
    stage.setAttribute('aria-describedby',hint?'pointer-lock-hint opponent-hint':'pointer-lock-hint');
    document.querySelectorAll('.opponent-picker button[data-opponent]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.opponent===game.opponentProfile)));
  }
  function project(x,y,z=0){return game.project(x,y,z);}
  function reflectView(){
    stage.dataset.view=game.view;
    document.querySelectorAll('.view-picker button[data-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===game.view)));
    drawTable();
  }
  function drawTable(){
    const path=points=>points.map((point,index)=>{const p=project(...point);return `${index?'L':'M'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`;}).join(' ');
    const surface=[[-.76,0,0],[.76,0,0],[.76,2.74,0],[-.76,2.74,0]];
    $('table-top').setAttribute('d',path(surface)+'Z');
    $('table-thickness').setAttribute('d',path([[-.76,0,0],[.76,0,0],[.76,2.74,0],[.76,2.74,-.10],[-.76,2.74,-.10],[-.76,2.74,0]])+'Z');
    $('table-lines').setAttribute('d',path([[-.73,.045,0],[.73,.045,0],[.73,2.70,0],[-.73,2.70,0]])+'Z '+path([[0,.045,0],[0,2.70,0]]));
    $('table-legs').setAttribute('d',[-.65,.65].flatMap(x=>[.12,2.64].map(y=>path([[x,y,-.05],[x,y,-.38]]))).join(' '));
    const shadow=project(0,2.64,-.40),edge=project(.67,2.64,-.40);
    $('table-floor-shadow').setAttribute('cy',shadow.y);$('table-floor-shadow').setAttribute('rx',edge.x-200);
    const net=[[-.79,1.37,0],[-.79,1.37,.1525],[.79,1.37,.1525],[.79,1.37,0]];
    $('net-fill').setAttribute('d',path(net)+'Z');$('net-mesh-face').setAttribute('d',path(net)+'Z');
    $('net-frame').setAttribute('d',path([net[1],net[2]])+' '+[-.79,.79].map(x=>path([[x,1.37,-.035],[x,1.37,.18]])).join(' '));
  }
  function reflectState(){
    $('player-score').textContent=game.scores.player;
    $('opponent-score').textContent=game.scores.opponent;
    stage.dataset.running=String(['playing','tossing'].includes(game.phase)&&!paused);
    stage.dataset.phase=game.phase;
    $('pause-game').disabled=!canPause();
    $('pause-game').textContent=paused?'Resume':'Pause';
    $('pause-game').setAttribute('aria-pressed',String(paused));
    reflectUmpire();
  }
  function canPause(){return ['playing','tossing'].includes(game.phase)||game.serveClockActive||readyDelay!==null;}
  function reflectUmpire(){
    for(const side of ['player','opponent']){const card=$(`umpire-${side}-score`),score=String(game.scores[side]);if(card.textContent!==score){card.textContent=score;if(!reduce.matches){card.getAnimations().forEach(a=>a.cancel());card.animate([{transform:'perspective(100px) rotateX(-70deg)',opacity:.45},{transform:'perspective(100px) rotateX(0)',opacity:1}],{duration:260});}}}
    const active=game.serveClockActive,remaining=game.serveClockRemaining??10;
    $('serve-clock').dataset.urgent=String(active&&remaining<=3&&!paused);
    $('serve-clock-label').textContent=serveTimedOut?'Time expired':paused?'Clock paused':active?(game.server==='player'?'Your serve':'Opponent serve'):readyDelay!==null?'Between points':'Game serve clock';
    $('serve-clock-value').textContent=serveTimedOut?'0s':active?`${Math.max(0,Math.ceil(remaining))}s`:readyDelay!==null?'—':'10s';
  }
  function opponentPose(age=null){
    const incoming=game.phase==='playing'&&game.shot?.receiver==='opponent'&&game.ball.vy<0;
    const active=farGesture&&game.time-farGesture.time<.46;
    const hand=active?farGesture.hand:game.opponentHand||'forehand';
    const sign=(active?farGesture.handedness:['wang','xuxin'].includes(game.opponentProfile)?'left':'right')==='left'?-1:1;
    const backhand=hand==='backhand';
    if(!active){
      const flight=incoming?Math.max(0,(game.ball.y-(game.opponentY??-.14))/-game.ball.vy):1;
      const ready=incoming?clamp(1-flight/.42,0,1):0;
      const banana=backhand&&game.opponentProfile==='zhang'&&(game.opponentY??0)>.05;
      return {x:0,y:0,angle:sign*(backhand?18:-12)*ready,wrist:sign*(banana?-62:backhand?-28:-42)*ready,face:1-(banana?.34:.16)*ready,hand:incoming?hand:'',phase:ready?'prepare':'ready',progress:0};
    }
    const type=farGesture.type,banana=type==='banana-flick',chop=type==='chop',float=type==='float';
    const loop=type.includes('loop'),rip=type==='backhand-rip';
    const elapsed=age===null?game.time-farGesture.time:age;
    const t=clamp(elapsed/.46,0,1);
    // Contact stays at the real impact point. The wrist then rolls, the arm
    // follows a forward/upward arc, and the racket returns to its neutral pose.
    const frames=banana?[
      [0,0,0,18,-62,.68],[.18,9,-10,34,32,.5],[.48,30,-29,54,102,.76],[.75,18,-15,30,38,.9],[1,0,0,0,0,1]
    ]:backhand?[
      [0,0,0,18,-24,1-farGesture.faceOpen*.35],[.18,9,chop?8:-8,28,chop?-35:18,.8],
      [.48,rip?31:loop?15:float?10:20,chop?24:float?5:loop?-34:rip?-9:-24,chop?-42:rip?58:38,chop?-48:loop?48:25,.84],
      [.75,10,chop?10:-10,18,12,.94],[1,0,0,0,0,1]
    ]:[
      [0,0,0,-12,-10,1-farGesture.faceOpen*.35],[.18,14,chop?5:-5,12,8,.85],
      [.48,loop?35:42,chop?22:float?3:loop?-30:-12,chop?-38:58,chop?-24:26,.88],
      [.75,18,chop?8:-8,22,10,.95],[1,0,0,0,0,1]
    ];
    const sample=reduce.matches?.48:t;
    let a=frames[0],b=frames[1];for(let i=1;i<frames.length;i++){b=frames[i];if(sample<=b[0])break;a=b;}
    let f=clamp((sample-a[0])/(b[0]-a[0]),0,1);f=f*f*(3-2*f);
    const values=a.map((value,i)=>value+(b[i]-value)*f);
    return {x:reduce.matches?0:sign*values[1],y:reduce.matches?0:values[2],angle:sign*values[3],wrist:sign*values[4],face:values[5],hand,
      phase:t<.18?'wrist':t<.48?'follow-through':'recover',progress:t};
  }
  function draw(){
    const ball=game.ball,p=project(ball.x,ball.y,ball.z),ground=project(ball.x,ball.y,0);
    const near=project(game.playerX,2.88,game.playerZ),far=project(game.opponentX,game.opponentY??-.14,game.opponentZ);
    const nearAngle=-12+clamp(game.playerVelocity*7,-22,22)-clamp(game.playerVelocityZ*9,-16,16)-nearKick*12;
    $('near-racket').setAttribute('transform',`translate(${near.x} ${near.y-nearKick*2}) rotate(${nearAngle}) scale(${near.scale})`);
    const playerHand=nearKick>0?nearHand:game.playerHand||'forehand';
    const gripAngle=playerHand==='backhand'?22:-12;
    $('near-grip').setAttribute('transform',`scale(-1 1) rotate(${gripAngle+(reduce.matches?0:Math.sin(nearKick*Math.PI)*(playerHand==='backhand'?-16:12))} 3 13)`);
    stage.dataset.playerHand=playerHand;
    if(!reduce.matches&&!paused){
      paddleTrail.push({...near,time:performance.now()});
      while(paddleTrail.length&&performance.now()-paddleTrail[0].time>110)paddleTrail.shift();
    }
    $('paddle-trail').setAttribute('d',paddleTrail.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '));
    $('paddle-trail').style.opacity=reduce.matches||paused?'0':String(clamp(Math.hypot(game.playerVelocity,game.playerVelocityZ)*.15,0,.45));
    const dive=reduce.matches?0:Math.sin((1-farDive)*Math.PI)*(farDive>0?1:0);
    const stroke=opponentPose();
    const preparing=game.phase==='tossing'&&game.server==='opponent'&&!!farServeType;
    const serving=preparing||farServeSweep>0;
    let serveX=0,serveY=0,serveAngle=0,serveFace=1;
    if(serving){
      const progress=clamp(game.serveProgress||0,0,1),submarine=farServeType==='backhand',hook=farServeType==='hook',reverse=farServeType==='reverse';
      if(preparing){
        // A low, tucked backhand contrasts with the raised chop backswing.
        const windup=reduce.matches?1:Math.sin(progress*Math.PI/2);
        serveX=(submarine?18:-12)*windup;serveY=(submarine?18:-12)*windup;
        serveAngle=(submarine?68:-48)*windup;serveFace=1-(submarine?.38:.2)*windup;
        if(reverse){serveX=22*windup;serveY=-6*windup;serveAngle=60*windup;serveFace=1-.28*windup;}
        if(hook){serveX=18*(1-windup);serveY=-10*Math.sin(windup*Math.PI);serveAngle=-80+120*windup;serveFace=1-.28*windup;}
      }else{
        // Sweep across the ball and recover without carrying a serve pose into rallies.
        const sweep=reduce.matches?0:Math.sin((1-farServeSweep)*Math.PI);
        serveX=(submarine?-24:17)*sweep;serveY=(submarine?13:17)*farServeSweep;
        serveAngle=(submarine?-88:-65)*farServeSweep;serveFace=1-.3*farServeSweep;
        if(reverse){serveX=-30*sweep;serveY=8*farServeSweep;serveAngle=-100*sweep;serveFace=1-.25*farServeSweep;}
        if(hook){serveX=-27*sweep;serveY=-9*sweep;serveAngle=40*farServeSweep-140*sweep;}
      }
    }
    stage.dataset.serveType=serving?farServeType:'';
    // The lowered head masks the racket path at contact, then withdraws from the flight.
    const hookHead=serving&&farServeType==='hook'&&game.serveVisibility!=='legal',progress=clamp(game.serveProgress||0,0,1);
    const headOpacity=hookHead?(preparing?clamp((progress-.4)/.25,0,1):clamp((farServeSweep-.68)/.25,0,1)):0;
    const headAnchor=project(game.opponentX,game.opponentY??-.14,.42);
    const withdraw=preparing?1-clamp((progress-.4)/.46,0,1):clamp((1-farServeSweep)/.22,0,1);
    $('far-serve-head').setAttribute('opacity',String(headOpacity));
    $('far-serve-head').setAttribute('transform',`translate(${headAnchor.x+withdraw*42} ${headAnchor.y-withdraw*22}) rotate(${withdraw*18}) scale(${headAnchor.scale})`);
    stage.dataset.serveConcealed=String(hookHead&&!!game.serveConcealed);
    const contact=farGesture?.contact,contactPoint=contact&&Number.isFinite(contact.x)?project(contact.x,contact.y,contact.z):far;
    const contactWeight=farGesture?1-clamp((game.time-farGesture.time)/.16,0,1):0;
    const anchor={x:far.x+(contactPoint.x-far.x)*contactWeight,y:far.y+(contactPoint.y-far.y)*contactWeight};
    $('far-racket').setAttribute('transform',`translate(${anchor.x+dive*17*farDiveSign+serveX+(serving?0:stroke.x*far.scale)} ${anchor.y+dive*17+serveY+(serving?0:stroke.y*far.scale)}) rotate(${14+(serving?serveAngle:stroke.angle)+dive*78*farDiveSign}) scale(${far.scale} ${far.scale*(1-dive*.35)*(serving?serveFace:stroke.face)})`);
    $('far-wrist').setAttribute('transform',`rotate(${serving?0:stroke.wrist})`);
    stage.dataset.opponentHand=serving?'':stroke.hand;stage.dataset.strokePhase=serving?'serve':stroke.phase;
    const swingTrail=$('far-stroke-trail');
    if(farGesture&&!serving&&!reduce.matches&&stroke.progress>0&&stroke.progress<.8){
      const age=game.time-farGesture.time;
      const points=[.08,.06,.04,.02,0].map(offset=>opponentPose(Math.max(0,age-offset)));
      swingTrail.setAttribute('d',points.map((point,i)=>`${i?'L':'M'}${(anchor.x+point.x*far.scale).toFixed(2)} ${(anchor.y+point.y*far.scale).toFixed(2)}`).join(' '));
      swingTrail.setAttribute('opacity',farGesture.type==='banana-flick'?'.5':'.25');
    }else {swingTrail.setAttribute('d','');swingTrail.setAttribute('opacity','0');}
    $('rally-ball').setAttribute('transform',`translate(${p.x} ${p.y}) scale(${Math.max(.55,p.scale)})`);
    const rotation=(ball.rotation||0),amount=Math.hypot(ball.spinTop||0,ball.spinSide||0);
    const sideWeight=amount>.01?Math.abs(ball.spinSide||0)/amount:0;
    $('ball-seam').setAttribute('transform',`rotate(${15+rotation*180/Math.PI*sideWeight}) scale(${Math.cos(rotation*(1-sideWeight))} 1)`);
    $('rally-shadow').setAttribute('cx',ground.x);$('rally-shadow').setAttribute('cy',ground.y);
    $('rally-shadow').setAttribute('rx',Math.max(2,7*ground.scale*(1-ball.z*.5)));
    $('rally-shadow').style.opacity=String(Math.max(.05,.24-ball.z*.22));
    // Depth order follows which half of the table the ball occupies.
    const ballNode=$('rally-ball'),net=$('net-group');
    if(ball.y<1.37){if(ballNode.nextElementSibling!==net)net.before(ballNode);}
    else if(ballNode!==$('rally-scene').lastElementChild)$('rally-scene').append(ballNode);
    if(['playing','tossing'].includes(game.phase)&&!paused&&!reduce.matches){trail.unshift(p);if(trail.length>9)trail.pop();}
    $('ball-trail').style.opacity=['playing','tossing'].includes(game.phase)&&!paused&&!reduce.matches?'.35':'0';
    $('ball-trail').querySelectorAll('circle').forEach((circle,index)=>{const t=trail[index*3+2]||p;circle.setAttribute('cx',t.x);circle.setAttribute('cy',t.y);circle.style.opacity=String(.7-index*.2);});
    if(ripple){$('bounce-ripple').setAttribute('transform',`translate(${ripple.x} ${ripple.y}) scale(${1+(1-ripple.life)*.7})`);$('bounce-ripple').setAttribute('opacity',ripple.life);}
    else $('bounce-ripple').setAttribute('opacity','0');
    if(spark){$('rally-spark').setAttribute('transform',`translate(${spark.x} ${spark.y}) scale(${.8+(1-spark.life)*.4})`);$('rally-spark').setAttribute('opacity',spark.life);}
    else $('rally-spark').setAttribute('opacity','0');
  }
  function schedule(){if(!frame&&!document.hidden&&!paused)frame=requestAnimationFrame(tick);}
  function tick(now){
    frame=0;const dt=Math.min((now-(last||now-16.67))/1000,.04);last=now;
    if(keys.size){
      const x=game.playerTarget+((keys.has('ArrowRight')?1:0)-(keys.has('ArrowLeft')?1:0))*dt*1.8;
      game.setPlayerPose(x,game.playerTargetZ+((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0))*dt*1.5);
    }
    if(readyDelay!==null){readyDelay=Math.max(0,readyDelay-dt);if(readyDelay===0){readyDelay=null;game.armServeClock();reflectState();}}
    if(game.serveClockActive&&game.server==='opponent'&&game.serveClockRemaining<=9){game.toss();reflectState();}
    game.step(dt);reflectUmpire();
    farDive=Math.max(0,farDive-dt*1.7);
    nearKick=Math.max(0,nearKick-dt*6);farKick=Math.max(0,farKick-dt*6);
    farServeSweep=Math.max(0,farServeSweep-dt*2.6);
    if(farGesture&&game.time-farGesture.time>=.46)farGesture=null;
    if(ripple){ripple.life-=dt*4;if(ripple.life<=0)ripple=null;}
    if(spark){spark.life-=dt*5;if(spark.life<=0)spark=null;}
    draw();
    if(canPause()||keys.size||Math.abs(game.playerX-game.playerTarget)>.001||Math.abs(game.playerZ-game.playerTargetZ)>.001||nearKick||farKick||farDive||farServeSweep||farGesture||ripple||spark||now<settleUntil)schedule();else last=0;
  }
  function start(){
    if(paused){paused=false;reflectState();schedule();return;}
    if(game.phase==='finished')resetMatch();
    if(!['playing','tossing'].includes(game.phase)){readyDelay=null;game.toss();last=0;reflectState();draw();schedule();}
  }
  function point(event){
    // The wide desktop court preserves the SVG ratio, leaving horizontal space.
    // Use its actual screen transform so paddle travel stays aligned at every size.
    const scene=$('rally-scene'),matrix=scene.getScreenCTM();
    return new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  }
  function anchor(event){
    const p=point(event);pointer={id:event.pointerId,y:p.y,z:game.playerZ};
    game.resetPaddleMotion();
  }
  function aim(event){
    if(locked()||paused||event.isPrimary===false)return;
    if(press&&press.id===event.pointerId&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>6)press.dragged=true;
    if(event.pointerType==='touch'&&!stage.hasPointerCapture(event.pointerId))return;
    if(!pointer||pointer.id!==event.pointerId)anchor(event);
    const p=point(event);
    const x=game.unprojectPaddle(p.x,p.y).x;
    const z=clamp(pointer.z+game.paddleInputDelta(0,p.y-pointer.y).z,manualMinZ,manualMaxZ);
    game.setPlayerPose(x,z);
    if(z===manualMinZ||z===manualMaxZ){pointer.z=z;pointer.y=p.y;}
    settleUntil=performance.now()+140;schedule();
  }
  function pauseMatch(){
    if(!canPause())return;
    paused=true;cancelAnimationFrame(frame);frame=0;last=0;resetMotion();sound('stop');
    $('stage-prompt').textContent='Paused · Click to resume';reflectState();
  }
  function releaseMouse(){if(locked())document.exitPointerLock();}
  function lockFailed(){
    if(!lockPending)return;
    lockPending=false;
    const hint=$('pointer-lock-hint');
    if(hint)hint.textContent='Mouse lock unavailable · Move to play, or use arrow keys';
    start();
  }
  function lockAndStart(){
    if(lockPending)return;
    if(locked()||lastPointerType!=='mouse'||!stage.requestPointerLock){start();return;}
    lockPending=true;
    try{const request=stage.requestPointerLock();if(request?.catch)request.catch(lockFailed);}
    catch{lockFailed();}
  }
  document.addEventListener('pointerlockchange',()=>{
    const active=locked();stage.dataset.pointerLocked=String(active);
    const hint=$('pointer-lock-hint');
    if(hint)hint.textContent=active?'Mouse locked · Esc to release and pause':'Click the court to lock the mouse · Esc to release';
    if(active){
      wasLocked=true;resetMotion();
      if(lockPending){lockPending=false;start();}
    }else if(wasLocked){
      wasLocked=false;releasedAt=performance.now();lockPending=false;pauseMatch();resetMotion();
    }
  });
  document.addEventListener('pointerlockerror',lockFailed);
  document.addEventListener('mousemove',event=>{
    if(!locked()||paused)return;
    const matrix=$('rally-scene').getScreenCTM();if(!matrix)return;
    const inverse=matrix.inverse();
    const dx=inverse.a*event.movementX+inverse.c*event.movementY;
    const dy=inverse.b*event.movementX+inverse.d*event.movementY;
    const delta=game.paddleInputDelta(dx,dy);
    game.setPlayerPose(game.playerTarget+delta.x,
      clamp(game.playerTargetZ+delta.z,manualMinZ,manualMaxZ));
    settleUntil=performance.now()+140;schedule();
  });
  // Keep Escape inside the game instead of closing the surrounding Playground.
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&(locked()||performance.now()-releasedAt<250)){
      event.preventDefault();event.stopImmediatePropagation();pauseMatch();releaseMouse();
    }
  },true);
  stage.addEventListener('pointerenter',event=>{if(!locked()&&event.isPrimary!==false&&event.pointerType!=='touch')anchor(event);});
  stage.addEventListener('pointermove',aim);
  stage.addEventListener('pointerdown',event=>{
    if(event.button!==0||event.isPrimary===false)return;
    lastPointerType=event.pointerType||'mouse';suppressClick=false;
    if(locked())return;
    if(event.pointerType==='touch')stage.setPointerCapture(event.pointerId);anchor(event);
    press={id:event.pointerId,x:event.clientX,y:event.clientY,dragged:false};aim(event);
  });
  stage.addEventListener('pointerup',event=>{
    if(event.isPrimary===false||press?.id!==event.pointerId)return;
    suppressClick=press.dragged;press=null;
    if(stage.hasPointerCapture(event.pointerId))stage.releasePointerCapture(event.pointerId);
    if(event.pointerType==='touch')resetMotion();
    settleUntil=performance.now()+240;schedule();
  });
  stage.addEventListener('pointercancel',event=>{if(pointer?.id===event.pointerId){suppressClick=true;resetMotion();}});
  stage.addEventListener('pointerleave',event=>{if(!locked()&&pointer?.id===event.pointerId&&!stage.hasPointerCapture(event.pointerId))resetMotion();});
  stage.addEventListener('click',event=>{if(event.detail&&suppressClick){suppressClick=false;return;}if(event.detail)lockAndStart();else start();});
  stage.addEventListener('keydown',event=>{
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();keys.add(event.key);schedule();}
    if(event.repeat&&['Enter',' '].includes(event.key))event.preventDefault();
  });
  stage.addEventListener('keyup',event=>keys.delete(event.key));
  stage.addEventListener('blur',resetMotion);
  $('pause-game').addEventListener('click',()=>{
    if(!canPause())return;
    paused=!paused;last=0;
    if(paused){pauseMatch();releaseMouse();}
    else schedule();reflectState();
  });
  function resetMatch(){
    sound('stop');
    paused=false;readyDelay=null;serveTimedOut=false;game.reset();resetMotion();game.setPlayerPose(0,.4);trail.length=0;ripple=spark=null;nearKick=farKick=0;keys.clear();
    clearShot();$('umpire-panel').dataset.decision='ready';$('umpire-call').textContent='Ready to play';
    farDive=0;farLift=false;farStrokeType='';farFaceOpen=0;farGesture=null;nearHand='forehand';
    farServeType='';farServeSweep=0;
    $('stage-prompt').textContent='Click to toss';$('game-hint').textContent='Let it bounce before you return. Miss the ball, hit the net or send it out, and you lose the point.';reflectState();draw();
  }
  $('reset-game').addEventListener('click',resetMatch);
  document.querySelectorAll('.view-picker button[data-view]').forEach(button=>button.addEventListener('click',()=>{
    if(!game.setView(button.dataset.view))return;
    resetMotion();trail.length=0;ripple=spark=null;nearKick=0;suppressClick=false;
    try {localStorage.setItem('table-tennis-view',game.view);} catch {}
    reflectView();draw();
  }));
  document.querySelectorAll('.opponent-picker button[data-opponent]').forEach(button=>button.addEventListener('click',()=>{
    game.setOpponent(button.dataset.opponent);resetMatch();
    reflectOpponent();
    $('game-hint').textContent=`Opponent: ${opponentNames[game.opponentProfile]}. Click to toss and start a new match.`;
  }));
  function suspend(){pauseMatch();releaseMouse();cancelAnimationFrame(frame);frame=0;last=0;resetMotion();sound('stop');}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();else if(canPause())schedule();});
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',()=>{if(canPause())schedule();});
  window.addEventListener('blur',()=>{pauseMatch();releaseMouse();resetMotion();});
  reflectState();draw();
})();
