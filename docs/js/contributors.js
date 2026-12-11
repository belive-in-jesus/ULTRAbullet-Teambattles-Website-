(()=>{
  "use strict";
  const $=id=>document.getElementById(id);
  const state={all:[],query:"",sort:"contribution_points",page:1,pageSize:50};
  const number=value=>Number(value||0).toLocaleString(undefined,{maximumFractionDigits:1});
  const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  const formatDate=value=>{
    if(value===null||value===undefined||value==="")return "—";
    const date=new Date(Number(value));
    return Number.isNaN(date.getTime())?"—":date.toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"});
  };
  const playerProfileUrl=id=>"./profile.html?type=player&id="+encodeURIComponent(String(id||""));
  const teamProfileUrl=id=>"./profile.html?type=team&id="+encodeURIComponent(String(id||""));
  function playerLink(row){
    const name=escapeHtml(row.name||row.lichess_id||"Unknown player");
    if(row.profile_available&&row.player_id)return '<a class="contributor-player-name" href="'+escapeHtml(playerProfileUrl(row.player_id))+'">'+name+'</a>';
    if(row.lichess_id)return '<a class="contributor-player-name" href="https://lichess.org/@/'+encodeURIComponent(String(row.lichess_id))+'" target="_blank" rel="noopener noreferrer">'+name+'</a>';
    return '<span class="contributor-player-name">'+name+'</span>';
  }
  function renderSummary(summary){
    $("summary-contributors").textContent=number(summary.contributors_count);
    $("summary-points").textContent=number(summary.total_contribution_points);
    $("summary-appearances").textContent=number(summary.battle_appearances_count);
    $("summary-teams").textContent=number(summary.teams_covered_count);
  }
  function renderPodium(){
    const rows=state.all.slice(0,3);
    if(!rows.length){$("contributors-podium").innerHTML='<div class="empty">There are no player contribution records in this data update.</div>';return;}
    $("contributors-podium").innerHTML=rows.map((row,index)=>
      '<article class="podium-card ctb-podium-card" data-place="'+(index+1)+'"><div class="podium-rank"><span class="medal">'+(index+1)+'</span><span>'+(index===0?"Leader":index===1?"Runner-up":"Third place")+'</span></div>'+
      '<div class="podium-name">'+playerLink(row)+'</div><div class="podium-value num">'+number(row.contribution_points)+'<small>pts</small></div>'+
      '<div class="podium-sub num">'+number(row.battles_listed)+' battles · '+number(row.teams_count)+(Number(row.teams_count)===1?' team':' teams')+'</div></article>'
    ).join("");
  }
  function sortedRows(){
    const query=state.query.trim().toLocaleLowerCase();
    const rows=state.all.filter(row=>!query
      ||String(row.name||"").toLocaleLowerCase().includes(query)
      ||String(row.lichess_id||"").toLocaleLowerCase().includes(query)
      ||(row.teams||[]).some(team=>String(team.name||"").toLocaleLowerCase().includes(query)));
    rows.sort((a,b)=>{
      const delta=(Number(b[state.sort])||0)-(Number(a[state.sort])||0);
      return delta||(Number(b.contribution_points)||0)-(Number(a.contribution_points)||0)
        ||(Number(b.battles_listed)||0)-(Number(a.battles_listed)||0)
        ||String(a.name||"").localeCompare(String(b.name||""));
    });
    return rows;
  }
  function renderRows(){
    const rows=sortedRows(),pages=Math.max(1,Math.ceil(rows.length/state.pageSize));
    state.page=Math.min(Math.max(1,state.page),pages);
    const start=(state.page-1)*state.pageSize,pageRows=rows.slice(start,start+state.pageSize);
    $("contributors-count").textContent=number(rows.length)+" entries";
    $("contributors-range").textContent=rows.length?"Showing "+number(start+1)+"–"+number(Math.min(start+pageRows.length,rows.length))+" of "+number(rows.length)+" contributors":"No contributors match this search.";
    $("contributors-page").textContent="Page "+state.page+" of "+pages;
    $("contributors-prev").disabled=state.page<=1;$("contributors-next").disabled=state.page>=pages;
    if(!pageRows.length){$("contributors-rows").innerHTML='<tr><td colspan="7" class="empty">No contributors match your search. Try a different player or team name.</td></tr>';return;}
    $("contributors-rows").innerHTML=pageRows.map(row=>{
      const teamRows=(row.teams||[]).map(team=>'<li><a href="'+escapeHtml(teamProfileUrl(team.id))+'">'+escapeHtml(team.name||team.id)+'</a><span>'+number(team.contribution_points)+' pts</span></li>').join("");
      const teamCell='<details class="contributor-team-details"><summary>'+number(row.teams_count)+(Number(row.teams_count)===1?' team':' teams')+'</summary><ul>'+teamRows+'</ul></details>';
      return '<tr'+(row.rank<=3?' data-top="'+Number(row.rank)+'"':'')+'><td class="pos">'+number(row.rank)+'</td>'+
        '<td class="name l">'+playerLink(row)+(row.profile_available?'':'<small class="contributor-player-note">Lichess profile ↗</small>')+'</td>'+
        '<td class="main num">'+number(row.contribution_points)+'</td><td class="num">'+number(row.battles_listed)+'</td>'+
        '<td class="num ctb-teams hide-sm">'+teamCell+'</td><td class="num hide-sm">'+number(row.avg_contribution)+'</td><td class="hide-sm">'+formatDate(row.last_seen)+'</td></tr>';
    }).join("");
  }
  function showError(error){
    console.error("Contributor leaderboard could not be loaded:",error);
    $("contributors-updated").textContent="Player data not ready";
    $("contributors-podium").innerHTML='<div class="empty">The player contribution list is not ready yet. Please check again after the next data update.</div>';
    $("contributors-rows").innerHTML='<tr><td colspan="7" class="empty">The player contribution list is not ready yet. It will appear after the next data update.</td></tr>';
    $("contributors-range").textContent="Player contribution list not ready";$("contributors-count").textContent="— entries";
  }
  async function init(){
    try{
      const response=await fetch("./data/contributors.json",{cache:"no-cache"});
      if(!response.ok)throw new Error("Could not load contributor index ("+response.status+").");
      const payload=await response.json();
      state.all=Array.isArray(payload.contributors)?payload.contributors:[];
      renderSummary(payload.summary||{});renderPodium();
      const updated=payload.generated_at?new Date(payload.generated_at):null;
      $("contributors-updated").textContent=updated&&!Number.isNaN(updated.getTime())?"Contribution data updated "+updated.toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}):"All-time contribution data";
      try{
        const metaResponse=await fetch("./data/meta.json",{cache:"no-cache"});
        if(!metaResponse.ok)throw new Error("Data coverage details are not available.");
        const meta=await metaResponse.json();
        const covered=Number(meta.teams_with_member_data_count);
        const total=Number(meta.teams_count);
        if(!Number.isFinite(covered)||!Number.isFinite(total)||total<1)throw new Error("Data coverage details are incomplete.");
        const percent=Math.round(covered/total*100);
        $("contributors-coverage-note").textContent="Historical player lists are available for "+number(covered)+" of "+number(total)+" teams ("+percent+"%). These lists only show players recorded in past team results; they are not full team rosters.";
      }catch(coverageError){
        $("contributors-coverage-note").textContent="The number of teams with historical player lists is not available right now. These lists show players recorded in past team results, not every team member.";
      }
      renderRows();
    }catch(error){showError(error);}
  }
  $("contributor-search").addEventListener("input",event=>{state.query=event.target.value;state.page=1;renderRows();});
  $("contributor-sort").addEventListener("change",event=>{state.sort=event.target.value;state.page=1;renderRows();});
  $("contributor-page-size").addEventListener("change",event=>{state.pageSize=Math.max(1,Number(event.target.value)||50);state.page=1;renderRows();});
  $("contributors-prev").addEventListener("click",()=>{state.page=Math.max(1,state.page-1);renderRows();});
  $("contributors-next").addEventListener("click",()=>{state.page++;renderRows();});
  init();
})();
