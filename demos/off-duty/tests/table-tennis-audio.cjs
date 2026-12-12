/* Contact audio graph + shared preference routing; no external media/network. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../../..');
const source=fs.readFileSync(path.join(root,'blog/table-tennis-audio.js'),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function audioContext(){
  const nodes=[], sources=[];
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
  function node(type){const n={type,connect(){},disconnect(){},gain:param(),frequency:param(),Q:param(),pan:param(),playbackRate:param()};nodes.push(n);return n;}
  function sourceNode(type){const n=node(type);n.start=()=>{n.started=true;};n.stop=()=>{n.stops=(n.stops||0)+1;};sources.push(n);return n;}
  return {state:'running',sampleRate:48000,currentTime:1,destination:{},nodes,sources,
    createBuffer:(_channels,length)=>({label:'noise',getChannelData:()=>new Float32Array(length)}),
    decodeAudioData:async bytes=>({label:new Uint8Array(bytes)[0]===1?'paddle':'table',duration:.08}),
    createGain:()=>node('gain'),createStereoPanner:()=>node('pan'),createBiquadFilter:()=>node('filter'),
    createBufferSource:()=>sourceNode('buffer'),createOscillator:()=>sourceNode('oscillator')};
}
function loadAudio(){const window={};vm.runInNewContext(source,{window,URL,Math,Number,Set,WeakMap,Promise,document:{currentScript:{src:'https://test.invalid/blog/table-tennis-audio.js'}},fetch:async url=>({ok:true,arrayBuffer:async()=>new Uint8Array([url.pathname.endsWith('paddle.wav')?1:2]).buffer})});return window.TableTennisAudio;}
class CE extends Event{constructor(type,{detail}={}){super(type);this.detail=detail;}}
(async()=>{
  const audio=loadAudio(),ctx=audioContext();audio.prepare(ctx);await flush();
  audio.play(ctx,{kind:'paddle',speed:5,x:.2,brush:0,spinTop:9});
  assert.equal(ctx.sources.length,1);assert.equal(ctx.sources[0].buffer.label,'paddle','flat contact uses recording, not a menu voice or synthetic fallback');
  audio.play(ctx,{kind:'table',speed:2,x:-.3,brush:1});
  assert.equal(ctx.sources.length,2);assert.equal(ctx.sources[1].buffer.label,'table','table gets its own recording; no rubber brush layer');
  audio.play(ctx,{kind:'paddle',speed:7,x:0,brush:.7});
  assert.equal(ctx.sources.length,4);assert.equal(ctx.sources[2].buffer.label,'paddle');assert.equal(ctx.sources[3].buffer.label,'noise','actual brushing adds friction');
  audio.play(ctx,{kind:'net',speed:1,x:0});assert.equal(ctx.sources.length,5);assert.equal(ctx.sources[4].buffer.label,'noise');
  for(const kind of ['toss','point','greet','chew','on','off'])audio.play(ctx,{kind,speed:5});
  assert.equal(ctx.sources.length,5,'old UI voices and non-contact game events do not play');
  ctx.state='suspended';audio.play(ctx,{kind:'paddle',speed:5});assert.equal(ctx.sources.length,5);ctx.state='running';
  const stops=ctx.sources.map(n=>n.stops);audio.stop();ctx.sources.forEach((n,i)=>assert.equal(n.stops,stops[i]+1));
  console.log('PASS: recorded paddle/table contacts, brush-only friction, net, non-contact silence, suspended guard, stop all.');

  // Compare centre vs edge with an identical ball velocity. The intentional
  // pitch change must exceed the narrow random variation in both directions.
  const contact=async detail=>{
    const ctx=audioContext();audio.prepare(ctx);await flush();audio.play(ctx,detail);
    return {rate:ctx.sources[0].playbackRate.value,pan:ctx.nodes.find(n=>n.type==='pan').pan.value,
      gain:ctx.nodes.find(n=>n.type==='gain').gain.value,filters:ctx.nodes.filter(n=>n.type==='peaking'||n.type==='lowpass')};
  };
  const centre=await contact({kind:'paddle',speed:6,x:0,y:2.88,edge:0});
  const rim=await contact({kind:'paddle',speed:6,x:.6,y:0,edge:1});
  const soft=await contact({kind:'paddle',speed:1,x:-.6,y:2.88});
  assert(centre.rate<rim.rate && rim.pan>0 && soft.pan<0 && centre.pan===0);
  assert(centre.gain>rim.gain && centre.gain>soft.gain);
  assert(centre.filters[1].frequency.value>rim.filters[1].frequency.value);
  console.log('PASS: edge pitch, continuous depth damping, low-pass response, power and stereo placement.');
  // Execute the production contact-detail adapter, not a duplicated formula.
  const controller=fs.readFileSync(path.join(root,'demos/off-duty/table-tennis.js'),'utf8');
  const line=controller.split('\n').find(l=>l.includes('const sound=(kind,contact='));
  assert.ok(line);const contacts=[];
  const sandbox={soundDocument:{dispatchEvent:e=>contacts.push(e.detail)},CustomEvent:CE,Math};vm.runInNewContext(line+'\nthis.emitContact=sound;',sandbox);
  sandbox.emitContact('paddle',{brushTop:0,brushSide:0,spinTop:1,incomingTop:1,motionZ:9,motionX:9});assert.equal(contacts.at(-1).brush,0);
  sandbox.emitContact('paddle',{brushTop:.3,brushSide:.4,spinTop:0});assert.equal(contacts.at(-1).brush,.5);
  console.log('PASS: current stroke brush is used; incoming spin and cancelled spin cannot fabricate/suppress friction.');

  const document=new EventTarget(),window=new EventTarget(),button=new EventTarget(),calls=[],prefs=new Map();
  button.setAttribute=(k,v)=>button[k]=v;button.click=()=>button.dispatchEvent(new Event('click'));
  document.documentElement={lang:'en'};document.currentScript={src:'https://test.invalid/blog/tools.js',dataset:{}};document.hidden=false;document.querySelector=s=>s==='#sound-toggle'?button:null;
  const howls=[];window.Howl=class{constructor(opts){this.opts=opts;howls.push(this);}state(){return 'loaded';}play(){calls.push(['menu',this.opts.src[0]]);return howls.indexOf(this)+1;}rate(){}stop(){}};
  const context={state:'running',resumes:0,async resume(){this.resumes++;this.state='running';}};window.Howler={ctx:context,usingWebAudio:true};
  window.TableTennisAudio={prepare:()=>calls.push(['prepare']),play:(_ctx,detail)=>calls.push(['contact',detail.kind]),stop:()=>calls.push(['stop'])};
  const tools=fs.readFileSync(path.join(root,'blog/tools.js'),'utf8').split('  if (homepageSounds) {')[0]+'})();';
  vm.runInNewContext(tools,{window,document,URL,Map,Set,Number,Math,performance,navigator:{userActivation:{isActive:true,hasBeenActive:true}},localStorage:{getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,v)}});
  const send=kind=>document.dispatchEvent(new CE('blog:game-sound',{detail:{kind}}));
  send('paddle');await flush();assert.equal(calls.filter(c=>c[0]==='contact').length,0,'fresh page stays muted');
  button.click();await flush();const menuBefore=calls.filter(c=>c[0]==='menu').length;
  send('paddle');send('table');send('net');await flush();assert.deepEqual(calls.filter(c=>c[0]==='contact').map(c=>c[1]),['paddle','table','net']);
  assert.equal(calls.filter(c=>c[0]==='menu').length,menuBefore,'collision never calls old menu voices');
  button.click();await flush();const played=calls.filter(c=>c[0]==='contact').length;send('paddle');await flush();assert.equal(calls.filter(c=>c[0]==='contact').length,played);
  assert.ok(calls.filter(c=>c[0]==='stop').length>=2,'preference switches stop active contacts');
  send('stop');document.hidden=true;send('paddle');await flush();assert.equal(calls.filter(c=>c[0]==='contact').length,played);
  console.log('PASS: default mute, enabled contact routing without old voices, switch-off/stop and hidden-page silence.');
  document.hidden=false;const storage=new Event('storage');storage.key='blog-sound-enabled';storage.newValue='true';window.dispatchEvent(storage);
  context.state='suspended';send('paddle');await flush();
  assert.equal(context.resumes,1,'restored enabled preference must unlock a suspended parent audio context during trusted activation');
  assert.equal(calls.filter(c=>c[0]==='contact').length,played+1);
  console.log('PASS: restored sound preference resumes the suspended shared context.');
})().catch(e=>{console.error(e);process.exitCode=1;});
