import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function createContext(){
  const storage=new Map();
  const context=vm.createContext({
    console,Math,Date,JSON,Promise,
    setInterval:()=>1,clearInterval:()=>{},
    setTimeout:()=>1,clearTimeout:()=>{},
    requestAnimationFrame:()=>1,cancelAnimationFrame:()=>{},
    confirm:()=>true,alert:()=>{},
    localStorage:{
      getItem:(key)=>storage.get(key)??null,
      setItem:(key,value)=>storage.set(key,value),
      removeItem:(key)=>storage.delete(key),
    },
    navigator:{},
    document:{
      getElementById:()=>null,
      querySelector:()=>null,
      addEventListener:()=>{},
    },
    window:{
      innerHeight:800,
      addEventListener:()=>{},
      visualViewport:{addEventListener:()=>{}},
      Capacitor:undefined,
    },
  });
  context.window.window=context.window;
  for(const file of ['www/app/core.js','www/app/home-setup.js','www/app/board.js','www/app/round.js','www/app/result.js']){
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
  }
  return context;
}

test('clearing, retyping and adding players preserves names and settings after reload',()=>{
  const ctx=createContext();
  const result=JSON.parse(vm.runInContext(`
    newGameFromHome();
    renameTeam(0,'Modri');
    renameTeam(1,'Rdeči');
    addTeamMember(0);
    renameTeamMember(0,0,'Igralec 1');
    renameTeamMember(0,0,'');
    renameTeamMember(0,0,'Ana');
    addTeamMember(0);
    renameTeamMember(0,1,'Luka');
    addTeamMember(0);
    changeTeamCount(4);
    renameTeam(3,'Zeleni');
    addTeamMember(3);
    renameTeamMember(3,0,'Eva');
    changeTeamCount(2);
    toggleBumping(); setRoundDuration(45); changeGameLength(30);
    setScreen('home');
    state=prepareLoadedState(readCachedState());
    newGameFromHome();
    changeTeamCount(4);
    const draft=[...state.teams[0].members];
    beginGame();
    JSON.stringify({draft,names:state.teams.map(t=>t.name),rosters:state.teams.map(t=>t.members),
      duration:state.duration,bumping:state.bumping,length:state.gameLength});
  `,ctx));
  assert.deepEqual(result,{draft:['Ana','Luka',''],names:['Modri','Rdeči','Ekipa 3','Zeleni'],
    rosters:[['Ana','Luka'],[],[],['Eva']],duration:45,bumping:false,length:30});
});

test('the board and each round screen identify the current player after a full turn',()=>{
  const ctx=createContext();
  const screens=JSON.parse(vm.runInContext(`
    state=freshState();
    state.teams[0].members=['Ana','Maja & Žan'];
    state.teams[1].members=['Ivo'];
    beginGame();
    const app={};
    const board=()=>{renderBoard(app);return app.innerHTML};
    const first=board();
    state.challenge={text:'test',difficulty:3,mode:'RAZLOŽI'};
    resolveNormal(false);
    const second=board();
    state.challenge={text:'test',difficulty:3,mode:'RAZLOŽI'};
    resolveNormal(false);
    const third=board();
    state.challenge={text:'test',difficulty:3,mode:'RAZLOŽI'};
    state.countdownEnd=Date.now()+3000;state.timerEnd=Date.now()+30000;
    const stages=[renderChallenge,renderCountdown,renderTimer,renderDraw].map(fn=>{
      fn(app);return app.innerHTML;
    });
    JSON.stringify([first,second,third,...stages]);
  `,ctx));
  assert.match(screens[0],/Na vrsti · Ekipa 1[\s\S]*>Ana<\/strong>/);
  assert.match(screens[1],/Na vrsti · Ekipa 2[\s\S]*>Ivo<\/strong>/);
  for(const screen of screens.slice(2))assert.match(screen,/Na vrsti[\s\S]*>Maja &amp; Žan<\/strong>/);
});

test('countdown preference defaults on and can be disabled',()=>{
  const ctx=createContext();
  assert.equal(vm.runInContext('freshState().countdown',ctx),true);
  assert.equal(vm.runInContext('normalizeState({countdown:false}).countdown',ctx),false);
});

test('team members normalize and presenter rotation wraps',()=>{
  const ctx=createContext();
  const result=JSON.parse(vm.runInContext(`
    state=normalizeState({
      teams:[
        {name:'A',pos:0,members:['Ana','Bine','Cene'],presenterIndex:2},
        {name:'B',pos:0,members:[],presenterIndex:5}
      ]
    });
    const before=teamPresenter(state.teams[0]);
    advancePresenter(0);
    const after=teamPresenter(state.teams[0]);
    JSON.stringify({before,after,emptyIndex:state.teams[1].presenterIndex});
  `,ctx));
  assert.equal(result.before,'Cene');
  assert.equal(result.after,'Ana');
  assert.equal(result.emptyIndex,0);
});

