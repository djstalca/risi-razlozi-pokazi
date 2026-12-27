import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';

const APP_FILES=['core','home-setup','board','round','result','canvas-native'].map(n=>`www/app/${n}.js`);

function createCanvas(){
  const calls=[],listeners={};
  const ctx=new Proxy({lineWidth:5},{
    get:(t,k)=>k in t?t[k]:(...args)=>{calls.push([k,...args])},
    set:(t,k,v)=>{t[k]=v;return true},
  });
  return {
    calls,width:300,height:300,
    getContext:()=>ctx,
    getBoundingClientRect:()=>({left:0,top:0,width:300,height:300}),
    toDataURL:()=>'data:,',
    setPointerCapture(){},releasePointerCapture(){},
    addEventListener:(type,fn)=>{listeners[type]=fn},
    fire:(type,pointerId,x,y,isPrimary=pointerId===1)=>listeners[type]({pointerId,isPrimary,clientX:x,clientY:y,preventDefault(){}}),
  };
}

async function createContext(){
  const storage=new Map(),native={},canvas=createCanvas();
  const context=vm.createContext({
    console,Math,Date,JSON,Promise,
    setInterval:()=>1,clearInterval:()=>{},
    setTimeout:()=>1,clearTimeout:()=>{},
    requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{},
    confirm:()=>true,alert:()=>{},
    localStorage:{
      getItem:key=>storage.get(key)??null,
      setItem:(key,value)=>storage.set(key,value),
    },
    navigator:{},
    document:{
      hidden:false,
      getElementById:id=>id==='drawCanvas'?canvas:null,
      querySelector:()=>null,
      createElement:()=>createCanvas(),
      addEventListener:()=>{},
    },
    window:{
      devicePixelRatio:1,
      addEventListener:()=>{},
      Capacitor:{Plugins:{App:{addListener:async(name,fn)=>{native[name]=fn},exitApp:async()=>{}}}},
    },
  });
  for(const file of APP_FILES)vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  await new Promise(resolve=>setImmediate(resolve));
  return {run:code=>vm.runInContext(code,context),back:()=>native.backButton(),canvas};
}

test('a tap on the canvas draws a dot',async()=>{
  const {run,canvas}=await createContext();
  run('initCanvas()');
  canvas.calls.length=0;
  canvas.fire('pointerdown',1,40,50);
  canvas.fire('pointerup',1,40,50);
  const arc=canvas.calls.find(c=>c[0]==='arc');
  assert.deepEqual(arc.slice(1,4),[40,50,2.5]);
  assert.ok(canvas.calls.some(c=>c[0]==='fill'));
});

test('a second finger adds no lines and the first finger keeps drawing',async()=>{
  const {run,canvas}=await createContext();
  run('initCanvas()');
  canvas.fire('pointerdown',1,10,10);
  canvas.calls.length=0;
  canvas.fire('pointerdown',2,200,200);
  canvas.fire('pointermove',2,210,210);
  canvas.fire('pointerup',2,210,210);
  assert.deepEqual(canvas.calls,[]);
  assert.equal(run('canvasHistory.length'),1);
  canvas.fire('pointermove',1,20,20);
  assert.deepEqual(canvas.calls.map(c=>c[0]),['beginPath','moveTo','quadraticCurveTo','stroke']);
});

test('a missed pointerup does not lock the canvas',async()=>{
  const {run,canvas}=await createContext();
  run('initCanvas()');
  canvas.fire('pointerdown',1,10,10);
  canvas.calls.length=0;
  canvas.fire('pointerdown',7,60,60,true);
  canvas.fire('pointermove',7,70,70);
  assert.deepEqual(JSON.parse(run('JSON.stringify(canvasStrokes.at(-1).points)')),[[60,60],[70,70]]);
});

test('turning the phone keeps the proportions of the drawing and restores it',async()=>{
  const {run,canvas}=await createContext();
  const json=code=>JSON.parse(run(`JSON.stringify(${code})`));
  run('initCanvas()');
  canvas.fire('pointerdown',1,20,20);
  canvas.fire('pointermove',1,280,280);
  canvas.fire('pointerup',1,280,280);
  const turn=(width,height)=>{canvas.getBoundingClientRect=()=>({left:0,top:0,width,height});run('fitCanvas()')};
  turn(600,150);
  const view=json('canvasView');
  assert.ok(view.scale<1&&view.scale>0);
  for(const [x,y] of json('canvasStrokes[0].points')){
    assert.ok(x*view.scale+view.x>=0&&x*view.scale+view.x<=600);
    assert.ok(y*view.scale+view.y>=0&&y*view.scale+view.y<=150);
  }
  turn(300,300);
  assert.deepEqual(json('canvasView'),{scale:1,x:0,y:0});
  assert.deepEqual(json('canvasStrokes[0].points'),[[20,20],[280,280]]);
});

