'use strict';
const ENDPOINT='https://qghsntgzxqjefisocxkr.supabase.co', PUBLIC_KEY='sb_publishable_dvgE8twO63oVOj3asr8a_A_f9b2vzur';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const channels={'chan-teamchat':'팀원 채팅','chan-ideas':'아이디어','chan-coding':'코딩','chan-making':'메이킹','chan-minutes':'회의록'};
const tabs={chat:['◫','팀 라운지'],scores:['▥','점수판'],shop:['◇','포인트 상점'],wallet:['▣','내 교환권'],saved:['☆','북마크']};
const items={
 palette:['◈','컬러 디렉터','다음 연습 작품의 두 가지 색을 직접 정해.',2],sample:['◎','나만의 음반','내 허밍으로 나선 작품 한 장을 출력해.',4],sound:['♫','사운드 셀렉터','다음 리허설의 시작 음원을 골라.',5],
 pick:['⚑','실험 우선 선택권','다음 모임의 실험을 먼저 골라.',0],lab:['⌁','아이디어 제작권','쉬는 시간 두 번 동안 장비를 예약해.',0],film:['▷','팀 영상 30초','내 실험을 팀 영상 한 코너로 소개해.',0]};
const commands={'/투표':'질문과 두 선택지로 채널 투표 열기','/추첨':'채널에 팀원 한 명 추첨 결과 남기기','/점수':'팀원별 기여·경고와 기록','/상점':'포인트 상점 열기','/보상':'누적 기여 보상 수령','/지갑':'내 교환권과 사용 내역','/북마크':'저장한 메시지','/회의':'첫 모임과 출석 기준','/주사위':'1~6 무작위 추첨','/도움':'전체 명령어'};
const read=(k,df)=>{try{return JSON.parse(localStorage.getItem(k))??df}catch{return df}};
const put=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const demoID='demo-crew';const home='chan-teamchat';const emojis=['👍','🎉','👀'];
function demoSeed(){
 const people=['나','기구팀','잉크팀','제어팀','음향팀'].map((name,i)=>({id:i?'sample'+i:demoID,name,manager:!i}));
 const msg=['첫 모임에서 GROOVE FORM 원판부터 점검하자!','파랑 → 주황 전환 시험지 준비할게. 50 mm 지점에서 색이 어떻게 변하는지 같이 보자.','좋아! 나는 EV3 회전각이랑 실제 종이 위치를 비교해볼게.'];
 const stamp=(m)=>new Date(Date.now()-60000*m).toISOString();
 return {people,messages:msg.map((body,i)=>({id:'msg'+i,room:home,author:people[i+1].id,body,created_at:stamp(17-i*4)})),reactions:[{message:'msg0',member:'sample2',emoji:'👍'}],scores:people.flatMap((p,i)=>Array.from({length:[6,8,5,3,2][i]},(_,j)=>({id:p.id+j,member:p.id,actor:demoID,delta:1,reason:['실험 기록 공유','장비 점검','원본 시연 자료 정리'][j%3],created_at:stamp(50+i*6+j)}))),orders:[]};
}
let cache=read('nb.demo.v1',null)||demoSeed(),state=cache, session=read('nb.auth.v1',null),me=demoID, demo=true,tab='chat',room=home,reply=null,query='',searchOpen=false,limit=60,busy=false,generation=0,refreshTask=null,toastTimer,botNote='',syncTimer;
const person=id=>state.people.find(p=>p.id===id)||{id,name:'팀원'};
const positive=id=>state.scores.filter(s=>s.member===id&&s.delta===1).length;
const negative=id=>state.scores.filter(s=>s.member===id&&s.delta===-1).length;
const balance=id=>positive(id)-state.orders.filter(x=>x.member===id).reduce((s,x)=>s+x.cost,0);
const qty=(id,key)=>Math.floor((positive(id)+(key==='lab'?3:0))/(key==='pick'?3:9))-state.orders.filter(x=>x.member===id&&x.item===key).length;
const storeKey=k=>'nb.crew.'+me+'.'+k;
function alertBox(s){$('toast').textContent=s;$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',3300)}
function modal(title,html){$('modalTitle').textContent=title;$('modalBody').innerHTML=html+'<p class="error" id="modalError" role="alert"></p>';if(!$('dlg').open)$('dlg').showModal()}
function closeModal(){$('dlg').close()}
function actionBtn(label,fn,val='',cls=''){return '<button class="'+cls+'" data-act="'+fn+'" data-val="'+esc(val)+'">'+label+'</button>'}
function who(id){let n=person(id);let i=Math.max(0,state.people.findIndex(x=>x.id===id));return '<span class="av c'+(i%5)+'">'+esc(n.name.slice(0,1))+'</span>'}
function time(s){return new Date(s).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false})}
const date=s=>new Date(s).toLocaleDateString('ko-KR',{month:'short',day:'numeric'});
function draft(){return read(storeKey('draft.'+room),'')}
function remember(){if($('input'))put(storeKey('draft.'+room),$('input').value)}
function go(v,id){remember();generation++;tab=v;if(id)room=id;reply=null;botNote='';query='';searchOpen=false;limit=60;$('side').classList.remove('open');draw();if(!demo)sync(true).catch(report)}
function report(e){const msg=e?.message||'다시 시도해 주세요.';if($('dlg').open&&$('modalError'))$('modalError').textContent=msg;else alertBox(msg)}
function bookmarks(){return read(storeKey('saved'),[])}
function showBody(m){
 const lines=m.body.split('\n');if(lines[0]!=='[팀 투표]'||lines.length!==4)return '<p>'+esc(m.body)+'</p>';
 const votes=state.reactions.filter(r=>r.message===m.id);
 return '<div class="poll"><small>TEAM POLL · 복수 선택</small><strong>'+esc(lines[1])+'</strong>'+[0,1].map(i=>actionBtn(emojis[i]+' '+esc(lines[i+2])+' · '+votes.filter(x=>x.emoji===emojis[i]).length,'react',m.id+'|'+emojis[i],votes.some(x=>x.member===me&&x.emoji===emojis[i])?'selected':'')).join('')+'</div>';
}
function pollForm(){
 modal('채널 투표 만들기','<form id="pollForm" class="formgrid"><label>질문<input id="pq" maxlength="180" required></label><label>선택지 A<input id="pa" maxlength="80" required></label><label>선택지 B<input id="pb" maxlength="80" required></label><button class="accent"># '+channels[room]+'에 투표 게시</button></form>');
 $('pollForm').onsubmit=async e=>{e.preventDefault();const a=['pq','pa','pb'].map(id=>$(id).value.trim());if(a.some(v=>!v)||a[1]===a[2]){report(Error('질문과 서로 다른 두 선택지를 입력해줘.'));return}
 await botPost('[팀 투표]\n'+a.join('\n'))};
}
async function botPost(body){const post={id:crypto.randomUUID(),author:me,room,body};await mutate(async()=>{if(demo)state.messages.push({...post,created_at:new Date().toISOString()});else await api('/rest/v1/nb_messages',{method:'POST',body:post});closeModal();remember();tab='chat';draw()},'채널에 게시했어.')}
function feedHtml(){
 const rows=state.messages.filter(m=>m.room===room&&(!query||(m.body+' '+person(m.author).name).toLowerCase().includes(query.toLowerCase()))).slice(-limit);
 return (state.messages.filter(x=>x.room===room).length>=limit?actionBtn('이전 메시지 더 보기','older'):'')+rows.map(m=>{
 const parent=state.messages.find(x=>x.id===m.reply),stars=bookmarks().some(x=>x.id===m.id);
 return '<article class="msg">'+who(m.author)+'<div class="msgbody"><span class="msgname">'+esc(person(m.author).name)+'</span><time title="'+esc(m.created_at)+'">'+date(m.created_at)+' · '+time(m.created_at)+'</time>'+(m.reply?'<div class="quote">'+esc(parent?parent.body:'이전 메시지에 답장')+'</div>':'')+showBody(m)+'<div class="msgops">'+actionBtn('답장','reply',m.id)+actionBtn(stars?'★':'☆','star',m.id,stars?'selected':'')+emojis.map(e=>{let all=state.reactions.filter(x=>x.message===m.id&&x.emoji===e);return actionBtn(e+(all.length?' '+all.length:''),'react',m.id+'|'+e,all.some(x=>x.member===me)?'selected':all.length?'has':'')}).join('')+'</div></div></article>'}).join('')+(rows.length?'':'<div class="empty">'+(query?'검색 결과가 없어.':'이 채널의 첫 메시지를 남겨봐.')+'</div>');
}
function chat(){return '<div class="panelhead"><h2><i>#</i> '+channels[room]+'</h2>'+actionBtn('검색','search')+'</div>'+(searchOpen?'<div class="full" style="padding-block:7px"><input id="search" placeholder="불러온 메시지 검색" aria-label="메시지 검색" value="'+esc(query)+'"></div>':'')+'<div class="feed" id="feed">'+feedHtml()+'</div><div class="composer">'+(reply?'<div class="quote">답장 · '+esc(reply.body.slice(0,50))+' '+actionBtn('×','unreply')+'</div>':'')+(botNote?'<div class="helper">N봇 · '+esc(botNote)+'</div>':'')+'<textarea id="input" maxlength="2000" placeholder="# '+channels[room]+'에 메시지 보내기" aria-label="메시지"></textarea><div class="composerfoot"><div>'+actionBtn('／','commands')+' <small>Shift + Enter 줄바꿈</small></div>'+actionBtn('전송','send','','send')+'</div></div>'}
function boardRows(short){const a=[...state.people].sort((a,b)=>positive(b.id)-positive(a.id)||a.name.localeCompare(b.name));return (short?a.slice(0,3):a).map((p,i)=>'<div class="person"><div class="identity"><span class="muted">'+String(i+1).padStart(2,'0')+'</span>'+who(p.id)+'<b>'+esc(p.name)+'</b></div><div><span class="score">+'+positive(p.id)+'</span>'+(!short?' <small class="neg">경고 '+negative(p.id)+'회</small>':'')+'</div></div>').join('')}
function scores(){return '<div class="panelhead"><h2>팀 점수판</h2>'+(person(me).manager?actionBtn('점수 기록','award','','accent'):'')+'</div><div class="full"><p class="helper">기여와 경고는 별도로 쌓여. 기여 1건마다 상점에서 쓸 수 있는 1P가 생겨.</p>'+boardRows(false)+'<h3>최근 점수 기록</h3>'+[...state.scores].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,30).map(s=>'<div class="ledger"><div><b>'+esc(person(s.member).name)+'</b><p class="reason">'+esc(s.reason)+'</p><small class="muted">'+date(s.created_at)+' · 기록 '+esc(person(s.actor).name)+'</small></div><b class="'+(s.delta===1?'score':'neg')+'">'+(s.delta===1?'+1':'−1')+'</b></div>').join('')+'</div>'}
function shop(){const cards=(free)=>Object.entries(items).filter(([k,v])=>!v[3]===free).map(([k,v])=>'<article class="ticket"><div class="art">'+v[0]+'</div><small>'+ (free?'MILESTONE':'CREW PASS')+'</small><h3>'+v[1]+'</h3><p>'+v[2]+'</p>'+actionBtn(free?(qty(me,k)>0?'보상 받기':({pick:'+3마다',lab:'+6 달성',film:'+9 달성'}[k])):(v[3]+'P · 교환'),'buy',k)+'</article>').join('');
 return '<div class="panelhead"><h2>포인트 상점</h2><b class="score">'+balance(me)+' P</b></div><div class="full"><p class="helper">팀 활동 전용 포인트로 교환해. 실제 결제는 없어.</p><h3>팀 활동 교환권</h3><div class="shopgrid">'+cards(false)+'</div><h3 id="rewards">누적 기여 보상</h3><p class="helper">9회 주기로 달성해. 포인트를 사용해도 기여 기록과 보상은 남아.</p><div class="shopgrid">'+cards(true)+'</div></div>'}
