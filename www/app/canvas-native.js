let canvasResizeTimer=null;

const CANVAS_LINE_WIDTH=5;
let canvasStrokes=[];
let canvasView={scale:1,x:0,y:0};

function midpoint(a,b){return[(a[0]+b[0])/2,(a[1]+b[1])/2]}
// Segments meet halfway between points, which rounds off the corners.
function drawStrokeSegment(ctx,points,i){
 const from=i>1?midpoint(points[i-2],points[i-1]):points[0],to=midpoint(points[i-1],points[i]);
 ctx.beginPath();ctx.moveTo(...from);ctx.quadraticCurveTo(...points[i-1],...to);ctx.stroke();
}
function drawStrokeEnd(ctx,points){
 if(points.length<2)return;
 ctx.beginPath();ctx.moveTo(...midpoint(points.at(-2),points.at(-1)));ctx.lineTo(...points.at(-1));ctx.stroke();
}
function drawStrokeStart(ctx,{points,width}){
 ctx.lineWidth=width;
 ctx.beginPath();ctx.arc(...points[0],width/2,0,Math.PI*2);ctx.fill();
}
function redrawCanvas(c){
 const ctx=c.getContext('2d'),dpr=Math.max(1,window.devicePixelRatio||1),{scale,x,y}=canvasView;
 ctx.setTransform(1,0,0,1,0,0);
 ctx.clearRect(0,0,c.width,c.height);
 ctx.setTransform(dpr*scale,0,0,dpr*scale,dpr*x,dpr*y);
 ctx.lineCap='round';
 ctx.lineJoin='round';
 ctx.strokeStyle='#111';
 ctx.fillStyle='#111';
 for(const stroke of canvasStrokes){
  drawStrokeStart(ctx,stroke);
  for(let i=1;i<stroke.points.length;i++)drawStrokeSegment(ctx,stroke.points,i);
  drawStrokeEnd(ctx,stroke.points);
 }
}
// Keeps the drawing where it was made; only if it would be cut off is it moved or evenly shrunk.
function canvasViewFor(strokes,width,height){
 const points=strokes.flatMap(stroke=>stroke.points);
 if(points.every(([x,y])=>x>=0&&x<=width&&y>=0&&y<=height))return{scale:1,x:0,y:0};
 const range=axis=>points.reduce(([min,max],p)=>[Math.min(min,p[axis]),Math.max(max,p[axis])],[Infinity,-Infinity]);
 const [minX,maxX]=range(0),[minY,maxY]=range(1),pad=8;
 const scale=Math.min(1,(width-2*pad)/Math.max(1,maxX-minX),(height-2*pad)/Math.max(1,maxY-minY));
 const offset=(min,max,size)=>scale<1?(size-(min+max)*scale)/2:clamp(0,pad-min,size-pad-max);
 return{scale,x:offset(minX,maxX,width),y:offset(minY,maxY,height)};
}
function fitCanvas(){
 const c=document.getElementById('drawCanvas');if(!c)return;
 const rect=c.getBoundingClientRect(),dpr=Math.max(1,window.devicePixelRatio||1);
 c.width=Math.max(1,Math.floor(rect.width*dpr));
 c.height=Math.max(1,Math.floor(rect.height*dpr));
 canvasView=canvasViewFor(canvasStrokes,rect.width,rect.height);
 redrawCanvas(c);
}
function initCanvas(){
 const c=document.getElementById('drawCanvas');if(!c)return;
 canvasHistory=[];canvasStrokes=[];
 fitCanvas();
 const ctx=c.getContext('2d');
 let activePointer=null,stroke=null;
 const point=e=>{
  const r=c.getBoundingClientRect(),{scale,x,y}=canvasView;
  return[(clamp(e.clientX-r.left,0,r.width)-x)/scale,(clamp(e.clientY-r.top,0,r.height)-y)/scale];
 };
 c.addEventListener('pointerdown',e=>{
  e.preventDefault();
  // One finger draws; a second finger or a palm must not add lines. A new primary
  // pointer always starts a stroke, so a missed pointerup cannot lock the canvas.
  if(activePointer!==null&&!e.isPrimary)return;
  activePointer=e.pointerId;
  try{c.setPointerCapture(e.pointerId)}catch(_){}
  canvasHistory.push(canvasStrokes);
  stroke={width:CANVAS_LINE_WIDTH/canvasView.scale,points:[point(e)]};
  canvasStrokes=[...canvasStrokes,stroke];
  drawStrokeStart(ctx,stroke);
 });
 c.addEventListener('pointermove',e=>{
  if(e.pointerId!==activePointer||canvasStrokes.at(-1)!==stroke)return;
  e.preventDefault();
  const samples=e.getCoalescedEvents?.()||[];
  for(const sample of samples.length?samples:[e]){
   stroke.points.push(point(sample));
   drawStrokeSegment(ctx,stroke.points,stroke.points.length-1);
  }
 });
 const end=e=>{
  if(e.pointerId!==activePointer)return;
  activePointer=null;
  if(canvasStrokes.at(-1)===stroke)drawStrokeEnd(ctx,stroke.points);
  try{c.releasePointerCapture(e.pointerId)}catch(_){}
 };
 c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);
}
function clearCanvas(){
 if(!canvasStrokes.length)return;
 canvasHistory.push(canvasStrokes);canvasStrokes=[];
 fitCanvas();
}
function undoCanvas(){
 if(!canvasHistory.length)return;
 const restoring=!canvasStrokes.length;
 canvasStrokes=canvasHistory.pop();
 const c=document.getElementById('drawCanvas');if(!c)return;
 // The phone may have been turned since the canvas was cleared.
 if(restoring)fitCanvas();else redrawCanvas(c);
}

