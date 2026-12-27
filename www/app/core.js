const MODES = ['RAZLOŽI','NARIŠI','POKAŽI'];
const COLORS = ['var(--team1)','var(--team2)','var(--team3)','var(--team4)'];
const STORAGE_KEY = 'risi-razlozi-pokazi-game-v1';
const DAILY_TERMS_KEY = 'risi-razlozi-pokazi-daily-terms-v1';
const LEGACY_STORAGE_KEYS = ['akcija-game-v6'];
const MAX_BOARD_FIELDS = 48;
const VALID_GAME_LENGTHS = new Set([30,40,48]);
const VALID_SCREENS = new Set(['home','rules','settings','privacy','setup','board','prep','challenge','countdown','timer','draw','result','winner']);
const RESUMABLE_SCREENS = new Set(['board','prep','challenge','countdown','timer','draw','result','winner']);
const PASSIVE_SCREENS = new Set(['home','rules','settings','privacy']);
const VALID_DURATIONS = new Set([30,45,60,90]);

let pendingResumeScreen = null;
let timerHandle = null;
let canvasHistory = [];
let lastBeepSecond = null;
let lastCountdownSecond = null;
let undoExpiryTimer = null;
let audioCtx = null;
let moveAnimations = [];
let moveVisualPositions = null;
let moveAnimationRunning = false;
let moveAnimationHighlight = null;
let challengeTermSeen = false;
let turnLockedUntil = 0;

function freshTeamStats(){
 return {
  rounds:0,
  normalWins:0,
  difficultyWins:{3:0,4:0,5:0},
  openGuesses:0,
  pointsEarned:0,
  hardest:null
 };
}
function freshStats(teamCount=2){
 return {
  rounds:0,
  openRounds:0,
  teams:Array.from({length:Math.max(2,Number(teamCount)||2)},freshTeamStats)
 };
}
function normalizeTeamStats(raw){
 const base=freshTeamStats();
 if(!raw||typeof raw!=='object')return base;
 const hardest=raw.hardest&&typeof raw.hardest==='object'&&typeof raw.hardest.text==='string'&&[3,4,5].includes(Number(raw.hardest.difficulty))&&MODES.includes(raw.hardest.mode)
  ?{text:String(raw.hardest.text).slice(0,120),difficulty:Number(raw.hardest.difficulty),mode:raw.hardest.mode}
  :null;
 const wins=raw.difficultyWins&&typeof raw.difficultyWins==='object'?raw.difficultyWins:{};
 return {
  rounds:Math.max(0,Math.floor(Number(raw.rounds)||0)),
  normalWins:Math.max(0,Math.floor(Number(raw.normalWins)||0)),
  difficultyWins:{
   3:Math.max(0,Math.floor(Number(wins[3])||0)),
   4:Math.max(0,Math.floor(Number(wins[4])||0)),
   5:Math.max(0,Math.floor(Number(wins[5])||0))
  },
  openGuesses:Math.max(0,Math.floor(Number(raw.openGuesses)||0)),
  pointsEarned:Math.max(0,Math.floor(Number(raw.pointsEarned)||0)),
  hardest
 };
}
function normalizeStats(raw,teamCount){
 const count=Math.max(2,Math.min(4,Number(teamCount)||2));
 const teams=Array.from({length:count},(_,i)=>normalizeTeamStats(raw?.teams?.[i]));
 return {
  rounds:Math.max(0,Math.floor(Number(raw?.rounds)||0)),
  openRounds:Math.max(0,Math.floor(Number(raw?.openRounds)||0)),
  teams
 };
}
function teamStats(teamIndex){
 if(!state.stats||!Array.isArray(state.stats.teams))state.stats=freshStats(state.teams.length);
 while(state.stats.teams.length<state.teams.length)state.stats.teams.push(freshTeamStats());
 return state.stats.teams[teamIndex]||freshTeamStats();
}

