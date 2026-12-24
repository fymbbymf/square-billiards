"use strict";

// A drag previews the shape until a valid pointer release commits it.
const obstacles=[];
let opening=true, obstacleTool="menu", selectedObstacle=null, obstacleDrag=null;
const minHalfSize=12, defaultHalfSize=32;

function resetObstacles(){
 obstacles.length=0;
 obstacleTool="menu";
 opening=true;
 selectedObstacle=obstacleDrag=null;
 canvas.style.cursor="";
 $("hint").classList.toggle("invalid",false);
}
function updateObstaclePanel(){
 const practice=mode==="practice",human=phase==="setup"&&!bot();
 const menu=human&&obstacleTool==="menu",editing=human&&!menu,removing=obstacleTool==="remove";
 $("setup").hidden=!menu;
 $("setupTitle").textContent=practice?"開局障礙物":playerName(turn)+" · 第 "+(Math.floor(setupStep/2)+1)+" 次設置";
 $("openSetup").hidden=!editing&&!(practice&&opening&&!menu);
 $("shotControls").hidden=phase==="dice"||phase==="setup"&&(!practice||editing);
 $("editActions").hidden=!editing;
 $("obstacleCount").textContent=practice?obstacles.length+" 個":"重選";
 $("removeTool").disabled=!obstacles.length;
 $("removeObstacle").hidden=!practice||removing;
 $("removeObstacle").disabled=!selectedObstacle;
 $("clearObstacles").hidden=!practice;
 $("clearObstacles").disabled=!obstacles.length;
 canvas.setAttribute("aria-label",phase==="dice"?"擲骰決定先手":bot()?"電腦回合":menu?"請先選擇開局障礙物":removing?"點選要拆除的障礙物":editing?"在白框外拖曳調整大小，放開即放置":"撞球桌，點擊或拖曳設定瞄準方向");
}
function setupMessage(error=""){
 $("hint").classList.toggle("invalid",!!error);
 if(error)return message(error);
 if(phase==="setup"&&mode!=="practice"){
  const who=playerName(turn);
  if(bot())return message("電腦正在選擇障礙物位置。");
  if(obstacleTool==="menu")return message(who+(obstacles.length?" 可放置或拆除一個障礙物，":" 可放置一個障礙物，")+"選「不設置」跳過本次。");
  if(obstacleTool==="remove")return message(who+" 請點選一個障礙物，拆除後自動換手。");
  return message(who+" 請在框外拖曳，放開即放置並換手。點一下可用預設大小。");
 }
 if(obstacleTool==="menu")return message(obstacles.length?"選「不設置」會清空障礙物。按 Esc 可保留目前配置。":"請選擇障礙物，或按「不設置」直接瞄準。");
 if(obstacleTool==="remove")return message("點選要拆除的障礙物，拆除後自動回到瞄準。");
 if(!obstacleTool)return message("移動游標或拖曳瞄準，調整力道後按空白鍵或「擊球」。");
 message(selectedObstacle?"拖動可移位，拉白點可縮放，放開後回到瞄準。":"在白框外點一下或拖曳，放開後回到瞄準。");
}
function chooseObstacle(type){
 if(!opening||paused||obstacleDrag||bot()||phase==="dice")return;
 if(type==="remove"&&!obstacles.length)return;
 phase="setup";
 drag=false;
 obstacleTool=type;
 selectedObstacle=null;
 canvas.style.cursor=type==="remove"?"default":"";
 if(type==="remove"){
  $("toolTitle").textContent="拆除障礙物";
  $("toolHint").textContent=mode==="practice"?"點一下拆除單個障礙物，或按「全部清除」移除所有障礙物。":"點一下立即拆除。點到空白處不會消耗設置機會。";
 }else if(type!=="menu"){
  $("toolTitle").textContent=type==="rect"?"放置方塊":"放置圓形";
  $("toolHint").textContent=type==="rect"?"從一角拖到對角畫方塊。按住 Shift 可畫正方形。":"從圓心向外拖曳，決定圓形大小。";
 }
 setupMessage();update();
 if(type==="menu")$("rectTool").focus({preventScroll:true});
}
function resumePracticeAim(){
 if(mode!=="practice"||phase!=="setup"||obstacleDrag||paused)return;
 phase="aim";
 obstacleTool=selectedObstacle=null;
 canvas.style.cursor="";
 setupMessage();update();
 $("shoot").focus({preventScroll:true});
}
function removeObstacles(all){
 if(mode!=="practice"||phase!=="setup"||!obstacleTool||obstacleDrag||paused)return;
 if(all)obstacles.length=0;
 else if(selectedObstacle)obstacles.splice(obstacles.indexOf(selectedObstacle),1);
 resumePracticeAim();
}
function obstacleError(o,original){
 if(o.x-o.hx<rail.l||o.x+o.hx>rail.r||o.y-o.hy<rail.t||o.y+o.hy>rail.b)
  return "超出桌面，請將障礙物移到桌邊內側。";
 if(obstacleIntersectsZone(o,2))return "障礙物必須完全放在白框外。";
 if(obstacleDistance(o,cue.x,cue.y)<R+1)return "請避開母球。";
 if(obstacles.some(other=>other!==original&&obstaclesOverlap(o,other,1)))
  return "障礙物不能互相重疊。";
 return "";
}

