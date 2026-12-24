"use strict";

// Material layers are rendered once at the canvas backing resolution.
function colorRamp(gradient,colors){
 colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
 return gradient;
}
function outline(g,points,radius=0){
 g.beginPath();
 const last=points[points.length-1];
 g.moveTo((last.x+points[0].x)/2,(last.y+points[0].y)/2);
 points.forEach((p,i)=>{
  const next=points[(i+1)%points.length];
  if(radius)g.arcTo(p.x,p.y,next.x,next.y,radius);
  else g.lineTo(p.x,p.y);
 });
 g.closePath();
}
function panel(g,points,fill,radius=0,stroke=null,width=1){
 outline(g,points,radius);
 if(fill){g.fillStyle=fill;g.fill()}
 if(stroke){g.lineWidth=width;g.strokeStyle=stroke;g.stroke()}
}
function rim(offset){
 return corners(rail.l-offset,rail.t-offset,rail.r+offset,rail.b+offset);
}
function mixPoint(a,b,t){
 return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
}
function alongEdge(a,b,d){
 return mixPoint(a,b,d/Math.hypot(a.x-b.x,a.y-b.y));
}
function strip(g,outer,inner,colors,grain=false){
 // Gradients perpendicular to each rail follow its perspective.
 for(let i=0;i<4;i++){
  const j=(i+1)%4,a=outer[i],b=outer[j],c=inner[j],d=inner[i];
  const mid=mixPoint(a,b,.5),inside=mixPoint(d,c,.5);
  const len=Math.hypot(a.x-b.x,a.y-b.y),nx=(a.y-b.y)/len,ny=(b.x-a.x)/len;
  const depth=(inside.x-mid.x)*nx+(inside.y-mid.y)*ny;
  const grad=g.createLinearGradient(mid.x,mid.y,mid.x+depth*nx,mid.y+depth*ny);
  panel(g,[a,b,c,d],colorRamp(grad,colors));
  if(!grain)continue;
  g.save();g.clip();
  for(let line=0;line<62;line++){
   const t=line/61,l=mixPoint(a,d,t),r=mixPoint(b,c,t);
   const s=mixPoint(l,r,.33),u=mixPoint(l,r,.71);
   const wave=Math.sin(line*1.4+i)*1.8+Math.sin(line*.23)*5;
   g.beginPath();g.moveTo(l.x,l.y);
   g.bezierCurveTo(s.x+nx*wave,s.y+ny*wave,u.x-nx*wave,u.y-ny*wave,r.x,r.y);
   g.lineWidth=.32+(line%4)*.15;
   g.strokeStyle=line%3?"#3110074d":"#ffe7a451";g.stroke();
  }
  // Broken specular highlights in the varnish.
  const light=g.createLinearGradient(a.x,a.y,b.x,b.y);
  g.fillStyle=colorRamp(light,["#1f08085c","#fff9d834","#240e001a","#ffb75b24","#16060159"]);
  g.fillRect(0,0,W,H);
  g.restore();
 }
}

function cornerCaps(g,outer,inner){
 for(let i=0;i<4;i++){
  const left=(i+3)%4,right=(i+1)%4,p=outer[i],q=inner[i];
  const reach=i<2?43:59;
  const cap=[p,alongEdge(p,outer[right],reach),alongEdge(q,inner[right],reach*.61),
   q,alongEdge(q,inner[left],reach*.61),alongEdge(p,outer[left],reach)];
  const metal=g.createLinearGradient(p.x,p.y,p.x+(q.x-p.x)*1.65,p.y+(q.y-p.y)*1.65);
  panel(g,cap,colorRamp(metal,["#9d6d32","#ffe8b4","#ab7335","#ebbf7c","#fff0c1","#856034","#d5a75a"]),0,"#412612",1.2);
  const screw=mixPoint(p,q,.65);
  g.beginPath();g.arc(screw.x,screw.y,i<2?2.4:3,0,Math.PI*2);
  g.fillStyle="#563719";g.fill();g.strokeStyle="#ffdea2";g.lineWidth=1;g.stroke();
  g.fillStyle="#f7d18b";g.fillRect(screw.x-1.4,screw.y-1.3,2.8,1.8);
 }
}

