function renderHome(app){
 app.innerHTML=`
 ${topbar(`<button class="secondary small" onclick="setScreen('settings')">Nastavitve</button>`)}
 <section class="card hero homeHero">
  <h1 class="homeTitle" aria-label="Riši, razloži, pokaži">
   <span class="draw">${MODE_ICONS.draw}Riši</span>
   <span class="explain">${MODE_ICONS.explain}Razloži</span>
   <span class="act">${MODE_ICONS.act}Pokaži</span>
  </h1>
  <p>Izberi 3, 4 ali 5 točk in pripelji svojo ekipo po izbrani igralni poti do cilja.</p>
  <div class="actions">
   ${pendingResumeScreen?`<button class="success" onclick="continueGame()">NADALJUJ IGRO</button>`:''}
   <button class="primary" onclick="newGameFromHome()">NOVA IGRA</button>
   <button class="secondary" onclick="setScreen('rules')">PRAVILA</button>
  </div>
 </section>
 <p class="homeFacts"><strong>720 ročno izbranih slovenskih pojmov</strong>240 lahkih, 240 srednjih in 240 težkih.</p>
 <div class="footerNote">Samostojna slovenska družabna igra z originalno vsebino in oblikovanjem.</div>`;
}
function continueGame(){
 if(!pendingResumeScreen)return;
 state.screen=pendingResumeScreen;pendingResumeScreen=null;save();render();
}
function newGameFromHome(){
 if(pendingResumeScreen&&!confirm('Začnem novo igro? Trenutna igra bo izbrisana.'))return;
 editCurrentSetup();
}
function renderRules(app){
 app.innerHTML=`
 ${topbar(`<button class="secondary small" onclick="setScreen('home')">Nazaj</button>`)}
 <section class="card">
  <h2>Pravila</h2>
  <ol class="ruleList">
   <li><strong>Način</strong> določa polje, na katerem stoji ekipa: razloži, nariši ali pokaži.</li>
   <li><strong>Pred vsako rundo</strong> izbereš 3, 4 ali 5 točk. Višja vrednost pomeni težji pojem.</li>
   <li><strong>Pred začetkom</strong> podajalec pritisne in drži za prikaz pojma, si ga zapomni in nato začne rundo.</li>
   <li><strong>Odštevanje 3–2–1</strong> lahko v nastavitvah vključiš ali izključiš. Ko je vključeno, se čas runde začne šele po odštevanju.</li>
   <li><strong>Igralci v ekipah</strong> so opcijski. Če vneseš imena, aplikacija po vsaki odigrani rundi samodejno zamenja podajalca.</li>
   <li><strong>Brez ponavljanja</strong>: isti pojem se na tej napravi isti koledarski dan ne prikaže dvakrat, tudi če začneš novo igro.</li>
   <li><strong>Med rundo</strong> pritisni UGANILI, ko je pojem uganjen. Če ga podajalec pozabi, ga lahko pri razlaganju in kazanju znova pogleda tako, da drži gumb.</li>
   <li><strong>Drug pojem</strong>: pred začetkom runde lahko pojem enkrat zamenjaš. Tudi zavrnjeni pojem se tisti dan ne ponovi.</li>
   <li><strong>Dolžino igre</strong> izbereš pred začetkom: Hitra 30, Klasična 40 ali Dolga 48 polj.</li>
   <li><strong>OPEN runda</strong>: ugibajo vsi. Če ugane aktivna ekipa, dobi 6 polj. Če ugane druga ekipa, dobi 4 polja, aktivna pa 2.</li>
   <li><strong>Izbijanje</strong> lahko pred igro vključiš ali izključiš. Ko je vključeno, uspešen običajni premik na nasprotnikovo polje nasprotnika pomakne eno polje nazaj.</li>
   <li><strong>Zmaga</strong>: prva ekipa, ki doseže ali preseže cilj, zmaga.</li>
  </ol>
 </section>`;
}
function renderSettings(app){
 app.innerHTML=`
 ${topbar(`<button class="secondary small" onclick="setScreen('home')">Nazaj</button>`)}
 <section class="card">
  <h2>Nastavitve</h2>
  <div class="stack">
   <label>Zvok odštevanja
    <select onchange="state.sound=this.value==='on';save()">
     <option value="on" ${state.sound?'selected':''}>Vključen</option>
     <option value="off" ${!state.sound?'selected':''}>Izključen</option>
    </select>
   </label>
   <label>Vibriranje
    <select onchange="state.vibration=this.value==='on';save()">
     <option value="on" ${state.vibration?'selected':''}>Vključeno</option>
     <option value="off" ${!state.vibration?'selected':''}>Izključeno</option>
    </select>
   </label>
   <label>Privzeti čas runde
    <select onchange="state.duration=Number(this.value);save()">
     ${[30,45,60,90].map(n=>`<option value="${n}" ${state.duration===n?'selected':''}>${n} s</option>`).join('')}
    </select>
   </label>
   <label>Odštevanje pred rundo
    <select onchange="state.countdown=this.value==='on';save()">
     <option value="on" ${state.countdown?'selected':''}>3–2–1 vključeno</option>
     <option value="off" ${!state.countdown?'selected':''}>Izključeno</option>
    </select>
   </label>
   <div class="notice">Nastavitve se shranijo na tej napravi in veljajo tudi za naslednjo igro.</div>
   <button type="button" class="secondary" onclick="setScreen('privacy')">PRAVILNIK O ZASEBNOSTI</button>
  </div>
 </section>`;
}