async function setupNativeIntegration(){
 try{
  const appPlugin=window.Capacitor?.Plugins?.App;
  if(!appPlugin?.addListener)return;
  await appPlugin.addListener('backButton', async ()=>{
   if(state.screen==='home'){
    if(confirm('Zaprem igro?'))await appPlugin.exitApp();
    return;
   }
   if(state.screen==='privacy'){
    state.screen='settings';save();render();return;
   }
   if(state.screen==='rules'||state.screen==='settings'||state.screen==='setup'){
    state.screen='home';save();render();return;
   }
   if(state.screen==='board'){
    if(typeof fullMapOpen!=='undefined'&&fullMapOpen){closeFullMap();return;}
    if(gameMenuOpen){closeGameMenu();return;}
    pendingResumeScreen='board';state.screen='home';save();render();return;
   }
   if(state.screen==='countdown'){
    clearInterval(timerHandle);
    state.countdownEnd=null;
    challengeTermSeen=true;
    state.screen='challenge';
    save();render();return;
   }
   if(state.screen==='timer'||state.screen==='draw'){
    if(confirm('Končam trenutno rundo in pokažem rezultat?'))finishTimer();
    return;
   }
   if(state.screen==='winner'){
    pendingResumeScreen=null;state.screen='home';save();render();return;
   }
   if(state.screen==='challenge'||state.screen==='result'){
    // The drawn term and an unscored round must survive Back.
    pendingResumeScreen=state.screen;state.screen='home';save();render();return;
   }
   state.challenge=null;
   state.roundDifficulty=null;
   state.openRound=false;
   state.countdownEnd=null;
   state.remaining=null;
   state.timerEnd=null;
   state.screen='board';
   save();render();
  });
 }catch(e){
  console.warn('Native back integration unavailable',e);
 }
}

document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});
window.addEventListener('pagehide',save);
window.addEventListener('resize',()=>{
 if(state.screen!=='draw')return;
 clearTimeout(canvasResizeTimer);
 canvasResizeTimer=setTimeout(fitCanvas,120);
});

async function bootstrapApp(){
 await hydrateNativeState();
 await setupNativeIntegration();
 render();
}
bootstrapApp();