function railSights(g){
 const path=rim(28);
 for(let i=0;i<4;i++){
  const count=i%2?6:10;
  for(let j=1;j<count;j++){
   const p=mixPoint(path[i],path[(i+1)%4],j/count);
   const size=(3.6+p.y/H*1.3)*(j===count/2?1.35:1);
   const diamond=[{x:p.x-size,y:p.y},{x:p.x,y:p.y-size*.75},
    {x:p.x+size,y:p.y},{x:p.x,y:p.y+size*.75}];
   panel(g,diamond,j===count/2?"#ffd370":"#fff3d2",0,"#301607",1.4);
   panel(g,[diamond[0],diamond[2],diamond[3]],"#a3743d88");
  }
 }
}

function feltTexture(g){
 const tile=document.createElement("canvas");
 tile.width=tile.height=256;
 const ink=tile.getContext("2d"),pixels=ink.createImageData(256,256);
 // Fixed noise avoids both shimmer and changes to the game's random draws.
 let seed=31;
 for(let n=0;n<256*256;n++){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const value=(seed>>>24),weave=((n+(n>>8))%3===0);
  const i=n*4;
  pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value>130?255:0;
  pixels.data[i+3]=Math.abs(value-130)*.17+(weave?4:0);
 }
 ink.putImageData(pixels,0,0);
 g.fillStyle=g.createPattern(tile,"repeat");g.fillRect(0,0,W,H);
}
function paintCloth(g){
 const felt=rim(0);
 g.save();outline(g,felt);g.clip();
 const cloth=g.createLinearGradient(0,view.top,0,H-view.bottom);
 g.fillStyle=colorRamp(cloth,["#087341","#0d9651","#07834a","#075a39"]);
 g.fillRect(0,0,W,H);
 // Broad overhead lamps light the bed while leaving the cushions in shadow.
 g.save();g.translate(W/2,H*.43);g.scale(1.46,1);
 const light=g.createRadialGradient(0,0,0,0,0,470);
 g.fillStyle=colorRamp(light,["#acff6c54","#75f95b48","#56df5233","#0549341c","#001e20a8"]);
 g.fillRect(-W,-H,2*W,2*H);g.restore();
 feltTexture(g);
 // Occlusion and a narrow contact shadow sit inside the playing boundary.
 outline(g,felt);
 for(const [width,blur,opacity] of [[5,20,.65],[3,6,.75],[1.3,1,.8]]){
  g.shadowColor="rgba(0,20,15,"+opacity+")";g.shadowBlur=blur;
  g.shadowOffsetY=width;g.lineWidth=width;g.strokeStyle="#001c1399";g.stroke();
 }
 g.restore();
}
function paintTable(g){
 const bg=g.createRadialGradient(W/2,H*.5,0,W/2,H*.52,W*.66);
 g.fillStyle=colorRamp(bg,["#304036","#172923","#071111","#04080b"]);g.fillRect(0,0,W,H);
 for(let i=-10;i<=10;i++){
  g.beginPath();g.moveTo(W/2+i*67,0);g.lineTo(W/2+i*98,H);
  g.strokeStyle="#c4b8880d";g.stroke();
 }
 const outer=rim(42),foot=outer.map(p=>({x:p.x,y:p.y+20}));
 g.save();g.shadowColor="#000";g.shadowBlur=32;g.shadowOffsetY=10;
 panel(g,foot,"#110904",22);g.restore();
 const base=g.createLinearGradient(0,outer[3].y,0,foot[3].y);
 panel(g,foot,colorRamp(base,["#301309","#592d18","#361b11","#17100a","#87552a","#1e1009"]),20,"#0b0705",2);
 g.save();
 panel(g,outer,"#321806",21);g.clip();
 strip(g,outer,rim(38),["#f3b573","#835026","#441d0c"]);
 strip(g,rim(38),rim(16),["#854521","#ab6531","#83421f","#693018","#a85929"],true);
 strip(g,rim(16),rim(13),["#2f150d","#ffe4a7","#673914"]);
 cornerCaps(g,outer,rim(14));
 railSights(g);
 g.restore();
 panel(g,outer,null,21,"#f5d29d99",1.5);
 panel(g,rim(13),"#07341f",0,"#24140a",1.8);
 strip(g,rim(13),rim(0),["#0d5430","#28a255","#229347","#11683b","#064625","#042816"]);
 panel(g,rim(8),null,0,"#aeff9875",1.15);
 paintCloth(g);
}
