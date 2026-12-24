"use strict";

// Only the four confirmed actions count. While a player edits, their choice
// lives in selectedObstacle, separate from the fixed obstacles on the felt.
const setupTurns=4;
let firstPlayer=null, setupStep=0, diceState="ready", diceValues=[0,0], openingDelay=0;
function playerName(i){
 if(mode==="practice")return i===0?"練習分數":"自由練習";
 return i===0?"玩家一":mode==="ai"?"電腦":"玩家二";
}
function startOpening(){
 firstPlayer=null;setupStep=0;openingDelay=0;diceState="ready";diceValues=[0,0];
 resetObstacles();
 if(mode==="practice"){
  rollRedBalls();
  phase="setup";setupMessage();
 }else{
  phase="dice";obstacleTool=null;
  message("雙方各擲一顆骰子，點數高的先設置、先開球。");
 }
 update();
}
function displayDice(a,b){
 for(const [i,value] of [a,b].entries()){
  const die=$("die"+i);
  die.setAttribute("data-value",value);
  die.setAttribute("aria-label",value?value+" 點":"待擲骰");
 }
}
function rollDice(){
 if(phase!=="dice"||paused||diceState!=="ready")return;
 diceState="rolling";openingDelay=.68;
 message("雙方擲骰中…");update();
}
function resolveDice(){
 diceValues=[1+Math.floor(Math.random()*6),1+Math.floor(Math.random()*6)];
 const [a,b]=diceValues;
 diceState="result";openingDelay=1.35;
 firstPlayer=a===b?null:a>b?0:1;
 if(firstPlayer!==null)turn=firstPlayer;
 message(firstPlayer===null?"雙方同點，自動重擲。":playerName(turn)+" 點數較高，先設置也先開球。");
 beep(firstPlayer===null?310:620,.09);update();
}
function updateOpeningPanel(){
 const dice=phase==="dice",placing=phase==="setup"&&mode!=="practice";
 $("diceCard").hidden=!dice;
 $("matchSetup").hidden=!dice&&!placing;
 $("setupOrder").hidden=!placing;
 if(dice){
  const rolling=diceState==="rolling",ready=diceState==="ready";
  $("diceTitle").textContent=ready?"擲骰決定先手":rolling?"擲骰中":firstPlayer===null?"同點，重新擲骰":playerName(firstPlayer)+" 先手";
  $("rollDice").hidden=!ready;
  $("diceResult").hidden=ready;
  $("diceResult").textContent=rolling?"比拚點數中…":firstPlayer===null?"雙方同點，自動重擲":"先設置障礙物，並取得開球權";
  $("dicePair").classList.toggle("rolling",rolling);
  for(let i=0;i<2;i++){
   $("dieName"+i).textContent=playerName(i);
   $("die"+i).classList.toggle("winner",firstPlayer===i);
  }
  displayDice(...diceValues);
  $("setupCount").textContent="各 2 次";
  $("openingInfo").textContent="雙方輪流設置，每次最多放一個障礙物。四次結束後，由先設置的一方開球。";
 }else if(placing){
  $("setupCount").textContent=(setupStep+1)+" / "+setupTurns;
  $("openingInfo").textContent=diceValues.map((n,i)=>playerName(i)+" "+n+" 點").join("　")+
   " · "+playerName(firstPlayer)+" 開球";
  for(let i=0;i<setupTurns;i++){
   const item=$("step"+i);
   item.textContent=playerName((firstPlayer+i)%2);
   item.classList.toggle("current",i===setupStep);
   item.classList.toggle("done",i<setupStep);
  }
 }
}
function startSetupTurn(){
 phase="setup";turn=(firstPlayer+setupStep)%2;
 selectedObstacle=obstacleDrag=null;
 canvas.style.cursor="";
 obstacleTool=bot()?null:"menu";
 openingDelay=bot() ? .8 : 0;
 setupMessage();update();
}
function completeSetupTurn(){
 if(phase!=="setup"||mode==="practice"||paused||obstacleDrag)return;
 if(selectedObstacle){
  if(obstacleTool==="remove"){
   const index=obstacles.indexOf(selectedObstacle);
   if(index<0)return;
   obstacles.splice(index,1);
  }else obstacles.push(selectedObstacle);
 }
 setupStep++;
 if(setupStep<setupTurns){startSetupTurn();return}
 opening=false;obstacleTool=selectedObstacle=null;
 canvas.style.cursor="";$("hint").classList.toggle("invalid",false);
 phase="aim";turn=firstPlayer;
 rollRedBalls();
 message("設置完成，由"+playerName(turn)+"開球。"+(bot()?"":"請瞄準後按空白鍵或「擊球」。"));
 update();
 if(bot())scheduleAI();
 else $("shoot").focus({preventScroll:true});
}
function computerObstacle(){
 // Vary the side, shape and size. Preserve a direct opening lane when the
 // computer breaks, and use the same placement checks as a human player.
 for(let i=0;i<100;i++){
  const type=Math.random()<.5?"rect":"circle";
  const hx=24+Math.random()*28,hy=type==="circle"?hx:24+Math.random()*28;
  const a=Math.random()*2*Math.PI,d=210+Math.random()*135;
  const o={type,x:W/2+Math.cos(a)*d,y:H/2+Math.sin(a)*d,hx,hy};
  if(obstacleError(o))continue;
  if(firstPlayer===1&&obstacleRayDistance(o,cue,1,0,R)<zone.x-cue.x)continue;
  return o;
 }
 return null;
}
// Count down in game time so pausing, resetting or changing modes cannot
// leave a delayed roll, placement or opening shot in the next game.
function advanceOpening(dt){
 if(paused||openingDelay<=0)return;
 openingDelay=Math.max(0,openingDelay-dt);
 if(phase==="dice"){
  if(diceState==="rolling"){
   if(!openingDelay){resolveDice();return}
   const tick=Math.floor(openingDelay*16);
   displayDice(1+tick%6,6-(tick*5)%6);
  }else if(!openingDelay){
   if(firstPlayer===null){diceState="ready";rollDice()}
   else startSetupTurn();
  }
 }else if(phase==="setup"&&bot()&&!openingDelay){
  if(obstacleTool==="computer"){completeSetupTurn();return}
  selectedObstacle=computerObstacle();
  obstacleTool="computer";openingDelay=1;
  message(selectedObstacle?"電腦放置了"+(selectedObstacle.type==="rect"?"方塊":"圓形")+"障礙物。":"電腦跳過這次設置。");
  update();
 }
}
