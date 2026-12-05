(() => {
  const $ = id => document.getElementById(id);
  const audio = window.HobbyPlayback;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = kind => document.dispatchEvent(new CustomEvent('site:interaction-sound', {detail:{kind,group:'hobby-control'}}));
  let held = null;
  const clearHeld = () => {held?.classList.remove('is-held');held=null;};
  document.querySelectorAll('.key-button').forEach(button => {
    button.addEventListener('pointerdown', event => {if(event.button!==0)return;clearHeld();held=button;button.classList.add('is-held');});
    button.addEventListener('keydown',event=>{if(!['Enter',' '].includes(event.key))return;if(event.repeat){event.preventDefault();return;}clearHeld();held=button;button.classList.add('is-held');});
    button.addEventListener('keyup',clearHeld);
    button.addEventListener('blur',clearHeld);
    button.addEventListener('pointerleave',()=>{if(held===button){clearHeld();sound('stop');}});
  });
  window.addEventListener('pointerup',clearHeld);
  window.addEventListener('pointercancel',clearHeld);
  window.addEventListener('blur',clearHeld);
  const oneShot = new WeakMap();
  for (const id of ['previous','next-track']) $(id).addEventListener('click',()=>{
    if(reduce.matches)return;
    const node=$(id).querySelector('use');
    oneShot.get(node)?.cancel();
    // Previous already rotates its parent SVG, so the same local direction works.
    oneShot.set(node,node.animate([{transform:'translateX(0)'},{transform:'translateX(4px)',offset:.3},{transform:'translateX(-1px)',offset:.7},{transform:'translateX(0)'}],{duration:300,easing:'ease-out'}));
  });

  let rememberedVolume = audio.volume || .65;
  function volumeState() {
    const muted=audio.muted||audio.volume===0;
    $('volume-toggle').setAttribute('aria-pressed',String(muted));
    $('volume-toggle').setAttribute('aria-label',muted?'Unmute music':'Mute music');
    $('volume-toggle').dataset.level=muted?'mute':audio.volume<.45?'low':'high';
    $('volume').value=muted?0:audio.volume;
    $('volume').style.setProperty('--progress',`${100*Number($('volume').value)}%`);
    $('volume').setAttribute('aria-valuetext',`${Math.round(Number($('volume').value)*100)}%`);
    updateBubble($('volume'));
  }
  $('volume-toggle').addEventListener('click',()=>{
    if(audio.muted||audio.volume===0){audio.muted=false;if(audio.volume===0)audio.volume=rememberedVolume;}
    else {rememberedVolume=audio.volume;audio.muted=true;}
    volumeState();
  });
  $('volume').addEventListener('input',()=>{audio.muted=false;if(audio.volume>0)rememberedVolume=audio.volume;volumeState();});
  audio.addEventListener('volumechange',volumeState);

  function updateBubble(range, fraction) {
    const host=range.id==='progress'?range.closest('.seek'):range.closest('.volume-rail');
    const bubble=range.id==='progress'?$('seek-bubble'):$('volume-bubble');
    const ratio=fraction??(Number(range.value)/Number(range.max));
    const seconds=ratio*Number(range.max);
    bubble.textContent=range.id==='progress'?`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`:`${Math.round(ratio*100)}%`;
    const x=Math.max(21,Math.min(range.clientWidth-21,8+ratio*(range.clientWidth-16)));
    host.style.setProperty('--bubble-x',x+'px');
  }
  document.querySelectorAll('#progress,#volume').forEach(range=>{
    const host=range.id==='progress'?range.closest('.seek'):range.closest('.volume-rail');
    let dragging=false,lastTick=-1;
    const show=()=>{if(!range.disabled){host.classList.add('is-active');updateBubble(range);}};
    const finish=()=>{dragging=false;delete range.dataset.dragging;host.classList.remove('is-active');lastTick=-1;};
    range.addEventListener('pointerenter',show);
    range.addEventListener('pointerleave',()=>{if(!dragging)host.classList.remove('is-active');});
    range.addEventListener('pointerdown',event=>{if(event.button!==0||range.disabled)return;dragging=true;range.dataset.dragging='true';show();sound('down');});
    range.addEventListener('pointermove',event=>{
      if(range.disabled)return;
      if(dragging)updateBubble(range);
      else {const rect=range.getBoundingClientRect();const fraction=Math.max(0,Math.min(1,(event.clientX-rect.left-8)/(rect.width-16)));updateBubble(range,range.id==='progress'?fraction:undefined);}
    });
    range.addEventListener('focus',()=>updateBubble(range));
    range.addEventListener('blur',finish);
    range.addEventListener('input',()=>{
      updateBubble(range);
      if(range.id==='progress')range.setAttribute('aria-valuetext',`${Math.floor(Number(range.value))} seconds of ${Math.floor(Number(range.max))} seconds`);
      const tick=Math.floor(Number(range.value)/Number(range.max)*8);
      if(tick!==lastTick){lastTick=tick;sound('chew');}
    });
    window.addEventListener('pointerup',()=>{if(dragging)sound('on');finish();});
    window.addEventListener('pointercancel',()=>{if(dragging)sound('stop');finish();});
    window.addEventListener('blur',finish);
    range.addEventListener('change',()=>{if(!dragging){lastTick=-1;host.classList.remove('is-active');}});
  });
  audio.addEventListener('timeupdate',()=>{if($('progress')===document.activeElement&&!$('progress').dataset.dragging)updateBubble($('progress'));});
  const railResize = new ResizeObserver(() => { updateBubble($('progress')); updateBubble($('volume')); });
  railResize.observe($('progress'));
  railResize.observe($('volume'));
  volumeState();
})();
