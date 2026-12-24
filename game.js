"use strict";
const $=id=>document.getElementById(id);
const canvas=$("table"), ctx=canvas.getContext("2d");
const W=canvas.width,H=canvas.height,R=10.5;
const rail={l:38,r:W-38,t:38,b:H-38};
const cushionRestitution=.86,ballRestitution=.96,rollingDeceleration=105,physicsStep=1/240;
let paused=false,bonusShot=false;
let cue,balls,score,turn,phase,angle=0,mode="local",free=false,hit=false,shotStart=[],quiet=0,acc=0,last=0,aiTimer=0,drag=false;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function reset(){
 drag=false;bonusShot=false;aiPlan=null;
 clearTimeout(aiTimer); mode=$("mode").value; score=[0,0];turn=0;free=false;hit=false;quiet=0;acc=0;
 cue={x:190,y:H/2,vx:0,vy:0};
 zone=randomZone();updateZoneDisplay();
 balls=rackBalls();
 $("initialCount").textContent=balls.length;
 angle=0;startOpening();
}
function message(s){$("hint").textContent=s}
function bot(){return mode==="ai"&&turn===1}
function rollRedBalls(){
 const chance=bot() ? .10 : .05;
 const selected=[];
 for(const b of balls){
  b.red=false;
  if(Math.random()<chance)selected.push(b);
 }
 // Cap the draw without favouring balls near the start of the rack.
 while(selected.length>3)selected.splice(Math.floor(Math.random()*selected.length),1);
 for(const b of selected)b.red=true;
}
function update(){
 $("score1").textContent=score[0];$("score2").textContent=score[1];
 $("name1").textContent=playerName(0);$("name2").textContent=playerName(1);
 $("p2").classList.toggle("computer",mode==="ai");
 const playing=phase!=="dice"||firstPlayer!==null;
 $("p1").classList.toggle("active",playing&&turn===0);$("p2").classList.toggle("active",playing&&turn===1);
 const reds=balls.filter(b=>b.red).length;
 $("remaining").textContent="剩餘 "+balls.length+" 顆";
 $("whiteCount").textContent=balls.length-reds;
 $("redCount").textContent=reds;
 $("redRule").hidden=!reds;
 $("tableLabel").hidden=!!reds;
 $("phase").classList.toggle("bonus",bonusShot&&phase==="aim");
 const setupStatus={menu:"開局設置",rect:"設置中",circle:"設置中",remove:"拆除中"};
 $("phase").textContent=phase==="dice"?"擲骰定先手":phase==="setup"&&mode!=="practice"?"設置 "+(setupStep+1)+" / "+setupTurns:
  setupStatus[obstacleTool]||(phase==="moving"?"球運動中":phase==="end"?"已結束":free?(bot()?"電腦自由球":"自由置球"):bonusShot?"紅球加打":bot()?"電腦瞄準":"瞄準中");
 $("shoot").disabled=!!obstacleTool||phase!=="aim"||free||bot();$("power").disabled=$("shoot").disabled;
 updateOpeningPanel();updateObstaclePanel();
}
function powerUI(){
 let p=+$("power").value;$("level").textContent="第 "+p+" 級";
 document.querySelectorAll(".segments i").forEach((bar,i)=>bar.classList.toggle("lit",i<p));
}
function choosePower(e){
 const slider=$("power");
 if(slider.disabled||!e.isPrimary)return;
 if(e.type==="pointerdown"){
  if(e.button!==0)return;
  e.preventDefault();
  slider.focus({preventScroll:true});
  slider.setPointerCapture(e.pointerId);
 }else if(!slider.hasPointerCapture(e.pointerId))return;
 // Native thumb sizes vary. Use ten equally wide targets for clicks and drags.
 const rect=slider.getBoundingClientRect();
 slider.value=clamp(1+Math.floor(10*(e.clientX-rect.left)/rect.width),1,10);
 powerUI();
}
function canPlace(x,y){
 return x>=rail.l+R&&x<=rail.r-R&&y>=rail.t+R&&y<=rail.b-R&&!inside({x,y})
  &&obstacles.every(o=>obstacleDistance(o,x,y)>=R+1)
  &&balls.every(b=>Math.hypot(x-b.x,y-b.y)>2*R+1);
}
function shotSpeed(level){return (160+95*level)*1.15}
function launchCue(ball,direction,level){
 const speed=shotSpeed(level);
 ball.vx=Math.cos(direction)*speed;ball.vy=Math.sin(direction)*speed;
 return speed;
}
function shoot(){
 if(phase!=="aim"||free||obstacleTool||paused)return;
 opening=false;aiPlan=null;
 shotStart=balls.map(b=>({x:b.x,y:b.y,vx:0,vy:0}));
 hit=false;quiet=0;phase="moving";
 const speed=launchCue(cue,angle,+$("power").value);
 playImpact("strike",speed,cue.x);message("球正在移動，等待結算。");update();
}
function resolveBoundaries(b,impact){
 for(const o of obstacles){
  const speed=bounceObstacle(b,o);
  if(speed>0)impact?.("rail",speed,b.x);
 }
 if(b.x<rail.l+R||b.x>rail.r-R){
  b.x=clamp(b.x,rail.l+R,rail.r-R);
  if((b.x<W/2?b.vx:-b.vx)<0){impact?.("rail",Math.abs(b.vx),b.x);b.vx*=-cushionRestitution}
 }
 if(b.y<rail.t+R||b.y>rail.b-R){
  b.y=clamp(b.y,rail.t+R,rail.b-R);
  if((b.y<H/2?b.vy:-b.vy)<0){impact?.("rail",Math.abs(b.vy),b.x);b.vy*=-cushionRestitution}
 }
}
function physics(dt){
 const live={cue,balls,all:[cue,...balls],hit,impact:playImpact};
 const moving=stepMotion(live,dt);
 hit=live.hit;
 return moving;
}
// A trial runs the same steps on private ball copies without an audio callback.
function stepMotion(state,dt,splitContact=true){
 const {cue,balls,all,impact}=state;
 // At full power the cue travels several pixels per tick. Resolve the first
 // contact before using the rest of the tick, so two close targets cannot
 // be hit in array order instead of the order shown by the guide.
 if(splitContact&&!state.hit){
  const speed=Math.hypot(cue.vx,cue.vy);
  if(speed>0){
   const contact=traceAim(cue,cue.vx/speed,cue.vy/speed,balls);
   const step=(contact.distance+1e-6)/speed;
   if(step>0&&step<dt){
    stepMotion(state,step,false);
    return stepMotion(state,dt-step,false);
   }
  }
 }
 let moving=false;
 for(const b of all){
  if(!b.vx&&!b.vy)continue;
  b.x+=b.vx*dt;b.y+=b.vy*dt;
  resolveBoundaries(b,impact);
 }
 const diameter=2*R;
 for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
  const a=all[i],b=all[j];
  let dx=b.x-a.x,dy=b.y-a.y;
  if(dx*dx+dy*dy>=diameter*diameter)continue;
  let d=Math.hypot(dx,dy);
  if(d<.0001){dx=1;dy=0;d=1}
  const nx=dx/d,ny=dy/d,over=(diameter-d)/2;
  a.x-=nx*over;a.y-=ny*over;b.x+=nx*over;b.y+=ny*over;
  const rel=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
  if(rel<0){
   if(i===0)state.hit=true;
   const impulse=-(1+ballRestitution)*rel/2;
   a.vx-=impulse*nx;a.vy-=impulse*ny;b.vx+=impulse*nx;b.vy+=impulse*ny;
   impact?.("ball",-rel,(a.x+b.x)/2);
  }
  // Separating two balls can push one into a nearby obstacle or rail.
  resolveBoundaries(a,impact);resolveBoundaries(b,impact);
 }
 for(const b of all){
  if(!b.vx&&!b.vy)continue;
  const s=Math.hypot(b.vx,b.vy),n=Math.max(0,s-rollingDeceleration*dt);
  if(n<5){b.vx=0;b.vy=0}else{b.vx*=n/s;b.vy*=n/s;moving=true}
 }
 return moving;
}
function scoreShot(){
 const outside=balls.filter(b=>!inside(b));
 const red=outside.filter(b=>b.red).length,white=outside.length-red;
 balls=balls.filter(inside);
 // Each ball is worth one point. The final ball adds four more, once.
 const lastBonus=outside.length&&!balls.length?4:0;
 const points=red+white+lastBonus;
 score[turn]+=points;
 const details=[];
 if(red)details.push("紅球 "+red+" 分");
 if(white)details.push("白球 "+white+" 分");
 if(lastBonus)details.push("尾球加 "+lastBonus+" 分");
 const total=details.length>1?"，共 "+points+" 分":"";
 return {red,summary:points?details.join("、")+total+"。":"未得分。"};
}
function isFoul(contactMade,cueBall){return !contactMade||inside(cueBall)}
function settle(){
 const foul=isFoul(hit,cue);
 bonusShot=false;
 if(foul){
 balls=shotStart.map(b=>({...b}));turn=mode==="practice"?0:1-turn;
 free=true;phase="aim";
 // Keep the cue in a valid position until the player chooses a new one.
 if(!canPlace(cue.x,cue.y)){outer:for(let y=rail.t+R;y<=rail.b-R;y+=20)for(let x=rail.l+R;x<=rail.r-R;x+=20)if(canPlace(x,y)){cue.x=x;cue.y=y;break outer}}
 const reason=!hit?"犯規：母球未碰目標球。":"犯規：母球停在框內。";
 message(reason+(mode==="practice"?" 請在白框外點選母球位置。":" 對手可在框外點選自由球位置。"));
 }else{
 const {red,summary}=scoreShot();
 if(!balls.length){
  phase="end";
  const result=mode==="practice"?"練習完成！":score[0]===score[1]?"雙方平手！":(score[0]>score[1]?$("name1").textContent:$("name2").textContent)+" 獲勝！";
  message(summary+result);$("resultTitle").textContent=result;
  $("resultShot").textContent=(mode==="practice"?"":playerName(turn))+"最後一桿，"+summary;
  $("resultScore").textContent=mode==="practice"?"總分 "+score[0]+" 分":$("name1").textContent+" "+score[0]+" 分　：　"+score[1]+" 分 "+$("name2").textContent;
  $("resultDialog").showModal();beep(720,.2);update();return;
 }
 bonusShot=red>0;
 if(!bonusShot&&mode!=="practice")turn=1-turn;
 phase="aim";
 const next=bonusShot?(mode==="practice"?"":playerName(turn))+"再打一桿！":
  mode==="practice"?"繼續練習。":"交換球權。";
 message(summary+next);
 }
 rollRedBalls();
 update();scheduleAI();
}
function pos(e){let r=canvas.getBoundingClientRect();return unproject((e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height)}
function aim(e){if(phase!=="aim"||free||bot()||obstacleTool)return;let p=pos(e);if(Math.hypot(p.x-cue.x,p.y-cue.y)>4)angle=Math.atan2(p.y-cue.y,p.x-cue.x)}
canvas.addEventListener("pointerdown",e=>{
 if(bot()||paused)return;
 if(phase==="setup"){startObstacle(e);return}
 if(phase!=="aim")return;
 if(free){
  const p=pos(e);
  if(canPlace(p.x,p.y)){cue.x=p.x;cue.y=p.y;free=false;message("母球已放置，請瞄準擊球。");update()}
  else message("請選擇白框外的空位，避開球和障礙物。");
  return;
 }
 drag=true;canvas.setPointerCapture(e.pointerId);aim(e);
});
canvas.addEventListener("pointermove",e=>{
 if(paused||bot())return;
 if(phase==="setup")moveObstacle(e);
 else if(e.pointerType==="mouse"||drag)aim(e);
});
canvas.addEventListener("pointerup",e=>{drag=false;endObstacle(e)});
canvas.addEventListener("pointercancel",e=>{drag=false;endObstacle(e,true)});
function frame(t){
 let elapsed=last?Math.min(.05,(t-last)/1000):0;last=t;
 advanceOpening(elapsed);
 if(phase==="moving"&&!paused){
 acc+=elapsed;
 const dt=physicsStep;
 while(acc>=dt&&phase==="moving"){
 let moving=physics(dt);acc-=dt;
 if(moving)quiet=0;else quiet+=dt;
 if(quiet>.18){acc=0;settle()}
 }
 }else acc=0;
 draw();requestAnimationFrame(frame);
}
$("power").addEventListener("input",powerUI);
$("power").addEventListener("pointerdown",choosePower);
$("power").addEventListener("pointermove",choosePower);
$("shoot").onclick=()=>{if(!bot())shoot()};
$("rollDice").onclick=()=>{prepareAudio();rollDice()};
$("mode").onchange=reset;$("reset").onclick=reset;
$("rules").onclick=()=>$("ruleDialog").showModal();$("closeRules").onclick=()=>$("ruleDialog").close();
document.addEventListener("keydown",e=>{
 if(e.code!=="Space"||obstacleTool||(e.target!==document.body&&e.target!==$("shoot")&&e.target!==$("power"))||paused||bot()||phase!=="aim"||free||document.querySelector("dialog[open]"))return;
 e.preventDefault();if(!e.repeat)shoot();
});
$("pause").onclick=()=>{paused=true;syncMusic();clearTimeout(aiTimer);$("pauseDialog").showModal()};
function resume(){paused=false;syncMusic();$("pauseDialog").close();scheduleAI()}
$("resume").onclick=resume;
$("pauseDialog").addEventListener("cancel",e=>{e.preventDefault();resume()});
$("pauseReset").onclick=()=>{paused=false;syncMusic();$("pauseDialog").close();reset()};
$("resultReset").onclick=()=>{$("resultDialog").close();reset()};
$("resultClose").onclick=()=>$("resultDialog").close();
$("help").onclick=()=>$("helpDialog").showModal();
$("closeHelp").onclick=()=>$("helpDialog").close();
bindSoundControl();bindMusicControl();bindObstacleEditor();powerUI();reset();requestAnimationFrame(frame);




