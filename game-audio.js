"use strict";

let sound=true,audioContext=null,masterGain,nextImpact=0;
const impactBuffers=new Map();

let musicEnabled=true,musicTimer=null,musicBlocked=false;
function updateMusicButton(){
 const button=$("music");
 $("musicLabel").textContent=musicBlocked?"播放音樂":"音樂："+(musicEnabled?"開":"關");
 button.classList.toggle("needsGesture",musicBlocked);
 button.setAttribute("aria-pressed",String(musicEnabled&&!musicBlocked));
}
function syncMusic(){
 const track=$("bgm");
 if(paused||!musicEnabled){
  track.pause();
  return;
 }
 if(musicTimer!==null||track.ended||!track.paused)return;
 track.play().catch(error=>{
  if(error.name==="NotAllowedError"&&musicEnabled&&track.paused&&!paused){
   musicBlocked=true;
   updateMusicButton();
  }
 });
}

function bindMusicControl(){
 const track=$("bgm"),button=$("music");
 track.volume=.35;
 // The local music launcher requests a fresh, audible start. Re-racking
 // still respects the current switch and never starts a second track.
 const startWithMusic=window.location?.search==="?bgm=1";
 if(!startWithMusic){
  try{musicEnabled=localStorage.getItem("squareBilliardsMusic")!=="off"}catch{}
 }
 button.onclick=()=>{
  if(musicBlocked){syncMusic();return}
  musicEnabled=!musicEnabled;
  updateMusicButton();
  syncMusic();
  try{localStorage.setItem("squareBilliardsMusic",musicEnabled?"on":"off")}catch{}
 };
 track.addEventListener("playing",()=>{
  button.classList.add("playing");
  if(!musicBlocked)return;
  musicBlocked=false;
  updateMusicButton();
 });
 track.addEventListener("pause",()=>button.classList.remove("playing"));
 track.addEventListener("ended",()=>{
  if(musicTimer!==null)return;
  musicTimer=setTimeout(()=>{
   musicTimer=null;
   track.currentTime=0;
   syncMusic();
  },5000);
 });
 // Try immediately on the opening screen. A blocked browser can retry
 // on a gesture without the player having to roll the dice.
 document.addEventListener("pointerdown",e=>{
  if(musicBlocked&&e.pointerType==="mouse"&&!button.contains(e.target))syncMusic();
 });
 document.addEventListener("click",syncMusic);
 document.addEventListener("keydown",e=>{
  if(e.target!==button&&(e.code==="Space"||e.code==="Enter"))syncMusic();
 });
 updateMusicButton();
 syncMusic();
}

// Start audio from a user action, before the first delayed dice roll or AI shot.
function prepareAudio(){
 if(!sound)return;
 const Context=window.AudioContext||window.webkitAudioContext;
 if(!Context)return;
 try{
  if(!audioContext){
   const ctx=new Context();
   masterGain=ctx.createGain();
   masterGain.connect(ctx.destination);
   audioContext=ctx;
  }
  if(audioContext.state==="suspended")audioContext.resume().catch(()=>{});
  return audioContext;
 }catch{return}
}

// Brief UI tones for dice and match results.
function beep(freq,duration,vol=.035){
 const ctx=prepareAudio();
 if(!ctx)return;
 const tone=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
 tone.frequency.value=freq;
 gain.gain.setValueAtTime(vol,now);
 gain.gain.exponentialRampToValueAtTime(.001,now+duration);
 tone.connect(gain);gain.connect(masterGain);
 tone.start(now);tone.stop(now+duration);
}

// A short broadband attack followed by damped, inharmonic resonances.
// Each mode specifies frequency (Hz), amplitude and decay time (seconds).
const impactSounds={
 ball:{volume:.63,snap:1.7,contact:.0026,room:.215,modes:[[550,.45,.006],[1170,.71,.004],[2040,.78,.0031],[3540,.6,.0038],[6290,.76,.0017]]},
 strike:{volume:.56,snap:1.14,contact:.00155,room:.17,modes:[[370,.51,.009],[823,.51,.004],[1960,.63,.0047],[2910,.75,.005],[4830,.67,.002]]},
 rail:{volume:.43,snap:.57,contact:.0027,room:.145,modes:[[175,.78,.016],[368,.9,.011],[520,.38,.008],[1250,.32,.004]]}
};
function makeImpactBuffer(ctx,profile){
 const rate=ctx.sampleRate;
 const buffer=ctx.createBuffer(1,Math.ceil(rate*.16),rate);
 const data=buffer.getChannelData(0);
 // Keep audio variation independent from the dice and red-ball draws.
 let seed=93,peak=0;
 function noise(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 }
 for(let i=0;i<data.length;i++){
  const t=i/rate;
  let v=(noise()*2-1)*profile.snap*Math.exp(-t/profile.contact);
  for(const [hz,level,decay] of profile.modes)
   v+=level*Math.sin(2*Math.PI*hz*t)*Math.exp(-t/decay);
  data[i]=v*Math.min(1,t/.00006);
  peak=Math.max(peak,Math.abs(data[i]));
 }
 // A close table reflection, then a softer diffuse room tail.
 const attack=data.slice(0,Math.round(rate*.02));
 for(let i=0;i<88;i++){
  const time=i===0 ? .0063 : .009+(i+noise())*.00145,offset=Math.round(time*rate);
  const level=i===0?-.4:(i%2?1:-1)*profile.room*Math.exp(-time/.061);
  for(let j=0;j<attack.length;j++)data[offset+j]+=attack[j]*level;
 }
 for(let i=0;i<data.length;i++)data[i]=Math.tanh(1.25*data[i]/peak);
 return buffer;
}

function playImpact(kind,speed,x){
 if(!sound||speed<15)return;
 const ctx=prepareAudio();
 if(!ctx)return;
 // Spread simultaneous hits over a few milliseconds and bound break-shot volume.
 const now=ctx.currentTime,start=Math.max(now,nextImpact);
 if(start-now>.036)return;
 const profile=impactSounds[kind];
 if(!impactBuffers.has(kind))impactBuffers.set(kind,makeImpactBuffer(ctx,profile));
 const source=ctx.createBufferSource(),gain=ctx.createGain();
 const strength=Math.min(1,Math.sqrt(speed/1000));
 source.buffer=impactBuffers.get(kind);
 source.playbackRate.value=.89+.2*strength+.038*Math.sin(x*1.79+speed);
 gain.gain.value=profile.volume*strength/(1+(start-now)*23);
 source.connect(gain);
 if(ctx.createStereoPanner){
  const pan=ctx.createStereoPanner();
  pan.pan.value=(x/W-.5)*1.1;
  gain.connect(pan);pan.connect(masterGain);
 }else gain.connect(masterGain);
 source.start(start);
 // The small variation avoids a fixed-pitch buzz during dense cascades.
 nextImpact=start+.014+.003*Math.sin(x+speed*.1);
}

function bindSoundControl(){
 const button=$("sound");
 try{sound=localStorage.getItem("squareBilliardsSound")!=="off"}catch{}
 function updateButton(){
  $("soundLabel").textContent="音效："+(sound?"開":"關");
  button.setAttribute("aria-pressed",String(sound));
 }
 button.onclick=()=>{
  sound=!sound;updateButton();
  if(audioContext)masterGain.gain.value=sound?1:0;
  if(sound)playImpact("ball",480,W/2);
  try{localStorage.setItem("squareBilliardsSound",sound?"on":"off")}catch{}
 };
 updateButton();
}