function wallet(){const a=state.orders.filter(o=>o.member===me).sort((a,b)=>b.created_at.localeCompare(a.created_at));return '<div class="panelhead"><h2>내 교환권</h2><b class="score">'+balance(me)+' P</b></div><div class="full">'+(a.map(o=>'<div class="ledger"><div><b>'+items[o.item]?.[1]+'</b><small class="muted">'+date(o.created_at)+' · '+(o.cost?o.cost+'P':'누적 보상')+'</small></div>'+(o.used_at?'<small class="muted">사용 완료</small>':actionBtn('사용하기','use',o.id))+'</div>').join('')||'<p class="empty">아직 교환한 티켓이 없어.</p>')+actionBtn('상점 보기','tab','shop')+'</div>'}
function saved(){const a=bookmarks();return '<div class="panelhead"><h2>내 북마크</h2></div><div class="full">'+(a.map(m=>'<div class="ledger"><div><small class="muted"># '+channels[m.room]+' · '+esc(m.name)+'</small><p class="reason">'+esc(m.body)+'</p></div>'+actionBtn('해제','star',m.id)+'</div>').join('')||'<div class="empty">메시지의 ☆를 눌러 이 기기에 보관해.</div>')+'</div>'}
function widgets(){return '<div class="widget"><div class="widgethead"><h2>기여 순위</h2>'+actionBtn('전체','tab','scores','iconbtn')+'</div>'+boardRows(true)+'</div><div class="widget rewardWidget"><div class="widgethead"><h2>내 포인트</h2><small>CREW WALLET</small></div><div class="balance">'+balance(me)+' <em>P</em></div><p>팀 활동으로 모은 포인트</p>'+actionBtn('상점 둘러보기','tab','shop')+'</div>'}
function draw(){
 $('title').textContent=$('trail').textContent=tabs[tab][1];$('hero').hidden=tab!=='chat';$('account').textContent=demo?'팀 로그인':person(me).name+' · 계정';
 $('nav').innerHTML=Object.entries(tabs).map(([k,v])=>actionBtn('<b>'+v[0]+'</b>'+v[1],'tab',k,tab===k?'active':'')).join('');
 $('channels').innerHTML=Object.entries(channels).map(([k,v])=>actionBtn('<b>#</b>'+v,'channel',k,tab==='chat'&&room===k?'active':'')).join('');
 $('content').innerHTML=({chat,scores,shop,wallet,saved})[tab]();$('widgets').innerHTML=widgets();if($('input')){$('input').value=draft();$('feed').scrollTop=$('feed').scrollHeight}
}
function commandSheet(){modal('봇 명령어','<div class="cmdlist">'+Object.entries(commands).map(([k,v])=>actionBtn(esc(k)+'　<span class="muted">'+esc(v)+'</span>','command',k)).join('')+'</div>')}
function runCmd(str){const cmd=str.trim();const map={'/점수':'scores','/상점':'shop','/보상':'shop','/지갑':'wallet','/북마크':'saved'};
 if(cmd==='/투표'){pollForm();return}
 if(cmd==='/추첨'){const team=state.people;const chosen=team[Math.floor(Math.random()*team.length)];botPost('🎲 팀원 추첨 · '+chosen.name);return}
 if(map[cmd]){go(map[cmd]);if(cmd==='/보상')$('rewards')?.scrollIntoView({block:'center'});return}
 if(cmd==='/도움'){commandSheet();return}
 if(!['/주사위','/회의'].includes(cmd)){alertBox('없는 명령어야. /도움 으로 목록을 열어봐.');return}
 const msg=cmd==='/회의'?'12월 17일 첫 모임 · 쉬는 시간 10분. 누적 결석 5일마다 경고 −1을 기록해.':'주사위 결과  '+(1+Math.floor(Math.random()*6));
 if(tab==='chat'){botNote=msg;draw()}else alertBox(msg);
}
async function api(path,{method='GET',body,token=session?.access_token,headers={}}={}){
 const res=await fetch(ENDPOINT+path,{method,headers:{apikey:PUBLIC_KEY,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',...headers},...(body?{body:JSON.stringify(body)}:{})});
 const str=await res.text();let data;try{data=JSON.parse(str)}catch{data=str}
 if(!res.ok){let err=new Error(data?.message||data?.msg||data?.error_description||'서버 응답 '+res.status);err.status=res.status;throw err}return data;
}
function saveSession(s){session=s?{...s,expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600)}:null;put('nb.auth.v1',session)}
async function tokenReady(){
 if(!session)throw Error('팀 계정에 로그인해줘.');
 if(session.expires_at*1000>Date.now()+60000)return;
 if(!refreshTask){let prev=session;refreshTask=api('/auth/v1/token?grant_type=refresh_token',{method:'POST',token:null,body:{refresh_token:prev.refresh_token}}).then(s=>{if(session===prev)saveSession(s)}).finally(()=>refreshTask=null)}
 await refreshTask;
}
async function fetchAll(table,sort){
 let arr=[],offset=0;for(;;){const chunk=await api('/rest/v1/'+table+'?select=*&order='+sort+'&offset='+offset+'&limit=200');arr.push(...chunk);if(chunk.length<200)return arr;offset+=chunk.length}
}
async function obtain(uid,channel,depth){
 await tokenReady();const people=await fetchAll('nb_members','id');
 if(!people.some(p=>p.id===uid))throw Error('계정은 확인됐어. 팀장이 팀원 명단에 등록하면 입장할 수 있어.');
 const [scores,orders,messages]=await Promise.all([fetchAll('nb_scores','id'),fetchAll('nb_orders','id'),api('/rest/v1/nb_messages?select=*&room=eq.'+channel+'&order=created_at.desc,id.desc&limit='+depth)]);
 let reactions=[];for(let i=0;i<messages.length;i+=40){const ids=messages.slice(i,i+40).map(m=>m.id).join(',');const chunk=await api('/rest/v1/nb_reactions?select=*&message=in.('+ids+')');reactions.push(...chunk)}
 return {people,scores,orders,messages:messages.reverse(),reactions}
}
let syncRequest=0;
async function sync(force=false){
 if(demo||document.hidden&&!force)return;
 const key=++syncRequest,ver=generation,uid=me;
 try{const result=await obtain(uid,room,limit);if(key!==syncRequest||ver!==generation||demo)return;
 $('status').textContent='팀 연결됨';if(JSON.stringify(result)===JSON.stringify(state))return;
 state=result;
 if(tab==='chat'&&$('feed')){
 const feed=$('feed'),atBottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<50,old=feed.scrollTop;
 feed.innerHTML=feedHtml();feed.scrollTop=atBottom?feed.scrollHeight:old;$('widgets').innerHTML=widgets();
 }else draw()
 }catch(e){if(key===syncRequest&&!demo){$('status').textContent='동기화 대기';if(e.status===401||e.message.includes('명단에 등록')){exitLive();alertBox('다시 로그인하거나 팀원 승인을 확인해줘.')}if(force)throw e}}
}
async function enterLive(){const result=await obtain(session.user.id,home,60);generation++;state=result;demo=false;me=session.user.id;room=home;tab='chat';reply=null;query='';botNote='';limit=60;$('status').textContent='팀 연결됨';draw();closeModal()}
function exitLive(){remember();$('content').replaceChildren();generation++;syncRequest++;saveSession(null);demo=true;state=cache;me=demoID;go('chat',home);$('status').textContent='체험 모드'}
function connect(signup=false){
 modal(signup?'팀 계정 만들기':'팀 라운지 로그인','<p class="helper">체험 모드의 샘플 대화와 포인트는 이 기기에만 저장돼. 로그인하면 팀의 실제 기록을 열어.</p><form class="formgrid" id="authForm"><label>이메일<input type="email" id="email" autocomplete="email" required></label><label>비밀번호<input id="password" type="password" autocomplete="'+(signup?'new-password':'current-password')+'" minlength="6" required></label><button class="accent">'+(signup?'계정 만들기':'로그인')+'</button></form><p class="helper">'+actionBtn(signup?'로그인으로':'회원가입','auth',signup?'in':'up')+' '+actionBtn('연결 가이드','guide')+'</p>');
 $('authForm').onsubmit=async e=>{e.preventDefault();let btn=e.target.querySelector('button');btn.disabled=true;try{
 const s=await api(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{method:'POST',token:null,body:{email:$('email').value.trim(),password:$('password').value}});
 if(!s.access_token){modal('이메일을 확인해줘','<p class="helper">가입한 주소의 확인 메일을 열고, 팀원 승인이 끝나면 로그인해.</p>'+actionBtn('로그인','auth'));return}
 saveSession(s);await enterLive();
 }catch(err){report(err)}finally{btn.disabled=false}}
}
function showGuide(){modal('Supabase 연결 가이드','<p class="helper">첨부한 NEXTBOT 프로젝트의 공개 연결 설정을 사용해. 새 팀 데이터는 nb_ 테이블에 보관해.</p><ol><li>프로젝트 관리자가 <a class="link" href="setup.sql" download>설치 SQL</a>을 SQL Editor에서 실행해.</li><li>팀원들은 이메일로 회원가입하고 확인 메일을 열어.</li><li>관리자가 Authentication의 사용자 UUID를 확인하고 SQL 마지막 줄 예시로 팀원 이름을 등록해. 팀장만 manager를 true로 지정해.</li><li>팀 로그인 후 다른 기기에서 같은 채널을 열어 확인해. 데이터는 5초마다 갱신돼.</li></ol><p class="helper">체험 모드에서는 모든 기능을 샘플 데이터로 시험할 수 있어.</p>')}
function award(){if(!person(me).manager)return;modal('팀 점수 기록','<form class="formgrid" id="scoreForm"><label>팀원<select id="target">'+state.people.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label><label>기록<select id="delta"><option value="1">+1 기여 · 1P 적립</option><option value="-1">−1 경고 · 결석 5일 누적</option></select></label><label>이유<textarea class="field" id="why" required maxlength="200"></textarea></label><small class="hint">출석부와 이전 기록을 확인해 같은 결석이나 기여는 한 번만 기록해.</small><button class="accent">기록하기</button></form>');
 let id=crypto.randomUUID();$('scoreForm').onsubmit=async e=>{e.preventDefault();const reason=$('why').value.trim();if(!reason)return;const row={id,member:$('target').value,actor:me,delta:Number($('delta').value),reason};await mutate(async()=>{if(demo){state.scores.push({...row,created_at:new Date().toISOString()})}else await api('/rest/v1/nb_scores',{method:'POST',body:row});closeModal()},'점수를 기록했어.')}
}
async function mutate(fn,message){
 if(busy)return;busy=true;try{if(!demo)await tokenReady();await fn();if(demo){put('nb.demo.v1',cache);draw()}else await sync(true);if(message)alertBox(message)}catch(e){report(e)}finally{busy=false}
}
function shopConfirm(key){
 const item=items[key];if(!item)return;const cost=item[3];if(cost&&balance(me)<cost){alertBox('포인트가 '+(cost-balance(me))+'P 더 필요해.');return}
 if(!cost&&qty(me,key)<=0){alertBox('아직 수령할 수 있는 누적 보상이 없어.');return}
 modal('교환권 받기','<h3>'+item[1]+'</h3><p class="helper">'+item[2]+'</p><p class="helper">'+(cost?'사용 '+cost+'P · 교환 후 '+(balance(me)-cost)+'P':'누적 기여로 획득 · 차감 0P')+'</p><button id="confirmBuy" class="accent">교환 확정</button>');
 const id=crypto.randomUUID();$('confirmBuy').onclick=()=>mutate(async()=>{if(demo){if(cost?balance(me)<cost:qty(me,key)<=0)throw Error('다시 확인해줘.');state.orders.push({id,member:me,item:key,cost,created_at:new Date().toISOString()})}else await api('/rest/v1/rpc/nb_buy',{method:'POST',body:{product:key,request_id:id}});closeModal()},'내 교환권에 추가했어.')
}
function useConfirm(id){const o=state.orders.find(x=>x.id===id&&x.member===me&&!x.used_at);if(!o)return;modal('교환권 사용','<p class="helper">'+items[o.item][1]+'을 지금 사용한 것으로 기록할까?</p><button class="accent" id="confirmUse">사용 완료</button>');$('confirmUse').onclick=()=>mutate(async()=>{if(demo)o.used_at=new Date().toISOString();else await api('/rest/v1/rpc/nb_use',{method:'POST',body:{ticket:id}});closeModal()},'사용을 기록했어.')}
let retryMsg=null;
async function send(){
 const input=$('input');if(!input||busy)return;const body=input.value.trim();if(!body)return;
 if(body.startsWith('/')){input.value='';remember();runCmd(body);return}
 const signature=JSON.stringify([me,room,body,reply?.id]);const id=retryMsg?.signature===signature?retryMsg.id:crypto.randomUUID();retryMsg={signature,id};
 const row={id,author:me,room,body,reply:reply?.id||null};await mutate(async()=>{if(demo)state.messages.push({...row,created_at:new Date().toISOString()});else try{await api('/rest/v1/nb_messages',{method:'POST',body:row})}catch(e){if(e.status!==409)throw e;const q=await api('/rest/v1/nb_messages?id=eq.'+id+'&select=author');if(q?.[0]?.author!==me)throw e}
 retryMsg=null;if(room===row.room&&input.value.trim()===body){input.value='';put(storeKey('draft.'+row.room),'');reply=null;botNote='';draw()}
 });
}
function react(value){let [message,emoji]=value.split('|');let existing=state.reactions.find(x=>x.message===message&&x.emoji===emoji&&x.member===me);let r={message,member:me,emoji};mutate(async()=>{if(demo){if(existing)state.reactions=state.reactions.filter(x=>x!==existing);else state.reactions.push(r)}else if(existing){await api('/rest/v1/nb_reactions?message=eq.'+message+'&member=eq.'+me+'&emoji=eq.'+encodeURIComponent(emoji),{method:'DELETE'})}else await api('/rest/v1/nb_reactions',{method:'POST',body:r})})}
function star(id){let list=bookmarks();if(list.some(x=>x.id===id))list=list.filter(x=>x.id!==id);else{const m=state.messages.find(x=>x.id===id);if(!m)return;list.push({...m,name:person(m.author).name})}put(storeKey('saved'),list);remember();draw()}
function account(){if(demo)connect();else modal('내 계정','<h3>'+esc(person(me).name)+'</h3><p class="helper">'+esc(session.user.email)+'</p>'+actionBtn('로그아웃','out'))}
document.addEventListener('click',e=>{const btn=e.target.closest('[data-act]');if(!btn)return;const v=btn.dataset.val;switch(btn.dataset.act){
 case 'tab':go(v);break;case 'channel':go('chat',v);break;case 'send':send();break;case 'commands':commandSheet();break;case 'command':closeModal();runCmd(v);break;
 case 'search':remember();searchOpen=!searchOpen;query='';draw();$('search')?.focus();break;case 'older':limit+=60;draw();if(!demo)sync(true).catch(report);break;
 case 'reply':remember();reply=state.messages.find(m=>m.id===v);draw();$('input').focus();break;case 'unreply':remember();reply=null;draw();break;
 case 'react':react(v);break;case 'star':star(v);break;case 'award':award();break;case 'buy':shopConfirm(v);break;case 'use':useConfirm(v);break;
 case 'auth':connect(v==='up');break;case 'guide':showGuide();break;case 'out':{const token=session?.access_token;exitLive();closeModal();if(token)api('/auth/v1/logout',{method:'POST',token}).catch(()=>{});break}
}});
document.addEventListener('input',e=>{if(e.target.id==='input')remember();if(e.target.id==='search'){query=e.target.value;$('feed').innerHTML=feedHtml()}});
document.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.target.id==='input'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();commandSheet()}if(e.key==='Escape')$('side').classList.remove('open')});
$('account').onclick=account;$('cmd').onclick=commandSheet;$('dismiss').onclick=closeModal;$('menu').onclick=()=>$('side').classList.toggle('open');$('guide').onclick=showGuide;
draw();if(session)enterLive().catch(e=>{alertBox(e.message);$('status').textContent='체험 모드'});setInterval(()=>sync().catch(()=>{}),5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync().catch(()=>{})});