function renderPrivacy(app){
 app.innerHTML=`
 ${topbar(`<button class="secondary small" onclick="setScreen('settings')">Nazaj</button>`)}
 <section class="card privacyCard">
  <h2>Pravilnik o zasebnosti</h2>
  <p class="muted">Zadnja posodobitev: 5. oktober 2026</p>

  <h3>Kako aplikacija uporablja podatke</h3>
  <p><strong>Riši, razloži, pokaži</strong> deluje lokalno na tvoji napravi. Aplikacija ne zahteva uporabniškega računa, ne uporablja oglasov ali analitike in podatkov ne pošilja razvijalcu ali tretjim osebam.</p>

  <h3>Lokalno shranjeni podatki</h3>
  <p>Na napravi se lahko shranijo imena ekip in igralcev, nastavitve, pozicije ekip, trenutno stanje igre ter zgodovina že prikazanih pojmov, da lahko nadaljuješ prekinjeno igro in da se isti pojem isti dan ne ponovi.</p>

  <h3>Omrežje in dovoljenja</h3>
  <p>Za igranje internetna povezava ni potrebna. Različica 1.0 nima Android dovoljenja za dostop do interneta ter ne zahteva dostopa do lokacije, stikov, fotografij, kamere ali mikrofona.</p>

  <h3>Hramba in izbris</h3>
  <p>Shranjeno stanje ostane na napravi, dokler ga aplikacija ne nadomesti z novejšim stanjem ali dokler ne izbrišeš podatkov aplikacije oziroma aplikacije ne odstraniš. Dnevna zgodovina prikazanih pojmov se uporablja samo za preprečevanje ponovitev v istem koledarskem dnevu.</p>

  <h3>Varnost</h3>
  <p>Android varnostno kopiranje podatkov aplikacije je izključeno, nešifriran omrežni promet je onemogočen in aplikacija v različici 1.0 nima strežniških funkcij.</p>

  <h3>Otroci</h3>
  <p>Aplikacija ne zbira osebnih podatkov otrok ali drugih uporabnikov.</p>

  <h3>Kontakt</h3>
  <p>Za vprašanja o zasebnosti ali podporo piši na <strong>djstalca@gmail.com</strong>.</p>
 </section>`;
}

// Average rounds per game from a simulation: 60 % of rounds succeed, difficulty is random.
const EXPECTED_ROUNDS={2:{30:21,40:28,48:34},3:{30:28,40:38,48:46},4:{30:35,40:48,48:58}};
let setupOpenTeam=null;