test('a line drawn on a turned phone lands under the finger',async()=>{
  const {run,canvas}=await createContext();
  const json=code=>JSON.parse(run(`JSON.stringify(${code})`));
  run('initCanvas()');
  canvas.fire('pointerdown',1,20,20);
  canvas.fire('pointermove',1,280,280);
  canvas.fire('pointerup',1,280,280);
  canvas.getBoundingClientRect=()=>({left:0,top:0,width:600,height:150});
  run('fitCanvas()');
  canvas.fire('pointerdown',1,400,60);
  const {scale,x,y}=json('canvasView'),[px,py]=json('canvasStrokes[1].points[0]');
  assert.ok(Math.abs(px*scale+x-400)<1e-6&&Math.abs(py*scale+y-60)<1e-6);
});

test('undo removes one stroke at a time and brings back a cleared drawing',async()=>{
  const {run,canvas}=await createContext();
  run('initCanvas()');
  for(const x of [10,50]){canvas.fire('pointerdown',1,x,x);canvas.fire('pointerup',1,x,x)}
  run('clearCanvas()');
  assert.equal(run('canvasStrokes.length'),0);
  assert.deepEqual([1,2,3,4].map(()=>run('undoCanvas();canvasStrokes.length')),[2,1,0,0]);
});

test('system bar icons follow the brightness of the screen',async()=>{
  const {run}=await createContext();
  run(`globalThis.styles=[];window.Capacitor.Plugins.SystemBars={setStyle:async({style})=>{styles.push(style)}};systemBarStyle=null`);
  for(const screen of ['home','board','challenge','draw','result','board'])run(`state.screen='${screen}';syncSystemBars()`);
  assert.deepEqual(JSON.parse(run('JSON.stringify(styles)')),['DARK','LIGHT','DARK']);
});

test('Android back keeps an unscored result and returns to it',async()=>{
  const {run,back}=await createContext();
  run(`state=freshState();state.openRound=true;state.challenge={text:'semafor',difficulty:4,mode:'RAZLOŽI'};state.screen='result'`);
  await back();
  assert.equal(run('state.screen'),'home');
  assert.equal(run('storageSnapshot().screen'),'result');
  run('continueGame()');
  assert.deepEqual(JSON.parse(run('JSON.stringify([state.screen,state.challenge.text,state.openRound,state.current])')),['result','semafor',true,0]);
});

test('Android back cannot be used to draw another term',async()=>{
  const {run,back}=await createContext();
  run(`state=freshState();state.termSwapUsed=true;state.challenge={text:'semafor',difficulty:4,mode:'RAZLOŽI'};state.screen='challenge'`);
  await back();
  run('continueGame()');
  assert.deepEqual(JSON.parse(run('JSON.stringify([state.screen,state.challenge.text,state.termSwapUsed])')),['challenge','semafor',true]);
});

test('cells with three or four pawns use the compact layout',async()=>{
  const {run}=await createContext();
  const cell=n=>run(`state=freshState();changeTeamCount(${n});boardCell(0)`);
  assert.doesNotMatch(cell(2),/crowded/);
  assert.match(cell(3),/crowded/);
  assert.match(cell(4),/crowded/);
});

test('team names are escaped in the pawn label',async()=>{
  const {run}=await createContext();
  const html=run(`state=freshState();state.teams[0].name='A"><b>';boardCell(0)`);
  assert.doesNotMatch(html,/A"><b>/);
});

test('landscape phones get a side-by-side board layout',()=>{
  const css=fs.readFileSync('www/board-viewport.css','utf8');
  assert.match(css,/@media\(orientation:landscape\) and \(max-height:500px\)\{[\s\S]*\.boardViewportCard\{grid-column:1/);
});

test('summary uses Slovenian plural forms',async()=>{
  const {run}=await createContext();
  const points=[0,1,2,3,4,5,11,101,102].map(n=>run(`pluralSl(${n},'točka','točki','točke','točk')`));
  assert.deepEqual(points,['točk','točka','točki','točke','točke','točk','točk','točka','točki']);
  const html=run(`state=freshState();state.stats.teams[0].pointsEarned=3;gameSummaryHtml([{...state.teams[0],i:0}])`);
  assert.match(html,/3 točke</);
});

test('Android manifest allows vibration and the patch script restores it once',()=>{
  const source='android/app/src/main/AndroidManifest.xml';
  assert.match(fs.readFileSync(source,'utf8'),/android\.permission\.VIBRATE/);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rrp-manifest-'));
  try{
    const target=path.join(dir,source);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,'<manifest>\n    <application\n        android:allowBackup="true">\n    </application>\n    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>\n');
    const script=path.resolve('scripts/patch-android.mjs');
    execFileSync(process.execPath,[script],{cwd:dir});
    execFileSync(process.execPath,[script],{cwd:dir});
    const patched=fs.readFileSync(target,'utf8');
    assert.equal(patched.match(/android\.permission\.VIBRATE/g).length,1);
    assert.doesNotMatch(patched,/android\.permission\.INTERNET/);
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