function freshState(){
 return {
  version:1,
  screen:'home',
  teams:[
   {name:'Ekipa 1',pos:0,members:[],presenterIndex:0},
   {name:'Ekipa 2',pos:0,members:[],presenterIndex:0}
  ],
  hiddenTeams:[],
  current:0,
  duration:60,
  gameLength:48,
  bumping:true,
  sound:true,
  vibration:true,
  countdown:true,
  used:{},
  challenge:null,
  roundDifficulty:null,
  openRound:false,
  openBag:[],
  termSwapUsed:false,
  stats:freshStats(2),
  countdownEnd:null,
  timerEnd:null,
  remaining:null,
  winner:null,
  lastMove:null,
  undoResult:null
 };
}
function clamp(n,min,max){return Math.min(max,Math.max(min,Number.isFinite(Number(n))?Number(n):min))}
function activeBoardFields(){return VALID_GAME_LENGTHS.has(Number(state?.gameLength))?Number(state.gameLength):48}
function finishPosition(){return activeBoardFields()+1}
function gameLengthLabel(length=activeBoardFields()){
 const n=Number(length);
 return n===30?'Hitra':n===40?'Klasična':'Dolga';
}
function normalizeState(raw){
 const base=freshState();
 if(!raw||typeof raw!=='object')return base;
 const next={...base,...raw,version:1};
 next.gameLength=VALID_GAME_LENGTHS.has(Number(raw.gameLength))?Number(raw.gameLength):48;
 const finish=next.gameLength+1;
 // A cleared field is still editable until the user starts the game.
 const drafting=raw.screen==='setup'||PASSIVE_SCREENS.has(raw.screen);
 function normalizeTeam(t,i){
  const name=String(t?.name??`Ekipa ${i+1}`).slice(0,40);
  const fields=Array.isArray(t?.members)?t.members.map(v=>String(v??'').slice(0,40)):[];
  const members=(drafting?fields:fields.map(v=>v.trim()).filter(Boolean)).slice(0,8);
  return {
   name:drafting?name:name.trim()||`Ekipa ${i+1}`,
   pos:clamp(t?.pos,0,finish),
   members,
   presenterIndex:members.length?clamp(t?.presenterIndex,0,members.length-1):0
  };
 }
 next.teams=Array.isArray(raw.teams)?raw.teams.slice(0,4).map(normalizeTeam):base.teams;
 while(next.teams.length<2)next.teams.push({name:`Ekipa ${next.teams.length+1}`,pos:0,members:[],presenterIndex:0});
 next.hiddenTeams=drafting&&Array.isArray(raw.hiddenTeams)
  ?raw.hiddenTeams.slice(0,4-next.teams.length).map((t,i)=>normalizeTeam(t,next.teams.length+i)):[];
 next.current=clamp(raw.current,0,next.teams.length-1);
 next.duration=VALID_DURATIONS.has(Number(raw.duration))?Number(raw.duration):60;
 next.bumping=raw.bumping!==false;
 next.sound=raw.sound!==false;
 next.vibration=raw.vibration!==false;
 next.countdown=raw.countdown!==false;
 next.used=raw.used&&typeof raw.used==='object'&&!Array.isArray(raw.used)?raw.used:{};
 next.openBag=Array.isArray(raw.openBag)?raw.openBag.filter(v=>typeof v==='boolean').slice(0,6):[];
 next.openRound=Boolean(raw.openRound);
 next.termSwapUsed=Boolean(raw.termSwapUsed);
 next.stats=normalizeStats(raw.stats,next.teams.length);
 next.countdownEnd=Number.isFinite(Number(raw.countdownEnd))?Number(raw.countdownEnd):null;
 next.roundDifficulty=[3,4,5].includes(Number(raw.roundDifficulty))?Number(raw.roundDifficulty):null;
 next.winner=Number.isInteger(raw.winner)&&raw.winner>=0&&raw.winner<next.teams.length?raw.winner:null;
 next.lastMove=typeof raw.lastMove==='string'?raw.lastMove.slice(0,240):null;
 next.undoResult=raw.undoResult&&typeof raw.undoResult==='object'&&Number(raw.undoResult.expiresAt)>Date.now()&&raw.undoResult.snapshot&&typeof raw.undoResult.snapshot==='object'
  ?raw.undoResult
  :null;
 next.screen=VALID_SCREENS.has(raw.screen)?raw.screen:'home';
 // Difficulty is chosen on the board; older saves may still point at the removed screen.
 if(next.screen==='prep')next.screen='board';
 if(next.challenge){
  const c=next.challenge;
  if(!c||typeof c.text!=='string'||![3,4,5].includes(Number(c.difficulty))||!MODES.includes(c.mode))next.challenge=null;
 }
 if(next.screen==='countdown'&&(!next.challenge||!Number.isFinite(Number(next.countdownEnd))||Number(next.countdownEnd)<=Date.now())){
  next.screen=next.challenge?'challenge':'board';
  next.countdownEnd=null;
 }
 if((next.screen==='timer'||next.screen==='draw')&&(!Number.isFinite(Number(next.timerEnd))||Number(next.timerEnd)<=Date.now())){
  next.screen=next.challenge?'result':'board';
  next.timerEnd=null;next.remaining=null;
 }
 if(next.winner!==null&&next.teams[next.winner]?.pos>=finish&&next.screen==='board')next.screen='winner';
 return next;
}
function readCachedState(){
 for(const key of [STORAGE_KEY,...LEGACY_STORAGE_KEYS]){
  try{
   const value=localStorage.getItem(key);
   if(!value)continue;
   const parsed=normalizeState(JSON.parse(value));
   if(key!==STORAGE_KEY)localStorage.setItem(STORAGE_KEY,JSON.stringify(parsed));
   return parsed;
  }catch(e){}
 }
 return null;
}
function localDayKey(date=new Date()){
 const year=date.getFullYear();
 const month=String(date.getMonth()+1).padStart(2,'0');
 const day=String(date.getDate()).padStart(2,'0');
 return `${year}-${month}-${day}`;
}
function dailyTermKey(text){return String(text||'').trim().toLocaleLowerCase('sl')}
function normalizeDailyTermsState(raw){
 const today=localDayKey();
 if(!raw||typeof raw!=='object'||raw.date!==today)return {date:today,terms:[]};
 const terms=Array.isArray(raw.terms)?raw.terms.map(dailyTermKey).filter(Boolean):[];
 return {date:today,terms:[...new Set(terms)].slice(0,720)};
}
function readDailyTermsState(){
 try{
  const value=localStorage.getItem(DAILY_TERMS_KEY);
  return normalizeDailyTermsState(value?JSON.parse(value):null);
 }catch(e){return normalizeDailyTermsState(null)}
}
let dailyTermsState=readDailyTermsState();
function dailyTermsUsed(){
 const normalized=normalizeDailyTermsState(dailyTermsState);
 if(normalized.date!==dailyTermsState.date||normalized.terms.length!==dailyTermsState.terms.length){
  dailyTermsState=normalized;
  saveDailyTermsState();
 }
 return new Set(dailyTermsState.terms);
}
function saveDailyTermsState(){
 dailyTermsState=normalizeDailyTermsState(dailyTermsState);
 const payload=JSON.stringify(dailyTermsState);
 try{localStorage.setItem(DAILY_TERMS_KEY,payload)}catch(e){}
 const prefs=preferencesPlugin();
 if(prefs?.set)prefs.set({key:DAILY_TERMS_KEY,value:payload}).catch(()=>{});
}
function rememberDailyTerm(text){
 const key=dailyTermKey(text);
 if(!key)return;
 dailyTermsState=normalizeDailyTermsState(dailyTermsState);
 if(dailyTermsState.terms.includes(key))return;
 dailyTermsState.terms.push(key);
 saveDailyTermsState();
}

