"use strict";
// Perspective projection maps the simulation plane onto the rendered table.
const view={top:51,bottom:88,scale:.945,far:.74};
function project(x,y){
 const t=(y-rail.t)/(rail.b-rail.t), scale=view.far/(1-(1-view.far)*t);
 return {x:W/2+(x-W/2)*view.scale*scale,y:view.top+(H-view.top-view.bottom)*scale*t};
}
function unproject(x,y){
 const u=(y-view.top)/(H-view.top-view.bottom), scale=view.far+(1-view.far)*u;
 return {x:W/2+(x-W/2)/(view.scale*scale),y:rail.t+u*(rail.b-rail.t)/scale};
}
function ballRadius(y){return R*(.86+.24*clamp((y-rail.t)/(rail.b-rail.t),0,1))}
function polygon(points,fill,stroke,width=1){
 ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
 for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
 ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
}
function corners(l,t,r,b){return [project(l,t),project(r,t),project(r,b),project(l,b)]}
let zoneOutline;
function updateZoneDisplay(){
 zoneOutline=zone.points.map(p=>project(p.x,p.y));
 $("zoneName").textContent=zone.shape.name;
 const scale=2/Math.max(zone.r-zone.l,zone.b-zone.t);
 const cx=(zone.l+zone.r)/2,cy=(zone.t+zone.b)/2;
 $("zoneIcon").setAttribute("points",zone.points.map(p=>
  (p.x-cx)*scale+","+(p.y-cy)*scale).join(" "));
}
function pathLine(a,b,color,width=1){
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
let sceneCache=null;
function makeScene(){
 // Keep table units independent of monitor density and pointer coordinates.
 const scale=window.devicePixelRatio>1?2:1.5;
 const layer=document.createElement("canvas");
 layer.width=canvas.width=Math.round(W*scale);
 layer.height=canvas.height=Math.round(H*scale);
 ctx.setTransform(scale,0,0,scale,0,0);
 const g=layer.getContext("2d");
 g.scale(scale,scale);paintTable(g);
 return layer;
}
// Project the full footprint so a round bumper follows the perspective of the felt.
function obstacleOutline(o,inset=0,lift=0){
 const w=o.hx-inset,h=o.hy-inset;
 const points=[];
 if(o.type==="rect")points.push(...corners(o.x-w,o.y-h,o.x+w,o.y+h));
 else{
  for(let i=0;i<64;i++){
   const a=i*Math.PI/32;
   points.push(project(o.x+Math.cos(a)*w,o.y+Math.sin(a)*h));
  }
 }
 if(lift)for(const p of points)p.y-=lift;
 return points;
}
function drawBumper(o,invalid=false){
 const circle=o.type==="circle",depth=ballRadius(o.y)*.43;
 const p=project(o.x,o.y);
 const top=project(o.x-o.hx,o.y-o.hy),bottom=project(o.x+o.hx,o.y+o.hy);
 const base=obstacleOutline(o);
 ctx.save();
 if(invalid)ctx.globalAlpha=.68;
 ctx.shadowBlur=9;ctx.shadowOffsetY=4;ctx.shadowColor="#05190ba6";
 polygon(base,circle?"#102d49":"#57251d","#14231a",2);
 ctx.shadowColor="transparent";
 const g=ctx.createLinearGradient(top.x,top.y,bottom.x,bottom.y);
 const palette=invalid?["#ff927b","#db3027","#7a191c"]:circle?["#85d7f9","#347fc0","#21477e"]:["#ffa874","#d96743","#933929"];
 g.addColorStop(0,palette[0]);g.addColorStop(.48,palette[1]);g.addColorStop(1,palette[2]);
 polygon(obstacleOutline(o,0,depth),g,invalid?"#ff3e37":"#f8d49e",2.4);
 polygon(obstacleOutline(o,4,depth),null,"#18111261",1.6);
 polygon(obstacleOutline(o,5.5,depth),null,"#fffde347",1);
 // Small brass fastener on the top face.
 ctx.beginPath();ctx.arc(p.x,p.y-depth,3,0,Math.PI*2);ctx.fillStyle="#ffe3a5";ctx.fill();
 ctx.lineWidth=1.3;ctx.strokeStyle="#483e2c99";ctx.stroke();
 ctx.restore();
}
function drawObstacleSelection(o,invalid){
 ctx.save();
 const scale=W/canvas.getBoundingClientRect().width;
 ctx.setLineDash([5*scale,3*scale]);
 polygon(obstacleOutline(o,-3),null,invalid?"#ffb1a1":"#eaffed",1.5*scale);
 ctx.setLineDash([]);
 if(!bot())for(const h of obstacleHandles(o)){
  ctx.beginPath();ctx.arc(h.x,h.y,4.5*scale,0,Math.PI*2);
  ctx.fillStyle="#ffffff";ctx.fill();
  ctx.lineWidth=1.5*scale;ctx.strokeStyle=invalid?"#ae281f":"#143e35";ctx.stroke();
 }
 ctx.restore();
}
// Bake the curved reflections of two overhead softboxes into each ball finish.
const ballSprites=new Map();
function ballSprite(kind){
 if(ballSprites.has(kind))return ballSprites.get(kind);
 const sprite=document.createElement("canvas");
 sprite.width=sprite.height=96;
 const g=sprite.getContext("2d"),image=g.createImageData(96,96);
 const paint={white:[250,250,242],gold:[255,185,33],red:[241,32,39]}[kind];
 for(let i=0;i<96*96;i++){
  const x=(i%96-47.5)/47,y=(Math.floor(i/96)-47.5)/47;
  const d=x*x+y*y;
  if(d>1)continue;
  const z=Math.sqrt(1-d),diffuse=Math.max(0,.72*z-.28*x-.62*y);
  const light=.34+.76*diffuse;
  const bounce=Math.max(0,y)*z;
  const rimLight=(1-z)**3;
  // Convex mirror coordinates warp the lamp edges naturally near the limb.
  const u=2*x*z,v=2*y*z;
  const lamp=z>.56 && Math.abs(v+.72-u*.15)<.108 && Math.abs(u+.34)<.34;
  const reflection=z>.56 && Math.abs(v+.43+u*.42)<.075 && Math.abs(u-.46)<.2;
  const sheen=78*Math.max(0,z*.8-x*.32-y*.5)**14+rimLight*94;
  for(let c=0;c<3;c++){
   const base=paint[c]*light+bounce*[5,58,43][c]+sheen;
   image.data[i*4+c]=lamp?255:reflection?base*.38+155:base;
  }
  image.data[i*4+3]=Math.min(255,(1-Math.sqrt(d))*47*255);
 }
 g.putImageData(image,0,0);
 if(kind==="red"){
  g.beginPath();g.moveTo(29,48);g.lineTo(67,48);g.moveTo(48,29);g.lineTo(48,67);
  g.strokeStyle="#fffbe7";g.lineWidth=9;g.lineCap="round";g.stroke();
 }
 ballSprites.set(kind,sprite);
 return sprite;
}
function drawBalls(){
 const items=[cue,...balls].sort((a,b)=>a.y-b.y).map(b=>({
  b,p:project(b.x,b.y),r:ballRadius(b.y)
 }));
 // Cast all shadows before painting any balls, so neighbours don't darken
 // each other's top surfaces during the break.
 for(const {p,r} of items){
  const dx=(p.x-W/2)/W;
  ctx.save();ctx.translate(p.x+dx*r*.85,p.y+r*.64);ctx.scale(r*1.7,r*1.02);
  const shadow=colorRamp(ctx.createRadialGradient(0,0,0,0,0,1),["#001a11e0","#001a11a0","#0324173e","#00291800"]);
  ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
 for(const {b,p,r} of items){
  if(b===cue&&phase==="aim"){
   ctx.beginPath();ctx.arc(p.x,p.y,r+4.2,0,Math.PI*2);
   ctx.strokeStyle="#ffe693e0";ctx.lineWidth=1.55;ctx.stroke();
  }
  const sprite=ballSprite(b===cue?"gold":b.red?"red":"white");
  ctx.drawImage(sprite,p.x-r,p.y-r,r*2,r*2);
 }
}
function draw(){
 if(!sceneCache)sceneCache=makeScene();
 ctx.drawImage(sceneCache,0,0,W,H);
 const felt=rim(0);
 ctx.save();outline(ctx,felt);ctx.clip();
 if(free&&!bot())polygon(felt,"#efc96c20");
 ctx.save();ctx.lineJoin="round";
 polygon(zoneOutline,"#e7ffe811","#0a4a2b5e",5);
 polygon(zoneOutline,null,"#f2fff3",2.65);
 ctx.restore();
 for(const o of obstacles)if(o!==obstacleDrag?.original)drawBumper(o);
 if(obstacleDrag)drawBumper(obstacleDrag.preview,!!obstacleDrag.error);
 else if(mode!=="practice"&&selectedObstacle)drawBumper(selectedObstacle);
 if(phase==="aim"&&!obstacleTool&&(bot()?aiPlan:!free)){
  const contact=bot()?aiPlan.contact:traceAim(cue,Math.cos(angle),Math.sin(angle));
  const pivot=bot()?aiPlan.pivot:null;
  const p=project(cue.x,cue.y),q=project(contact.x,contact.y);
  const via=pivot?project(pivot.x,pivot.y):null;
  const guide=ctx.createLinearGradient(p.x,p.y,q.x,q.y);
  guide.addColorStop(0,"#ffffe39c");guide.addColorStop(1,"#ffffffec");
  for(const [start,end] of via?[[p,via],[via,q]]:[[p,q]]){
   pathLine(start,end,"#12442655",3.3);
   ctx.setLineDash([10,6]);pathLine(start,end,guide,1.9);ctx.setLineDash([]);
  }
  ctx.beginPath();ctx.arc(q.x,q.y,ballRadius(contact.y),0,Math.PI*2);
  ctx.fillStyle="#ecffed35";ctx.fill();ctx.strokeStyle="#ffffffce";ctx.lineWidth=1.65;ctx.stroke();
 }
 drawBalls();
 ctx.restore();
 const selection=obstacleDrag?.preview||selectedObstacle;
 if(selection)drawObstacleSelection(selection,!!obstacleDrag?.error);
}


