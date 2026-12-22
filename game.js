"use strict";
const $=id=>document.getElementById(id);
const canvas=$("table"), ctx=canvas.getContext("2d");
const W=1200,H=740,R=9, rail={l:38,r:W-38,t:38,b:H-38}, box={l:W/2-120,r:W/2+120,t:H/2-120,b:H/2+120};
let paused=false;
let cue,balls,score,turn,phase,angle=0,mode="local",free=false,hit=false,shotStart=[],sound=true,ac=null,quiet=0,acc=0,last=0,aiTimer=0,drag=false;
const inside=b=>b.x>=box.l&&b.x<=box.r&&b.y>=box.t&&b.y<=box.b;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function beep(freq=400,duration=.05,vol=.035){
 if(!sound)return;
 try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==="suspended")ac.resume();
 const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=freq;g.gain.setValueAtTime(vol,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+duration);o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+duration);
 }catch(e){}
}
function reset(){
 clearTimeout(aiTimer); mode=$("mode").value; score=[0,0];turn=0;phase="aim";free=false;hit=false;quiet=0;acc=0;
 cue={x:190,y:H/2,vx:0,vy:0};balls=[];
 for(let attempt=0;balls.length<30&&attempt<10000;attempt++){
  const x=box.l+R+4+Math.random()*(box.r-box.l-2*R-8);
  const y=box.t+R+4+Math.random()*(box.b-box.t-2*R-8);
  if(balls.every(b=>Math.hypot(b.x-x,b.y-y)>2*R+3))balls.push({x,y,vx:0,vy:0});
 }
 // Fill any remaining spaces if random placement reaches its attempt limit.
 for(let y=box.t+R+4;y<=box.b-R-4&&balls.length<30;y+=2*R+4)
  for(let x=box.l+R+4;x<=box.r-R-4&&balls.length<30;x+=2*R+4)
   if(balls.every(b=>Math.hypot(b.x-x,b.y-y)>2*R+3))balls.push({x,y,vx:0,vy:0});
 angle=0;message("移動游標或拖曳瞄準，調整力道後按空白鍵或「擊球」。");update();
}
function message(s){$("hint").textContent=s}
function bot(){return mode==="ai"&&turn===1}
function update(){
 $("score1").textContent=score[0];$("score2").textContent=score[1];
 $("name1").textContent=mode==="practice"?"練習分數":"玩家一";
 $("name2").textContent=mode==="ai"?"電腦":mode==="practice"?"自由練習":"玩家二";
 $("p1").classList.toggle("active",turn===0);$("p2").classList.toggle("active",turn===1);
 $("remaining").textContent=balls.length+" 顆";
 $("phase").textContent=phase==="moving"?"球運動中":phase==="end"?"已結束":free?"自由置球":"瞄準中";
 $("shoot").disabled=phase!=="aim"||free||bot();$("power").disabled=phase!=="aim"||free||bot();
 document.querySelectorAll("[data-power]").forEach(b=>b.disabled=$("power").disabled);
}
function powerUI(){
 let p=+$("power").value;$("level").textContent="第 "+p+" 級";
 document.querySelectorAll("[data-power]").forEach(b=>{
  const n=+b.dataset.power;
  b.classList.toggle("filled",n<=p);
  b.classList.toggle("selected",n===p);
  b.setAttribute("aria-pressed",String(n===p));
 });
}
function canPlace(x,y){
 return x>=rail.l+R&&x<=rail.r-R&&y>=rail.t+R&&y<=rail.b-R&&!inside({x,y})&&balls.every(b=>Math.hypot(x-b.x,y-b.y)>2*R+1);
}
function shoot(){
 if(phase!=="aim"||free)return;
 let speed=160+(+$("power").value)*95;
 shotStart=balls.map(b=>({x:b.x,y:b.y,vx:0,vy:0}));
 hit=false;quiet=0;phase="moving";cue.vx=Math.cos(angle)*speed;cue.vy=Math.sin(angle)*speed;
 beep(180,.08,.06);message("球正在移動，等待結算。");update();
}
function physics(dt){
 let all=[cue,...balls], moving=false;
 for(const b of all){
 b.x+=b.vx*dt;b.y+=b.vy*dt;
 if(b.x<rail.l+R||b.x>rail.r-R){b.x=clamp(b.x,rail.l+R,rail.r-R);b.vx*=-.86;beep(230,.025,.012)}
 if(b.y<rail.t+R||b.y>rail.b-R){b.y=clamp(b.y,rail.t+R,rail.b-R);b.vy*=-.86;beep(230,.025,.012)}
 }
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
 let a=all[i],b=all[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
 if(d>=2*R)continue;
 if(d<.0001){dx=1;dy=0;d=1}
 let nx=dx/d,ny=dy/d,over=(2*R-d)/2;
 a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;
 let rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
 if(rel<0){
 if(i===0)hit=true;
 let impulse=-(1+.96)*rel/2;
 a.vx-=impulse*nx;a.vy-=impulse*ny;b.vx+=impulse*nx;b.vy+=impulse*ny;
 if(-rel>55)beep(350+Math.min(450,-rel*.3),.025,.018);
 }
 }
 for(const b of all){
 let s=Math.hypot(b.vx,b.vy),n=Math.max(0,s-105*dt);
 if(n<5){b.vx=0;b.vy=0}else{b.vx*=n/s;b.vy*=n/s;moving=true}
 }
 return moving;
}
function settle(){
 let foul=!hit||inside(cue);
 if(foul){
 balls=shotStart.map(b=>({...b}));turn=mode==="practice"?0:1-turn;
 free=true;phase="aim";
 // Keep the cue in a valid position until the player chooses a new one.
 if(!canPlace(cue.x,cue.y)){outer:for(let y=rail.t+R;y<=rail.b-R;y+=20)for(let x=rail.l+R;x<=rail.r-R;x+=20)if(canPlace(x,y)){cue.x=x;cue.y=y;break outer}}
 message((!hit?"犯規：母球未碰目標球。":"犯規：母球停在框內。")+" 對手可在框外點選自由球位置。");
 }else{
 let count=balls.filter(b=>!inside(b)).length;
 const finalBall=count>0&&count===balls.length;
 balls=balls.filter(inside);score[turn]+=count+(finalBall?4:0);
 if(!balls.length){
  phase="end";
  const result=mode==="practice"?"練習完成！":score[0]===score[1]?"雙方平手！":(score[0]>score[1]?$("name1").textContent:$("name2").textContent)+" 獲勝！";
  message(result);$("resultTitle").textContent=result;
  $("resultScore").textContent=mode==="practice"?"總分 "+score[0]+" 分":$("name1").textContent+" "+score[0]+" 分　：　"+score[1]+" 分 "+$("name2").textContent;
  $("resultDialog").showModal();beep(720,.2);update();return;
 }
 if(mode!=="practice")turn=1-turn;
 phase="aim";message((count?"得 "+count+" 分。":"未得分。")+(mode==="practice"?"繼續練習。":"交換球權。"));
 }
 update();scheduleAI();
}
function evaluateShots(origin){
 const choices=[];
 for(const b of balls){
  const edges=[{d:b.x-box.l,x:-1,y:0},{d:box.r-b.x,x:1,y:0},{d:b.y-box.t,x:0,y:-1},{d:box.b-b.y,x:0,y:1}];
  for(const e of edges){
   const gx=b.x-2*R*e.x,gy=b.y-2*R*e.y;
   const dx=gx-origin.x,dy=gy-origin.y,len=Math.hypot(dx,dy);
   if(len<1)continue;
   const alignment=(dx*e.x+dy*e.y)/len;
   if(alignment<=.15)continue;
   let obstruction=0;
   for(const c of balls){
    if(c===b)continue;
    const t=clamp(((c.x-origin.x)*dx+(c.y-origin.y)*dy)/(len*len),0,1);
    if(Math.hypot(c.x-origin.x-t*dx,c.y-origin.y-t*dy)<2*R+1)obstruction+=1;
    const u=clamp((c.x-b.x)*e.x+(c.y-b.y)*e.y,0,e.d+R);
    if(Math.hypot(c.x-b.x-u*e.x,c.y-b.y-u*e.y)<2*R)obstruction+=.5;
   }
   choices.push({a:Math.atan2(dy,dx),cost:len*.3+e.d*2+(1-alignment)*350+obstruction*500});
  }
 }
 return choices.sort((a,b)=>a.cost-b.cost);
}
function scheduleAI(){
 if(paused||!bot()||phase!=="aim")return;
 aiTimer=setTimeout(()=>{
 if(paused||!bot()||phase!=="aim")return;
 const freeShot=free;
 if(free){
  const candidates=[];
  for(let i=0;i<180;i++){
   const x=rail.l+R+Math.random()*(rail.r-rail.l-2*R);
   const y=rail.t+R+Math.random()*(rail.b-rail.t-2*R);
   if(!canPlace(x,y))continue;
   const best=evaluateShots({x,y})[0];
   if(best)candidates.push({x,y,cost:best.cost});
  }
  if(candidates.length){
   candidates.sort((a,b)=>a.cost-b.cost);
   const shortlist=candidates.slice(0,Math.min(15,candidates.length));
   const chosen=shortlist[Math.floor(Math.random()*shortlist.length)];
   cue.x=chosen.x;cue.y=chosen.y;
  }else{
   outer:for(let y=rail.t+R;y<=rail.b-R;y+=2*R+2)
    for(let x=rail.l+R;x<=rail.r-R;x+=2*R+2)
     if(canPlace(x,y)){cue.x=x;cue.y=y;break outer}
  }
  free=false;
 }
 const choices=evaluateShots(cue);
 angle=choices.length?choices[0].a:Math.atan2(balls[0].y-cue.y,balls[0].x-cue.x);
 $("power").value=freeShot?1+Math.floor(Math.random()*10):8;
 powerUI();free=false;shoot();
 },650);
}
function pos(e){let r=canvas.getBoundingClientRect();return unproject((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height)}
function aim(e){if(phase!=="aim"||free||bot())return;let p=pos(e);if(Math.hypot(p.x-cue.x,p.y-cue.y)>4)angle=Math.atan2(p.y-cue.y,p.x-cue.x)}
canvas.addEventListener("pointerdown",e=>{
 if(phase!=="aim"||bot())return;
 if(free){let p=pos(e);if(canPlace(p.x,p.y)){cue.x=p.x;cue.y=p.y;free=false;message("母球已放置，請瞄準擊球。");update()}return}
 drag=true;canvas.setPointerCapture(e.pointerId);aim(e);
});
canvas.addEventListener("pointermove",e=>{if(e.pointerType==="mouse"||drag)aim(e)});
canvas.addEventListener("pointerup",()=>drag=false);
canvas.addEventListener("pointercancel",()=>drag=false);
function frame(t){
 let elapsed=last?Math.min(.05,(t-last)/1000):0;last=t;
 if(phase==="moving"&&!paused){
 acc+=elapsed;
 const dt=1/240;
 while(acc>=dt&&phase==="moving"){
 let moving=physics(dt);acc-=dt;
 if(moving)quiet=0;else quiet+=dt;
 if(quiet>.18){acc=0;settle()}
 }
 }else acc=0;
 draw();requestAnimationFrame(frame);
}
document.querySelectorAll("[data-power]").forEach(b=>b.addEventListener("click",()=>{$("power").value=b.dataset.power;powerUI()}));
$("power").addEventListener("input",powerUI);$("shoot").onclick=()=>{if(!bot())shoot()};
$("mode").onchange=reset;$("reset").onclick=reset;
$("sound").onclick=()=>{sound=!sound;$("sound").textContent="音效："+(sound?"開":"關");if(sound)beep()};
$("rules").onclick=()=>$("ruleDialog").showModal();$("closeRules").onclick=()=>$("ruleDialog").close();
document.addEventListener("keydown",e=>{
 if(e.code!=="Space"||(e.target!==document.body&&e.target!==$("shoot")&&e.target!==$("power"))||paused||bot()||phase!=="aim"||free||document.querySelector("dialog[open]"))return;
 e.preventDefault();if(!e.repeat)shoot();
});
$("pause").onclick=()=>{paused=true;clearTimeout(aiTimer);$("pauseDialog").showModal()};
function resume(){paused=false;$("pauseDialog").close();scheduleAI()}
$("resume").onclick=resume;
$("pauseDialog").addEventListener("cancel",e=>{e.preventDefault();resume()});
$("pauseReset").onclick=()=>{paused=false;$("pauseDialog").close();reset()};
$("resultReset").onclick=()=>{$("resultDialog").close();reset()};
$("resultClose").onclick=()=>$("resultDialog").close();
$("help").onclick=()=>$("helpDialog").showModal();
$("closeHelp").onclick=()=>$("helpDialog").close();
try{sound=localStorage.getItem("squareBilliardsSound")!=="off"}catch(e){}
$("sound").textContent="音效："+(sound?"開":"關");
$("sound").addEventListener("click",()=>{try{localStorage.setItem("squareBilliardsSound",sound?"on":"off")}catch(e){}});
powerUI();reset();requestAnimationFrame(frame);