// Handle locations are defined on the felt, but hit targets stay a consistent
// number of screen pixels even on a narrow phone or at the far end of the table.
function obstacleHandles(o){
 const axes=o.type==="rect"?[[-1,-1],[1,-1],[1,1],[-1,1]]:[[0,-1],[1,0],[0,1],[-1,0]];
 return axes.map(([sx,sy])=>({
  ...project(o.x+sx*o.hx,o.y+sy*o.hy),
  cursor:sx===0?"ns-resize":sy===0?"ew-resize":sx===sy?"nwse-resize":"nesw-resize"
 }));
}
function pickObstacle(p,touch){
 const o=selectedObstacle;
 if(o&&obstacleTool!=="remove"){
  const q=project(p.x,p.y),scale=canvas.getBoundingClientRect().width/W;
  const center=project(o.x,o.y);
  let best=Math.min((touch?17:10)/scale,Math.hypot(q.x-center.x,q.y-center.y));
  let handle=null;
  for(const h of obstacleHandles(o)){
   const d=Math.hypot(q.x-h.x,q.y-h.y);
   if(d<best){best=d;handle=h}
  }
  if(handle)return {original:o,handle};
  if(obstacleDistance(o,p.x,p.y)<=0)return {original:o};
 }
 return {original:obstacles.find(item=>obstacleDistance(item,p.x,p.y)<=0)||null};
}
function stretchRect(a,p,square){
 const dx=p.x-a.x,dy=p.y-a.y;
 let hx=Math.max(minHalfSize,Math.abs(dx)/2),hy=Math.max(minHalfSize,Math.abs(dy)/2);
 if(square)hx=hy=Math.max(hx,hy);
 return {type:"rect",x:a.x+(dx<0?-hx:hx),y:a.y+(dy<0?-hy:hy),hx,hy};
}
function previewObstacle(e,p){
 const d=obstacleDrag,o=d.original,a=d.anchor;
 if(!d.moved&&Math.hypot(e.clientX-d.px,e.clientY-d.py)>=3)d.moved=true;
 let next;
 if(!d.moved){
  next=o||{type:obstacleTool,x:a.x,y:a.y,hx:defaultHalfSize,hy:defaultHalfSize};
 }else if(o&&!d.handle){
  next={...o,x:o.x+p.x-a.x,y:o.y+p.y-a.y};
 }else if((o?o.type:obstacleTool)==="circle"){
  const c=o||a,r=Math.max(minHalfSize,Math.hypot(p.x-c.x,p.y-c.y));
  next={type:"circle",x:c.x,y:c.y,hx:r,hy:r};
 }else{
  next=stretchRect(a,p,e.shiftKey);
 }
 d.preview=next;
 const error=obstacleError(next,o);
 if(d.error!==error){d.error=error;setupMessage(error)}
}
function startObstacle(e){
 if(obstacleTool==="menu"||obstacleDrag||e.button!==0||paused)return;
 const p=pos(e),{original,handle}=pickObstacle(p,e.pointerType==="touch");
 if(obstacleTool==="remove"){
  if(!original)return;
  selectedObstacle=original;
  if(mode==="practice")removeObstacles(false);
  else completeSetupTurn();
  return;
 }
 if(mode!=="practice"&&original){
  setupMessage("已放置的障礙物不能移動，請選擇空位。");
  return;
 }
 let anchor=p;
 if(handle&&original.type==="rect"){
  const corner=unproject(handle.x,handle.y);
  anchor={x:2*original.x-corner.x,y:2*original.y-corner.y};
 }
 selectedObstacle=original;
 obstacleDrag={pointer:e.pointerId,original,handle,anchor,px:e.clientX,py:e.clientY,moved:false};
 canvas.setPointerCapture(e.pointerId);
 canvas.style.cursor=handle?handle.cursor:original?"grabbing":"crosshair";
 previewObstacle(e,p);updateObstaclePanel();
}
function moveObstacle(e){
 if(obstacleTool==="menu")return;
 if(obstacleDrag){
  if(e.pointerId===obstacleDrag.pointer)previewObstacle(e,pos(e));
 }else if(e.pointerType==="mouse"){
  const {original,handle}=pickObstacle(pos(e),false);
  if(obstacleTool==="remove")canvas.style.cursor=original?"pointer":"default";
  else if(mode!=="practice"&&original)canvas.style.cursor="not-allowed";
  else canvas.style.cursor=handle?handle.cursor:original?"grab":"crosshair";
 }
}
function endObstacle(e,cancel=false){
 const d=obstacleDrag;
 if(!d||e&&e.pointerId!==d.pointer)return;
 cancel=cancel||paused||phase!=="setup";
 if(!cancel)previewObstacle(e,pos(e));
 // Clear the drag first so lostpointercapture cannot finish another turn.
 obstacleDrag=null;
 canvas.style.cursor="crosshair";
 if(cancel||d.error){
  setupMessage(cancel?"":d.error);updateObstaclePanel();
  return;
 }
 selectedObstacle=d.preview;
 if(mode!=="practice"){
  completeSetupTurn();
  return;
 }
 // A tap on an existing practice obstacle selects its resize handles.
 if(d.original&&!d.moved){setupMessage();updateObstaclePanel();return}
 if(d.original)obstacles[obstacles.indexOf(d.original)]=d.preview;
 else obstacles.push(d.preview);
 resumePracticeAim();
}
function bindObstacleEditor(){
 // Align with the scoring square on the projected felt, including on resize.
 $("diceCard").style.top=$("setup").style.top=100*project(W/2,H/2).y/H+"%";
 $("openSetup").onclick=()=>chooseObstacle("menu");
 $("rectTool").onclick=()=>chooseObstacle("rect");
 $("circleTool").onclick=()=>chooseObstacle("circle");
 $("removeTool").onclick=()=>chooseObstacle("remove");
 $("skipSetup").onclick=()=>{
  if(obstacleTool!=="menu"||paused||bot())return;
  if(mode!=="practice"){completeSetupTurn();return}
  obstacles.length=0;resumePracticeAim();
 };
 $("removeObstacle").onclick=()=>removeObstacles(false);
 $("clearObstacles").onclick=()=>removeObstacles(true);
 canvas.addEventListener("lostpointercapture",e=>endObstacle(e,true));
 document.addEventListener("keydown",e=>{
  if(!obstacleTool||bot()||paused||document.querySelector("dialog[open]"))return;
  if(e.code==="Escape"){
   e.preventDefault();
   if(obstacleDrag)endObstacle(null,true);
   else if(mode==="practice")resumePracticeAim();
   else if(obstacleTool!=="menu")chooseObstacle("menu");
  }else if(e.code==="Delete"&&selectedObstacle){
   e.preventDefault();removeObstacles(false);
  }
 });
}