test('replay resets presenter order but preserves player names',()=>{
  const ctx=createContext();
  const result=JSON.parse(vm.runInContext(`
    state=freshState();
    state.teams=[
      {name:'A',pos:12,members:['Ana','Bine'],presenterIndex:1},
      {name:'B',pos:8,members:['Cene'],presenterIndex:0}
    ];
    resetRoundData();
    JSON.stringify(state.teams);
  `,ctx));
  assert.deepEqual(result,[
    {name:'A',pos:0,members:['Ana','Bine'],presenterIndex:0},
    {name:'B',pos:0,members:['Cene'],presenterIndex:0}
  ]);
});

test('start round enters 3-2-1 countdown when enabled',()=>{
  const ctx=createContext();
  const result=JSON.parse(vm.runInContext(`
    state=freshState();
    state.sound=false;
    state.countdown=true;
    state.challenge={text:'semafor',difficulty:3,mode:'RAZLOŽI'};
    challengeTermSeen=true;
    const before=Date.now();
    startRound();
    JSON.stringify({
      screen:state.screen,
      countdownEnd:state.countdownEnd,
      timerEnd:state.timerEnd,
      before
    });
  `,ctx));
  assert.equal(result.screen,'countdown');
  assert.equal(result.timerEnd,null);
  assert.ok(result.countdownEnd>result.before);
});

test('start round skips countdown when preference is off',()=>{
  const ctx=createContext();
  const result=JSON.parse(vm.runInContext(`
    state=freshState();
    state.sound=false;
    state.countdown=false;
    state.challenge={text:'semafor',difficulty:3,mode:'RAZLOŽI'};
    challengeTermSeen=true;
    startRound();
    JSON.stringify({screen:state.screen,countdownEnd:state.countdownEnd,timerEnd:state.timerEnd});
  `,ctx));
  assert.equal(result.screen,'timer');
  assert.equal(result.countdownEnd,null);
  assert.ok(Number.isFinite(result.timerEnd));
});

test('result undo restores positions, turn and presenter',()=>{
  const ctx=createContext();
  const result=JSON.parse(vm.runInContext(`
    state=freshState();
    state.teams=[
      {name:'A',pos:2,members:['Ana','Bine'],presenterIndex:0},
      {name:'B',pos:0,members:['Cene'],presenterIndex:0}
    ];
    state.current=0;
    state.challenge={text:'semafor',difficulty:3,mode:'RAZLOŽI'};
    state.roundDifficulty=3;
    state.openRound=false;
    state.screen='result';
    resolveNormal(true);
    const moved={
      pos:state.teams[0].pos,
      current:state.current,
      presenterIndex:state.teams[0].presenterIndex,
      canUndo:resultUndoAvailable()
    };
    undoLastResult();
    JSON.stringify({
      moved,
      restored:{
        pos:state.teams[0].pos,
        current:state.current,
        presenterIndex:state.teams[0].presenterIndex,
        screen:state.screen,
        term:state.challenge?.text
      }
    });
  `,ctx));
  assert.equal(result.moved.pos,5);
  assert.equal(result.moved.current,1);
  assert.equal(result.moved.presenterIndex,1);
  assert.equal(result.moved.canUndo,true);
  assert.deepEqual(result.restored,{
    pos:2,current:0,presenterIndex:0,screen:'result',term:'semafor'
  });
});

test('OPEN round advances only the active presenter',()=>{
  const ctx=createContext();
  const result=JSON.parse(vm.runInContext(`
    state=freshState();
    state.teams=[
      {name:'A',pos:1,members:['Ana','Bine'],presenterIndex:0},
      {name:'B',pos:1,members:['Cene','Dora'],presenterIndex:0}
    ];
    state.current=0;
    state.challenge={text:'test',difficulty:4,mode:'RAZLOŽI'};
    state.openRound=true;
    resolveOpen(1);
    JSON.stringify(state.teams.map(t=>t.presenterIndex));
  `,ctx));
  assert.deepEqual(result,[1,0]);
});

test('starting the next round clears result undo',()=>{
  const ctx=createContext();
  const result=vm.runInContext(`
    state=freshState();
    state.undoResult={expiresAt:Date.now()+8000,snapshot:{}};
    pickTerm=()=>({text:'semafor',difficulty:3,mode:'RAZLOŽI'});
    chooseDifficulty(3);
    state.undoResult===null;
  `,ctx);
  assert.equal(result,true);
});

test('setup exposes optional player rosters and settings expose countdown',()=>{
  const setup=fs.readFileSync('www/app/home-setup.js','utf8');
  assert.match(setup,/Igralci <small>\(opcijsko\)<\/small>/);
  assert.match(setup,/addTeamMember/);
  assert.match(setup,/removeTeamMember/);
  assert.match(setup,/Odštevanje pred rundo/);
});
