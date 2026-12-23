(() => {
  const $ = (id) => document.getElementById(id);
  const screens = ["title-screen", "world-screen", "overview-screen"];
  const showScreen = (id) => screens.forEach(s => $(s).classList.toggle("hidden", s !== id));
  const modal = $("modal-backdrop");
  const pause = $("pause-overlay");
  const settings = $("settings-overlay");
  let gameActive = false;
  let currentBuilding = null;
  let collected = new Set();
  let player = {x: 0, y: 0};
  let keys = {};
  let lastTime = 0;
  let animationId = null;
  let reducedMotion = false;

  const buildings = [
    {id:"altar",name:"THE ANCIENT ALTAR",x:0,y:0,color:"#b48e59",kind:"altar",desc:"Four empty rune slots wait beneath a layer of dust. Explore the workshop, library, guild hall, and records room to find the fragments."},
    {id:"workshop",name:"THE WORKSHOP",x:-255,y:-80,color:"#b77d4c",kind:"workshop",desc:"A place for mechanisms, prototypes, and ideas that refused to stay on paper."},
    {id:"library",name:"THE LIBRARY",x:250,y:-135,color:"#7f9a91",kind:"library",desc:"Notes, tools, and technical skills gathered along the way."},
    {id:"guild",name:"THE GUILD HALL",x:-245,y:210,color:"#8a8db0",kind:"guild",desc:"Teams, leadership, and the people who make ambitious builds possible."},
    {id:"records",name:"THE HALL OF RECORDS",x:260,y:210,color:"#c0a46d",kind:"records",desc:"Milestones, awards, training, and a few hard-earned lessons."}
  ];
  const canvas = $("world"), ctx = canvas.getContext("2d");
  const world = {w:1100,h:700,scale:1,camX:0,camY:0};
  function resizeCanvas(){const r=canvas.getBoundingClientRect();canvas.width=Math.max(1,Math.floor(r.width*devicePixelRatio));canvas.height=Math.max(1,Math.floor(r.height*devicePixelRatio));ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);}
  window.addEventListener("resize",resizeCanvas); resizeCanvas();

  function startWorld(){showScreen("world-screen");gameActive=true;player={x:0,y:120};$("quest-status").textContent=`RUNE FRAGMENTS ${collected.size} / 4`;if(animationId)cancelAnimationFrame(animationId);lastTime=0;animationId=requestAnimationFrame(loop);}
  function openOverview(){gameActive=false;if(animationId)cancelAnimationFrame(animationId);showScreen("overview-screen");window.scrollTo(0,0);}
  function closeModal(){modal.classList.add("hidden");currentBuilding=null;}
  function showModal(b){
    currentBuilding=b; $("modal-kicker").textContent=b.id==="altar"?"A SMALL MYSTERY":"LOCATION DISCOVERED";
    $("modal-title").textContent=b.name; let extra="";
    if(b.id==="workshop")extra="<p><strong>Personal Robotic Desk Assistant</strong><br>Explore the multi-joint arm, Fin Ray gripper, planetary gearbox, and embedded control system.</p><p><strong>FIRST Robotics Team 2854</strong><br>Mechanical assemblies, dual-game-piece intake, fabrication, and integration.</p>";
    if(b.id==="library")extra="<p><strong>Technical toolkit</strong><br>Mechanical CAD, manufacturing, simulation, embedded systems, and programming.</p><p><strong>Education</strong><br>B.S. Robotics Engineering, University of California, Santa Cruz (2026–2030).</p>";
    if(b.id==="guild")extra="<p><strong>Teamwork and leadership</strong><br>Design Lead for FIRST Robotics Team 2854, plus experience coordinating a five-intern team and teaching swimmers across age groups.</p><p><strong>Current team</strong><br>UCSC Formula Slug Racing, Aerodynamics Subsystem.</p>";
    if(b.id==="records")extra="<p><strong>Recognition</strong><br>FIRST Robotics Engineering Inspiration Award and Quality Award. Regional win and qualification for the 2024 FIRST Championship.</p><p><strong>Training</strong><br>Onshape Fundamentals, UCSC CNC and laser cutter safety, Harvard CS50x, and Anthropic Academy certifications.</p>";
    if(b.id==="altar")extra=`<p>${b.desc}</p><p>Fragments found: <strong>${collected.size} / 4</strong>. The quest is optional. Every portfolio section remains open without completing it.</p>`;
    $("modal-body").innerHTML=extra||`<p>${b.desc}</p>`;
    $("modal-action").textContent=b.id==="altar"?(collected.size===4?"RESTORE THE ALTAR":"VIEW PORTFOLIO"):"EXPLORE THIS SECTION";
    $("modal-action").onclick=()=>{if(b.id==="altar"&&collected.size===4){$("modal-title").textContent="THE WORKSHOP REMEMBERS";$("modal-body").innerHTML="<p>The four fragments glow together. A small golden crest appears above the altar. You restored the workshop.</p><p>Thanks for exploring. The full portfolio is always available from the menu.</p>";$("modal-action").textContent="OPEN PORTFOLIO";$("modal-action").onclick=openOverview;}else{if(b.id!=="altar"&&!collected.has(b.id)){collected.add(b.id);$("quest-status").textContent=`RUNE FRAGMENTS ${collected.size} / 4`;}openOverview();}};
    $("modal-secondary").onclick=closeModal;modal.classList.remove("hidden");
  }
  function nearestBuilding(){let nearest=null,dist=Infinity;for(const b of buildings){const d=Math.hypot(player.x-b.x,player.y-b.y);if(d<75&&d<dist){nearest=b;dist=d;}}return nearest;}
  function interact(){const b=nearestBuilding();if(b)showModal(b);}
  function drawTree(x,y,s=1){ctx.fillStyle="#132b2b";ctx.fillRect(x-7*s,y-4*s,14*s,42*s);ctx.fillStyle="#1b3935";ctx.fillRect(x-25*s,y-38*s,50*s,37*s);ctx.fillRect(x-17*s,y-55*s,34*s,25*s);ctx.fillStyle="#25443b";ctx.fillRect(x-18*s,y-35*s,10*s,10*s);ctx.fillRect(x+9*s,y-49*s,9*s,9*s);}
  function drawBuilding(b){const x=b.x,y=b.y;ctx.fillStyle="#101a20";ctx.fillRect(x-57,y-22,114,75);ctx.fillStyle="#38463e";ctx.fillRect(x-52,y-67,104,57);ctx.fillStyle=b.color;ctx.fillRect(x-58,y-74,116,12);ctx.fillStyle="#202b2c";ctx.fillRect(x-14,y+5,28,48);ctx.fillStyle="#e2bd77";ctx.fillRect(x-39,y-47,15,17);ctx.fillRect(x+24,y-47,15,17);ctx.fillStyle="#d4b678";ctx.fillRect(x-4,y+17,8,8);ctx.fillStyle="#d9d3b9";ctx.font="10px monospace";ctx.textAlign="center";ctx.fillText(b.name,x,y+70);}
  function drawPlayer(){const x=player.x,y=player.y;ctx.fillStyle="#0d171c";ctx.fillRect(x-10,y-3,20,22);ctx.fillStyle="#c5a06e";ctx.fillRect(x-7,y-23,14,15);ctx.fillStyle="#314a4b";ctx.fillRect(x-9,y-8,18,19);ctx.fillStyle="#d8c18b";ctx.fillRect(x-3,y-18,3,3);ctx.fillRect(x+4,y-18,3,3);ctx.fillStyle="#182128";ctx.fillRect(x-8,y+10,6,10);ctx.fillRect(x+3,y+10,6,10);}
  function render(){const cw=canvas.clientWidth,ch=canvas.clientHeight;ctx.clearRect(0,0,cw,ch);const scale=Math.min(cw/950,ch/620);const ox=(cw-950*scale)/2,oy=(ch-620*scale)/2;ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);
    const camX=player.x-475,camY=player.y-310;ctx.translate(-camX,-camY);
    ctx.fillStyle="#1c3433";ctx.fillRect(-2000,-2000,4000,4000);
    // Pixel-grid ground and worn paths
    for(let x=-1000;x<2000;x+=48)for(let y=-1000;y<1600;y+=48){ctx.fillStyle=((x/48+y/48)%3===0)?"#203a35":"#1d3532";ctx.fillRect(x,y,44,44);}
    ctx.fillStyle="#39483a";ctx.fillRect(-80,-15,160,300);ctx.fillRect(-310,-18,620,45);ctx.fillRect(-300,160,600,38);
    ctx.fillStyle="#46513d";ctx.fillRect(-28,-15,56,300);ctx.fillRect(-310,-2,620,14);ctx.fillRect(-300,175,600,10);
    // trees
    for(let i=0;i<35;i++){let x=((i*173)%1500)-700,y=((i*251)%1200)-500;if(Math.abs(x)<350&&Math.abs(y)<310)continue;drawTree(x,y,0.8+(i%3)*.18);}
    // ambient lanterns
    for(const [x,y] of [[-100,-30],[105,-30],[-115,145],[130,150],[-360,15],[360,20]]){ctx.fillStyle="#d4ad68";ctx.fillRect(x-3,y-3,7,7);ctx.fillStyle="rgba(218,176,102,.13)";ctx.beginPath();ctx.arc(x,y,28,0,Math.PI*2);ctx.fill();}
    buildings.forEach(drawBuilding);drawPlayer();
    // fog bands
    ctx.fillStyle="rgba(177,196,181,.045)";ctx.fillRect(camX-100,camY+80,1150,70);ctx.fillRect(camX-100,camY+380,1150,85);
    ctx.restore();
    const b=nearestBuilding();$("interaction-prompt").classList.toggle("hidden",!b);if(b)$("interaction-prompt").textContent="PRESS E TO ENTER · "+b.name;
  }
  function loop(t){if(!gameActive)return;const dt=Math.min((t-lastTime)/1000||0,.04);lastTime=t;const speed=175*dt;let dx=0,dy=0;if(keys.ArrowUp||keys.w)dy-=1;if(keys.ArrowDown||keys.s)dy+=1;if(keys.ArrowLeft||keys.a)dx-=1;if(keys.ArrowRight||keys.d)dx+=1;if(dx||dy){const l=Math.hypot(dx,dy);player.x+=dx/l*speed;player.y+=dy/l*speed;}render();animationId=requestAnimationFrame(loop);}
  window.addEventListener("keydown",e=>{if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.preventDefault();keys[e.key]=true;if(e.key.toLowerCase()==="e"&&gameActive&&!modal.classList.contains("hidden"))return;else if(e.key.toLowerCase()==="e"&&gameActive)interact();if(e.key==="Escape"){if(!settings.classList.contains("hidden"))settings.classList.add("hidden");else if(!modal.classList.contains("hidden"))closeModal();else if(!pause.classList.contains("hidden"))pause.classList.add("hidden");else if(gameActive)pause.classList.remove("hidden");else if(!$("overview-screen").classList.contains("hidden"))startWorld();else if(!$("title-screen").classList.contains("hidden"))openOverview();}});
  window.addEventListener("keyup",e=>keys[e.key]=false);
  $("enter-world").onclick=startWorld;$("open-overview-title").onclick=openOverview;$("hud-overview").onclick=openOverview;$("pause-overview").onclick=()=>{pause.classList.add("hidden");openOverview();};$("return-world").onclick=startWorld;$("overview-home").onclick=e=>{e.preventDefault();showScreen("title-screen");};$("hud-title").onclick=e=>{e.preventDefault();showScreen("title-screen");gameActive=false;};
  $("pause-button").onclick=()=>pause.classList.remove("hidden");$("resume-game").onclick=()=>pause.classList.add("hidden");$("return-title").onclick=()=>{pause.classList.add("hidden");gameActive=false;showScreen("title-screen");};
  $("modal-close").onclick=closeModal;$("open-settings-title").onclick=()=>$("settings-overlay").classList.remove("hidden");$("pause-settings").onclick=()=>{$("settings-overlay").classList.remove("hidden");};$("settings-close").onclick=()=>settings.classList.add("hidden");
  function bindRange(id,out){const el=$(id);el.addEventListener("input",()=>{ $(out).textContent=el.value+"%";localStorage.setItem(id,el.value);});const saved=localStorage.getItem(id);if(saved!==null){el.value=saved;$(out).textContent=saved+"%";}}
  bindRange("music-volume","music-value");bindRange("sfx-volume","sfx-value");$("reduced-motion").addEventListener("change",e=>{reducedMotion=e.target.checked;localStorage.setItem("reduced-motion",String(reducedMotion));});$("reduced-motion").checked=localStorage.getItem("reduced-motion")==="true";
  // Simple touch controls: tap a nearby building to interact, swipe/hold arrows with on-screen pads on small screens.
  canvas.addEventListener("click",e=>{const r=canvas.getBoundingClientRect();const x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;if(x<.28)player.x-=45;else if(x>.72)player.x+=45;else if(y<.45)player.y-=45;else player.y+=45;const b=nearestBuilding();if(b)showModal(b);});
})();