function segmentButton(label,active,onclick,extra=''){
 return `<button type="button" class="segmentButton ${active?'active':''}" aria-pressed="${active?'true':'false'}" onclick="${onclick}">${label}${extra}</button>`;
}
function teamSetupHtml(t,i){
 const members=Array.isArray(t.members)?t.members:[];
 const named=members.map(name=>name.trim()).filter(Boolean);
 const open=setupOpenTeam===i;
 return `<div class="teamSetupBlock" style="--team-color:${teamColor(i)}">
  <div class="teamRow">
   <div class="teamDot" style="background:${teamColor(i)}">${i+1}</div>
   <input maxlength="40" autocomplete="off" aria-label="Ime ekipe ${i+1}" placeholder="Ekipa ${i+1}" value="${esc(t.name)}" oninput="renameTeam(${i},this.value)">
   <button type="button" class="secondary small teamPlayersButton" aria-expanded="${open}" onclick="toggleTeamPlayers(${i})">${open?'Zapri':members.length?'Uredi':'+ Igralci'}</button>
  </div>
  ${open?`<div class="memberEditor">
   <div class="memberEditorHeader">
    <span>Igralci <small>(opcijsko)</small></span>
    <button type="button" class="secondary small" onclick="addTeamMember(${i})" ${members.length>=8?'disabled':''}>+ IGRALEC</button>
   </div>
   ${members.length?`<div class="memberList">
    ${members.map((name,j)=>`<div class="memberRow">
     <span class="memberNumber">${j+1}</span>
     <input id="member-${i}-${j}" maxlength="40" autocomplete="off" enterkeyhint="next" aria-label="Igralec ${j+1} v ekipi ${i+1}" placeholder="Igralec ${j+1}" value="${esc(name)}" oninput="renameTeamMember(${i},${j},this.value)" onkeydown="memberInputKey(event,${i},${j})">
     <button type="button" class="secondary memberRemove" aria-label="Odstrani igralca ${j+1}" onclick="removeTeamMember(${i},${j})">×</button>
    </div>`).join('')}
   </div>`:''}
   <div class="settingHint">Po vsaki rundi je na vrsti naslednji igralec s seznama. Prazna polja se preskočijo.</div>
  </div>`
  :named.length?`<div class="memberChips">${named.map(name=>`<span>${esc(name)}</span>`).join('')}</div>`:''}
 </div>`;
}
function renderSetup(app){
 app.className='app setupApp';
 const rounds=EXPECTED_ROUNDS[state.teams.length];
 app.innerHTML=`
 <div class="topbar inGameTopbar"><h1 class="setupTitle">Nova igra</h1><button class="secondary small" onclick="setScreen('home')">Nazaj</button></div>
 <div class="setupStack">
  <div class="setupLine">
   <div class="setupLabel">Število ekip</div>
   <div class="segmented segmented3" role="group" aria-label="Število ekip">
    ${[2,3,4].map(n=>segmentButton(String(n),state.teams.length===n,`changeTeamCount(${n})`)).join('')}
   </div>
  </div>
  <div class="stack teamNames">
   ${state.teams.map(teamSetupHtml).join('')}
  </div>
  <div class="segmented segmented3 gameLengthSegments" role="group" aria-label="Dolžina igre">
   ${[30,40,48].map(n=>segmentButton(`<b>${gameLengthLabel(n)}</b><span>${n} polj</span><span>≈ ${rounds[n]} rund</span>`,state.gameLength===n,`changeGameLength(${n})`)).join('')}
  </div>
  <div class="setupLine">
   <div class="setupLabel">Čas runde</div>
   <div class="segmented segmented4" role="group" aria-label="Čas runde">
    ${[30,45,60,90].map(n=>segmentButton(`${n} s`,state.duration===n,`setRoundDuration(${n})`)).join('')}
   </div>
  </div>
  <div class="settingRow">
   <div>
    <div class="setupLabel">Izbijanje nasprotnikov</div>
    <div class="settingHint">Nasprotnik na istem polju gre eno polje nazaj.</div>
   </div>
   <button type="button" class="toggleSwitch ${state.bumping?'on':''}" role="switch" aria-checked="${state.bumping?'true':'false'}" aria-label="Izbijanje nasprotnikov" onclick="toggleBumping()"><span class="toggleKnob"></span></button>
  </div>
 </div>
 <div class="stickyActions"><button class="primary setupStart" onclick="beginGame()">ZAČNI IGRO</button></div>`;
}
function changeTeamCount(v){
 const n=Math.min(4,Math.max(2,Number(v)||2));
 const teams=state.teams.concat(state.hiddenTeams);
 while(teams.length<n)teams.push({name:`Ekipa ${teams.length+1}`,pos:0,members:[],presenterIndex:0});
 state.teams=teams.slice(0,n);
 state.hiddenTeams=teams.slice(n);
 save();render();
}
function changeGameLength(v){
 const n=Number(v);
 if(!VALID_GAME_LENGTHS.has(n))return;
 state.gameLength=n;
 state.teams.forEach(t=>t.pos=clamp(t.pos,0,finishPosition()));
 save();render();
}
function setRoundDuration(v){
 const n=Number(v);
 if(!VALID_DURATIONS.has(n))return;
 state.duration=n;save();render();
}
function toggleBumping(){state.bumping=!state.bumping;save();render()}
function renameTeam(i,v){state.teams[i].name=String(v).slice(0,40);save()}
function focusTeamMember(teamIndex,memberIndex){
 document.getElementById(`member-${teamIndex}-${memberIndex}`)?.focus();
}
function toggleTeamPlayers(teamIndex){
 const opening=setupOpenTeam!==teamIndex;
 setupOpenTeam=opening?teamIndex:null;
 if(opening&&!state.teams[teamIndex]?.members?.length){addTeamMember(teamIndex);return}
 render();
}
function memberInputKey(event,teamIndex,memberIndex){
 if(event.key!=='Enter')return;
 event.preventDefault();
 const members=state.teams[teamIndex]?.members||[];
 if(memberIndex<members.length-1)focusTeamMember(teamIndex,memberIndex+1);
 else if(members[memberIndex]?.trim()&&members.length<8)addTeamMember(teamIndex);
 else event.target?.blur?.();
}
function addTeamMember(teamIndex){
 const team=state.teams[teamIndex];if(!team)return;
 if(!Array.isArray(team.members))team.members=[];
 if(team.members.length>=8)return;
 team.members.push('');
 team.presenterIndex=clamp(team.presenterIndex,0,team.members.length-1);
 setupOpenTeam=teamIndex;
 save();render();
 focusTeamMember(teamIndex,team.members.length-1);
}
function renameTeamMember(teamIndex,memberIndex,value){
 const team=state.teams[teamIndex];
 if(!Array.isArray(team?.members)||!Number.isInteger(memberIndex)||memberIndex<0||memberIndex>=team.members.length)return;
 team.members[memberIndex]=String(value).slice(0,40);
 save();
}
function removeTeamMember(teamIndex,memberIndex){
 const team=state.teams[teamIndex];
 if(!team||!Array.isArray(team.members))return;
 team.members.splice(memberIndex,1);
 team.presenterIndex=team.members.length?clamp(team.presenterIndex,0,team.members.length-1):0;
 save();render();
}
function cleanTeamMembers(){
 state.hiddenTeams=[];
 state.teams.forEach((team,i)=>{
  team.name=team.name.trim()||`Ekipa ${i+1}`;
  team.members=Array.isArray(team.members)
   ?team.members.map(name=>String(name||'').trim().slice(0,40)).filter(Boolean).slice(0,8)
   :[];
  team.presenterIndex=team.members.length?clamp(team.presenterIndex,0,team.members.length-1):0;
 });
}
function resetRoundData(){
 state.current=0;
 state.teams.forEach(t=>{t.pos=0;t.presenterIndex=0});
 state.used={};
 state.challenge=null;
 state.roundDifficulty=null;
 state.openRound=false;
 state.openBag=[];
 state.termSwapUsed=false;
 state.stats=freshStats(state.teams.length);
 state.countdownEnd=null;
 state.timerEnd=null;
 state.remaining=null;
 state.lastMove=null;
 state.winner=null;
 state.undoResult=null;
 clearTimeout(undoExpiryTimer);
 moveAnimations=[];
 moveVisualPositions=null;
 moveAnimationRunning=false;
 moveAnimationHighlight=null;
 challengeTermSeen=false;
}
function beginGame(){
 pendingResumeScreen=null;
 cleanTeamMembers();
 resetRoundData();
 state.screen='board';save();render();
}
function replaySameTeams(){
 pendingResumeScreen=null;
 resetRoundData();
 state.screen='board';save();render();
}
function editCurrentSetup(){
 setupOpenTeam=null;
 pendingResumeScreen=null;
 resetRoundData();
 state.screen='setup';save();render();
}
