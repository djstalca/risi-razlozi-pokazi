function presenterHtml(presenter){
 return presenter?`<div class="presenterChip">Na vrsti <strong>${esc(presenter)}</strong></div>`:'';
}
function nextOpenFlag(){
 if(!Array.isArray(state.openBag)||state.openBag.length===0)state.openBag=shuffle([true,false,false,false,false,false]);
 return state.openBag.pop();
}
function pickTerm(diff,mode){
 const key=`${diff}:${mode}`,pool=TERMS.filter(t=>t.difficulty===Number(diff)&&t.mode===mode);
 if(!state.used[key])state.used[key]=[];
 let used=state.used[key];
 const dailyUsed=dailyTermsUsed();
 let available=pool.filter(t=>!used.includes(t.text)&&!dailyUsed.has(dailyTermKey(t.text)));
 if(!available.length){
  used=[];state.used[key]=used;
  available=pool.filter(t=>!dailyUsed.has(dailyTermKey(t.text)));
 }
 if(!available.length)return null;
 const term=available[Math.floor(Math.random()*available.length)];
 state.used[key].push(term.text);
 rememberDailyTerm(term.text);
 return term;
}
function chooseDifficulty(diff){
 challengeTermSeen=false;
 const team=state.teams[state.current],mode=modeForPosition(team.pos);
 const term=pickTerm(diff,mode);
 if(!term){
  alert('Za danes so porabljeni vsi pojmi te težavnosti in načina. Poskusi drugo težavnost.');
  return;
 }
 clearResultUndo();
 fullMapOpen=false;gameMenuOpen=false;
 state.lastMove=null;
 state.roundDifficulty=Number(diff);
 state.openRound=nextOpenFlag();
 state.termSwapUsed=false;
 state.challenge={...term,mode};
 state.screen='challenge';save();render();
}
function markChallengeTermSeen(){
 if(challengeTermSeen)return;
 challengeTermSeen=true;
 const startButton=document.getElementById('startRoundButton');
 if(startButton){startButton.disabled=false;startButton.removeAttribute('aria-disabled')}
 const hint=document.getElementById('termSeenHint');
 if(hint)hint.textContent='Pojem viden ✓';
 const swapButton=document.getElementById('swapTermButton');
 if(swapButton&&!state.termSwapUsed){
  swapButton.disabled=false;
  swapButton.removeAttribute('aria-disabled');
 }
}
function revealTerm(show,event){
 const word=document.getElementById('secretWord');
 const button=document.getElementById('revealTermButton');
 if(!word||!button)return;
 if(show){
  markChallengeTermSeen();
  if(event?.pointerId!==undefined){
   try{button.setPointerCapture(event.pointerId)}catch(e){}
  }
 }
 word.hidden=!show;
 button.classList.toggle('holding',show);
 button.setAttribute('aria-pressed',show?'true':'false');
 button.textContent=show?'SPUSTI, DA SKRIJEŠ POJEM':button.dataset?.idleLabel||'PRITISNI IN DRŽI ZA POJEM';
}
function termRevealKey(event,show){
 if(![' ','Enter'].includes(event.key))return;
 event.preventDefault();
 revealTerm(show,event);
}
function revealButtonHtml(label){
 return `<button
    class="secondary revealTermButton"
    id="revealTermButton"
    data-idle-label="${label}"
    aria-pressed="false"
    oncontextmenu="return false"
    onpointerdown="revealTerm(true,event)"
    onpointerup="revealTerm(false,event)"
    onpointercancel="revealTerm(false,event)"
    onpointerleave="revealTerm(false,event)"
    onkeydown="termRevealKey(event,true)"
    onkeyup="termRevealKey(event,false)"
   >${label}</button>`;
}
function replaceChallengeTerm(){
 if(state.termSwapUsed||!challengeTermSeen||!state.challenge)return;
 const replacement=pickTerm(state.challenge.difficulty,state.challenge.mode);
 if(!replacement){
  alert('Danes ni več drugega pojma te težavnosti in načina.');
  return;
 }
 state.challenge={...replacement,mode:state.challenge.mode};
 state.termSwapUsed=true;
 challengeTermSeen=false;
 save();render();
}
function renderChallenge(app){
 const c=state.challenge,meta=modeMeta(c.mode),team=state.teams[state.current],presenter=teamPresenter(team);
 app.className=`app challengeApp modeStage ${meta.cls}`;
 const pointsLabel=`${c.difficulty} ${c.difficulty===5?'TOČK':'TOČKE'}`;
 app.innerHTML=`
 ${gameTopbar(state.openRound?`<span class="badge openBadge">OPEN RUNDA</span>`:'')}
 <section class="card center challengeCard">
  <div class="stageEyebrow">${esc(team.name)} · ${pointsLabel}</div>
  <div class="challengeMode">${meta.icon}${c.mode}</div>
  ${presenterHtml(presenter)}
  ${state.openRound?`<div class="badge openBadge challengeOpen">UGIBAJO VSE EKIPE</div>`:''}
  <div class="secretTermBox">
   <div class="secretHint">Telefon naj gleda samo podajalec.</div>
   <div class="word secretWord" id="secretWord" hidden aria-live="polite">${esc(c.text)}</div>
   ${revealButtonHtml('PRITISNI IN DRŽI ZA POJEM')}
   <div class="termSeenHint" id="termSeenHint">Najprej si oglej pojem</div>
   <div class="termSwapRow">
    ${state.termSwapUsed
     ?`<span class="termSwapUsed">Menjava pojma porabljena</span>`
     :`<button class="secondary termSwapButton" id="swapTermButton" onclick="replaceChallengeTerm()" disabled aria-disabled="true">DRUG POJEM · 1×</button>`}
   </div>
  </div>
  <p class="muted challengeRule">${meta.help}</p>
  <button class="primary challengeStart" id="startRoundButton" style="width:100%" onclick="startRound()" ${challengeTermSeen?'':'disabled aria-disabled="true"'}>ZAČNI RUNDO</button>
 </section>`;
}