function prepareLoadedState(loaded){
 const normalized=normalizeState(loaded);
 pendingResumeScreen=RESUMABLE_SCREENS.has(normalized.screen)?normalized.screen:null;
 if(pendingResumeScreen)normalized.screen='home';
 return normalized;
}
let state=prepareLoadedState(readCachedState()||freshState());

function storageSnapshot(){
 const snapshot=JSON.parse(JSON.stringify(state));
 if(pendingResumeScreen&&PASSIVE_SCREENS.has(snapshot.screen))snapshot.screen=pendingResumeScreen;
 return snapshot;
}
function preferencesPlugin(){return window.Capacitor?.Plugins?.Preferences||null}
function save(){
 const payload=JSON.stringify(storageSnapshot());
 try{localStorage.setItem(STORAGE_KEY,payload)}catch(e){}
 const prefs=preferencesPlugin();
 if(prefs?.set)prefs.set({key:STORAGE_KEY,value:payload}).catch(()=>{});
}
async function hydrateNativeState(){
 const prefs=preferencesPlugin();
 if(!prefs?.get)return;
 try{
  const [gameResult,dailyResult]=await Promise.all([
   prefs.get({key:STORAGE_KEY}),
   prefs.get({key:DAILY_TERMS_KEY})
  ]);
  if(gameResult?.value){
   state=prepareLoadedState(JSON.parse(gameResult.value));
   localStorage.setItem(STORAGE_KEY,JSON.stringify(storageSnapshot()));
  }
  if(dailyResult?.value){
   const nativeDaily=normalizeDailyTermsState(JSON.parse(dailyResult.value));
   const localDaily=normalizeDailyTermsState(dailyTermsState);
   dailyTermsState={
    date:localDayKey(),
    terms:[...new Set([...localDaily.terms,...nativeDaily.terms])].slice(0,720)
   };
   saveDailyTermsState();
  }
 }catch(e){console.warn('Native state restore skipped',e)}
}
function esc(s){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function teamColor(i){return COLORS[i%COLORS.length]}
function teamPresenter(team){
 if(!team||!Array.isArray(team.members)||!team.members.length)return null;
 const index=clamp(team.presenterIndex,0,team.members.length-1);
 return team.members[index]||null;
}
function advancePresenter(teamIndex){
 const team=state.teams[teamIndex];
 if(!team||!Array.isArray(team.members)||!team.members.length){if(team)team.presenterIndex=0;return}
 team.presenterIndex=(clamp(team.presenterIndex,0,team.members.length-1)+1)%team.members.length;
}
function modeForPosition(pos){if(pos<=0)return 'RAZLOŽI';return MODES[(pos-1)%3]}
function modeIcon(shape){return `<svg class="modeIcon" viewBox="0 0 24 24" aria-hidden="true">${shape}</svg>`}
const MODE_ICONS={
 explain:modeIcon('<path d="M4 3h16a2 2 0 012 2v10a2 2 0 01-2 2h-8l-6 5v-5H4a2 2 0 01-2-2V5a2 2 0 012-2z"/>'),
 draw:modeIcon('<path d="M2.5 21.5l1.4-6L15.3 4.1a2.4 2.4 0 013.4 0l1.2 1.2a2.4 2.4 0 010 3.4L8.5 20.1z"/>'),
 act:modeIcon('<circle cx="12" cy="4.4" r="3"/><path d="M2.6 5.7a1.6 1.6 0 012.5-2l4.5 5.4h4.8l4.5-5.4a1.6 1.6 0 012.5 2L16 12.2v8.7a1.6 1.6 0 01-3.2 0V17h-1.6v3.9a1.6 1.6 0 01-3.2 0v-8.7z"/>')
};
function modeMeta(mode){
 if(mode==='NARIŠI')return {icon:MODE_ICONS.draw,cls:'draw',help:'Riši brez črk in številk. Ne govori in ne gestikuliraj.'};
 if(mode==='POKAŽI')return {icon:MODE_ICONS.act,cls:'act',help:'Brez govora, zvokov in predmetov. Na svoje dele telesa lahko pokažeš.'};
 return {icon:MODE_ICONS.explain,cls:'explain',help:'Opisuj z besedami, vendar ne uporabi pojma, njegovih delov ali izpeljank.'};
}
function pluralSl(n,one,two,few,many){
 const rest=Math.abs(Number(n)||0)%100;
 return rest===1?one:rest===2?two:rest===3||rest===4?few:many;
}
function difficultyLabel(d){return d===3?'LAHKA':d===4?'SREDNJA':'TEŽKA'}
function topbar(extra=''){return `<div class="topbar"><div class="logo">AKCIJA</div>${extra}</div>`}
function gameTopbar(extra=''){return `<div class="topbar inGameTopbar"><div class="logo">AKCIJA</div>${extra}</div>`}
function setScreen(screen){state.screen=screen;save();render()}
function safeVibrate(pattern){
 if(!state.vibration||!navigator.vibrate)return;
 try{navigator.vibrate(pattern)}catch(e){}
}

// The clock and battery icons must stay readable on the bright round screens.
const BRIGHT_SCREENS=new Set(['challenge','countdown','timer','draw','result']);
let systemBarStyle=null;
function syncSystemBars(){
 const style=BRIGHT_SCREENS.has(state.screen)?'LIGHT':'DARK';
 if(style===systemBarStyle)return;
 systemBarStyle=style;
 try{window.Capacitor?.Plugins?.SystemBars?.setStyle({style})?.catch?.(()=>{})}catch(e){}
}
function render(){
 clearInterval(timerHandle);
 syncSystemBars();
 const app=document.getElementById('app');
 if(!app)return;
 app.className=state.screen==='draw'?'':'app';
 if(state.screen==='home')return renderHome(app);
 if(state.screen==='rules')return renderRules(app);
 if(state.screen==='settings')return renderSettings(app);
 if(state.screen==='privacy')return renderPrivacy(app);
 if(state.screen==='setup')return renderSetup(app);
 if(state.screen==='board')return renderBoard(app);
 if(state.screen==='challenge')return renderChallenge(app);
 if(state.screen==='countdown')return renderCountdown(app);
 if(state.screen==='timer')return renderTimer(app);
 if(state.screen==='draw')return renderDraw(app);
 if(state.screen==='result')return renderResult(app);
 if(state.screen==='winner')return renderWinner(app);
}
