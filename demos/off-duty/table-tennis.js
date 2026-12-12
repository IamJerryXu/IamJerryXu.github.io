(() => {
  'use strict';
  const $=id=>document.getElementById(id), stage=$('ping-stage');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  // Embedded games use the surrounding Blog's already-unlocked audio context.
  // A second iframe context can stay suspended after the parent sound switch is used.
  let soundDocument=document;
  try { if(window!==window.parent&&parent.location.origin===location.origin){soundDocument=parent.document;} } catch {}
  const sound=(kind,contact={})=>soundDocument.dispatchEvent(new CustomEvent('blog:game-sound',{detail:{kind,side:contact.side,x:contact.x,y:contact.y,speed:contact.speed,edge:contact.edge,stroke:contact.strokeType,cut:(contact.brushTop??contact.motionZ??0)<-.15,brush:Math.min(1,Math.hypot(contact.brushTop??(contact.motionZ||0)/2.1,contact.brushSide??(contact.motionX||0)/3.2))}}));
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
  let farDive=0,farDiveSign=1,nearGesture=null,netImpact=null,serveContact=null;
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
  let ripple=null,spark=null,settleUntil=0;
  const trail=[], paddleTrail=[], keys=new Set();
  let pointer=null,press=null,suppressClick=false;
  let lastPointerType='mouse',lockPending=false,wasLocked=false,releasedAt=-Infinity;
  const locked=()=>document.pointerLockElement===stage;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  let netShape,gripTurn=null;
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
    const strokeNames={block:'Block','short-push':'Short push','long-push':'Long push','side-chop':'Side chop',chop:'Chop',float:'Float',counter:'Counterattack','high-loop':'High loop','power-loop':'Power loop','banana-flick':'Banana flick','backhand-rip':'Backhand rip','backhand-loop':'Backhand loop','forehand-drive':'Forehand drive','forehand-loop':'Forehand loop',drive:'Drive',loop:'Loop'};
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
        playerStroke(event);
      }else{
        farServeType='';farServeSweep=0;
        farGesture={time:game.time,hand:event.hand||game.opponentHand,handedness:event.handedness||TableTennisGame.opponents[game.opponentProfile].handedness,
          type:event.strokeType||'drive',faceOpen:clamp(event.faceOpen||0,0,1),power:clamp((event.speed||5)/5,.74,1.22),contact:{x:event.x,y:event.y,z:event.z}};
      }
      $('shot-label').textContent=`${event.side==='player'?'You':'Opponent'} · ${shotName(event)}`;
      $('shot-strength').style.setProperty('--strength',String(Math.min(1,Math.hypot(event.spinTop||0,event.spinSide||0))));
      spark={...project(event.x,event.y,event.z),life:1};
      $('rally-status').textContent=`${game.hits} ${game.hits===1?'shot':'shots'} · ${event.side==='player'?shotName(event):'Opponent · '+(farDive?'Dive smash · ':'')+shotName(event)}`;
      sound('paddle',event);
    }
    if(event.type==='bounce'){ripple={...project(event.x,event.y,0),life:1};sound('table',event);}
    if(event.type==='net'){
      if(!reduce.matches)netImpact={time:game.time,direction:event.side==='player'?-1:1,speed:event.speed||3,x:event.x};
      sound('net',event);
    }
    if(event.type==='toss'){
      if(netImpact)drawMesh();nearGesture=farGesture=serveContact=netImpact=null;trail.length=0;paused=false;readyDelay=null;serveTimedOut=false;clearShot();$('umpire-panel').dataset.decision='ready';$('umpire-call').textContent='Watching the serve';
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
      if(event.side==='player')playerStroke(event);else{
        serveContact={time:game.time,x:event.x,y:event.y,z:event.z};
        farServeType=serveNames[event.serveType]?event.serveType:'';farServeSweep=1;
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
  const response=$('swing-response');
  function setResponse(value){
    const pct=Number(value);
    if(!Number.isFinite(pct)||pct<55||pct>120)return;
    response.value=String(pct);
    $('swing-value').textContent=pct+'%';
    game.swingGain=pct/100;
  }
  try {setResponse(localStorage.getItem('table-tennis-sensitivity'));} catch {}
  response.addEventListener('input',()=>{
    setResponse(response.value);
    try {localStorage.setItem('table-tennis-sensitivity',response.value);} catch {}
  });
  const gripChoice=$('grip-choice');
  function selectGrip(mode){
    game.setGrip(mode);
    gripChoice.value=game.gripMode;
    try {localStorage.setItem('table-tennis-grip',game.gripMode);} catch {}
    draw();schedule();
  }
  try {game.setGrip(localStorage.getItem('table-tennis-grip'));} catch {}
  gripChoice.value=game.gripMode;
  gripChoice.addEventListener('change',()=>selectGrip(gripChoice.value));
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
    const geometry=window.TableTennisCourt(project,game.view==='first-person',TableTennisGame.constants);
    $('arena').innerHTML=geometry.room;
    $('table-top').setAttribute('d',geometry.deck);
    $('net-shadow').innerHTML=geometry.shade;
    $('net-group').innerHTML=geometry.net;
    netShape=geometry.deflect;
    drawMesh();
  }
  function drawMesh(x,displacement){
    const {top,bottom,cloth}=netShape(x,displacement);
    $('net-tape').setAttribute('d',top);
    $('net-seam').setAttribute('d',top);
    $('net-bottom').setAttribute('d',bottom);
    $('net-cloth').setAttribute('d',cloth);
    $('net-threads').setAttribute('d',cloth);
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
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  // Each path is relative to the player's hand, in local bat units. Separate
  // timing for the forearm, blade pitch and fingers keeps a snap from looking
  // like a rigid rotation of the entire arm.
  const {pitchByStroke,wristByStroke}=TableTennisGame;
  const cuts={
    'short-push':{peak:.075,duration:.225,reach:6,drop:3,advance:10,roll:9},
    'long-push':{peak:.105,duration:.30,reach:14,drop:7,advance:17,roll:16},
    'chop':{peak:.145,duration:.395,reach:19,drop:34,advance:5,roll:34},
    'side-chop':{peak:.13,duration:.37,reach:9,drop:26,advance:5,roll:39}
  };
  const attacks={
    'banana-flick':{peak:.098,duration:.29,roll:60,rise:21,reach:16,advance:.13},
    'backhand-rip':{peak:.071,duration:.205,roll:22,rise:9,reach:24,advance:.17},
    'backhand-loop':{peak:.14,duration:.37,roll:35,rise:37,reach:13,advance:.08}
  };
  function playerStroke(event){
    const top=clamp(event.brushTop??(event.motionZ||0)/2.1,-1,1);
    const side=clamp(event.brushSide??(event.motionX||0)/2.8,-1,1);
    const hand=event.hand||game.playerHand;
    const cut=TableTennisGame.cutStroke(event.motionX||0,event.motionZ||0);
    const kind=event.strokeType||cut?.kind||(top<-.26?'chop':top>.42?'loop':Math.abs(side)>.45?'flick':'drive');
    const profile=cuts[kind]||attacks[kind];
    const peak=profile?.peak??(hand==='backhand'?.083:.115);
    const duration=profile?.duration??(peak+(hand==='backhand'?.17:.21));
    nearGesture={time:game.time,hand,top,side,kind,peak,duration,contactY:event.y,power:clamp((event.speed||4)/7,.35,1.25),
      pressure:cut?.strength??Math.abs(top),entryAngle:batAngle()};
  }
  function batAngle(){
    return game.batAngle();
  }
  function cutPose(swing,age,rest,sign){
    const spec=cuts[swing.kind],back=sign<0;
    if(reduce.matches)return {...rest,open:1,face:1-pitchByStroke[swing.kind]};
    const t=age/spec.peak;
    const recover=smooth((age-spec.peak)/(spec.duration-spec.peak));
    const press=Math.sin(Math.min(1,t)*Math.PI/2)*(1-recover);
    const snap=Math.sin(Math.min(1,t/.51)*Math.PI/2)*(1-smooth((t-.51)/1.18));
    const reach=press*(back?.8:1);
    const sweep=swing.kind==='side-chop'?swing.side*34:swing.side*8;
    // On a short touch the blade first slips under the ball, then travels
    // forward. A hard cut continues down and across before rebounding.
    const forward=smooth(t/1.04)*(1-recover);
    const x=sign*spec.reach*reach+sweep*press;
    const y=spec.drop*press*(.87+.23*swing.pressure)-spec.advance*forward;
    const roll=-sign*spec.roll*(back?1:.81);
    const neutral=rest.angle+(swing.entryAngle-rest.angle)*(1-smooth(age/.12));
    return {...rest,x,y,angle:neutral+roll*(.58*press+.42*snap)+sweep*.32*press,
      grip:rest.grip+sign*(8*(1-recover)-spec.roll*.5*snap),
      face:1-pitchByStroke[swing.kind]*(1-recover)-.19*snap,
      open:1-recover,flex:sign*(back?10:6)*snap,depth:1-.105*forward*spec.advance/17};
  }
  function attackPose(swing,age,rest){
    const spec=attacks[swing.kind],flick=swing.kind==='banana-flick';
    if(reduce.matches)return {...rest,face:1-pitchByStroke[swing.kind]};
    const t=age/spec.peak,recover=smooth((age-spec.peak)/(spec.duration-spec.peak));
    const follow=Math.sin(Math.min(1,t)*Math.PI/2)*(1-recover);
    const release=smooth(t/.72)*(1-recover);
    const coil=(1-smooth(t/.68))*(1-recover);
    const sweep=flick?Math.sign(swing.side||-1):-1;
    const hook=flick?Math.sin(Math.PI*Math.min(1,t)):0;
    const angle=rest.angle+(swing.entryAngle-rest.angle)*(1-smooth(age/.12));
    return {...rest,x:sweep*(spec.reach*follow-5*hook),y:-spec.rise*follow+4*hook,
      angle:angle+sweep*(spec.roll*release-wristByStroke[swing.kind]*coil),
      grip:rest.grip+sweep*(spec.roll*.38*release-wristByStroke[swing.kind]*.44*coil),
      flex:9*release-6*coil,face:1-pitchByStroke[swing.kind]*(1-recover)-.16*release,
      depth:1-spec.advance*follow};
  }
  function playerPose(){
    const incoming=game.phase==='playing'&&game.shot?.receiver==='player'&&game.ball.vy>0;
    const swing=incoming?null:nearGesture;
    const blade=incoming&&game.ball.y>1.37?game.receivingBlade():null;
    const hand=swing?.hand||blade?.hand||game.playerHand;
    const back=hand==='backhand',sign=back?-1:1;
    const tossing=game.phase==='tossing'&&game.server==='player';
    const flight=incoming?(2.88-game.ball.y)/game.ball.vy:1;
    const ready=tossing?Math.sin(game.serveProgress*Math.PI):incoming?smooth(1-flight/.36):0;
    // Keep the receiving face on the swept ellipse. Only an outgoing ball
    // releases the bat into the follow-through. A fast reversal cancels it.
    const age=swing?game.time-swing.time:0;
    const loop=swing?.kind.includes('loop');
    const {peak,duration}=swing||{};
    const phase=swing?(age<.045?'contact':age<peak?'follow-through':'recover'):ready?'prepare':'ready';
    const extension=swing&&!incoming&&!reduce.matches?
      Math.sin(Math.PI/2*clamp(age/peak,0,1))*(1-smooth((age-peak)/(duration-peak))):0;
    const vx=game.playerVelocity,vz=game.playerVelocityZ;
    const base=batAngle();
    const load=reduce.matches?0:ready;
    // Rotate the fingers around the handle over 95 ms. A new stroke always
    // starts with the selected face firmly planted at the contact instant.
    const target=Number(back);
    if(!gripTurn||swing||reduce.matches)gripTurn={from:target,to:target,time:game.time};
    const turn=gripTurn.from+(gripTurn.to-gripTurn.from)*smooth((game.time-gripTurn.time)/.095);
    if(gripTurn.to!==target)gripTurn={from:turn,to:target,time:game.time};
    const curl=-10+turn*24+load*(turn*23-11);
    const rest={hand,phase,angle:base,grip:curl,x:0,y:0,face:1};
    if(!swing){
      // Keep the centre exactly under the pointer while loading the wrist.
      if(blade&&pitchByStroke[blade.kind]){
        return {...rest,phase:'prepare',angle:blade.angle,face:blade.face,open:cuts[blade.kind]?1:0,
          grip:curl+(blade.curl?-blade.curl*.44:sign*8),flex:blade.curl?-6:0};
      }
      return rest;
    }
    if(attacks[swing.kind])return attackPose(swing,age,rest);
    if(cuts[swing.kind])return cutPose(swing,age,rest,sign);
    const wrist=extension*(back?32:19)*sign;
    const dx=sign*(back?8:15)+swing.side*13;
    const dy=loop?-24:-6-swing.top*12;
    const push=extension*swing.power*(1-.78*smooth((Math.hypot(vx,vz)-1)/3));
    return {hand,phase,angle:base+wrist*.66,grip:curl+wrist*.42,x:dx*push,y:dy*push,
      face:1-extension*(loop?.28:.14)};
  }
  function drawPlayer(near){
    const pose=playerPose();
    const scale=near.scale*(pose.depth??1);
    const x=near.x+pose.x*near.scale;
    const y=Math.min(near.y+pose.y*near.scale,Math.max(near.y,438-60*scale));
    const grip=`scale(-1 1) rotate(${pose.grip} 3 13)`;
    $('near-racket').setAttribute('transform',`translate(${x} ${y}) rotate(${pose.angle}) scale(${scale})`);
    $('near-grip').setAttribute('transform',grip);
    $('near-fingers').setAttribute('transform',grip);
    const back=pose.hand==='backhand';
    $('near-face').setAttribute('fill',back?'url(#black-face)':'url(#red-face)');
    // The camera is behind the player. The contact rubber faces the ball,
    // the thumb lies on the forehand rubber, and the index on the backhand.
    $('near-camera-face').setAttribute('fill',back?'url(#red-face)':'url(#black-face)');
    // Keep the striking rubber centred on the hit test. The opposite
    // surface moves across the blade as the wrist opens and closes.
    const thickness=(2*(pose.open||0)-1)*(3.6+2*(1-pose.face));
    const visible=`translate(0 ${thickness}) scale(1 ${pose.face})`;
    $('near-face').setAttribute('transform',`scale(1 ${pose.face})`);
    $('near-camera-face').setAttribute('transform',visible);
    stage.dataset.strikingFace=back?'black':'red';
    // Grazing angles expose more of the laminated edge. Counter-rotate the
    // softbox reflection and move it as the blade opens during a brush.
    const pitch=1-pose.face;
    $('near-edge').setAttribute('transform',`translate(0 ${thickness*.39}) scale(1 ${pose.face})`);
    $('near-gloss').setAttribute('transform',visible);
    $('blade-sheen').setAttribute('gradientTransform',`rotate(${-pose.angle}) translate(${-11-(x-200)*.05} ${-14+pitch*37}) scale(1.35 .62)`);
    $('near-index').setAttribute('transform',`rotate(${pose.flex||0} 18 19)`);
    $('near-thumb').setAttribute('transform',`rotate(${pose.flex||0} 19 19)`);
    stage.dataset.playerHand=pose.hand;stage.dataset.playerPhase=pose.phase;
    stage.dataset.playerStroke=nearGesture?.kind||'';
    // Transform the two edges of the cuff through the wrist and bat joints.
    // In the lower camera, the elbow stays below the frame as the wrist rolls.
    if(game.view==='first-person'){
      const a=pose.angle*Math.PI/180,b=pose.grip*Math.PI/180;
      const cuff=(u,v)=>{
        const dx=-3-(u-3)*Math.cos(b)+(v-13)*Math.sin(b);
        const dy=13+(u-3)*Math.sin(b)+(v-13)*Math.cos(b);
        return [x+scale*(dx*Math.cos(a)-dy*Math.sin(a)),y+scale*(dx*Math.sin(a)+dy*Math.cos(a))];
      };
      const [lx,ly]=cuff(38,31),[rx,ry]=cuff(30,41);
      const wx=(lx+rx)/2,wy=(ly+ry)/2;
      const reach=clamp((wx-75)*.52,20,165);
      const angle=Math.atan2(reach,Math.max(78,465-wy));
      const length=(485-wy)/Math.cos(angle);
      const bulge=22+Math.min(3,Math.abs(game.playerVelocityZ)*.65);
      $('player-limb').setAttribute('transform',`translate(${wx} ${wy}) rotate(${angle*180/Math.PI})`);
      const outline=`M-8 -3C-8 ${length*.25} ${-bulge} ${length*.38} ${-bulge-2} ${length*.75}L-26 ${length}H26C30 ${length*.62} 11 ${length*.29} 8 -3Z`;
      $('player-arm').setAttribute('d',outline);
      $('arm-shading').setAttribute('d',outline);
    }else{
      $('player-arm').setAttribute('d','');
      $('arm-shading').setAttribute('d','');
    }
    if(!reduce.matches&&!paused){
      paddleTrail.push({x,y,time:game.time});
      while(paddleTrail.length&&game.time-paddleTrail[0].time>.065)paddleTrail.shift();
    }
    $('paddle-trail').setAttribute('d',paddleTrail.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '));
    $('paddle-trail').style.opacity=reduce.matches||paused?'0':String(clamp(Math.hypot(game.playerVelocity,game.playerVelocityZ)*.065,0,.23));
  }
  function opponentPose(age=null){
    const incoming=game.phase==='playing'&&game.shot?.receiver==='opponent'&&game.ball.vy<0;
    const active=farGesture&&game.time-farGesture.time<.46;
    const hand=active?farGesture.hand:game.opponentHand||'forehand';
    const sign=(active?farGesture.handedness:TableTennisGame.opponents[game.opponentProfile].handedness)==='left'?-1:1;
    const backhand=hand==='backhand';
    if(!active){
      const flight=incoming?Math.max(0,(game.ball.y-(game.opponentY??-.14))/-game.ball.vy):1;
      const ready=incoming?smooth(1-flight/.42):0;
      const windup=reduce.matches?0:ready*smooth(flight/.115);
      const highCut=game.opponentProfile==='joo'&&game.ball.z<.68;
      const banana=backhand&&game.opponentProfile==='zhang'&&(game.opponentY??0)>.05;
      return {x:sign*(backhand?-9:-21)*windup,y:(highCut?-15:banana?6:12)*windup,
        angle:sign*((backhand?18:-12)*ready-10*windup),wrist:sign*((banana?-62:backhand?-24:-10)*ready-(backhand?22:30)*windup),face:1-(banana?.32:.16)*windup,hand:incoming?hand:'',phase:ready?'prepare':'ready',progress:0};
    }
    const type=farGesture.type,banana=type==='banana-flick',chop=type==='chop',float=type==='float';
    const loop=type.includes('loop'),rip=type==='backhand-rip';
    const elapsed=age===null?game.time-farGesture.time:age;
    const t=clamp(elapsed/.46,0,1);
    // Contact stays at the real impact point. The wrist then rolls, the arm
    // follows a forward/upward arc, and the racket returns to its neutral pose.
    const frames=chop?[
      [0,0,0,backhand?18:-12,backhand?-24:-10,.89-farGesture.faceOpen*.31],
      [.12,backhand?4:7,11,backhand?6:-18,-31,.66],
      [.32,backhand?11:23,31,-29,-48,.56],
      [.47,backhand?14:29,33,-38,-36,.65],
      [.72,9,14,-17,-9,.89],[1,0,0,0,0,1]
    ]:banana?[
      [0,0,0,18,-62,.68],[.18,9,-10,34,32,.5],[.48,30,-29,54,102,.76],[.75,18,-15,30,38,.9],[1,0,0,0,0,1]
    ]:backhand?[
      [0,0,0,18,-24,1-farGesture.faceOpen*.35],[.18,9,-8,28,18,.8],
      [.48,rip?31:loop?15:float?10:20,float?5:loop?-34:rip?-9:-24,rip?58:38,loop?48:25,.84],
      [.75,10,-10,18,12,.94],[1,0,0,0,0,1]
    ]:[
      [0,0,0,-12,-10,1-farGesture.faceOpen*.35],[.18,14,-5,12,8,.85],
      [.48,loop?35:42,float?3:loop?-30:-12,58,26,.88],
      [.75,18,-8,22,10,.95],[1,0,0,0,0,1]
    ];
    // Monotone cubic interpolation carries velocity through the intermediate
    // wrist samples without stopping at each key or overshooting the apex.
    const sample=reduce.matches?.48:t;
    let k=0;
    while(k<frames.length-2&&sample>frames[k+1][0])k++;
    const a=frames[k],b=frames[k+1],span=b[0]-a[0],u=(sample-a[0])/span;
    function slope(j,i){
      const left=frames[j-1],center=frames[j],right=frames[j+1];
      if(!right)return 0;
      const next=(right[i]-center[i])/(right[0]-center[0]);
      if(!left)return next;
      const prev=(center[i]-left[i])/(center[0]-left[0]);
      return prev*next<=0?0:2*prev*next/(prev+next);
    }
    const values=a.map((v,i)=>v+(b[i]-v)*smooth(u)+span*u*(1-u)*((1-u)*slope(k,i)-u*slope(k+1,i)));
    return {x:reduce.matches?0:sign*values[1]*farGesture.power,y:reduce.matches?0:values[2]*farGesture.power,angle:sign*values[3],wrist:sign*values[4],face:values[5],hand,
      phase:t<.18?'wrist':t<.48?'follow-through':'recover',progress:t};
  }
  function draw(){
    const ball=game.ball,p=project(ball.x,ball.y,ball.z),ground=project(ball.x,ball.y,0);
    const near=project(game.playerX,2.88,game.playerZ),far=project(game.opponentX,game.opponentY??-.14,game.opponentZ);
    drawPlayer(near);
    const dive=reduce.matches?0:Math.sin((1-farDive)*Math.PI)*(farDive>0?1:0);
    const stroke=opponentPose();
    const preparing=game.phase==='tossing'&&game.server==='opponent';
    const serving=preparing||farServeSweep>0;
    let serveX=0,serveY=0,serveAngle=0,serveFace=1;
    if(serving){
      const progress=clamp(game.serveProgress||0,0,1),submarine=farServeType==='backhand',hook=farServeType==='hook',reverse=farServeType==='reverse';
      const windup=reduce.matches?Number(preparing):smooth(progress/.66)*(1-smooth((progress-.73)/.27));
      const sweep=preparing||reduce.matches?0:Math.sin((1-farServeSweep)*Math.PI);
      const hold=preparing?smooth(progress/.66):farServeSweep;
      const direction=hook||reverse||submarine?-1:1;
      serveX=((submarine?18:reverse?22:hook?16:-16)*windup+direction*(reverse?30:22)*sweep)*far.scale;
      serveY=((submarine?18:reverse?-6:-12)*windup+(hook?-9:reverse?8:15)*sweep)*far.scale;
      serveAngle=(submarine?68:reverse?60:hook?40:-48)*hold+direction*(hook?140:95)*sweep;
      serveFace=1-(submarine?.38:.24)*hold;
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
    const contact=preparing?{x:ball.x,y:ball.y,z:farServeType==='backhand'?.23:.42}:serving?serveContact:farGesture?.contact;
    const contactPoint=contact&&Number.isFinite(contact.x)?project(contact.x,contact.y,contact.z):far;
    const contactWeight=preparing?smooth((progress-.7)/.3):serving?1-smooth((game.time-serveContact.time)/.19):farGesture?1-smooth((game.time-farGesture.time)/.16):0;
    const anchor={x:far.x+(contactPoint.x-far.x)*contactWeight,y:far.y+(contactPoint.y-far.y)*contactWeight};
    $('far-racket').setAttribute('transform',`translate(${anchor.x+dive*17*farDiveSign+serveX+(serving?0:stroke.x*far.scale)} ${anchor.y+dive*17+serveY+(serving?0:stroke.y*far.scale)}) rotate(${14+(serving?serveAngle:stroke.angle)+dive*78*farDiveSign}) scale(${far.scale} ${far.scale*(1-dive*.35)*(serving?serveFace:stroke.face)})`);
    const left=TableTennisGame.opponents[game.opponentProfile].handedness==='left';
    const farBack=serving?farServeType==='backhand':(stroke.hand||game.opponentHand)==='backhand';
    $('far-grip').setAttribute('transform',`scale(${left?.89:-.89} .89)`);
    $('far-face').setAttribute('fill',farBack?'url(#black-face)':'url(#red-face)');
    stage.dataset.farFace=farBack?'backhand':'forehand';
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
    const onTable=ball.y>=0&&ball.y<=2.74&&Math.abs(ball.x)<.76;
    $('rally-shadow').setAttribute('cx',ground.x+ball.z*5);$('rally-shadow').setAttribute('cy',ground.y+ball.z*4);
    $('rally-shadow').setAttribute('rx',(8+ball.z*7)*ground.scale);
    $('rally-shadow').style.opacity=onTable?String(.78/(1+ball.z*4)):'0';
    if(netImpact){
      const t=game.time-netImpact.time;
      const pulse=Math.exp(-13*t)*Math.sin(65*t)*netImpact.direction*clamp(netImpact.speed,.8,5);
      if(t>.38){netImpact=null;drawMesh();}
      else drawMesh(netImpact.x,pulse*.84);
    }
    // Depth order follows which half of the table the ball occupies.
    const ballNode=$('rally-ball'),net=$('net-group');
    if(ball.y<1.37){if(ballNode.nextElementSibling!==net)net.before(ballNode);}
    else if(game.phase==='playing'&&ball.y<=Math.max(2.88,nearGesture?.contactY||0)){
      const limb=$('player-limb');
      if(ballNode.nextElementSibling!==limb)limb.before(ballNode);
    }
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
      game.setPlayerPose(x,game.playerTargetZ+((keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?(keys.has('Shift')?2.15:1):0))*dt*1.5);
    }
    if(readyDelay!==null){readyDelay=Math.max(0,readyDelay-dt);if(readyDelay===0){readyDelay=null;game.armServeClock();reflectState();}}
    if(game.serveClockActive&&game.server==='opponent'&&game.serveClockRemaining<=9){game.toss();reflectState();}
    game.step(dt);reflectUmpire();
    farDive=Math.max(0,farDive-dt*1.7);
    if(nearGesture&&game.time-nearGesture.time>=nearGesture.duration)nearGesture=null;
    if(farServeSweep)farServeSweep=Math.max(0,1-(game.time-serveContact.time)*2.6);
    if(farGesture&&game.time-farGesture.time>=.46)farGesture=null;
    if(ripple){ripple.life-=dt*4;if(ripple.life<=0)ripple=null;}
    if(spark){spark.life-=dt*5;if(spark.life<=0)spark=null;}
    draw();
    if(canPause()||keys.size||Math.abs(game.playerX-game.playerTarget)>.001||Math.abs(game.playerZ-game.playerTargetZ)>.001||nearGesture||(gripTurn&&game.time-gripTurn.time<.095)||netImpact||farDive||farServeSweep||farGesture||ripple||spark||now<settleUntil)schedule();else last=0;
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
    if(locked())gripShortcut(event);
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
  function gripShortcut(event){
    if(event.repeat||event.ctrlKey||event.altKey||event.metaKey)return;
    const mode={b:'backhand',f:'forehand',a:'auto'}[event.key?.toLowerCase()];
    if(mode){event.preventDefault();selectGrip(mode);}
  }
  stage.addEventListener('keydown',event=>{
    if(!locked())gripShortcut(event);
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
      event.preventDefault();keys.add(event.key);
      if(event.shiftKey)keys.add('Shift');
      schedule();
    }
    if(event.key==='Shift'&&keys.has('ArrowDown'))keys.add('Shift');
    if(event.repeat&&['Enter',' '].includes(event.key))event.preventDefault();
  });
  stage.addEventListener('keyup',event=>{
    keys.delete(event.key);
    if(!keys.has('ArrowDown'))keys.delete('Shift');
  });
  stage.addEventListener('blur',resetMotion);
  $('pause-game').addEventListener('click',()=>{
    if(!canPause())return;
    paused=!paused;last=0;
    if(paused){pauseMatch();releaseMouse();}
    else schedule();reflectState();
  });
  function resetMatch(){
    sound('stop');
    paused=false;readyDelay=null;serveTimedOut=false;game.reset();resetMotion();game.setPlayerPose(0,.4);trail.length=0;ripple=spark=null;if(netImpact)drawMesh();gripTurn=nearGesture=netImpact=serveContact=null;keys.clear();
    clearShot();$('umpire-panel').dataset.decision='ready';$('umpire-call').textContent='Ready to play';
    farDive=0;farGesture=null;
    farServeType='';farServeSweep=0;
    $('stage-prompt').textContent='Click to toss';$('game-hint').textContent='Let it bounce before you return. Miss the ball, hit the net or send it out, and you lose the point.';reflectState();draw();
  }
  $('reset-game').addEventListener('click',resetMatch);
  document.querySelectorAll('.view-picker button[data-view]').forEach(button=>button.addEventListener('click',()=>{
    if(!game.setView(button.dataset.view))return;
    resetMotion();trail.length=0;ripple=spark=null;suppressClick=false;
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