function initAudio(){
 if(!state.sound)return;
 try{audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')audioCtx.resume()}catch(e){}
}
function beep(freq=760,duration=.07){
 if(!state.sound)return;
 try{
  if(!audioCtx)return;
  const o=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.frequency.value=freq;g.gain.value=.04;o.connect(g);g.connect(audioCtx.destination);
  o.start();o.stop(audioCtx.currentTime+duration);
 }catch(e){}
}
function startRound(){
 if(!challengeTermSeen)return;
 initAudio();lastBeepSecond=null;lastCountdownSecond=null;
 if(state.countdown){
  state.countdownEnd=Date.now()+3000;
  state.screen='countdown';save();render();return;
 }
 beginTimedRound();
}
function beginTimedRound(){
 state.countdownEnd=null;
 state.timerEnd=Date.now()+state.duration*1000;
 state.remaining=state.duration;
 state.screen=state.challenge.mode==='NARIŠI'?'draw':'timer';
 save();render();
}
function renderCountdown(app){
 const c=state.challenge,meta=modeMeta(c.mode),team=state.teams[state.current],presenter=teamPresenter(team);
 app.className=`app stageApp countdownStageApp modeStage ${meta.cls}`;
 const remaining=Math.max(1,Math.ceil((state.countdownEnd-Date.now())/1000));
 app.innerHTML=`
 ${gameTopbar(`<span class="badge compactModeBadge">${meta.icon} ${c.mode}</span>`)}
 <section class="card center stageCard countdownCard">
  <div class="stageEyebrow">${esc(team.name)}</div>
  ${presenterHtml(presenter)}
  <div class="countdownLabel">PRIPRAVI SE</div>
  <div class="countdownNumber" id="countdownNumber">${remaining}</div>
  <div class="muted">Runda se začne samodejno.</div>
 </section>`;
 tickCountdown();
 timerHandle=setInterval(tickCountdown,100);
}
function tickCountdown(){
 const remaining=Math.max(0,Math.ceil((state.countdownEnd-Date.now())/1000));
 const number=document.getElementById('countdownNumber');
 if(number&&remaining>0)number.textContent=remaining;
 if(remaining>0&&remaining!==lastCountdownSecond){
  lastCountdownSecond=remaining;
  beep(remaining===1?900:720,.055);
  safeVibrate(25);
 }
 if(remaining<=0){
  clearInterval(timerHandle);
  beep(1050,.08);safeVibrate(55);
  beginTimedRound();
 }
}
function renderTimer(app){
 const c=state.challenge,meta=modeMeta(c.mode),team=state.teams[state.current],presenter=teamPresenter(team);
 app.className=`app stageApp timerStageApp modeStage ${meta.cls}`;
 const remaining=state.remaining??state.duration;
 const progress=Math.max(0,Math.min(1,remaining/state.duration));
 app.innerHTML=`
 ${gameTopbar(`<span class="badge compactModeBadge ${state.openRound?'openBadge':''}">${state.openRound?'OPEN · ':''}${meta.icon} ${c.mode}</span>`)}
 <section class="center timerCard">
  <div class="timerMain">
   <div class="stageEyebrow">${state.openRound?'Vse ekipe ugibajo':esc(team.name)}</div>
   ${presenterHtml(presenter)}
   <div class="timerRing ${remaining<=10?'low':''} ${remaining<=5?'urgent':''}" id="timerRing" style="--timer-progress:${progress*360}deg">
    <div class="timer" id="timer">${remaining}</div>
   </div>
   <div class="timerTerm">
    <div class="word secretWord" id="secretWord" hidden>${esc(c.text)}</div>
    <p class="muted timerRule">${meta.help}</p>
   </div>
  </div>
  <div class="timerControls">
   ${revealButtonHtml('DRŽI ZA OGLED POJMA')}
   <button class="success guessedButton" onclick="finishRoundEarly(true)">UGANILI<small>${state.openRound?'Izberi, katera ekipa':`+${c.difficulty} ${c.difficulty===5?'polj':'polja'}`}</small></button>
   <button class="noPointsButton" onclick="finishRoundEarly(false)">Končaj brez točk</button>
  </div>
 </section>`;
 startClock();
}
const CANVAS_ICONS={
 close:'<path d="M6 6l12 12M18 6L6 18"/>',
 undo:'<path d="M8 4L3 9l5 5M3 9h11a5.5 5.5 0 010 11h-3"/>',
 clear:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'
};
function canvasIconButton(icon,label,onclick){
 return `<button class="secondary canvasIcon" aria-label="${label}" title="${label}" onclick="${onclick}"><svg viewBox="0 0 24 24" aria-hidden="true">${CANVAS_ICONS[icon]}</svg></button>`;
}
function renderDraw(app){
 const presenter=teamPresenter(state.teams[state.current]);
 app.innerHTML=`
 <div class="canvasScreen">
  <div class="canvasBar">
   ${canvasIconButton('close','Končaj brez točk','finishRoundEarly(false)')}
   <span class="canvasTimer" id="drawTimer">${state.remaining??state.duration}</span>
   ${canvasIconButton('undo','Razveljavi','undoCanvas()')}
   ${canvasIconButton('clear','Počisti','clearCanvas()')}
   <button class="success canvasGuessed" onclick="finishRoundEarly(true)">UGANILI</button>
  </div>
  <div class="canvasArea">
   <canvas id="drawCanvas" aria-label="Risalna površina"></canvas>
   ${state.openRound||presenter?`<div class="canvasTag">${state.openRound?'<b>OPEN</b> ugibajo vsi':''}${presenter?`<span>Na vrsti <strong>${esc(presenter)}</strong></span>`:''}</div>`:''}
  </div>
 </div>`;
 requestAnimationFrame(()=>{
  if(state.screen!=='draw')return;
  initCanvas();startClock();
 });
}
function startClock(){tick();timerHandle=setInterval(tick,250)}
function tick(){
 const remaining=Math.max(0,Math.ceil((state.timerEnd-Date.now())/1000));
 state.remaining=remaining;
 const timer=document.getElementById('timer')||document.getElementById('drawTimer');
 if(timer){timer.textContent=remaining;timer.classList.toggle('low',remaining<=10)}
 const ring=document.getElementById('timerRing');
 if(ring){
  const progress=Math.max(0,Math.min(1,remaining/state.duration));
  ring.style.setProperty('--timer-progress',`${progress*360}deg`);
  ring.classList.toggle('low',remaining<=10);
  ring.classList.toggle('urgent',remaining<=5);
 }
 if(remaining!==lastBeepSecond&&(remaining===10||(remaining<=5&&remaining>0))){
  lastBeepSecond=remaining;beep(remaining===10?650:820,.06);
  if(remaining<=3)safeVibrate(35);
 }
 if(remaining<=0){
  clearInterval(timerHandle);beep(420,.16);safeVibrate([160,80,160]);
  state.screen='result';state.timerEnd=null;save();render();
 }
}
// UGANILI scores the round in one tap; an OPEN round still asks which team guessed.
function finishRoundEarly(guessed){
 if(state.screen!=='timer'&&state.screen!=='draw')return;
 if(state.openRound&&guessed){finishTimer();return}
 clearInterval(timerHandle);
 state.countdownEnd=null;state.timerEnd=null;state.remaining=null;
 if(state.openRound)resolveOpen(-1);else resolveNormal(guessed);
}
function finishTimer(){clearInterval(timerHandle);state.screen='result';state.countdownEnd=null;state.timerEnd=null;save();render()}
