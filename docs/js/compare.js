(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const state={kind:params.get("type")==="team"?"team":"player",a:params.get("a")||"",b:params.get("b")||""};
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt=value=>value==null||!Number.isFinite(Number(value))?"—":Number(value).toLocaleString(undefined,{maximumFractionDigits:1});
  const bucket=id=>String(id).trim().toLowerCase().replace(/[^a-z0-9]/g,"_")[0]||"_";
  const normalize=id=>String(id||"").trim().toLowerCase();
  const dataPath=()=>state.kind==="team"?"teams":"players";
  async function load(path){const response=await fetch(path,{cache:"no-cache"});if(!response.ok)throw new Error("Could not load "+path+" ("+response.status+")");return response.json();}
  async function loadCompetitor(id){
    const key=normalize(id);if(!key)throw new Error("Enter both team IDs or player usernames.");
    const kind=dataPath();
    const index=await load("./data/profiles/index/"+kind+"-"+bucket(key)+".json");
    const entry=index[key];if(!entry)throw new Error("No "+state.kind+" profile found for “"+id+"”. Check the exact ID.");
    const shard=await load("./data/"+entry.profile_file);
    const profile=shard&&shard[entry.profile_key];
    if(!profile||!Array.isArray(profile.history))throw new Error("Battle history is not available for "+id+".");
    return {entry,history:profile.history,name:state.kind==="team"?(entry.team_name||entry.name||id):(entry.username||entry.name||id),id:key};
  }
  function piCard(comp,side){
    const row=comp.entry;
    const head='<article class="cmp-pi-card" data-side="'+side+'"><h3><i aria-hidden="true"></i>'+esc(comp.name)+'</h3>';
    if(row.performance_index==null)return head+'<strong class="num">—</strong><small>PI not available yet</small><p>The index will appear after the next data update.</p></article>';
    const eligible=Boolean(row.performance_index_eligible)&&row.performance_index_rank!=null;
    const width=Math.max(0,Math.min(100,Number(row.performance_index)||0));
    return head+'<strong class="num">'+fmt(row.performance_index)+'</strong><span class="cmp-pi-bar" aria-hidden="true"><span style="width:'+width+'%"></span></span><small>'+(eligible?"PI rank #"+esc(row.performance_index_rank):"Not ranked yet")+' · '+esc(row.performance_index_battles||0)+' counted battles</small></article>';
  }
  function renderPiHistory(a,b){
    const rows=window.UBTCompareCore.comparePerformanceIndexHistories(
      a.entry.performance_index_history,
      b.entry.performance_index_history
    );
    $("pi-history-name-a").textContent=a.name;
    $("pi-history-name-b").textContent=b.name;
    if(!rows.length){
      $("compare-pi-history").innerHTML='<tr><td colspan="3" class="empty">Past PI data will appear after the next full data update.</td></tr>';
      return;
    }
    const cell=value=>{
      if(!value)return '<span class="cmp-missing">—</span>';
      const rank=value.careerRank==null?"—":"#"+fmt(value.careerRank);
      const seasonal=value.seasonPI==null?"—":fmt(value.seasonPI);
      return '<div class="cmp-cell"><strong class="num">'+fmt(value.careerPI)+'</strong><span class="num">Rank '+rank+' · Season PI '+seasonal+'</span><small class="num">'+fmt(value.careerBattles)+' career / '+fmt(value.seasonBattles)+' season battles</small></div>';
    };
    $("compare-pi-history").innerHTML=rows.map(row=>
      '<tr><td class="l cmp-season">Season '+row.season+'</td><td class="l">'+cell(row.a)+'</td><td class="l">'+cell(row.b)+'</td></tr>'
    ).join("");
  }

  function render(a,b){
    const summary=window.UBTCompareCore.compareHistories(a.history,b.history);
    const {common,winsA,winsB,draws,pointsA,pointsB,rankWinsA,rankWinsB}=summary;
    $("compare-identities").innerHTML=[a,b].map((comp,index)=>{
      const url=state.kind==="team"?"https://lichess.org/team/":"https://lichess.org/@/";
      return '<article class="cmp-identity" data-side="'+(index?"b":"a")+'"><span class="cmp-side-label"><i aria-hidden="true"></i>Side '+(index?"B":"A")+' · '+esc(state.kind==="team"?"Team":"Player")+'</span><strong>'+esc(comp.name)+'</strong>'+(String(comp.name).toLowerCase()!==comp.id?'<span class="cmp-id">'+esc(comp.id)+'</span>':'')+'<span class="cmp-links"><a href="./profile.html?type='+state.kind+'&id='+encodeURIComponent(comp.id)+'">Profile →</a><a href="'+url+encodeURIComponent(comp.id)+'" target="_blank" rel="noopener noreferrer">Lichess ↗</a></span></article>';
    }).join('<span class="cmp-vs" aria-hidden="true">vs</span>');
    $("compare-summary").innerHTML=[
      ["Shared battles",common.length],
      [a.name+" battle wins",winsA],
      [b.name+" battle wins",winsB],
      ["Draws",draws]
    ].map(([label,value])=>'<div class="cmp-metric"><div class="status-label">'+esc(label)+'</div><div class="status-value num">'+fmt(value)+'</div></div>').join("");
    $("compare-pi").innerHTML=piCard(a,"a")+piCard(b,"b");
    renderPiHistory(a,b);
    $("compare-name-a").textContent=a.name;$("compare-name-b").textContent=b.name;
    $("shared-count").textContent=common.length+" shared";
    $("shared-battles").innerHTML=common.length?common.slice(0,100).map(row=>{
      const sa=row.a.score==null?NaN:Number(row.a.score),sb=row.b.score==null?NaN:Number(row.b.score);
      const result=!Number.isFinite(sa)||!Number.isFinite(sb)
        ?'<span class="cmp-draw">Score unavailable</span>'
        :sa>sb?'<span class="cmp-result" data-side="a">'+esc(a.name)+' won</span>':sb>sa?'<span class="cmp-result" data-side="b">'+esc(b.name)+' won</span>':'<span class="cmp-draw">Draw</span>';
      const battle=String(row.a.name||row.b.name||"ULTRAbullet Team Battle");
      const link=row.a.id?"https://lichess.org/tournament/"+encodeURIComponent(row.a.id):"#";
      const date=row.a.startsAt?new Date(Number(row.a.startsAt)).toLocaleDateString():"—";
      return '<tr><td class="l cmp-battle"><a href="'+link+'" target="_blank" rel="noopener noreferrer">'+esc(battle)+'</a></td><td class="l hide-sm">'+esc(date)+'</td><td class="num">'+fmt(sa)+' · #'+fmt(row.a.rank)+'</td><td class="num">'+fmt(sb)+' · #'+fmt(row.b.rank)+'</td><td class="l">'+result+'</td></tr>';
    }).join(""):'<tr><td colspan="5" class="empty">These teams or players have no shared battles in the archive.</td></tr>';
    $("compare-results").classList.remove("hidden");
    $("compare-message").textContent="Done · "+common.length+" shared battle(s) found. Score totals: "+fmt(pointsA)+" vs "+fmt(pointsB)+" from "+summary.comparableScoreBattles+" comparable battles. Higher places: "+rankWinsA+" vs "+rankWinsB+" from "+summary.comparableRankBattles+" battles with rank data.";
  }
  async function compare(){
    $("compare-message").textContent="Loading profiles and finding shared battles…";
    $("compare-results").classList.add("hidden");
    try{
      const aId=$("compare-a").value.trim(),bId=$("compare-b").value.trim();
      if(normalize(aId)===normalize(bId))throw new Error("Choose two different teams or players.");
      const [a,b]=await Promise.all([loadCompetitor(aId),loadCompetitor(bId)]);
      render(a,b);
    }catch(error){$("compare-message").textContent=error.message||"The comparison could not be loaded.";}
  }
  document.querySelectorAll("[data-kind]").forEach(button=>button.addEventListener("click",()=>{
    state.kind=button.dataset.kind;
    document.querySelectorAll("[data-kind]").forEach(item=>{const active=item===button;item.classList.toggle("active",active);item.setAttribute("aria-pressed",String(active));});
    $("compare-results").classList.add("hidden");
    $("compare-message").textContent="Selection changed. Enter two "+(state.kind==="team"?"team IDs":"Lichess usernames")+".";
  }));
  document.querySelectorAll("[data-kind]").forEach(item=>{
    const active=item.dataset.kind===state.kind;
    item.classList.toggle("active",active);
    item.setAttribute("aria-pressed",String(active));
  });
  $("compare-a").value=state.a;
  $("compare-b").value=state.b;
  $("compare-form").addEventListener("submit",event=>{event.preventDefault();compare();});
  if(state.a&&state.b)compare();
  else if(state.a){$("compare-message").textContent="The first team or player is filled in. Enter the second one."; $("compare-b").focus();}
})();
