"use strict";
// Perspective projection maps the simulation plane onto the rendered table.
function project(x,y){
 const t=(y-rail.t)/(rail.b-rail.t), den=1-.28*t;
 return {x:W/2+(x-W/2)*.92*.72/den,y:82+566*.72*t/den};
}
function unproject(x,y){
 const u=(y-82)/566, t=u/(.72+.28*u), den=1-.28*t;
 return {x:W/2+(x-W/2)*den/(.92*.72),y:rail.t+t*(rail.b-rail.t)};
}
function polygon(points,fill,stroke,width=1){
 ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
 for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
 ctx.closePath();
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
}
function corners(l,t,r,b){return [project(l,t),project(r,t),project(r,b),project(l,b)]}
function pathLine(a,b,color,width=1){
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
let sceneCache=null;
function makeScene(){
 const layer=document.createElement("canvas");layer.width=W;layer.height=H;

 paintScene(layer.getContext("2d"));
 return layer;
}
function paintScene(g){
 const bg=g.createRadialGradient(W*.48,H*.35,40,W*.5,H*.45,W*.7);
 bg.addColorStop(0,"#354b43");bg.addColorStop(.55,"#1b2c29");bg.addColorStop(1,"#101c20");
 g.fillStyle=bg;g.fillRect(0,0,W,H);
 // Quiet floorboards and grain, visible around the table.
 for(let i=0;i<19;i++){
  const x=i*82-170;
  g.beginPath();g.moveTo(W/2+(x-W/2)*.72,0);g.lineTo(x,H);
  g.strokeStyle="rgba(197,180,143,.10)";g.lineWidth=1;g.stroke();
  for(let j=0;j<5;j++){
   g.beginPath();g.moveTo(W/2+(x+j*12-W/2)*.72,0);
   g.lineTo(x+j*12+Math.sin(i*3+j)*8,H);
   g.strokeStyle="rgba(170,151,112,.035)";g.stroke();
  }
 }
}
function draw(){
 if(!sceneCache)sceneCache=makeScene();
 ctx.clearRect(0,0,W,H);ctx.drawImage(sceneCache,0,0);
 const outer=corners(rail.l-29,rail.t-29,rail.r+29,rail.b+29);
 // Raised wooden table body and soft floor shadow.
 ctx.save();ctx.shadowColor="#050e0caa";ctx.shadowBlur=28;ctx.shadowOffsetY=18;
 polygon(outer.map(p=>({x:p.x,y:p.y+19})),"#35251d");ctx.restore();
 polygon([outer[3],outer[2],{x:outer[2].x,y:outer[2].y+19},{x:outer[3].x,y:outer[3].y+19}],"#503728","#30241d",2);
 const wood=ctx.createLinearGradient(0,45,0,H-65);
 wood.addColorStop(0,"#bb8954");wood.addColorStop(.28,"#865530");wood.addColorStop(.72,"#b17a45");wood.addColorStop(1,"#d4a36b");
 polygon(outer,wood,"#e6bb82",2);
 ctx.save();ctx.beginPath();ctx.moveTo(outer[0].x,outer[0].y);for(const p of outer.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();ctx.clip();
 // Fine wood grain follows each rail.
 for(let i=0;i<110;i++){
  const y=42+i*6;
  ctx.beginPath();ctx.moveTo(0,y);
  ctx.bezierCurveTo(W*.3,y+Math.sin(i)*5,W*.65,y-4,W,y+Math.cos(i)*4);
  ctx.strokeStyle=i%3===0?"#442b1d20":"#ffe2ae18";ctx.lineWidth=1;ctx.stroke();
 }
 for(let i=0;i<22;i++){
  const a=corners(rail.l-28+i,rail.t-28,rail.r+28-i,rail.b+28);
  pathLine(a[0],a[3],"#52352035",.8);pathLine(a[1],a[2],"#52352035",.8);
 }
 ctx.restore();
 polygon(corners(rail.l-7,rail.t-7,rail.r+7,rail.b+7),"#153e32","#e1a96c",2);
 const cloth=ctx.createRadialGradient(W*.48,230,30,W*.5,340,600);
 cloth.addColorStop(0,"#329b68");cloth.addColorStop(.58,"#19784f");cloth.addColorStop(1,"#10503c");
 const felt=corners(rail.l,rail.t,rail.r,rail.b);
 polygon(felt,cloth,"#69bd88",2);
 ctx.save();ctx.beginPath();ctx.moveTo(felt[0].x,felt[0].y);for(const p of felt.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();ctx.clip();
 // Subtle woven cloth texture, kept stationary on the table.
 for(let y=75;y<655;y+=3){
  pathLine({x:60,y},{x:1140,y},"#d8ffe309",.7);
 }
 if(free)polygon(felt,"#efc96c20");
 polygon(corners(box.l,box.t,box.r,box.b),"#dbffe512","#e9fff0",2.6);
 const label=project(box.l,box.t);
 ctx.font="600 11px system-ui";ctx.textAlign="left";ctx.fillStyle="#d9ffe0bb";ctx.fillText("得分區",label.x,label.y-8);
 if(phase==="aim"&&!free&&!bot()){
  const dx=Math.cos(angle),dy=Math.sin(angle);
  let end=2000;
  if(dx>0)end=Math.min(end,(rail.r-R-cue.x)/dx);
  if(dx<0)end=Math.min(end,(rail.l+R-cue.x)/dx);
  if(dy>0)end=Math.min(end,(rail.b-R-cue.y)/dy);
  if(dy<0)end=Math.min(end,(rail.t+R-cue.y)/dy);
  for(const b of balls){
   const x=b.x-cue.x,y=b.y-cue.y,t=x*dx+y*dy,per=x*x+y*y-t*t;
   if(t>0&&per<4*R*R){const v=t-Math.sqrt(4*R*R-per);if(v>0)end=Math.min(end,v)}
  }
  ctx.setLineDash([7,7]);
  pathLine(project(cue.x,cue.y),project(cue.x+dx*end,cue.y+dy*end),"#e6ffe4b0",2);
  ctx.setLineDash([]);
  const q=project(cue.x+dx*end,cue.y+dy*end);
  ctx.beginPath();ctx.arc(q.x,q.y,7,0,Math.PI*2);ctx.strokeStyle="#eaffdcaa";ctx.lineWidth=1.5;ctx.stroke();
  // Tapered cue, drawn behind the cue ball.
  let back=190;
  if(dx>0)back=Math.min(back,(cue.x-rail.l-3)/dx);
  if(dx<0)back=Math.min(back,(rail.r-cue.x-3)/-dx);
  if(dy>0)back=Math.min(back,(cue.y-rail.t-3)/dy);
  if(dy<0)back=Math.min(back,(rail.b-cue.y-3)/-dy);
  if(back>R+14){
   const tip=project(cue.x-dx*(R+5),cue.y-dy*(R+5));
   const butt=project(cue.x-dx*back,cue.y-dy*back);
   const vx=butt.x-tip.x,vy=butt.y-tip.y,l=Math.hypot(vx,vy)||1,nx=-vy/l,ny=vx/l;
   const wood=ctx.createLinearGradient(tip.x,tip.y,butt.x,butt.y);
   wood.addColorStop(0,"#f5dc9f");wood.addColorStop(.55,"#cb9658");wood.addColorStop(1,"#70452a");
   polygon([{x:tip.x+nx*1.7,y:tip.y+ny*1.7},{x:butt.x+nx*5,y:butt.y+ny*5},
    {x:butt.x-nx*5,y:butt.y-ny*5},{x:tip.x-nx*1.7,y:tip.y-ny*1.7}],wood,"#573d27",.8);
   pathLine({x:tip.x+nx*1.8,y:tip.y+ny*1.8},{x:tip.x-nx*1.8,y:tip.y-ny*1.8},"#6bbbc2",2);
  }
 }
 function sphere(b,isCue){
  const p=project(b.x,b.y), depth=clamp((b.y-rail.t)/(rail.b-rail.t),0,1);
  const r=R*(.86+.24*depth);
  ctx.beginPath();ctx.ellipse(p.x+2,p.y+r*.65,r*1.25,r*.48,0,0,Math.PI*2);
  ctx.fillStyle="#07241970";ctx.fill();
  const g=ctx.createRadialGradient(p.x-r*.38,p.y-r*.46,r*.06,p.x+r*.12,p.y+r*.15,r*1.18);
  g.addColorStop(0,isCue?"#fff9d6":"#ffffff");
  g.addColorStop(.43,isCue?"#f6d77c":"#f6f8ef");
  g.addColorStop(.8,isCue?"#c79635":"#c5d1c4");
  g.addColorStop(1,isCue?"#79531d":"#82998a");
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=g;ctx.fill();
  ctx.beginPath();ctx.ellipse(p.x-r*.31,p.y-r*.43,r*.27,r*.13,-.4,0,Math.PI*2);ctx.fillStyle="#ffffff9c";ctx.fill();
  if(isCue&&phase==="aim"){
   ctx.beginPath();ctx.arc(p.x,p.y,r+3,0,Math.PI*2);ctx.strokeStyle="#f7d780a0";ctx.lineWidth=1.5;ctx.stroke();
  }
 }
 [...balls.map(b=>({b,c:false})),{b:cue,c:true}].sort((a,b)=>a.b.y-b.b.y).forEach(v=>sphere(v.b,v.c));
 ctx.restore();
 // Inlaid rail markers.
 for(let x=rail.l+130;x<rail.r-80;x+=140){
  for(const y of [rail.t-17,rail.b+17]){
   const p=project(x,y),s=3;
   polygon([{x:p.x,y:p.y-s},{x:p.x+s,y:p.y},{x:p.x,y:p.y+s},{x:p.x-s,y:p.y}],"#f4d49e","#704928",.8);
  }
 }
 for(let y=rail.t+110;y<rail.b-70;y+=125)
  for(const x of [rail.l-17,rail.r+17]){
   const p=project(x,y);ctx.beginPath();ctx.arc(p.x,p.y,2.5,0,Math.PI*2);ctx.fillStyle="#f4d49e";ctx.fill();
  }
}

