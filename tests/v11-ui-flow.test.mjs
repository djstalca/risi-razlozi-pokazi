import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const APP_FILES=['core','home-setup','board','round','result','canvas-native'].map(n=>`www/app/${n}.js`);

async function createContext(){
  const storage=new Map(),native={},focused=[];
  const context=vm.createContext({
    console,Math,Date,JSON,Promise,
    setInterval:()=>1,clearInterval:()=>{},
    setTimeout:()=>1,clearTimeout:()=>{},
    requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{},
    confirm:()=>true,alert:()=>{},
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},
    navigator:{},
    document:{
      hidden:false,
      getElementById:id=>id.startsWith('member-')?{focus:()=>focused.push(id)}:null,
      querySelector:()=>null,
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
  const run=code=>vm.runInContext(code,context);
  const json=code=>JSON.parse(run(`JSON.stringify(${code})`));
  const html=fn=>run(`(()=>{const app={};${fn}(app);return app.innerHTML})()`);
  return {run,json,html,focused,back:()=>native.backButton()};
}
const inRound=(screen,open=false)=>`state=freshState();state.sound=false;
  state.challenge={text:'semafor',difficulty:5,mode:'RAZLOŽI'};state.openRound=${open};
  state.timerEnd=Date.now()+30000;state.remaining=30;state.screen='${screen}'`;

test('UGANILI scores a normal round in one tap and can be undone',async()=>{
  const {run,json}=await createContext();
  run(inRound('timer')+';finishRoundEarly(true)');
  assert.deepEqual(json('[state.screen,state.teams[0].pos,state.current,state.timerEnd,state.stats.rounds]'),['board',5,1,null,1]);
  assert.equal(run('resultUndoAvailable()'),true);
  run('undoLastResult()');
  assert.deepEqual(json('[state.screen,state.teams[0].pos,state.current]'),['result',0,0]);
});

test('ending without points passes the turn and moves nobody',async()=>{
  for(const open of [false,true]){
    const {run,json}=await createContext();
    run(inRound('draw',open)+';finishRoundEarly(false)');
    assert.deepEqual(json('[state.screen,state.teams.map(t=>t.pos),state.current]'),['board',[0,0],1]);
  }
});

test('UGANILI in an OPEN round still asks which team guessed',async()=>{
  const {run,json}=await createContext();
  run(inRound('timer',true)+';finishRoundEarly(true)');
  assert.deepEqual(json('[state.screen,state.teams.map(t=>t.pos),state.stats.rounds]'),['result',[0,0],0]);
});

test('a second tap after the round has ended does not score again',async()=>{
  const {run,json}=await createContext();
  run(inRound('timer')+';finishRoundEarly(true);finishRoundEarly(true)');
  assert.deepEqual(json('[state.teams.map(t=>t.pos),state.stats.rounds]'),[[5,0],1]);
});

test('the timer screen keeps the term hidden and offers a hold button',async()=>{
  const {run,html}=await createContext();
  run(inRound('timer'));
  const markup=html('renderTimer');
  assert.match(markup,/id="secretWord" hidden>semafor</);
  assert.match(markup,/DRŽI ZA OGLED POJMA/);
  assert.match(markup,/UGANILI<small>\+5 polj</);
});

test('difficulty is picked on the board, but not while pawns move or right after a round',async()=>{
  const {run,html}=await createContext();
  run(`pickTerm=()=>({text:'semafor',difficulty:4,mode:'RAZLOŽI'});state=freshState();state.sound=false;state.screen='board'`);
  assert.match(html('renderBoard'),/pickTurnDifficulty\(3\)[\s\S]*pickTurnDifficulty\(4\)[\s\S]*pickTurnDifficulty\(5\)/);
  run('moveAnimationRunning=true;pickTurnDifficulty(4)');
  assert.equal(run('state.screen'),'board');
  run('moveAnimationRunning=false;turnLockedUntil=Date.now()+400;pickTurnDifficulty(4)');
  assert.equal(run('state.screen'),'board');
  run('turnLockedUntil=0;pickTurnDifficulty(4)');
  assert.equal(run('state.screen'),'challenge');
});

test('a save from the removed difficulty screen opens on the board',async()=>{
  const {run}=await createContext();
  assert.equal(run(`normalizeState({screen:'prep',teams:[{name:'A',pos:3},{name:'B',pos:1}]}).screen`),'board');
});

test('landing marks show each reachable field and share the finish',async()=>{
  const {run,json}=await createContext();
  run(`state=freshState();state.gameLength=30;state.teams[0].pos=10`);
  assert.deepEqual(json('landingMarks()'),{13:[3],14:[4],15:[5]});
  run('state.teams[0].pos=27');
  assert.deepEqual(json('landingMarks()'),{30:[3],31:[4,5]});
});

test('the board follows the team on turn and lists teams outside the view',async()=>{
  const {run,json}=await createContext();
  assert.deepEqual(json('(state=freshState(),state.gameLength=48,visibleBoardRowIndexes([6,14,45],5,45))'),[9,8,7,6,5]);
  assert.deepEqual(json('visibleBoardRowIndexes([6,14,45],5,6)'),[5,4,3,2,1]);
  run('state.teams[0].pos=6;state.teams[1].pos=45;state.current=1');
  const markup=run('offscreenTeamsHtml(viewportRowIndexes(5))');
  assert.match(markup,/▼ nižje[\s\S]*>1<\/i>6/);
  assert.doesNotMatch(markup,/▲ višje/);
});

test('Android back closes the game menu before leaving the board',async()=>{
  const {run,json,back}=await createContext();
  run(`state=freshState();state.screen='board';gameMenuOpen=true`);
  await back();
  assert.deepEqual(json('[gameMenuOpen,state.screen]'),[false,'board']);
});

test('Enter in the last player field adds and focuses the next player',async()=>{
  const {run,json,focused}=await createContext();
  run(`state=freshState();state.screen='setup';toggleTeamPlayers(0)`);
  assert.deepEqual(focused,['member-0-0']);
  run(`globalThis.enter={key:'Enter',preventDefault(){}};memberInputKey(enter,0,0)`);
  assert.equal(json('state.teams[0].members').length,1);
  run(`renameTeamMember(0,0,'Ana');memberInputKey(enter,0,0)`);
  assert.deepEqual(json('state.teams[0].members'),['Ana','']);
  assert.equal(focused.at(-1),'member-0-1');
});

test('the winner screen offers a rematch, team changes and one row per team',async()=>{
  const {run,html}=await createContext();
  run(`state=freshState();state.winner=1;state.teams[1].pos=41;state.teams[1].name='<b>Zmaji</b>';state.screen='winner'`);
  const markup=html('renderWinner');
  assert.match(markup,/REVANŠA[\s\S]*SPREMENI EKIPE/);
  assert.equal(markup.split('<details').length-1,2);
  assert.doesNotMatch(markup,/<b>Zmaji/);
});
