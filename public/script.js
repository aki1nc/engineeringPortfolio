(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const screens = ["title-screen", "world-screen", "overview-screen"];
  const canvas = byId("game-canvas");
  const ctx = canvas?.getContext("2d");
  const fallback = byId("canvas-fallback");
  const prompt = byId("location-prompt");
  const promptText = byId("prompt-text");
  const displayOverlay = byId("display-overlay");
  const pauseOverlay = byId("pause-overlay");
  const settingsOverlay = byId("settings-overlay");
  const AUTO_CLOSE_MS = 14000;
  const TILE_W = 64;
  const TILE_H = 32;
  const TOP_TILE_W = 64;
  const TOP_TILE_H = 44;
  const WORLD_W = 84;
  const WORLD_H = 70;

  const state = {
    screen: "title-screen",
    scene: "overworld",
    activeRoom: null,
    gameRunning: false,
    lastFrame: 0,
    raf: 0,
    width: 0,
    height: 0,
    dpr: 1,
    zoom: 1,
    player: { x: 42, y: 42, facing: "down", moving: false, walkTime: 0 },
    keys: Object.create(null),
    found: new Set(JSON.parse(localStorage.getItem("rune-fragments") || "[]")),
    altarLift: 0,
    handItem: null,
    popupTimer: 0,
    popupRemaining: AUTO_CLOSE_MS,
    popupStarted: 0,
    reducedMotion: localStorage.getItem("reduced-motion") === "true",
    now: 0,
    speechBubble: null
  };
  state.altarLift = state.found.size * 7;

  const houses = [
    { id: "workshop", title: "THE WORKSHOP", x: 17, y: 16.5, w: 8.6, d: 5.6, wall: "#62513f", roof: "#292a27", trim: "#c09a61", room: "workshop", style: "workshop", anchor: { x: 17, y: 20.25 } },
    { id: "library", title: "THE LIBRARY", x: 67, y: 16.5, w: 12.2, d: 8.0, wall: "#77766c", roof: "#293437", trim: "#b8a47b", room: "library", style: "library", anchor: { x: 67, y: 21.45 } },
    { id: "guild", title: "THE GUILD HALL", x: 17, y: 54.5, w: 11.5, d: 7.5, wall: "#68665d", roof: "#292c30", trim: "#a99a7a", room: "guild", style: "guild", anchor: { x: 17, y: 59.2 } },
    { id: "records", title: "HALL OF RECORDS", x: 67, y: 54.5, w: 11.5, d: 7.5, wall: "#88816e", roof: "#333735", trim: "#c4b184", room: "records", style: "records", anchor: { x: 67, y: 59.2 } }
  ];

  const altar = { id: "altar", title: "THE OLD ALTAR", x: 42, y: 35 };

  const cottages = [
    {x:7,y:7,w:3.8,d:2.8,roof:'#342d2b',wall:'#776650',trim:'#a88b5b',label:'THE INN'},
    {x:77,y:7,w:3.8,d:2.8,roof:'#2d3938',wall:'#727b68',trim:'#a89a70',label:'COTTAGE'},
    {x:7,y:64,w:3.8,d:2.8,roof:'#3b302d',wall:'#82725b',trim:'#b79a65',label:'FARMWORK'},
    {x:77,y:64,w:3.8,d:2.8,roof:'#2e3834',wall:'#78806f',trim:'#b09b70',label:'WOODSHED'}
  ];

  const grassClumps = Array.from({length:1650},(_,i)=>{
    const x=1.1+((i*173)%((WORLD_W-2)*100))/100;
    const y=1.1+((i*293)%((WORLD_H-2)*100))/100;
    return {x,y,phase:i*2.371,size:0.55+((i*17)%7)/10};
  });

  const pathSegments = [
    {a:[42,42],b:[42,35],width:1.25},
    {a:[42,35],b:[42,30],width:1.22},
    {a:[42,30],b:[30,25],width:1.18}, {a:[30,25],b:[17,21.2],width:1.12},
    {a:[42,30],b:[55,25],width:1.18}, {a:[55,25],b:[67,22.4],width:1.12},
    {a:[42,42],b:[42,49],width:1.25},
    {a:[42,49],b:[30,55],width:1.18}, {a:[30,55],b:[17,59.2],width:1.12},
    {a:[42,49],b:[50,62],width:1.18}, {a:[50,62],b:[64,66.2],width:1.12}, {a:[64,66.2],b:[67,60.9],width:1.05},
    {a:[67,22.4],b:[64.5,26],width:1.00}, {a:[64.5,26],b:[66,30],width:1.00},
    {a:[21,20.5],b:[28,20.5],width:.82}, {a:[17,21.2],b:[12.5,21.6],width:.76},
    {a:[42,35],b:[35,37],width:.9}, {a:[42,35],b:[49,37],width:.9}
  ];

  // Dense woodland around the village edge and a protective ring around the altar.
  // Keep clear lanes through the paths and around every doorway.
  const trees = (() => {
    const out=[];
    const add=(x,y,v,phase)=>{
      if(x<1.0||y<1.0||x>WORLD_W-1||y>WORLD_H-1)return;
      if(houses.some(h=>Math.abs(x-h.x)<h.w/2+1.1&&Math.abs(y-h.y)<h.d/2+1.1))return;
      if(cottages.some(c=>Math.abs(x-c.x)<c.w/2+.7&&Math.abs(y-c.y)<c.d/2+.7))return;
      if(Math.hypot(x-altar.x,y-altar.y)<5.6)return;
      if(Math.abs(x-28.2)<4.8&&Math.abs(y-16.8)<3.8)return; // clear stable footprint
      if(Math.abs(x-73)<8.2&&Math.abs(y-30)<6.2)return; // clear integrated reading garden
      if(Math.abs(x-67)<8.5&&Math.abs(y-54.5)<7.3)return; // clear the entire archive courtyard
      if(x>8.5&&x<22&&y>20.5&&y<26.2)return; // open maker's testing yard
      if(isTopPath(x,y))return;
      if(out.some(t=>Math.hypot(t.x-x,t.y-y)<1.15))return;
      out.push({x,y,variant:v,phase,sway:0});
    };
    let idx=0;
    for(let x=1.0;x<WORLD_W;x+=1.75){add(x,1.0,idx%3,idx*1.73);add(x,WORLD_H-1.0,(idx+1)%3,idx*2.11);idx++;}
    for(let y=2.0;y<WORLD_H-1;y+=1.8){add(1.0,y,idx%3,idx*1.73);add(WORLD_W-1.0,y,(idx+1)%3,idx*2.11);idx++;}
    for(let i=0;i<360;i++){
      const x=1.4+hashNoise(i,2,5)*(WORLD_W-2.8);
      const y=1.4+hashNoise(i,9,7)*(WORLD_H-2.8);
      add(x,y,i%3,i*2.13);
    }
    // Ancient trees encircle the altar, leaving a southern approach open.
    for(let i=0;i<17;i++){
      const a=(Math.PI*2*i/17)-Math.PI/2;
      if(Math.sin(a)>.78)continue;
      const r=5.5+(i%3)*.55;
      add(altar.x+Math.cos(a)*r,altar.y+Math.sin(a)*r,i%3,i*1.91);
    }
    return out;
  })();

  const lanterns = [
    {x:31,y:31},{x:53,y:31},{x:42,y:27},{x:42,y:50},
    {x:26,y:27},{x:58,y:27},{x:26,y:53},{x:58,y:53},
    {x:17,y:25},{x:67,y:26},{x:17,y:51},{x:67,y:52},
    {x:30,y:61},{x:54,y:61},{x:74,y:24},{x:77,y:36},
    {x:34,y:39},{x:50,y:39},{x:34,y:46},{x:50,y:46}
  ];

  const decor = [
    {x:10.5,y:23.2,kind:"sign",label:"WORKSHOP"},{x:73.5,y:22.5,kind:"sign",label:"LIBRARY"},
    {x:10.5,y:61.3,kind:"sign",label:"GUILD"},{x:73.5,y:61.3,kind:"sign",label:"RECORDS"},
    {x:38.0,y:33.0,kind:"rock"},{x:46.0,y:37.3,kind:"rock"},{x:38.0,y:38.0,kind:"rock"},
    {x:32.5,y:35.5,kind:"bush"},{x:51.0,y:36.5,kind:"bush"},{x:35.0,y:40.0,kind:"bush"},{x:49.0,y:32.0,kind:"bush"},
    {x:39.0,y:29.0,kind:"flowers",phase:1.2},{x:45.0,y:41.5,kind:"flowers",phase:2.8},
    {x:34.0,y:42.0,kind:"well"},{x:51.0,y:43.5,kind:"bench"},{x:8.0,y:24.5,kind:"barrels"},{x:72.5,y:23.0,kind:"barrels"},
    {x:12.0,y:22.5,kind:"rock"},{x:20.0,y:23.2,kind:"rock"},{x:14.0,y:24.1,kind:"rock"},
    {x:18.8,y:22.9,kind:"flowers",phase:3.4},{x:15.3,y:22.4,kind:"flowers",phase:4.4}
  ];

  const stable = {x:28.2,y:16.8,w:7.6,d:5.4};
  const horses = [
    {x:26.7,y:16.6,phase:0.4,lookAt:0},{x:29.4,y:16.6,phase:2.3,lookAt:0}
  ];
  const worldItems = [
    {id:"servo",x:9.3,y:22.7,name:"MICRO SERVO",kind:"servo",color:"#c6a36b"},
    {id:"circuit",x:10.8,y:24.0,name:"CONTROL BOARD",kind:"circuit",color:"#719c80"},
    {id:"rover",x:13.5,y:23.5,name:"TINY ROBOT",kind:"robot",color:"#8e9db4"},
    {id:"gear",x:14.3,y:22.6,name:"BRASS GEAR",kind:"gear",color:"#c59a55"},
    {id:"sensor",x:11.7,y:25.0,name:"DISTANCE SENSOR",kind:"sensor",color:"#8ba7a4"}
  ];
  const workbench = {x:11.1,y:21.8};
  const park = {x:73,y:30,w:14,h:10,gate:1.65};
  const parkVisitors = [
    {id:"gardener",x:70.3,y:28.4,baseX:70.3,baseY:28.4,phase:.3,kind:"walker",coat:"#596c5b",skin:"#c58c68",hair:"#332b25",line:"Have you heard of Aniket Patil? They say he can turn sketches into machines."},
    {id:"reader",x:73.4,y:32.0,baseX:73.4,baseY:32.0,phase:2.2,kind:"reader",coat:"#6b5360",skin:"#d0a078",hair:"#42352c",line:"Aniket built a tiny robot arm. That's pretty cool."},
    {id:"walker-east",x:76.1,y:28.2,baseX:76.1,baseY:28.2,phase:4.1,kind:"walker",coat:"#465b70",skin:"#b98160",hair:"#211f20",line:"The village says Aniket never gives up on a design."},
    {id:"reader-south",x:75.4,y:33.0,baseX:75.4,baseY:33.0,phase:5.3,kind:"reader",coat:"#6f6748",skin:"#d1a27e",hair:"#6b4c36",line:"Good things happen when curiosity meets patience."}
  ];
  const recordsEnclosure = {x:67,y:54.5,halfW:7.4,halfH:6.35,gate:1.45};

  const rooms = {
    workshop: {
      title: "THE WORKSHOP", subtitle: "WHERE IDEAS BECOME MACHINES", rune: "Creation",
      intro: "Prototype benches, CAD drawings, and half-finished mechanisms fill this little workshop. Walk up to a display to inspect a build.",
      displays: [
        {id:"dume",x:4.2,y:3.2,title:"DUM-E",kicker:"PERSONAL ROBOTIC ASSISTANT",text:"A multi-joint desk assistant designed to retrieve small objects and respond to voice commands.",detail:"The first rigid gripper could not hold irregular objects, so I redesigned it around a Fin Ray mechanism. A compact planetary gearbox helped solve low joint torque. The arm uses an ESP32, a PCA9685 driver, two MG996R servos, three MG90S servos, and PID-based positioning.",section:"projects",color:"#7ba4a0",kind:"arm"},
        {id:"frc",x:9.8,y:3.2,title:"FRC ROBOT",kicker:"TEAM 2854 · THE PROTOTYPES",text:"Mechanical design and subsystem development for a competition robot.",detail:"I designed an articulated arm, intake system, angling mechanism, and structural mounts. The intake handled cones and rings while the team worked to balance packaging, weight, and center of gravity. I also supported fabrication, wiring, and pit work at the 2024 FIRST Championship.",section:"projects",color:"#d7a45f",kind:"bot"},
        {id:"fsae",x:7.0,y:6.1,title:"FORMULA SLUG",kicker:"AERODYNAMICS SUBSYSTEM",text:"A look at front-wing concepts, airfoil research, and simulation workflows.",detail:"I work with NACA profiles and use SimScale to compare aerodynamic configurations. I also built a C++ mesh-conversion workflow for ANSYS and OpenFOAM, then checked the converted meshes in OpenFOAM.",section:"projects",color:"#8ca4bd",kind:"wing"}
      ]
    },
    library: {
      title: "THE LIBRARY", subtitle: "TOOLS, METHODS, AND CURIOSITY", rune: "Knowledge",
      intro: "A quiet room for the tools and ideas that make the builds possible. Each stand holds part of the technical toolkit.",
      displays: [
        {id:"cad",x:4.2,y:3.2,title:"MECHANICAL DESIGN",kicker:"CAD AND FABRICATION",text:"Onshape, assemblies, mechanism design, and translating sketches into buildable parts.",detail:"My mechanical workflow starts with rough sketches, then moves into CAD, prototypes, fit checks, and revisions. I use Onshape for assemblies and part design, then support builds with laser cutting, CNC work, and 3D printing.",section:"skills",color:"#d3ad6f",kind:"gear"},
        {id:"sim",x:9.8,y:3.2,title:"SIMULATION",kicker:"AERODYNAMICS AND ANALYSIS",text:"ANSYS, OpenFOAM, SimScale, and NACA airfoil research.",detail:"I am learning to connect geometry and simulation. Current work includes mesh handling, front-wing configuration comparisons, and understanding how shape changes affect lift and drag.",section:"skills",color:"#7d9faf",kind:"wing"},
        {id:"embedded",x:7.0,y:6.1,title:"EMBEDDED SYSTEMS",kicker:"CONTROL AND CODE",text:"ESP32, PCA9685, servo control, PID, and programming.",detail:"I use code to make physical systems respond. My current toolkit includes C++, Python, JavaScript, Java, TypeScript, SQL, ESP32 microcontrollers, servo drivers, and basic feedback control.",section:"skills",color:"#9cae75",kind:"circuit"}
      ]
    },
    guild: {
      title: "THE GUILD HALL", subtitle: "THE PEOPLE BEHIND THE WORK", rune: "Leadership",
      intro: "No good machine comes from one set of hands. This hall keeps track of the teams, research, and teaching that shaped the work.",
      displays: [
        {id:"design-lead",x:4.2,y:3.2,title:"DESIGN LEAD",kicker:"FIRST ROBOTICS TEAM 2854",text:"Led mechanical design work and helped turn subsystem ideas into a competition-ready robot.",detail:"As Design Lead, I worked on CAD assemblies, mechanisms, intake geometry, structural layouts, fabrication, and integration. The role taught me to think about how parts fit into a whole robot, not just how each part looks in CAD.",section:"experience",color:"#d7a45f",kind:"bot"},
        {id:"fhsil",x:9.8,y:3.2,title:"RESEARCH DATA",kicker:"FUTURE HEALTH INNOVATION LABS",text:"Cleaned and organized research datasets for more consistent downstream use.",detail:"I standardized and deduplicated maternal and child health research data, and helped move notes into structured Google Drive and Sheets workflows. The work strengthened my interest in careful data handling and real-world research systems.",section:"experience",color:"#7ba4a0",kind:"books"},
        {id:"teaching",x:7.0,y:6.1,title:"SWIM INSTRUCTION",kicker:"YMCA",text:"Teaching swimmers across age groups and helping students build confidence in the water.",detail:"I have taught toddler, child, teen, and adult swim lessons, including students who need a more patient and adaptive approach. The work taught me to pay attention, explain things in different ways, and meet people where they are.",section:"experience",color:"#9cae75",kind:"heart"}
      ]
    },
    records: {
      title: "HALL OF RECORDS", subtitle: "MILESTONES FROM THE JOURNEY", rune: "Achievement",
      intro: "A collection of milestones, awards, and skills earned by testing ideas in the real world.",
      displays: [
        {id:"inspiration",x:4.2,y:3.2,title:"ENGINEERING INSPIRATION",kicker:"FIRST ROBOTICS",text:"Recognized for sharing the impact of engineering through a FIRST Robotics team.",detail:"The FIRST Engineering Inspiration Award recognizes teams that spread the message of engineering and FIRST in their community. It stands as one of the team's important milestones.",section:"experience",color:"#e0c27b",kind:"trophy"},
        {id:"quality",x:9.8,y:3.2,title:"QUALITY AWARD",kicker:"ROBOT DESIGN AND EXECUTION",text:"A reminder that good engineering depends on reliability, care, and iteration.",detail:"The Quality Award recognized the team's attention to build quality and execution. It reflects the less visible work: careful assembly, testing, wiring, maintenance, and making mechanisms dependable.",section:"experience",color:"#92a7b0",kind:"trophy"},
        {id:"training",x:7.0,y:6.1,title:"TRAINING AND TOOLS",kicker:"LEARNING BY DOING",text:"Onshape, shop safety, laser cutting, and CS50x training.",detail:"I continue to build practical skills through design tools, shop training, programming courses, and hands-on projects. Each new tool adds another way to test an idea and bring it into the world.",section:"skills",color:"#b4b985",kind:"book"}
      ]
    }
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const project = (x, y, z = 0) => ({ x: (x-y) * TILE_W / 2, y: (x+y) * TILE_H / 2 - z });
  const polygon = (points, fill, stroke = null, lineWidth = 1) => {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i=1;i<points.length;i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  };
  const isoBox = (x,y,w,d,z=0) => [project(x-w/2,y-d/2,z),project(x+w/2,y-d/2,z),project(x+w/2,y+d/2,z),project(x-w/2,y+d/2,z)];

  function switchScreen(id) {
    state.screen = id;
    screens.forEach((screen) => byId(screen).classList.toggle("hidden", screen !== id));
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return false;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    state.width = rect.width;
    state.height = rect.height;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pxW = Math.max(1, Math.floor(rect.width * state.dpr));
    const pxH = Math.max(1, Math.floor(rect.height * state.dpr));
    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW;
      canvas.height = pxH;
    }
    state.zoom = rect.width < 650 ? .98 : clamp(Math.min(rect.width / 880, rect.height / 560), 1.18, 1.58);
    ctx.imageSmoothingEnabled = false;
    return true;
  }

  function updateRuneUI() {
    byId("quest-status").textContent = `RUNES ${state.found.size} / 4`;
    byId("rune-pips").querySelectorAll("i").forEach((pip,i) => pip.classList.toggle("found", i < state.found.size));
    document.querySelectorAll("[data-rune]").forEach((row)=>{
      const key=row.dataset.rune;
      const unlocked=state.found.has(key);
      row.classList.toggle("found",unlocked);
      const label=row.querySelector(".rune-name");
      const mark=row.querySelector(".rune-mark");
      if(label)label.textContent=unlocked?({workshop:"CREATION",library:"KNOWLEDGE",guild:"LEADERSHIP",records:"ACHIEVEMENT"}[key]||key.toUpperCase()):"???";
      if(mark)mark.textContent=unlocked?"✓":"?";
    });
  }

  function addRune(roomId) {
    if (state.found.has(roomId)) return;
    state.found.add(roomId);
    localStorage.setItem("rune-fragments",JSON.stringify([...state.found]));
    updateRuneUI();
  }

  function setSceneLabels() {
    const inside = state.scene === "interior" && state.activeRoom;
    const title = inside ? rooms[state.activeRoom].title : "THE FORGOTTEN WORKSHOP";
    byId("scene-title").textContent = title;
    byId("scene-label").textContent = inside ? `${title}  /  INTERIOR` : "THE ASHEN VILLAGE";
    byId("footer-location").textContent = inside ? `${title} · INTERIOR` : "THE ASHEN VILLAGE";
    byId("footer-note").textContent = inside ? "WALK UP TO A DISPLAY. PRESS E TO INSPECT." : "FOUR RUNES SLEEP IN THE VILLAGE. FIND THEM.";
  }

  function beginGame() {
    dismissDisplay();
    pauseOverlay.classList.add("hidden");
    settingsOverlay.classList.add("hidden");
    switchScreen("world-screen");
    state.scene = "overworld";
    state.activeRoom = null;
    state.player = { x:42, y:42, facing:"down", moving:false, walkTime:0 };
    state.gameRunning = true;
    state.keys = Object.create(null);
    setSceneLabels();
    updateRuneUI();
    requestAnimationFrame(() => {
      if (!resizeCanvas()) {
        fallback.classList.remove("hidden");
        return;
      }
      fallback.classList.add("hidden");
      drawScene(performance.now());
      if (state.raf) cancelAnimationFrame(state.raf);
      state.lastFrame = 0;
      state.raf = requestAnimationFrame(gameLoop);
    });
  }

  function stopGame() {
    state.gameRunning = false;
    state.keys = Object.create(null);
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
  }

  function openPortfolio(section = "about") {
    stopGame();
    dismissDisplay();
    pauseOverlay.classList.add("hidden");
    settingsOverlay.classList.add("hidden");
    switchScreen("overview-screen");
    window.scrollTo({top:0,behavior:state.reducedMotion ? "auto" : "smooth"});
    if (section) requestAnimationFrame(() => byId(section)?.scrollIntoView({behavior:state.reducedMotion ? "auto" : "smooth",block:"start"}));
  }

  function returnToGame() {
    pauseOverlay.classList.add("hidden");
    settingsOverlay.classList.add("hidden");
    switchScreen("world-screen");
    state.gameRunning = true;
    state.keys = Object.create(null);
    requestAnimationFrame(() => {
      resizeCanvas();
      fallback.classList.add("hidden");
      state.lastFrame = 0;
      if (state.raf) cancelAnimationFrame(state.raf);
      state.raf = requestAnimationFrame(gameLoop);
    });
  }

  function openSettings() {
    settingsOverlay.classList.remove("hidden");
    pauseOverlay.classList.add("hidden");
  }

  function closeSettings() { settingsOverlay.classList.add("hidden"); }
  function openPause() { pauseOverlay.classList.remove("hidden"); state.keys = Object.create(null); }
  function closePause() { pauseOverlay.classList.add("hidden"); }

  function drawBackground(width,height,time) {
    const gradient = ctx.createLinearGradient(0,0,0,height);
    gradient.addColorStop(0,"#1b2d2e");
    gradient.addColorStop(.48,"#1e352a");
    gradient.addColorStop(1,"#101d16");
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,width,height);
    // A blocky distant treeline keeps the visible world from reading as an empty green field.
    for (let i=0;i<40;i++) {
      const x = (i*97) % Math.max(1,width);
      const y = height*.16 + ((i*31)%85);
      const h = 22 + (i*13)%36;
      ctx.fillStyle = i%2 ? "#14271f" : "#192c23";
      ctx.fillRect(x,y,18,h);
      ctx.fillRect(x-7,y+9,32,12);
    }
    if (!state.reducedMotion) {
      for (let i=0;i<16;i++) {
        const x = (i*113 + Math.sin(time*.0002+i)*16) % width;
        const y = height*.18 + ((i*71)%Math.max(1,height*.55));
        ctx.fillStyle = `rgba(237,216,151,${.22 + .22*Math.sin(time*.002+i)})`;
        ctx.fillRect(x,y,3,3);
      }
    }
  }

  function pathTile(x,y) {
    const segments = state.scene === "interior" ? [] : [
      [[13,12.4],[6.2,8.0]], [[13,12.4],[19.5,8.0]],
      [[13,12.4],[6.2,18.9]], [[13,12.4],[19.5,18.9]],
      [[13,13.0],[13,19.5]]
    ];
    for (const [[x1,y1],[x2,y2]] of segments) {
      const dx=x2-x1,dy=y2-y1;
      const t=clamp(((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy),0,1);
      if (Math.hypot(x-(x1+t*dx),y-(y1+t*dy))<.63) return true;
    }
    return false;
  }

  function drawTile(x,y,interior=false) {
    const p = project(x+.5,y+.5);
    const points = [project(x,y),project(x+1,y),project(x+1,y+1),project(x,y+1)];
    const variation = (x*13 + y*19 + x*y*7) % 6;
    let fill;
    if (interior) {
      fill = ["#76583a","#806142","#715437","#89694a","#785a3c","#836344"][variation];
    } else if (pathTile(x+.5,y+.5)) {
      fill = ["#7a7552","#827b58","#706c4c","#89805d"][variation%4];
    } else {
      fill = ["#315138","#36583a","#304d35","#3a5b3e","#2c4a32","#38583a"][variation];
      if (x===0 || y===0 || x===WORLD_W-1 || y===WORLD_H-1) fill = "#1c3428";
    }
    polygon(points,fill,interior?"#5c452e":"#294530",1);
    if (interior) {
      ctx.fillStyle = "rgba(226,185,111,.12)";
      ctx.fillRect(p.x-3,p.y-2,5,2);
    } else if (!pathTile(x+.5,y+.5) && (x*9+y*5)%17===0) {
      ctx.fillStyle = "#b0a96d"; ctx.fillRect(p.x-3,p.y+1,3,2);
      ctx.fillStyle = "#70874d"; ctx.fillRect(p.x+5,p.y-3,3,2);
    }
  }

  function drawGround() {
    for (let y=0;y<WORLD_H;y++) for (let x=0;x<WORLD_W;x++) drawTile(x,y,false);
    // Old stone paths between the four houses and the courtyard.
    for (let y=0;y<WORLD_H;y++) for (let x=0;x<WORLD_W;x++) {
      if (!pathTile(x+.5,y+.5)) continue;
      const p=project(x+.5,y+.5);
      ctx.fillStyle="#b0a078";
      ctx.fillRect(p.x-8,p.y-3,4,3); ctx.fillRect(p.x+4,p.y+3,3,2);
      ctx.fillStyle="#4d5940"; ctx.fillRect(p.x-1,p.y+8,4,2);
    }
  }

  function drawRoomGround(room) {
    const width=14,height=12;
    for (let y=0;y<height;y++) for (let x=0;x<width;x++) drawTile(x,y,true);
    // A woven runner gives the floor a deliberate center aisle.
    for (let y=5;y<10;y++) {
      const p=project(7,y+.5);
      ctx.fillStyle=(y%2===0)?"#8a4939":"#9d5942";
      polygon([project(6.65,y),project(7.35,y),project(7.35,y+1),project(6.65,y+1)],ctx.fillStyle,"#513a2e",1);
      ctx.fillStyle="#dfbd78"; ctx.fillRect(p.x-2,p.y-1,4,2);
    }
  }

  function drawTree(tree,time) {
    const p=project(tree.x,tree.y);
    const pulse=state.reducedMotion?0:Math.sin(time*.0012+tree.x*2.1)*1.3;
    const s=tree.variant===1?.92:tree.variant===2?1.16:1;
    ctx.fillStyle="#14231a"; ctx.beginPath(); ctx.ellipse(p.x,p.y+5,23*s,9*s,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#573c28"; ctx.fillRect(p.x-5*s,p.y-33*s,10*s,37*s);
    ctx.fillStyle="#263f2b"; ctx.fillRect(p.x-19*s,p.y-51*s+pulse,38*s,17*s);
    ctx.fillRect(p.x-26*s,p.y-43*s+pulse,52*s,19*s);
    ctx.fillStyle="#385b36"; ctx.fillRect(p.x-17*s,p.y-60*s+pulse,34*s,20*s);
    ctx.fillRect(p.x-10*s,p.y-68*s+pulse,20*s,14*s);
    ctx.fillStyle="#4f7040"; ctx.fillRect(p.x-14*s,p.y-53*s+pulse,17*s,8*s);
    ctx.fillRect(p.x+7*s,p.y-41*s+pulse,10*s,7*s);
    ctx.fillStyle="#182f22"; ctx.fillRect(p.x-22*s,p.y-35*s+pulse,12*s,8*s);
  }

  function drawLantern(item,time) {
    const p=project(item.x,item.y);
    ctx.fillStyle="#15251b"; ctx.beginPath(); ctx.ellipse(p.x,p.y+3,11,5,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#60492e"; ctx.fillRect(p.x-2,p.y-22,4,24);
    ctx.fillStyle="#c7a463"; ctx.fillRect(p.x-7,p.y-28,14,10);
    ctx.fillStyle="#f7d78b"; ctx.fillRect(p.x-4,p.y-25,8,5);
    ctx.fillStyle="#725130"; ctx.fillRect(p.x-8,p.y-31,16,3);
    if (!state.reducedMotion) {
      const glow=.12+(.08*Math.sin(time*.006+item.x));
      ctx.fillStyle=`rgba(245,205,112,${glow})`;
      ctx.beginPath(); ctx.arc(p.x,p.y-23,21,0,Math.PI*2); ctx.fill();
    }
  }

  function drawSign(item) {
    const p=project(item.x,item.y);
    ctx.fillStyle="#4b3928"; ctx.fillRect(p.x-2,p.y-25,4,26);
    ctx.fillStyle="#b98e55"; ctx.fillRect(p.x-18,p.y-33,36,13);
    ctx.fillStyle="#4a3927"; ctx.fillRect(p.x-15,p.y-30,30,7);
    ctx.fillStyle="#f0d79a"; ctx.font='5px "Press Start 2P", monospace'; ctx.textAlign="center"; ctx.fillText(item.label||"PATH",p.x,p.y-24);
  }

  function drawDecor(item) {
    const p=project(item.x,item.y);
    if (item.kind==="rock") {
      ctx.fillStyle="#52614a"; ctx.fillRect(p.x-10,p.y-11,20,12); ctx.fillRect(p.x-6,p.y-17,12,8);
      ctx.fillStyle="#92a078"; ctx.fillRect(p.x-5,p.y-14,5,3);
    } else if (item.kind==="bush") {
      ctx.fillStyle="#1f3b28"; ctx.fillRect(p.x-15,p.y-12,30,12); ctx.fillRect(p.x-10,p.y-19,20,10);
      ctx.fillStyle="#527641"; ctx.fillRect(p.x-7,p.y-17,7,4); ctx.fillRect(p.x+5,p.y-12,6,4);
    } else if (item.kind==="flowers") {
      for(let i=0;i<4;i++){ctx.fillStyle="#6b8d4a";ctx.fillRect(p.x-10+i*6,p.y-7-(i%2)*3,3,7);ctx.fillStyle=i%2?"#e4bd7d":"#d8c98c";ctx.fillRect(p.x-10+i*6,p.y-12-(i%2)*3,4,4);}
    } else if (item.kind==="sign") drawSign(item);
  }

  function drawHouse(house) {
    const x=house.x,y=house.y,w=house.w,d=house.d,H=38;
    const base=isoBox(x,y,w,d,0);
    const top=isoBox(x,y,w,d,H);
    const a=base[0],b=base[1],c=base[2],d0=base[3];
    const ta=top[0],tb=top[1],tc=top[2],td=top[3];
    ctx.fillStyle="#14231a"; ctx.beginPath(); ctx.ellipse(project(x,y).x,project(x,y).y+7,90,24,0,0,Math.PI*2); ctx.fill();
    // Front and side walls use separate shades to give the house volume.
    polygon([b,c,tc,tb],"#604832","#2d2b1d",2);
    polygon([d0,c,tc,td],house.wall,"#2d2b1d",2);
    polygon([ta,tb,tc,td],"#8a7550","#343525",2);
    // Gabled roof ridge runs from the north edge to the south edge.
    const ridgeN=project(x,y-d/2,H+26),ridgeS=project(x,y+d/2,H+26);
    polygon([ta,td,ridgeS,ridgeN],house.roof,"#30291f",2);
    polygon([ridgeN,ridgeS,tc,tb],"#8a5a3d","#30291f",2);
    ctx.fillStyle="#d1aa69"; ctx.fillRect(ridgeN.x-2,ridgeN.y-2,4,4); ctx.fillRect(ridgeS.x-2,ridgeS.y-2,4,4);
    // Door on the south-facing wall.
    const doorX=(d0.x+c.x)/2, doorY=(d0.y+c.y)/2;
    ctx.fillStyle="#392b20"; ctx.fillRect(doorX-7,doorY-29,14,28);
    ctx.fillStyle="#765032"; ctx.fillRect(doorX-5,doorY-27,10,25);
    ctx.fillStyle="#efc978"; ctx.fillRect(doorX+2,doorY-14,2,2);
    // Two warm windows on the broad front face.
    ctx.fillStyle="#392e20"; ctx.fillRect(d0.x+15,d0.y-25,13,12); ctx.fillRect(c.x-29,c.y-25,13,12);
    ctx.fillStyle="#e9c979"; ctx.fillRect(d0.x+18,d0.y-22,7,6); ctx.fillRect(c.x-26,c.y-22,7,6);
    ctx.fillStyle="#6e4e30"; ctx.fillRect(d0.x+21,d0.y-25,2,12); ctx.fillRect(c.x-23,c.y-25,2,12);
    // Hanging sign below each roofline.
    const mid=project(x,y+.7,H+7);
    ctx.fillStyle="#34291d"; ctx.fillRect(mid.x-36,mid.y-1,72,13);
    ctx.fillStyle=house.trim; ctx.fillRect(mid.x-34,mid.y+1,68,9);
    ctx.fillStyle="#32271d"; ctx.font='6px "Press Start 2P", monospace'; ctx.textAlign="center";
    ctx.fillText(house.id==="records"?"RECORDS":house.id.toUpperCase(),mid.x,mid.y+8);
  }

  function drawAltar(time) {
    const x=altar.x,y=altar.y,p=project(x,y);
    const base=isoBox(x,y,1.8,1.6,0);
    polygon(base,"#68745d","#283b2c",2);
    polygon(isoBox(x,y,1.45,1.25,12),"#879078","#303e31",2);
    const light=state.found.size===4?"#f5d785":"#9eaa7b";
    ctx.fillStyle="#3e4c3d"; ctx.fillRect(p.x-20,p.y-49,40,31);
    ctx.fillStyle="#b0b69a"; ctx.fillRect(p.x-15,p.y-46,30,25);
    for(let i=0;i<4;i++){
      const angle=i*Math.PI/2;
      const sx=p.x+Math.cos(angle)*10,sy=p.y-35+Math.sin(angle)*7;
      ctx.fillStyle=state.found.size>i?"#f3d184":"#56614e";
      ctx.fillRect(sx-3,sy-3,6,6);
    }
    ctx.fillStyle=light; ctx.fillRect(p.x-3,p.y-56,6,7);
    if(!state.reducedMotion){ctx.fillStyle=`rgba(241,210,132,${.1+.08*Math.sin(time*.004)})`;ctx.beginPath();ctx.arc(p.x,p.y-36,39,0,Math.PI*2);ctx.fill();}
  }

  function drawPlayer(time) {
    const player=state.player,p=project(player.x,player.y);
    const step=player.moving&&!state.reducedMotion?Math.sin(player.walkTime*13)*2:0;
    const left=player.facing==="left";
    ctx.fillStyle="#101611";ctx.beginPath();ctx.ellipse(p.x,p.y+5,13,6,0,0,Math.PI*2);ctx.fill();
    // Dark shoes and tailored trousers.
    ctx.fillStyle="#12161d";ctx.fillRect(p.x-7,p.y-7+step,6,10);ctx.fillRect(p.x+1,p.y-7-step,6,10);
    ctx.fillStyle="#343b43";ctx.fillRect(p.x-8,p.y+1+step,7,4);ctx.fillRect(p.x+1,p.y+1-step,7,4);
    // Black jacket, white shirt, lapels, and a small red tie.
    ctx.fillStyle="#111720";ctx.fillRect(p.x-10,p.y-24,20,18);ctx.fillRect(p.x-13,p.y-21,4,13);ctx.fillRect(p.x+9,p.y-21,4,13);
    ctx.fillStyle="#39424b";ctx.fillRect(p.x-8,p.y-22,16,14);
    ctx.fillStyle="#f0eadb";ctx.fillRect(p.x-3,p.y-22,6,15);
    ctx.fillStyle="#11151a";ctx.fillRect(p.x-8,p.y-22,5,9);ctx.fillRect(p.x+3,p.y-22,5,9);
    ctx.fillStyle="#a64039";ctx.fillRect(p.x-2,p.y-19,4,4);ctx.fillRect(p.x-3,p.y-15,6,6);
    ctx.fillStyle="#d9b76f";ctx.fillRect(p.x-2,p.y-7,4,3);
    // Pixel head and dark hair. Eye placement changes with horizontal facing.
    ctx.fillStyle="#36251f";ctx.fillRect(p.x-7,p.y-36,14,14);ctx.fillRect(p.x-9,p.y-32,3,8);ctx.fillRect(p.x+6,p.y-32,3,8);
    ctx.fillStyle="#c58c64";ctx.fillRect(p.x-6,p.y-33,12,11);
    ctx.fillStyle="#1c2028";ctx.fillRect(p.x-8,p.y-39,16,5);ctx.fillRect(p.x-5,p.y-42,12,4);ctx.fillRect(p.x-9,p.y-36,5,5);
    ctx.fillStyle="#201c1c";
    if(left)ctx.fillRect(p.x-5,p.y-29,2,2);else ctx.fillRect(p.x+3,p.y-29,2,2);
    ctx.fillStyle="#eed0a5";ctx.fillRect(left?p.x-7:p.x+5,p.y-25,2,2);
  }

  function drawRoomWalls(room) {
    const width=14,height=12,wallH=82;
    // Back wall: timber beams and individual framed displays.
    for(let x=0;x<width;x++){
      const a=project(x,0),b=project(x+1,0),at=project(x,0,wallH),bt=project(x+1,0,wallH);
      polygon([a,b,bt,at],"#4f3b2b","#30251e",1);
      ctx.fillStyle="#71543a";ctx.fillRect((a.x+b.x)/2-2,(a.y+b.y)/2-wallH+8,4,wallH-14);
    }
    // Left wall, darker so the floor remains readable.
    for(let y=0;y<height;y++){
      const a=project(0,y),b=project(0,y+1),at=project(0,y,wallH),bt=project(0,y+1,wallH);
      polygon([a,b,bt,at],"#392e24","#211d17",1);
      ctx.fillStyle="#5e4834";ctx.fillRect((a.x+b.x)/2-2,(a.y+b.y)/2-wallH+7,3,wallH-13);
    }
    // Back-wall hanging beams, sconces, and a small crest.
    for(let x=1;x<14;x+=3){
      const p=project(x+.5,0,wallH-14);
      ctx.fillStyle="#b08a55";ctx.fillRect(p.x-8,p.y-2,16,4);
      ctx.fillStyle="#e6c77e";ctx.fillRect(p.x-2,p.y-8,4,12);
    }
    const seal=project(7,0,wallH+12);
    ctx.fillStyle="#d3b46d";ctx.fillRect(seal.x-13,seal.y-12,26,24);
    ctx.fillStyle="#59452d";ctx.fillRect(seal.x-9,seal.y-8,18,16);
    ctx.fillStyle="#e7c879";ctx.font='7px "Press Start 2P", monospace';ctx.textAlign="center";ctx.fillText("AP",seal.x,seal.y+3);
  }

  function drawExhibit(display) {
    const p=project(display.x,display.y);
    ctx.fillStyle="#172017";ctx.beginPath();ctx.ellipse(p.x,p.y+6,30,10,0,0,Math.PI*2);ctx.fill();
    // Pedestal base and raised pixel display frame.
    polygon(isoBox(display.x,display.y,.95,.72,0),"#594631","#2e261c",2);
    polygon(isoBox(display.x,display.y,.78,.6,10),"#9a8154","#4b3d2b",1);
    ctx.fillStyle="#4a3829";ctx.fillRect(p.x-31,p.y-78,62,53);
    ctx.fillStyle="#d1b476";ctx.fillRect(p.x-27,p.y-74,54,45);
    ctx.fillStyle="#1d2c27";ctx.fillRect(p.x-23,p.y-70,46,37);
    ctx.fillStyle=display.color;ctx.fillRect(p.x-18,p.y-65,36,26);
    ctx.fillStyle="#13231f";ctx.fillRect(p.x-17,p.y-64,34,24);
    drawMiniIcon(display.kind,p.x,p.y-53,display.color);
    ctx.fillStyle="#f1e5bd";ctx.font='5px "Press Start 2P", monospace';ctx.textAlign="center";
    const short=display.title.length>16?display.title.slice(0,15)+"…":display.title;
    ctx.fillText(short,p.x,p.y-20);
    ctx.fillStyle="#e2c581";ctx.fillRect(p.x-3,p.y-17,6,4);
    ctx.fillStyle="#18251c";ctx.font='5px "Press Start 2P", monospace';ctx.fillText("EXHIBIT",p.x,p.y+28);
  }

  function drawMiniIcon(kind,x,y,color) {
    ctx.save();
    if(kind==="arm"){
      ctx.fillStyle="#8da79b";ctx.fillRect(x-3,y-8,6,17);ctx.fillRect(x-3,y-10,16,5);ctx.fillRect(x+8,y-13,5,11);ctx.fillStyle="#d8c68d";ctx.fillRect(x+9,y-14,3,4);ctx.fillRect(x+11,y-12,5,3);
    } else if(kind==="bot"){
      ctx.fillStyle="#d8b875";ctx.fillRect(x-12,y-6,24,13);ctx.fillStyle="#526e77";ctx.fillRect(x-8,y-15,16,10);ctx.fillStyle="#e7d99d";ctx.fillRect(x-5,y-12,3,3);ctx.fillRect(x+3,y-12,3,3);ctx.fillStyle="#302d24";ctx.fillRect(x-12,y+7,5,4);ctx.fillRect(x+7,y+7,5,4);
    } else if(kind==="wing"){
      ctx.fillStyle=color;polygon([{x:x-17,y:y+5},{x:x+18,y:y-8},{x:x+12,y:y+1},{x:x-13,y:y+9}],color,"#e3d4a3",1);ctx.fillStyle="#f3d184";ctx.fillRect(x-2,y-2,5,4);
    } else if(kind==="gear"){
      ctx.fillStyle=color;ctx.fillRect(x-10,y-10,20,20);ctx.fillStyle="#1a2924";ctx.fillRect(x-4,y-4,8,8);ctx.fillStyle="#ead59b";ctx.fillRect(x-2,y-13,4,5);ctx.fillRect(x-2,y+8,4,5);ctx.fillRect(x-13,y-2,5,4);ctx.fillRect(x+8,y-2,5,4);
    } else if(kind==="circuit"){
      ctx.fillStyle=color;ctx.fillRect(x-14,y-10,28,20);ctx.fillStyle="#1a2924";ctx.fillRect(x-7,y-5,14,10);ctx.fillStyle="#e6d38f";ctx.fillRect(x-18,y-7,5,3);ctx.fillRect(x+13,y+5,5,3);ctx.fillRect(x-2,y-15,4,5);
    } else if(kind==="trophy"){
      ctx.fillStyle="#d9b56b";ctx.fillRect(x-6,y-12,12,14);ctx.fillRect(x-12,y-10,6,8);ctx.fillRect(x+6,y-10,6,8);ctx.fillStyle="#82613a";ctx.fillRect(x-3,y+2,6,7);ctx.fillRect(x-10,y+8,20,4);ctx.fillStyle="#f1d78e";ctx.fillRect(x-2,y-9,4,6);
    } else if(kind==="books"){
      ctx.fillStyle="#b96f4d";ctx.fillRect(x-13,y-10,8,19);ctx.fillStyle="#d3b36e";ctx.fillRect(x-4,y-13,8,22);ctx.fillStyle="#6f8f87";ctx.fillRect(x+5,y-8,8,17);ctx.fillStyle="#eadba8";ctx.fillRect(x-11,y-7,4,2);ctx.fillRect(x-2,y-10,4,2);
    } else if(kind==="heart"){
      ctx.fillStyle="#d77c67";ctx.fillRect(x-9,y-7,7,7);ctx.fillRect(x+2,y-7,7,7);ctx.fillRect(x-12,y-3,24,8);ctx.fillRect(x-7,y+5,14,5);ctx.fillRect(x-3,y+10,6,4);
    } else {
      ctx.fillStyle=color;ctx.fillRect(x-10,y-9,20,18);ctx.fillStyle="#e7d79a";ctx.fillRect(x-5,y-4,10,8);
    }
    ctx.restore();
  }

  function drawRoom(room,time) {
    drawRoomGround(room);
    drawRoomWalls(room);
    // Side tables and storage crates make this feel like a room, not a menu screen.
    const furniture = [{x:1.8,y:6.8},{x:12.1,y:6.8},{x:2.2,y:9.5},{x:11.8,y:9.5}];
    for(const f of furniture){
      const p=project(f.x,f.y);
      polygon(isoBox(f.x,f.y,.85,.6,0),"#573c29","#30251d",1);
      polygon(isoBox(f.x,f.y,.78,.56,12),"#987046","#4a3625",1);
      ctx.fillStyle="#d0ae71";ctx.fillRect(p.x-4,p.y-20,8,7);
    }
    // Exit arch at the south end of the room.
    const door=project(7,11.15);
    ctx.fillStyle="#291f18";ctx.fillRect(door.x-21,door.y-48,42,48);
    ctx.fillStyle="#765334";ctx.fillRect(door.x-16,door.y-43,32,43);
    ctx.fillStyle="#1b291e";ctx.fillRect(door.x-10,door.y-34,20,34);
    ctx.fillStyle="#d4b36f";ctx.fillRect(door.x+5,door.y-21,3,3);
    // Soft warm pools of light sit against the floor, not over the labels.
    if(!state.reducedMotion){
      for(let i=0;i<3;i++){
        const x=project(3+i*4.3,1.1).x,y=project(3+i*4.3,1.1).y;
        ctx.fillStyle=`rgba(232,196,116,${.06+.025*Math.sin(time*.003+i)})`;
        ctx.beginPath();ctx.arc(x,y,35,0,Math.PI*2);ctx.fill();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Zelda-style top-down overworld. Interiors keep their separate isometric view.
  // ---------------------------------------------------------------------------
  function hashNoise(x,y,n=0){
    const v=Math.sin(x*127.1+y*311.7+n*74.7)*43758.5453;
    return v-Math.floor(v);
  }
  const topPoint = (x,y) => ({x:Math.round(x*TOP_TILE_W),y:Math.round(y*TOP_TILE_H)});
  function segmentDistance(px,py,ax,ay,bx,by){
    const dx=bx-ax,dy=by-ay;
    const t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(px-(ax+t*dx),py-(ay+t*dy));
  }
  function isTopPath(x,y){
    if(Math.hypot(x-altar.x,y-altar.y)<1.75)return true;
    return pathSegments.some(seg=>segmentDistance(x,y,seg.a[0],seg.a[1],seg.b[0],seg.b[1])<seg.width);
  }
  function drawGrassTile(tx,ty,time){
    const x=tx*TOP_TILE_W,y=ty*TOP_TILE_H;
    const edge=tx<0||ty<0||tx>=WORLD_W||ty>=WORLD_H;
    if(edge){
      const dark=['#182a24','#1c3028','#1b2d25','#21342a'][Math.floor(hashNoise(tx,ty,2)*4)];
      ctx.fillStyle=dark;ctx.fillRect(x,y,TOP_TILE_W,TOP_TILE_H);
      for(let i=0;i<13;i++){
        const px=x+Math.floor(hashNoise(tx,ty,i+3)*TOP_TILE_W/4)*4;
        const py=y+Math.floor(hashNoise(ty,tx,i+9)*TOP_TILE_H/4)*4;
        ctx.fillStyle=i%3?'#294437':'#34513a';ctx.fillRect(px,py,4,4);
      }
      return;
    }
    const path=isTopPath(tx+.5,ty+.5);
    const grass=['#172e2a','#1b342d','#1a302b','#20372e','#162c28','#1c342d'];
    const stone=['#454d4d','#53574f','#424a49','#5c5a50','#474f4b'];
    ctx.fillStyle=path?stone[Math.floor(hashNoise(tx,ty,1)*stone.length)]:grass[Math.floor(hashNoise(tx,ty,1)*grass.length)];
    ctx.fillRect(x,y,TOP_TILE_W,TOP_TILE_H);
    // Tight, high-frequency pixel texture gives the ground the dense 16-bit look.
    for(let i=0;i<27;i++){
      const px=x+Math.floor(hashNoise(tx,ty,i+5)*13)*4;
      const py=y+Math.floor(hashNoise(ty,tx,i+17)*10)*4;
      if(path){
        ctx.fillStyle=i%3===0?'rgba(221,207,158,.28)':'rgba(70,68,48,.15)';
      }else{
        ctx.fillStyle=i%4===0?'rgba(125,172,89,.25)':i%4===1?'rgba(16,61,37,.23)':'rgba(176,203,111,.10)';
      }
      ctx.fillRect(px,py,4+(i%3)*2,3+(i%2)*2);
    }
    if(!path){
      // Fine grass blades and tiny flowers are baked into individual tiles.
      for(let i=0;i<4;i++){
        const px=x+Math.floor(hashNoise(tx,ty,i+41)*13)*4;
        const py=y+Math.floor(hashNoise(ty,tx,i+57)*10)*4;
        ctx.fillStyle=i===0?'#8d9d66':'#426148';ctx.fillRect(px,py,2,5);
      }
    }else{
      ctx.fillStyle='rgba(60,58,42,.20)';ctx.fillRect(x+8,y+8,7,3);ctx.fillRect(x+37,y+29,9,3);
      ctx.fillStyle='rgba(232,217,167,.26)';ctx.fillRect(x+23,y+6,5,3);ctx.fillRect(x+47,y+18,4,4);
    }
    ctx.strokeStyle=path?'rgba(68,65,46,.11)':'rgba(17,56,35,.10)';ctx.lineWidth=1;
    ctx.strokeRect(x+.5,y+.5,TOP_TILE_W-1,TOP_TILE_H-1);
  }
  function drawTopGround(time,left,top,right,bottom){
    for(let ty=Math.floor(top)-1;ty<=Math.ceil(bottom)+1;ty++)
      for(let tx=Math.floor(left)-1;tx<=Math.ceil(right)+1;tx++)drawGrassTile(tx,ty,time);
    // Pale broken flagstones run along the village paths.
    for(let ty=Math.floor(top);ty<=Math.ceil(bottom);ty++)for(let tx=Math.floor(left);tx<=Math.ceil(right);tx++){
      if(!isTopPath(tx+.5,ty+.5))continue;
      const x=tx*TOP_TILE_W,y=ty*TOP_TILE_H;
      for(let j=0;j<3;j++){
        const sx=x+8+Math.floor(hashNoise(tx,ty,j+80)*42);
        const sy=y+7+Math.floor(hashNoise(ty,tx,j+91)*29);
        ctx.fillStyle=j===0?'rgba(228,217,171,.42)':'rgba(70,67,48,.25)';ctx.fillRect(sx,sy,5,3);
      }
    }
  }
  function drawTopTree(tree,time){
    const x=Math.round(tree.x*TOP_TILE_W),y=Math.round(tree.y*TOP_TILE_H);
    const s=tree.variant===1?1.08:tree.variant===2?.9:1;
    const sway=state.reducedMotion?0:Math.round(Math.sin(time*(Math.PI*2)/(720+tree.phase%260)+tree.phase)*2);
    const bob=state.reducedMotion?0:Math.round(Math.sin(time/1100+tree.phase)*1.3);
    ctx.fillStyle='rgba(7,25,20,.42)';ctx.fillRect(x-29*s,y-2,61*s,20*s);
    // Trunk and root pixels.
    ctx.fillStyle='#3b2c20';ctx.fillRect(x-7*s,y-17,14*s,30*s);
    ctx.fillStyle='#755039';ctx.fillRect(x-4*s,y-11,5*s,19*s);
    ctx.fillStyle='#2a281e';ctx.fillRect(x-15*s,y+7,11*s,6*s);ctx.fillRect(x+5*s,y+6,12*s,6*s);
    const cy=y-35+bob;
    const blocks=[[-25,-14,27,27],[-14,-30,34,34],[7,-24,30,29],[-33,-2,31,26],[4,-4,34,25],[-12,-49,29,27],[-3,-35,33,30]];
    // Dark outline under each canopy clump.
    ctx.fillStyle='#102f26';
    blocks.forEach(([bx,by,bw,bh])=>ctx.fillRect(x+bx*s+sway-4,cy+by*s+4,bw*s+8,bh*s));
    const greens=tree.variant===1?['#183d31','#22513b','#2b5b3c','#3c7043']:tree.variant===2?['#17392f','#204b37','#2a563c','#386a42']:['#1b4030','#24533a','#2e603e','#416f47'];
    blocks.forEach(([bx,by,bw,bh],i)=>{
      ctx.fillStyle=greens[i%greens.length];ctx.fillRect(x+bx*s+sway,cy+by*s,bw*s,bh*s);
      ctx.fillStyle='rgba(13,54,37,.42)';ctx.fillRect(x+bx*s+sway,cy+(by+bh-5)*s,bw*s,5*s);
    });
    // Pixel highlights, leaf clusters, and occasional bright tips.
    for(let i=0;i<19;i++){
      const px=x+(-28+hashNoise(tree.x,tree.y,i)*60)*s+sway;
      const py=cy+(-43+hashNoise(tree.y,tree.x,i+30)*49)*s;
      ctx.fillStyle=i%4===0?'#78915b':i%3===0?'#496c48':'#31563e';
      ctx.fillRect(Math.round(px/4)*4,Math.round(py/4)*4,4+(i%3)*2,4);
    }
    ctx.fillStyle='#9ac76a';ctx.fillRect(x-15*s+sway,cy-39*s,8*s,4*s);ctx.fillRect(x+12*s+sway,cy-17*s,7*s,4*s);
  }
  function drawGrassClump(clump,time){
    const x=Math.round(clump.x*TOP_TILE_W),y=Math.round(clump.y*TOP_TILE_H);
    const sway=state.reducedMotion?0:Math.round(Math.sin(time*(Math.PI*2)/(690+clump.phase%290)+clump.phase)*2);
    ctx.fillStyle='rgba(13,45,27,.2)';ctx.fillRect(x-4,y+2,14,4);
    for(let i=0;i<5;i++){
      const gx=x+(i-2)*4,lean=sway*(i%2?1:-1);
      ctx.fillStyle=i%2?'#82ae5d':'#a5c86b';
      ctx.fillRect(gx+lean,y-5-(i%3)*3,3,8+(i%2)*2);
      ctx.fillStyle='#d0d88a';ctx.fillRect(gx+lean,y-7-(i%3)*3,2,2);
    }
    if(clump.phase%5<1){ctx.fillStyle='#e4d59a';ctx.fillRect(x+8+sway,y-7,4,4);}
  }
  function drawTopHouse(house,small=false){
    const x=Math.round(house.x*TOP_TILE_W),y=Math.round(house.y*TOP_TILE_H);
    const w=(house.w||3)*TOP_TILE_W,h=(house.d||2.3)*TOP_TILE_H;
    const l=x-w/2,t=y-h/2,style=house.style||"cottage";
    ctx.fillStyle='rgba(2,7,7,.55)';ctx.fillRect(l-18,t+18,w+36,h+38);
    // Foundation and walls. Extra depth pixels make the buildings feel grounded.
    ctx.fillStyle='#171d1b';ctx.fillRect(l+1,t+17,w-2,h+8);
    ctx.fillStyle=house.wall||'#756b59';ctx.fillRect(l+7,t+13,w-14,h-4);
    ctx.fillStyle='rgba(15,18,17,.48)';ctx.fillRect(l+8,t+h-23,w-16,20);
    for(let yy=t+24;yy<t+h-26;yy+=23){
      ctx.fillStyle='rgba(224,211,173,.11)';ctx.fillRect(l+11,yy,w-22,2);
      ctx.fillStyle='rgba(9,13,12,.18)';ctx.fillRect(l+11,yy+11,w-22,2);
    }
    if(style==="guild"){
      // Roman basilica facade with a broken triangular pediment and tall stone columns.
      ctx.fillStyle='#242a2b';ctx.fillRect(l-16,t-4,w+32,h*.42);
      ctx.fillStyle='#565b56';ctx.fillRect(l-10,t+1,w+20,12);
      for(let step=0;step<7;step++){
        ctx.fillStyle=step%2?'#77796f':'#8d8978';
        ctx.fillRect(x-w*.32+step*8,t-34+step*7,w*.64-step*16,8);
      }
      ctx.fillStyle='#aaa18a';ctx.fillRect(x-8,t-40,16,8);ctx.fillRect(x-4,t-47,8,7);
      const cols=5;
      for(let i=0;i<cols;i++){
        const cx=l+30+i*((w-60)/(cols-1));
        ctx.fillStyle='#252a29';ctx.fillRect(cx-9,t+10,18,h*.58+6);
        ctx.fillStyle='#b3ad98';ctx.fillRect(cx-6,t+13,12,h*.56);
        ctx.fillStyle='#d2c5a5';ctx.fillRect(cx-10,t+12,20,6);ctx.fillRect(cx-9,t+h*.56,18,6);
        ctx.fillStyle='#59605a';ctx.fillRect(cx-2,t+20,3,h*.46);
      }
      ctx.fillStyle='#171b1c';ctx.fillRect(x-23,t+h-48,46,48);
      ctx.fillStyle='#8e826a';ctx.fillRect(x-18,t+h-45,36,4);ctx.fillRect(x-13,t+h-40,26,31);
      ctx.fillStyle='#2a3030';ctx.fillRect(x-9,t+h-37,18,28);
      ctx.fillStyle='#ae9470';ctx.fillRect(l+12,t+h-10,w-24,7);ctx.fillRect(l+19,t+h-3,w-38,5);
      // Weathered cracks and missing blocks.
      ctx.fillStyle='#333735';ctx.fillRect(l+20,t+40,5,19);ctx.fillRect(l+w-38,t+70,7,4);ctx.fillRect(x+25,t+4,12,5);
      ctx.fillStyle='#a99a7b';ctx.fillRect(l+20,t+39,2,11);ctx.fillRect(l+w-39,t+69,4,2);
      ctx.fillStyle='#33393a';ctx.fillRect(x-w*.28,t-4,18,8);ctx.fillRect(x+w*.21,t-13,9,9);
    }else if(style==="library"){
      // A broad, multi-wing archive with a slate roof, dormers, and illuminated windows.
      ctx.fillStyle='#242e30';ctx.fillRect(l-13,t+1,w+26,h*.52);
      ctx.fillStyle='#344448';ctx.fillRect(l-8,t+5,w+16,h*.42);
      ctx.fillStyle='#59645f';ctx.fillRect(l+3,t+10,w-6,8);
      for(let yy=t+24;yy<t+h-27;yy+=13){
        for(let xx=l+15;xx<l+w-10;xx+=22){
          ctx.fillStyle='#171f20';ctx.fillRect(xx,yy,14,18);
          ctx.fillStyle=(Math.floor(xx/22+yy/13)%3===0)?'#d6b976':'#798f83';ctx.fillRect(xx+3,yy+3,8,12);
          ctx.fillStyle='#2e3430';ctx.fillRect(xx+6,yy+3,2,12);
        }
      }
      ctx.fillStyle='#b3a47f';ctx.fillRect(x-36,t-10,72,14);ctx.fillRect(x-27,t-21,54,12);ctx.fillRect(x-16,t-32,32,12);
      ctx.fillStyle='#202728';ctx.fillRect(x-20,t-18,40,32);ctx.fillStyle='#8d947e';ctx.fillRect(x-13,t-14,26,23);
      ctx.fillStyle='#242d2b';ctx.fillRect(x-13,t+h-50,26,51);ctx.fillStyle='#d6bd83';ctx.fillRect(x-5,t+h-47,10,44);
      ctx.fillStyle='#bba77d';ctx.fillRect(l+8,t+h-18,w-16,7);ctx.fillRect(l+18,t+h-11,w-36,5);
      ctx.fillStyle='#7f897d';ctx.fillRect(l+12,t+18,4,6);ctx.fillRect(l+w-17,t+18,4,6);
    }else if(style==="records"){
      // Civic records office: symmetrical stonework, dome, portico, and fenced grounds.
      ctx.fillStyle='#4c504b';ctx.fillRect(l-12,t+10,w+24,h*.56);
      ctx.fillStyle='#9a927d';ctx.fillRect(l-5,t+15,w+10,10);
      ctx.fillStyle='#73776d';ctx.fillRect(l+2,t+24,w-4,h*.44);
      ctx.fillStyle='#252b29';ctx.fillRect(x-w*.25,t-15,w*.5,42);
      for(let i=0;i<7;i++){ctx.fillStyle=i%2?'#918b78':'#aaa18b';ctx.fillRect(x-54+i*18,t-29+(i<3?i*5:(6-i)*5),18,8);}
      ctx.fillStyle='#b0a68e';ctx.fillRect(x-42,t-43,84,13);ctx.fillRect(x-30,t-51,60,10);ctx.fillRect(x-12,t-57,24,8);
      for(let i=0;i<6;i++){
        const cx=l+25+i*((w-50)/5);
        ctx.fillStyle='#2d302e';ctx.fillRect(cx-7,t+33,14,h*.39+4);
        ctx.fillStyle='#c4b99c';ctx.fillRect(cx-4,t+34,8,h*.39);
        ctx.fillStyle='#e0d2b0';ctx.fillRect(cx-8,t+31,16,5);
      }
      ctx.fillStyle='#1e2423';ctx.fillRect(x-21,t+h-44,42,45);ctx.fillStyle='#8a7d62';ctx.fillRect(x-16,t+h-41,32,40);
      ctx.fillStyle='#202725';ctx.fillRect(x-9,t+h-36,18,35);
      ctx.fillStyle='#c8b98e';ctx.fillRect(l+8,t+h-9,w-16,6);ctx.fillRect(l+16,t+h-3,w-32,5);
      ctx.fillStyle='#d5c7a4';ctx.fillRect(x-40,t+3,80,4);
    }else if(style==="workshop"){
      // A broad timber-and-stone maker's shed with a visible open work bay.
      ctx.fillStyle='#1a201e';ctx.fillRect(l-17,t+5,w+34,h-4);
      ctx.fillStyle='#55483a';ctx.fillRect(l-8,t+12,w+16,h-18);
      ctx.fillStyle='#786044';ctx.fillRect(l+4,t+19,w-8,h-28);
      // Heavy roof overhang, layered shingles, and exposed cross-bracing.
      ctx.fillStyle='#171e1c';ctx.fillRect(l-22,t-22,w+44,24);
      ctx.fillStyle=house.roof||'#292a27';ctx.fillRect(l-17,t-28,w+34,20);
      ctx.fillStyle='#51483b';ctx.fillRect(l-10,t-34,w+20,8);
      for(let xx=l-12;xx<l+w+12;xx+=16){ctx.fillStyle=xx%2?'#76634a':'#4c4033';ctx.fillRect(xx,t-24,11,5);ctx.fillStyle='rgba(214,184,128,.20)';ctx.fillRect(xx+2,t-31,7,3);}
      // Broad double doors and side tool windows.
      ctx.fillStyle='#1c211f';ctx.fillRect(x-52,t+h-83,104,75);
      ctx.fillStyle='#6d5237';ctx.fillRect(x-46,t+h-78,92,67);
      ctx.fillStyle='#322a23';ctx.fillRect(x-3,t+h-77,6,65);
      for(let xx of [x-36,x+29]){ctx.fillStyle='#241f1a';ctx.fillRect(xx-10,t+47,20,25);ctx.fillStyle='#d4aa62';ctx.fillRect(xx-7,t+50,14,19);ctx.fillStyle='#f0ca7b';ctx.fillRect(xx-3,t+53,6,13);}
      ctx.fillStyle='#b9925c';ctx.fillRect(l+8,t+8,7,h-26);ctx.fillRect(l+w-15,t+8,7,h-26);
      ctx.fillStyle='#d1b17b';ctx.fillRect(l+4,t+7,w-8,6);ctx.fillRect(l+4,t+h-14,w-8,6);
      // Chiselled stone foundation and small roof vents.
      for(let xx=l+10;xx<l+w-5;xx+=22){ctx.fillStyle='#393d36';ctx.fillRect(xx,t+h-7,17,4);ctx.fillStyle='#9a7950';ctx.fillRect(xx+4,t+h-9,5,2);}
      ctx.fillStyle='#d5b978';ctx.fillRect(x-9,t-8,18,5);ctx.fillRect(x-5,t-15,10,7);
    }else{
      // Small village cottages have uneven timber beams and patched slate roofs.
      ctx.fillStyle='#292b25';ctx.fillRect(l-7,t+7,w+14,h-12);
      ctx.fillStyle=house.wall||'#82745d';ctx.fillRect(l+4,t+15,w-8,h-27);
      ctx.fillStyle='#302b29';ctx.fillRect(l-8,t-8,w+16,16);
      ctx.fillStyle=house.roof||'#42403a';ctx.fillRect(l-3,t-13,w+6,10);ctx.fillRect(l+6,t-20,w-12,8);
      for(let xx=l+8;xx<l+w-8;xx+=15){ctx.fillStyle='rgba(221,210,177,.16)';ctx.fillRect(xx,t-10,8,3);}
      ctx.fillStyle='#211f1d';ctx.fillRect(x-12,t+h-34,24,34);ctx.fillStyle='#8a6541';ctx.fillRect(x-8,t+h-31,16,30);
      ctx.fillStyle='#b5a17a';ctx.fillRect(l+7,t+h-8,w-14,5);
    }
    // All entrances share one generous, player-sized doorway and centered approach.
    const doorW=86,doorH=94,doorY=t+h-doorH+2;
    ctx.fillStyle='#141918';ctx.fillRect(x-doorW/2-5,doorY-4,doorW+10,doorH+5);
    ctx.fillStyle='#76583c';ctx.fillRect(x-doorW/2,doorY,doorW,doorH);
    ctx.fillStyle='#181e1b';ctx.fillRect(x-doorW/2+7,doorY+6,doorW-14,doorH-6);
    ctx.fillStyle='#342b22';ctx.fillRect(x-3,doorY+8,6,doorH-8);
    ctx.fillStyle='#d6b36f';ctx.fillRect(x+doorW/2-15,doorY+doorH*.53,4,5);
    ctx.fillStyle='#b99b66';ctx.fillRect(x-doorW/2-5,doorY-4,doorW+10,5);
    // Aged stone steps and doorstep.
    ctx.fillStyle='#242a26';ctx.fillRect(x-48,t+h+3,96,7);ctx.fillStyle='#958a71';ctx.fillRect(x-43,t+h+4,86,5);ctx.fillRect(x-34,t+h+10,68,4);
    // Window lamps flicker as warm pixels.
    if(style!=="guild"&&style!=="stable"){
      const winY=t+h-49;
      ctx.fillStyle='#171e1a';ctx.fillRect(l+20,winY,18,19);ctx.fillRect(l+w-38,winY,18,19);
      ctx.fillStyle='#b58b4f';ctx.fillRect(l+23,winY+3,12,13);ctx.fillRect(l+w-35,winY+3,12,13);
      ctx.fillStyle='#f0c77c';ctx.fillRect(l+27,winY+5,4,8);ctx.fillRect(l+w-31,winY+5,4,8);
    }
    const label=house.label||house.title.replace('THE ','');
    ctx.fillStyle='#111714';ctx.fillRect(x-75,t-72,150,17);ctx.strokeStyle=house.trim||'#b99b66';ctx.lineWidth=2;ctx.strokeRect(x-75,t-72,150,17);
    ctx.fillStyle='#dfc58c';ctx.font='8px "Press Start 2P", monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label.length>17?label.slice(0,16):label,x,t-63);
  }

  function drawHorse(horse,time){
    const p=topPoint(horse.x,horse.y),x=p.x,y=p.y;
    const cycle=(time/1000+horse.phase)%5.8;
    const look=cycle>3.2?Math.sin((cycle-3.2)*1.3):0;
    const nod=state.reducedMotion?0:Math.round(Math.sin(time*.002+horse.phase)*1.2);
    ctx.fillStyle='rgba(4,7,6,.38)';ctx.fillRect(x-26,y+8,54,8);
    ctx.fillStyle='#34241d';ctx.fillRect(x-18,y-4,9,19);ctx.fillRect(x+8,y-4,9,19);
    ctx.fillStyle='#4a3328';ctx.fillRect(x-20,y-20,40,26);ctx.fillRect(x-24,y-15,48,17);
    ctx.fillStyle='#76513a';ctx.fillRect(x-14,y-24,31,24);ctx.fillRect(x-8,y-29,21,12);
    ctx.fillStyle='#8a6344';ctx.fillRect(x-12,y-22,25,6);ctx.fillRect(x-18,y-12,33,5);
    // Head looks around every few seconds, then settles back into an idle pose.
    const hx=x+17+Math.round(look*5),hy=y-25+nod;
    ctx.fillStyle='#4d3528';ctx.fillRect(hx-3,hy-7,12,20);ctx.fillRect(hx+3,hy+7,9,8);
    ctx.fillStyle='#8a6344';ctx.fillRect(hx,hy-4,9,10);ctx.fillStyle='#201918';ctx.fillRect(hx+6,hy,3,3);
    ctx.fillStyle='#29201c';ctx.fillRect(hx-1,hy-13,3,8);ctx.fillRect(hx+6,hy-12,3,7);
    ctx.fillStyle='#241b18';ctx.fillRect(x-20,y-23,8,3);ctx.fillRect(x-16,y-27,9,5);
    ctx.fillStyle='#b48b5c';ctx.fillRect(x-14,y-21,12,2);
  }
  function drawWorkbench(){
    const p=topPoint(workbench.x,workbench.y),x=p.x,y=p.y;
    ctx.fillStyle='rgba(3,7,6,.48)';ctx.fillRect(x-49,y+10,100,10);
    ctx.fillStyle='#35251d';ctx.fillRect(x-42,y-8,84,11);ctx.fillRect(x-34,y+2,8,21);ctx.fillRect(x+25,y+2,8,21);
    ctx.fillStyle='#88613c';ctx.fillRect(x-47,y-17,94,11);ctx.fillStyle='#c09a60';ctx.fillRect(x-42,y-15,84,3);
    // Hammer, calipers, small vice, and scattered stone blanks.
    ctx.fillStyle='#343b3a';ctx.fillRect(x-28,y-26,19,8);ctx.fillStyle='#b9b7a8';ctx.fillRect(x-22,y-31,5,17);
    ctx.fillStyle='#98754b';ctx.fillRect(x+2,y-29,5,18);ctx.fillRect(x-4,y-30,17,5);
    ctx.fillStyle='#252b2b';ctx.fillRect(x+23,y-25,13,10);ctx.fillStyle='#8b9994';ctx.fillRect(x+25,y-28,9,4);
    const bits=[[-79,17,'#6d716b'],[-62,28,'#8a887a'],[61,22,'#6d716b'],[79,13,'#9d917a'],[-34,33,'#777b70']];
    for(const [bx,by,c] of bits){ctx.fillStyle='#1b201e';ctx.fillRect(x+bx-5,y+by+2,13,5);ctx.fillStyle=c;ctx.fillRect(x+bx-6,y+by-4,12,7);ctx.fillRect(x+bx-2,y+by-7,6,4);}
  }
  function drawWorkshopTrinkets(){
    worldItems.forEach((item,i)=>{
      const p=topPoint(item.x,item.y),x=p.x,y=p.y;
      ctx.fillStyle='rgba(1,5,5,.38)';ctx.fillRect(x-10,y+4,22,4);
      ctx.fillStyle=item.color;ctx.fillRect(x-8,y-8,16,10);
      ctx.fillStyle='#20282a';ctx.fillRect(x-10,y-10,20,3);
      if(item.kind==='servo'){ctx.fillStyle='#dad3c0';ctx.fillRect(x-4,y-13,8,5);ctx.fillStyle='#64696a';ctx.fillRect(x-3,y-4,6,4);}
      if(item.kind==='circuit'){ctx.fillStyle='#e3c77a';ctx.fillRect(x-5,y-6,3,3);ctx.fillRect(x+2,y-2,3,3);ctx.fillStyle='#c4d6bb';ctx.fillRect(x-1,y-11,2,4);}
      if(item.kind==='robot'){ctx.fillStyle='#d9e1da';ctx.fillRect(x-4,y-13,8,7);ctx.fillStyle='#a34a42';ctx.fillRect(x-2,y-11,2,2);ctx.fillRect(x+1,y-11,2,2);}
      if(item.kind==='gear'){ctx.fillStyle='#f0d28c';ctx.fillRect(x-3,y-7,6,7);ctx.fillRect(x-8,y-4,16,3);}
    });
  }
  function drawWorkshopStable(time){
    const x=stable.x*TOP_TILE_W,y=stable.y*TOP_TILE_H,w=stable.w*TOP_TILE_W,h=stable.d*TOP_TILE_H;
    const l=x-w/2,t=y-h/2;
    ctx.fillStyle='rgba(2,6,6,.55)';ctx.fillRect(l-14,t+16,w+28,h+18);
    // Back wall and side posts make this read as a separate horse shed, not a porch.
    ctx.fillStyle='#342a22';ctx.fillRect(l,t+8,w,h-12);
    ctx.fillStyle='#72563a';ctx.fillRect(l+9,t+15,w-18,h-28);
    ctx.fillStyle='#211f1b';ctx.fillRect(l+14,t+20,w-28,h-36);
    ctx.fillStyle='#765a3b';ctx.fillRect(l-5,t+2,10,h-7);ctx.fillRect(l+w-5,t+2,10,h-7);
    ctx.fillStyle='#a17c4e';ctx.fillRect(l-9,t+1,w+18,8);
    // Deep charcoal roof with timber rafters and a peaked pixel ridge.
    ctx.fillStyle='#1a211e';ctx.fillRect(l-15,t-17,w+30,23);
    ctx.fillStyle='#34362e';ctx.fillRect(l-10,t-24,w+20,12);
    ctx.fillStyle='#65513b';ctx.fillRect(l-4,t-29,w+8,7);
    for(let xx=l+7;xx<l+w-5;xx+=20){ctx.fillStyle='#8d704a';ctx.fillRect(xx,t-16,5,18);}
    // Stall divisions and open lower frontage. The animals remain visible from the path.
    for(let i=1;i<3;i++){const sx=l+i*w/3;ctx.fillStyle='#98764d';ctx.fillRect(sx-4,t+20,8,h-32);ctx.fillStyle='#c2a16b';ctx.fillRect(sx-7,t+19,14,5);}
    ctx.fillStyle='#211d18';ctx.fillRect(l+12,t+h-30,w-24,6);
    ctx.fillStyle='#b18b58';ctx.fillRect(l+12,t+h-28,w-24,4);
    ctx.fillStyle='#d4b17a';ctx.fillRect(l+8,t+9,5,7);ctx.fillRect(l+w-13,t+9,5,7);
    // Stable sign.
    ctx.fillStyle='#3b2c20';ctx.fillRect(x-2,t-45,4,24);ctx.fillStyle='#8e6b42';ctx.fillRect(x-61,t-53,122,15);
    ctx.fillStyle='#dbc18a';ctx.fillRect(x-56,t-50,112,8);ctx.fillStyle='#29251d';ctx.font='7px "Press Start 2P", monospace';ctx.textAlign='center';ctx.fillText('STABLE',x,t-44);
    // Hay bales and buckets sit inside the open stalls.
    for(const [hx,hy] of [[l+33,t+h-38],[l+w-43,t+h-38]]){ctx.fillStyle='#98743d';ctx.fillRect(hx,hy,25,13);ctx.fillStyle='#d3b36b';ctx.fillRect(hx+3,hy-3,18,4);ctx.fillStyle='#694d2d';ctx.fillRect(hx+11,hy,3,13);}
    const bucketX=l+w-22,bucketY=t+h-24;ctx.fillStyle='#4b5551';ctx.fillRect(bucketX,bucketY,14,13);ctx.fillStyle='#a2aaa0';ctx.fillRect(bucketX+2,bucketY,10,3);
  }
  function drawStableSignAndHay(){ /* stable details are drawn as part of drawWorkshopStable */ }
  function drawWorldItem(item){
    const p=topPoint(item.x,item.y),x=p.x,y=p.y;
    ctx.fillStyle='rgba(1,5,5,.4)';ctx.fillRect(x-9,y+3,18,5);
    ctx.fillStyle=item.color;ctx.fillRect(x-7,y-8,14,10);ctx.fillStyle='#111a19';ctx.fillRect(x-8,y-10,16,3);
    if(item.kind==='servo'){ctx.fillStyle='#e2d8c3';ctx.fillRect(x-3,y-13,6,5);ctx.fillStyle='#566067';ctx.fillRect(x-2,y-3,4,4);}
    else if(item.kind==='circuit'){ctx.fillStyle='#f1d17d';ctx.fillRect(x-4,y-6,3,3);ctx.fillRect(x+2,y-2,3,3);}
    else if(item.kind==='robot'){ctx.fillStyle='#d7e0dc';ctx.fillRect(x-4,y-13,8,6);ctx.fillStyle='#a34a42';ctx.fillRect(x-2,y-11,2,2);}
    else{ctx.fillStyle='#f0d18b';ctx.fillRect(x-2,y-12,4,8);ctx.fillRect(x-7,y-8,14,3);}
  }
  function drawPark(time){
    const x=park.x*TOP_TILE_W,y=park.y*TOP_TILE_H,w=park.w*TOP_TILE_W,h=park.h*TOP_TILE_H;
    const l=x-w/2,t=y-h/2,r=x+w/2,b=y+h/2;
    ctx.fillStyle='rgba(3,8,8,.42)';ctx.fillRect(l-10,t+12,w+20,h+12);
    // The garden is cut into the same ground plane, with a continuous low hedge curb.
    ctx.fillStyle='#1d3027';ctx.fillRect(l,t,w,h);
    ctx.fillStyle='#344c36';ctx.fillRect(l+10,t+10,w-20,h-20);
    for(let i=0;i<95;i++){
      const px=l+18+hashNoise(i,park.y,3)*(w-36),py=t+16+hashNoise(park.x,i,5)*(h-32);
      ctx.fillStyle=i%4===0?'#788b5b':i%3===0?'#3e6244':'#516b46';ctx.fillRect(px,py,4+(i%3)*2,4);
    }
    // Stone walkways form a clear cross through the park and meet the west gate.
    ctx.fillStyle='#777563';ctx.fillRect(l+12,y-13,w-24,26);ctx.fillRect(x-13,t+12,26,h-24);
    ctx.fillStyle='#a9a083';
    for(let px=l+17;px<r-15;px+=30){ctx.fillRect(px,y-10,18,3);ctx.fillRect(px+7,y+5,13,3);}
    for(let py=t+18;py<b-14;py+=30){ctx.fillRect(x-10,py,3,18);ctx.fillRect(x+5,py+7,3,13);}
    // Continuous hedge border, with a deliberate west-side entrance from the library path.
    ctx.fillStyle='#14271f';ctx.fillRect(l,t,w,17);ctx.fillRect(l,b-17,w,17);ctx.fillRect(r-17,t,17,h);
    ctx.fillRect(l,t,17,(h-park.gate*TOP_TILE_H)/2);ctx.fillRect(l,t+h/2+park.gate*TOP_TILE_H/2,17,(h-park.gate*TOP_TILE_H)/2);
    for(let xx=l+8;xx<r-8;xx+=20){ctx.fillStyle='#456547';ctx.fillRect(xx,t-3,14,20);ctx.fillRect(xx,b-17,14,20);}
    for(let yy=t+8;yy<b-8;yy+=20){ctx.fillStyle='#456547';ctx.fillRect(r-17,yy,20,14);}
    // Reading pergola, stone planters, and two full-size benches.
    for(const bx of [x-2.8*TOP_TILE_W,x+2.8*TOP_TILE_W]){
      const by=y+1.2*TOP_TILE_H;ctx.fillStyle='#3b2b20';ctx.fillRect(bx-34,by-8,68,9);ctx.fillRect(bx-27,by+1,8,17);ctx.fillRect(bx+19,by+1,8,17);
      ctx.fillStyle='#a17b4d';ctx.fillRect(bx-37,by-13,74,8);ctx.fillStyle='#d0b17a';ctx.fillRect(bx-32,by-12,64,3);
    }
    // Planters anchor the corners and keep the garden from feeling like a floating rectangle.
    for(const [px,py] of [[l+50,t+47],[r-50,t+47],[l+50,b-45],[r-50,b-45]]){
      ctx.fillStyle='#252e27';ctx.fillRect(px-17,py-8,34,15);ctx.fillStyle='#3d6540';ctx.fillRect(px-14,py-19,28,14);ctx.fillStyle='#7c9e58';ctx.fillRect(px-6,py-22,10,5);
    }
    // Small stone gateposts at the west entrance.
    ctx.fillStyle='#8b826b';ctx.fillRect(l-2,y-park.gate*TOP_TILE_H/2-7,12,30);ctx.fillRect(l-2,y+park.gate*TOP_TILE_H/2-23,12,30);
    ctx.fillStyle='#c0ad7f';ctx.fillRect(l-4,y-park.gate*TOP_TILE_H/2-10,16,6);ctx.fillRect(l-4,y+park.gate*TOP_TILE_H/2+1,16,6);
    ctx.fillStyle='#d9c18c';ctx.font='7px "Press Start 2P", monospace';ctx.textAlign='center';ctx.fillText('THE READING GARDEN',x,t+31);
  }
  function drawParkVisitor(n,time){
    let x=n.baseX,y=n.baseY;
    if(n.kind==='walker'){
      x+=Math.sin(time*.00022+n.phase)*.46;
      y+=Math.cos(time*.00019+n.phase)*.30;
    }
    const p=topPoint(x,y),px=p.x,py=p.y;
    const walk=n.kind==='walker'?Math.sin(time*.006+n.phase):0;
    const bob=n.kind==='reader'?Math.sin(time*.001+n.phase)*.6:Math.abs(walk)*1.5;
    ctx.fillStyle='rgba(2,6,7,.42)';ctx.fillRect(px-15,py+7,30,7);
    // Properly scaled village folk: head, coat, arms, legs, hair, and boots.
    ctx.fillStyle='#171a1b';ctx.fillRect(px-9,py-22+bob,8,24+walk*2);ctx.fillRect(px+2,py-22+bob,8,24-walk*2);
    ctx.fillStyle='#27292a';ctx.fillRect(px-11,py-1+bob,11,6);ctx.fillRect(px+1,py-1+bob,12,6);
    ctx.fillStyle=n.coat||'#53665a';ctx.fillRect(px-14,py-49+bob,28,29);ctx.fillRect(px-18,py-44+bob,7,20);ctx.fillRect(px+11,py-44+bob,7,20);
    ctx.fillStyle='#d8d0bc';ctx.fillRect(px-4,py-47+bob,8,20);
    ctx.fillStyle='#5f3030';ctx.fillRect(px-2,py-44+bob,4,12);
    ctx.fillStyle=n.skin||'#c58c68';ctx.fillRect(px-10,py-68+bob,20,19);ctx.fillRect(px-13,py-62+bob,4,7);ctx.fillRect(px+9,py-62+bob,4,7);
    ctx.fillStyle=n.hair||'#332b25';ctx.fillRect(px-12,py-72+bob,24,8);ctx.fillRect(px-11,py-66+bob,4,5);ctx.fillRect(px+7,py-66+bob,4,5);
    ctx.fillStyle='#211d1c';ctx.fillRect(px-6,py-59+bob,3,3);ctx.fillRect(px+3,py-59+bob,3,3);
    if(n.kind==='reader'){
      ctx.fillStyle='#e4d6af';ctx.fillRect(px+12,py-43+bob,15,10);ctx.fillStyle='#795d3b';ctx.fillRect(px+18,py-43+bob,2,10);ctx.fillStyle='#c4a56e';ctx.fillRect(px+13,py-45+bob,13,2);
    }else{
      ctx.fillStyle=n.skin||'#c58c68';ctx.fillRect(px-20,py-36+bob+walk*2,7,6);ctx.fillRect(px+14,py-36+bob-walk*2,7,6);
    }
    if(state.speechBubble&&state.speechBubble.id===n.id&&time<state.speechBubble.until){
      const lines=state.speechBubble.text.match(/.{1,27}(?:\s|$)/g)||[state.speechBubble.text];
      const clean=lines.slice(0,3).map(v=>v.trim());
      const bw=226,bh=clean.length*13+15,bx=px-bw/2,by=py-118-bh;
      ctx.fillStyle='rgba(8,13,14,.96)';ctx.fillRect(bx-3,by-3,bw+6,bh+6);
      ctx.fillStyle='#d4bd85';ctx.fillRect(bx,by,bw,bh);ctx.fillStyle='#171e1b';ctx.fillRect(bx+3,by+3,bw-6,bh-6);
      ctx.fillStyle='#f0e2bd';ctx.font='6px "Press Start 2P", monospace';ctx.textAlign='left';ctx.textBaseline='top';
      clean.forEach((line,i)=>ctx.fillText(line,bx+9,by+8+i*13));
      ctx.fillStyle='#d4bd85';ctx.fillRect(px-5,by+bh,10,6);ctx.fillRect(px-2,by+bh+5,5,4);
    }
  }
  function drawRecordsFence(){
    const x=recordsEnclosure.x*TOP_TILE_W,y=recordsEnclosure.y*TOP_TILE_H;
    const halfW=recordsEnclosure.halfW*TOP_TILE_W,halfH=recordsEnclosure.halfH*TOP_TILE_H;
    const l=x-halfW,r=x+halfW,t=y-halfH,b=y+halfH,gate=recordsEnclosure.gate*TOP_TILE_W;
    ctx.fillStyle='rgba(5,8,8,.36)';ctx.fillRect(l-5,t+7,halfW*2+10,halfH*2+8);
    // One clean rectangle, dimensioned around the building, with the gate centered on its door.
    ctx.fillStyle='#191f1d';ctx.fillRect(l,t,r-l,7);ctx.fillRect(l,b-7,r-l,7);ctx.fillRect(l,t,7,b-t);ctx.fillRect(r-7,t,7,b-t);
    ctx.fillStyle='#8a806a';ctx.fillRect(l,t,r-l,4);ctx.fillRect(l,b-4,(r-l-gate)/2,4);ctx.fillRect(x+gate/2,b-4,(r-l-gate)/2,4);ctx.fillRect(l,t,4,b-t);ctx.fillRect(r-4,t,4,b-t);
    // Evenly spaced stone posts and matching capstones.
    for(let xx=l+10;xx<r-8;xx+=36){
      ctx.fillStyle='#282c29';ctx.fillRect(xx-4,t-5,9,18);ctx.fillRect(xx-4,b-13,9,18);
      ctx.fillStyle='#b1a382';ctx.fillRect(xx-6,t-8,13,5);if(Math.abs(xx-x)>gate/2+15)ctx.fillRect(xx-6,b-15,13,5);
    }
    for(let yy=t+12;yy<b-10;yy+=36){
      for(const xx of [l,r-8]){ctx.fillStyle='#282c29';ctx.fillRect(xx,yy,9,17);ctx.fillStyle='#b1a382';ctx.fillRect(xx-3,yy-3,15,5);}
    }
    // Gate piers and a visibly open central passage.
    for(const gx of [x-gate/2,x+gate/2]){ctx.fillStyle='#252c29';ctx.fillRect(gx-6,b-23,12,23);ctx.fillStyle='#c0ad83';ctx.fillRect(gx-9,b-27,18,6);ctx.fillStyle='#d2bb83';ctx.fillRect(gx-2,b-19,4,10);}
  }
  function drawTopAltar(time){
    const x=Math.round(altar.x*TOP_TILE_W),y=Math.round(altar.y*TOP_TILE_H);
    const progress=state.found.size,complete=progress===4;
    // Dark ritual clearing and concentric moss-covered stones.
    ctx.fillStyle='rgba(5,10,11,.55)';ctx.beginPath();ctx.ellipse(x,y+8,138,82,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#1b2928';ctx.beginPath();ctx.ellipse(x,y+3,119,71,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#303b38';ctx.beginPath();ctx.ellipse(x,y,103,61,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#59615a';ctx.beginPath();ctx.ellipse(x,y-4,82,47,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#2a3432';ctx.beginPath();ctx.ellipse(x,y-7,66,37,0,0,Math.PI*2);ctx.fill();
    // Broken rune stones on the rim.
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,rx=x+Math.cos(a)*99,ry=y+Math.sin(a)*54;
      ctx.fillStyle=i%2?'#4a554d':'#747866';ctx.fillRect(rx-8,ry-5,16,10);ctx.fillStyle='#1b2927';ctx.fillRect(rx-5,ry+3,11,3);
    }
    // The relic is drawn first, then the stone covers its lower half. Each rune lifts it farther out.
    const lift=state.altarLift;
    ctx.fillStyle='#12191a';ctx.fillRect(x-18,y-61-lift,36,8);ctx.fillRect(x-22,y-53-lift,44,31);ctx.fillRect(x-16,y-22-lift,32,12);ctx.fillRect(x-7,y-10-lift,14,8);
    ctx.fillStyle='#a88b54';ctx.fillRect(x-14,y-57-lift,28,5);ctx.fillRect(x-18,y-51-lift,36,25);ctx.fillRect(x-12,y-25-lift,24,10);ctx.fillRect(x-5,y-14-lift,10,5);
    ctx.fillStyle='#263c40';ctx.fillRect(x-11,y-50-lift,22,26);ctx.fillStyle='#c6b37b';ctx.fillRect(x-3,y-47-lift,6,18);ctx.fillRect(x-8,y-40-lift,16,5);
    ctx.fillStyle='#e0c98c';ctx.fillRect(x-2,y-64-lift,4,6);
    // Broken rock face and moss conceal the shield's lower section.
    ctx.fillStyle='#151c1b';ctx.fillRect(x-29,y-27,58,35);
    ctx.fillStyle='#8a8c79';ctx.fillRect(x-22,y-32,44,15);ctx.fillRect(x-17,y-42,34,12);
    ctx.fillStyle='#46534d';ctx.fillRect(x-18,y-24,36,36);ctx.fillRect(x-13,y+10,26,11);ctx.fillRect(x-6,y+20,12,8);
    ctx.fillStyle='#6e7963';ctx.fillRect(x-22,y-26,8,5);ctx.fillRect(x+13,y-29,9,5);
    // Four rune sockets brighten individually as the fragments return.
    const colors=['#d7b66f','#8eb3a5','#b4a0d1','#c98e72'];
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2-Math.PI/4,sx=x+Math.cos(a)*55,sy=y+Math.sin(a)*30;
      ctx.fillStyle=progress>i?colors[i]:'#202c2a';ctx.fillRect(sx-7,sy-7,14,14);
      ctx.fillStyle=progress>i?'#fff0b8':'#0c1414';ctx.fillRect(sx-3,sy-3,6,6);
    }
    if(complete){
      const pulse=state.reducedMotion?0:Math.round(Math.sin(time*.006)*2);
      drawPixelCrest(x,y-86+pulse,1.18);
      ctx.fillStyle=`rgba(238,201,119,${.12+.08*Math.sin(time*.004)})`;ctx.fillRect(x-82,y-133,164,5);
    }
  }

  function drawPixelCrest(x,y,scale=1){
    const u=4*scale;ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    // Eight-bit shield silhouette with gold edge, dark enamel, and AP monogram.
    ctx.fillStyle='#171b17';
    ctx.fillRect(-20,-18,40,8);ctx.fillRect(-24,-10,48,19);ctx.fillRect(-20,9,40,12);ctx.fillRect(-12,21,24,8);ctx.fillRect(-5,29,10,5);
    ctx.fillStyle='#d9b45f';ctx.fillRect(-17,-15,34,6);ctx.fillRect(-21,-9,42,16);ctx.fillRect(-17,7,34,12);ctx.fillRect(-10,19,20,7);ctx.fillRect(-4,26,8,4);
    ctx.fillStyle='#243b33';ctx.fillRect(-13,-11,26,31);ctx.fillRect(-8,20,16,4);
    ctx.fillStyle='#f1dc9c';ctx.fillRect(-3,-7,6,21);ctx.fillRect(-9,0,18,5);
    ctx.fillStyle='#fff0bb';ctx.fillRect(-2,-5,4,17);ctx.fillRect(-7,1,14,3);
    ctx.fillStyle='#d4ad5a';ctx.fillRect(-27,-2,5,5);ctx.fillRect(22,-2,5,5);ctx.fillRect(-3,-25,6,5);
    ctx.restore();
  }
  function drawTopLantern(l,time){
    const x=Math.round(l.x*TOP_TILE_W),y=Math.round(l.y*TOP_TILE_H);
    ctx.fillStyle='rgba(4,8,12,.48)';ctx.fillRect(x-10,y-2,20,7);
    ctx.fillStyle='#3c3026';ctx.fillRect(x-3,y-22,6,23);ctx.fillStyle='#8a653d';ctx.fillRect(x-10,y-30,20,14);
    ctx.fillStyle='#d09d50';ctx.fillRect(x-7,y-27,14,9);ctx.fillStyle='#ffe39a';ctx.fillRect(x-3,y-25,6,6);
    ctx.fillStyle='#24201b';ctx.fillRect(x-13,y-33,26,4);ctx.fillRect(x-8,y-37,16,4);
  }
  function drawLanternGlow(l,time){
    const x=Math.round(l.x*TOP_TILE_W),y=Math.round(l.y*TOP_TILE_H)-17;
    const flicker=state.reducedMotion?1:(.88+.12*Math.sin(time*.006+l.x*1.7));
    ctx.save();ctx.globalCompositeOperation='screen';
    const g=ctx.createRadialGradient(x,y,4,x,y,126);
    g.addColorStop(0,`rgba(255,194,94,${.22*flicker})`);g.addColorStop(.35,`rgba(214,151,68,${.12*flicker})`);g.addColorStop(1,'rgba(177,112,48,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,126,0,Math.PI*2);ctx.fill();
    // Pixelated square falloff keeps the light in the same chunky visual language as the tiles.
    const cell=18;
    for(let gy=-5;gy<=5;gy++)for(let gx=-5;gx<=5;gx++){
      const d=Math.hypot(gx,gy);if(d>5.25)continue;
      const a=Math.max(0,(1-d/5.4)*.12*flicker);
      if(((gx*3+gy*5+l.x*7)|0)%4===0)continue;
      ctx.fillStyle=`rgba(238,174,82,${a})`;ctx.fillRect(x+gx*cell,y+gy*cell,cell,cell);
    }
    ctx.restore();
  }
  function drawTopDecor(d,time){
    const x=Math.round(d.x*TOP_TILE_W),y=Math.round(d.y*TOP_TILE_H);
    if(d.kind==='well'){
      ctx.fillStyle='#182722';ctx.fillRect(x-28,y-5,56,16);ctx.fillStyle='#77836c';ctx.fillRect(x-25,y-24,50,24);ctx.fillStyle='#344b40';ctx.fillRect(x-18,y-20,36,15);ctx.fillStyle='#9fa88b';ctx.fillRect(x-3,y-29,6,7);
    }else if(d.kind==='bench'){
      ctx.fillStyle='#493422';ctx.fillRect(x-24,y-8,48,7);ctx.fillRect(x-18,y,6,12);ctx.fillRect(x+12,y,6,12);ctx.fillStyle='#9a7043';ctx.fillRect(x-25,y-12,50,7);
    }else if(d.kind==='barrels'){
      for(let i=0;i<2;i++){ctx.fillStyle='#49321f';ctx.fillRect(x-16+i*20,y-13,14,24);ctx.fillStyle='#a57945';ctx.fillRect(x-15+i*20,y-10,12,4);ctx.fillRect(x-15+i*20,y+5,12,4);}
    }else if(d.kind==='flowers'){
      for(let i=0;i<5;i++){const sway=state.reducedMotion?0:Math.round(Math.sin(time*(Math.PI*2)/(740+(d.phase||0)*16)+(d.phase||0)+i)*2);ctx.fillStyle='#56894b';ctx.fillRect(x-12+i*6+sway,y-9,3,10);ctx.fillStyle=i%2?'#eacb85':'#e7d5a0';ctx.fillRect(x-13+i*6+sway,y-13,5,5);}
    }else if(d.kind==='rock'){
      ctx.fillStyle='#303e35';ctx.fillRect(x-17,y-5,34,14);ctx.fillRect(x-11,y-14,24,12);ctx.fillStyle='#82907b';ctx.fillRect(x-7,y-12,10,4);ctx.fillStyle='#a4a78d';ctx.fillRect(x-4,y-9,5,3);
    }else if(d.kind==='bush'){
      ctx.fillStyle='#173e2b';ctx.fillRect(x-20,y-5,40,17);ctx.fillRect(x-13,y-14,28,13);ctx.fillStyle='#347c45';ctx.fillRect(x-11,y-12,13,8);ctx.fillRect(x+4,y-8,10,7);ctx.fillStyle='#92b75b';ctx.fillRect(x-7,y-12,5,4);ctx.fillRect(x+8,y-8,4,3);
    }else if(d.kind==='sign'){
      ctx.fillStyle='#4b3422';ctx.fillRect(x-3,y-20,6,23);ctx.fillStyle='#a17b4a';ctx.fillRect(x-31,y-28,62,13);ctx.fillStyle='#30261c';ctx.font='6px "Press Start 2P", monospace';ctx.textAlign='center';ctx.fillText(d.label||'VILLAGE',x,y-19);
    }
  }
  function drawTuxedoPlayer(time){
    const p=topPoint(state.player.x,state.player.y),x=p.x,y=p.y;
    const moving=state.player.moving&&!state.reducedMotion;
    const step=moving?Math.sin(state.player.walkTime*13):0;
    const idle=state.reducedMotion?0:Math.sin(time*.0022+0.7);
    const facing=state.player.facing||'down';
    const bob=moving?Math.abs(step)*-2:Math.round(idle*1.1);
    const armSwing=moving?step*4:Math.sin(time*.0017+1.1)*1.4;
    ctx.fillStyle='rgba(1,6,7,.52)';ctx.fillRect(x-20,y+8,40,9);ctx.fillRect(x-13,y+14,26,4);
    // Long charcoal trousers, polished shoes, and a clear two-frame walking step.
    ctx.fillStyle='#11151a';ctx.fillRect(x-11,y-12+(step>0?2:0),9,18);ctx.fillRect(x+2,y-12+(step<0?2:0),9,18);
    ctx.fillStyle='#3b4246';ctx.fillRect(x-12,y+3+(step>0?2:0),11,5);ctx.fillRect(x+1,y+3+(step<0?2:0),12,5);
    ctx.fillStyle='#080d12';ctx.fillRect(x-14,y+7+(step>0?2:0),14,6);ctx.fillRect(x+1,y+7+(step<0?2:0),15,6);
    // Coat torso and animated arms. Idle arms move subtly; walking arms swing opposite the legs.
    ctx.fillStyle='#0c1118';ctx.fillRect(x-15,y-40+bob,30,29);ctx.fillRect(x-19,y-36+bob,7,22);ctx.fillRect(x+12,y-36+bob,7,22);
    ctx.fillStyle='#29313b';ctx.fillRect(x-12,y-38+bob,24,24);
    ctx.fillStyle='#111923';ctx.fillRect(x-18,y-34+bob+armSwing,7,17);ctx.fillRect(x+11,y-34+bob-armSwing,7,17);
    ctx.fillStyle='#bd8967';ctx.fillRect(x-18,y-18+bob+armSwing,7,5);ctx.fillRect(x+11,y-18+bob-armSwing,7,5);
    // White shirt, crisp lapels, small waistcoat buttons, and burgundy tie.
    ctx.fillStyle='#eee8dc';ctx.fillRect(x-4,y-39+bob,8,25);ctx.fillStyle='#11151c';ctx.fillRect(x-12,y-39+bob,7,12);ctx.fillRect(x+5,y-39+bob,7,12);
    ctx.fillStyle='#d9d0bf';ctx.fillRect(x-2,y-37+bob,4,10);ctx.fillStyle='#8e3737';ctx.fillRect(x-2,y-35+bob,4,5);ctx.fillRect(x-3,y-30+bob,6,7);
    ctx.fillStyle='#b99d69';ctx.fillRect(x-1,y-20+bob,2,2);ctx.fillRect(x-1,y-14+bob,2,2);
    // Head silhouette changes with direction. Up shows the back of the head; down looks toward camera.
    const hy=y-44+bob;
    if(facing==='up'){
      ctx.fillStyle='#211d1c';ctx.fillRect(x-13,hy-18,26,20);ctx.fillRect(x-16,hy-11,6,14);ctx.fillRect(x+10,hy-11,6,14);
      ctx.fillStyle='#33251f';ctx.fillRect(x-10,hy-15,20,15);ctx.fillStyle='#181719';ctx.fillRect(x-14,hy-20,28,8);ctx.fillRect(x-8,hy-25,18,7);
      ctx.fillStyle='#5a3927';ctx.fillRect(x-10,hy-9,20,7);
      ctx.fillStyle='#10161e';ctx.fillRect(x-9,hy+1,18,4);
    }else if(facing==='left'||facing==='right'){
      ctx.save();if(facing==='left'){ctx.translate(x*2,0);ctx.scale(-1,1);}
      ctx.fillStyle='#211c1c';ctx.fillRect(x-11,hy-17,22,21);
      ctx.fillStyle='#c68e68';ctx.fillRect(x-8,hy-15,16,16);ctx.fillRect(x+7,hy-8,5,6);
      ctx.fillStyle='#221d1d';ctx.fillRect(x-12,hy-19,25,7);ctx.fillRect(x-7,hy-24,18,7);ctx.fillRect(x+7,hy-15,7,8);
      // Side glasses, eye and nose give the profile an actual direction.
      ctx.fillStyle='#111923';ctx.fillRect(x+2,hy-10,10,7);ctx.fillStyle='#d8c69c';ctx.fillRect(x+3,hy-9,7,5);ctx.fillStyle='#171b21';ctx.fillRect(x+6,hy-8,3,3);
      ctx.fillStyle='#1a2028';ctx.fillRect(x+10,hy-3,6,3);
      ctx.restore();
    }else{
      // Facing down toward the camera, with a warm face and visible pixel glasses.
      ctx.fillStyle='#201a1a';ctx.fillRect(x-13,hy-17,26,22);ctx.fillRect(x-16,hy-11,5,13);ctx.fillRect(x+11,hy-11,5,13);
      ctx.fillStyle='#c9906c';ctx.fillRect(x-10,hy-15,20,18);ctx.fillRect(x-13,hy-8,4,6);ctx.fillRect(x+9,hy-8,4,6);
      ctx.fillStyle='#1d1a1b';ctx.fillRect(x-14,hy-20,28,8);ctx.fillRect(x-9,hy-25,20,8);ctx.fillRect(x-15,hy-14,6,8);
      ctx.fillStyle='#3a2a24';ctx.fillRect(x-8,hy-18,16,4);
      // Glass frames and temples are intentionally chunky, visible pixel blocks.
      ctx.fillStyle='#1a2028';ctx.fillRect(x-10,hy-8,8,7);ctx.fillRect(x+2,hy-8,8,7);ctx.fillRect(x-2,hy-6,4,2);ctx.fillRect(x-14,hy-6,4,2);ctx.fillRect(x+10,hy-6,4,2);
      ctx.fillStyle='#a4c0c0';ctx.fillRect(x-8,hy-6,4,3);ctx.fillRect(x+4,hy-6,4,3);
      ctx.fillStyle='#35241e';ctx.fillRect(x-3,hy+1,6,2);
    }
    // Item held in the near hand, with a tiny shadow and item-specific pixel shape.
    if(state.handItem){
      const side=facing==='left'?-1:1;
      const hx=x+side*22,hy2=y-19+bob+(moving?armSwing:0);
      ctx.fillStyle='#b98a60';ctx.fillRect(hx-3,hy2-1,7,6);
      ctx.fillStyle=state.handItem.color||'#c6a36b';ctx.fillRect(hx-6,hy2-9,12,8);
      if(state.handItem.kind==='circuit'){ctx.fillStyle='#e0c57a';ctx.fillRect(hx-3,hy2-7,2,2);ctx.fillRect(hx+2,hy2-3,2,2);}
      else if(state.handItem.kind==='servo'){ctx.fillStyle='#e0d8c3';ctx.fillRect(hx-3,hy2-7,6,4);ctx.fillStyle='#5c6062';ctx.fillRect(hx-2,hy2-3,4,3);}
      else if(state.handItem.kind==='robot'){ctx.fillStyle='#d6dddf';ctx.fillRect(hx-2,hy2-7,4,5);ctx.fillStyle='#a14a42';ctx.fillRect(hx-1,hy2-5,2,2);}
      else{ctx.fillStyle='#f0d18b';ctx.fillRect(hx-2,hy2-7,4,5);}
    }
  }

  function drawFogTop(time,left,top,right,bottom){
    const clouds=[
      {x:39,y:36,w:9.0,p:.2,a:.20,s:.38},{x:48,y:42,w:10,p:1.7,a:.22,s:-.32},
      {x:24,y:25,w:8.5,p:3.3,a:.18,s:.25},{x:61,y:25,w:9,p:5.1,a:.20,s:-.28},
      {x:29,y:56,w:9.5,p:2.6,a:.19,s:.20},{x:58,y:57,w:10.5,p:4.2,a:.21,s:-.22},
      {x:73,y:31,w:8,p:5.7,a:.19,s:.25}
    ];
    for(const c of clouds){
      const drift=state.reducedMotion?0:Math.sin(time*.00011+c.p)*38+c.s*time*.018;
      const cx=Math.round(c.x*TOP_TILE_W+drift),cy=Math.round(c.y*TOP_TILE_H+Math.sin(time*.00018+c.p)*18);
      ctx.save();ctx.globalAlpha=c.a;ctx.fillStyle='#84948d';
      for(let i=0;i<13;i++){
        const bx=cx+(i-6)*25+Math.sin(time*.0003+i+c.p)*9;
        const by=cy+Math.sin(i*1.4+c.p+time*.00012)*10;
        ctx.fillRect(bx,by,58,16);ctx.fillRect(bx+8,by-10,36,12);ctx.fillRect(bx+18,by+13,42,9);
      }
      ctx.restore();
    }
  }
  function drawFogForeground(time,left,top,right,bottom){
    const banks=[
      {x:18,y:25,w:8.5,p:.4,a:.27,s:.010},{x:39,y:41,w:10,p:2.1,a:.31,s:-.008},
      {x:63,y:31,w:9,p:3.7,a:.29,s:.009},{x:55,y:57,w:11,p:5.2,a:.24,s:-.006},
      {x:28,y:58,w:8,p:1.4,a:.25,s:.007},{x:73,y:48,w:8,p:4.8,a:.28,s:-.009}
    ];
    ctx.save();ctx.globalCompositeOperation='screen';
    for(const b of banks){
      const drift=state.reducedMotion?0:Math.sin(time*.00013+b.p)*46+time*b.s;
      const x=b.x*TOP_TILE_W+drift,y=b.y*TOP_TILE_H+Math.cos(time*.00017+b.p)*24;
      ctx.globalAlpha=b.a;
      ctx.fillStyle='#9ba9a1';
      // Wide, broken pixel bands intentionally render after every actor and object.
      for(let i=0;i<15;i++){
        const xx=x+(i-7)*25+Math.sin(time*.00024+i+b.p)*12;
        const yy=y+Math.sin(i*1.1+b.p+time*.00014)*16;
        ctx.fillRect(xx,yy,68,17);ctx.fillRect(xx+10,yy-11,40,12);ctx.fillRect(xx+19,yy+13,48,10);
      }
      ctx.globalAlpha=b.a*.42;ctx.fillStyle='#c0cbc0';
      for(let i=0;i<7;i++)ctx.fillRect(x+(i-3)*52,y+Math.sin(i+b.p+time*.0002)*13,46,8);
    }
    ctx.restore();
  }
  function drawVignette(w,h){
    const g=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.18,w/2,h/2,Math.max(w,h)*.72);
    g.addColorStop(0,'rgba(4,8,10,0)');g.addColorStop(.62,'rgba(4,8,10,.10)');g.addColorStop(1,'rgba(3,7,10,.58)');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  }

  function drawAltarArrow(){
    if(state.found.size!==4)return;
    const rect=canvas.getBoundingClientRect();
    const dx=altar.x-state.player.x,dy=altar.y-state.player.y;
    const angle=Math.atan2(dy*TOP_TILE_H,dx*TOP_TILE_W)+Math.PI/2;
    const x=rect.width/2,y=82;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.fillStyle='#181b13';ctx.fillRect(-4,-25,8,28);ctx.fillRect(-13,-7,26,8);ctx.fillRect(-20,-2,13,8);ctx.fillRect(7,-2,13,8);
    ctx.fillStyle='#f0cf78';ctx.fillRect(-3,-22,6,25);ctx.fillRect(-11,-5,22,7);ctx.fillRect(-17,0,10,6);ctx.fillRect(7,0,10,6);
    ctx.fillStyle='#fff0ae';ctx.fillRect(-2,-18,3,13);ctx.restore();
    ctx.fillStyle='rgba(17,25,19,.88)';ctx.fillRect(x-111,y+31,222,20);
    ctx.strokeStyle='#d9bb74';ctx.lineWidth=2;ctx.strokeRect(x-111,y+31,222,20);
    ctx.fillStyle='#f1d99b';ctx.font='7px "Press Start 2P", monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('RETURN TO THE ALTAR',x,y+41);
  }
  function drawTopDownScene(time=0){
    if(!ctx||!canvas||!resizeCanvas())return;
    const w=state.width,h=state.height,dpr=state.dpr;
    // The world extends far beyond the camera viewport; only the nearby district is revealed.
    const zoom=w<650?1.20:clamp(Math.min(w/820,h/520),1.48,1.78);
    const cam=topPoint(state.player.x,state.player.y);
    const offsetX=Math.round((w/2-cam.x*zoom)*dpr)/dpr,offsetY=Math.round((h/2-cam.y*zoom)*dpr)/dpr;
    state.camera={offsetX,offsetY,zoom};
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#090f13';ctx.fillRect(0,0,w,h);
    ctx.setTransform(dpr*zoom,0,0,dpr*zoom,dpr*offsetX,dpr*offsetY);
    const left=-offsetX/(TOP_TILE_W*zoom),top=-offsetY/(TOP_TILE_H*zoom);
    const right=left+w/(TOP_TILE_W*zoom),bottom=top+h/(TOP_TILE_H*zoom);
    drawTopGround(time,left,top,right,bottom);
    grassClumps.forEach(g=>{if(g.x>left-1&&g.x<right+1&&g.y>top-1&&g.y<bottom+1&&!isTopPath(g.x,g.y))drawGrassClump(g,time);});
    drawFogTop(time,left,top,right,bottom);
    const objects=[];
    trees.forEach(t=>objects.push({depth:t.y+.4,draw:()=>drawTopTree(t,time)}));
    cottages.forEach(c=>objects.push({depth:c.y+c.d/2,draw:()=>drawTopHouse(c,true)}));
    // Draw the archive enclosure behind the building; its front and sides share the building's alignment.
    objects.push({depth:recordsEnclosure.y-recordsEnclosure.halfH,draw:()=>drawRecordsFence()});
    houses.forEach(house=>objects.push({depth:house.y+house.d/2,draw:()=>drawTopHouse(house,false)}));
    objects.push({depth:stable.y-1.0,draw:()=>drawWorkshopStable(time)});
    objects.push({depth:park.y-park.h/2+.2,draw:()=>drawPark(time)});
    objects.push({depth:workbench.y,draw:()=>drawWorkbench(time)});
    horses.forEach(h=>objects.push({depth:h.y+.65,draw:()=>drawHorse(h,time)}));
    parkVisitors.forEach(n=>objects.push({depth:n.baseY+.4,draw:()=>drawParkVisitor(n,time)}));
    worldItems.forEach(item=>objects.push({depth:item.y,draw:()=>drawWorldItem(item)}));
    lanterns.forEach(l=>objects.push({depth:l.y,draw:()=>drawTopLantern(l,time)}));
    decor.forEach(d=>objects.push({depth:d.y,draw:()=>drawTopDecor(d,time)}));
    objects.push({depth:altar.y,draw:()=>drawTopAltar(time)});
    objects.push({depth:state.player.y,draw:()=>drawTuxedoPlayer(time)});
    objects.sort((a,b)=>a.depth-b.depth).forEach(o=>o.draw());
    drawStableSignAndHay();
    // A subtle moonlit wash darkens the whole scene before warm lanterns cut through it.
    ctx.fillStyle='rgba(5,9,19,.25)';ctx.fillRect(left*TOP_TILE_W,top*TOP_TILE_H,(right-left)*TOP_TILE_W,(bottom-top)*TOP_TILE_H);
    lanterns.forEach(l=>{if(l.x>left-3&&l.x<right+3&&l.y>top-3&&l.y<bottom+3)drawLanternGlow(l,time);});
    // Foreground fog is deliberately the final world-space layer and passes OVER the player.
    drawFogForeground(time,left,top,right,bottom);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    drawVignette(w,h);
    drawAltarArrow();
    updatePrompt();
  }

  function drawScene(time=0) {
    if(state.scene==="overworld"){drawTopDownScene(time);return;}
    if (!ctx || !canvas) return;
    if (!resizeCanvas()) return;
    const w=state.width,h=state.height,dpr=state.dpr,zoom=state.zoom;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    drawBackground(w,h,time);
    const player=state.player;
    const cam=project(player.x,player.y);
    const offsetX=w/2-cam.x*zoom;
    const offsetY=h*.58-cam.y*zoom;
    ctx.setTransform(dpr*zoom,0,0,dpr*zoom,dpr*offsetX,dpr*offsetY);
    if(state.scene==="interior" && state.activeRoom){
      const room=rooms[state.activeRoom];
      drawRoom(room,time);
      // Sort displays and the player by depth so the character can pass in front of or behind a stand.
      const sorted=[...room.displays.map(o=>({depth:o.x+o.y,draw:()=>drawExhibit(o)})),{depth:player.x+player.y,draw:()=>drawPlayer(time)}].sort((a,b)=>a.depth-b.depth);
      sorted.forEach(o=>o.draw());
    } else {
      drawGround();
      const objects=[];
      trees.forEach(t=>objects.push({depth:t.x+t.y,draw:()=>drawTree(t,time)}));
      decor.forEach(d=>objects.push({depth:d.x+d.y,draw:()=>drawDecor(d)}));
      lanterns.forEach(l=>objects.push({depth:l.x+l.y,draw:()=>drawLantern(l,time)}));
      houses.forEach(house=>objects.push({depth:house.x+house.y+house.d/2,draw:()=>drawHouse(house)}));
      objects.push({depth:altar.x+altar.y,draw:()=>drawAltar(time)});
      objects.push({depth:player.x+player.y,draw:()=>drawPlayer(time)});
      objects.sort((a,b)=>a.depth-b.depth);
      objects.forEach(o=>o.draw());
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    // A narrow fog band adds a little 16-bit atmosphere without hiding the map.
    if(!state.reducedMotion){
      const y=h*.29+Math.sin(time*.0002)*12;
      const mist=ctx.createLinearGradient(0,y-30,0,y+36);
      mist.addColorStop(0,"rgba(183,199,169,0)");mist.addColorStop(.5,"rgba(183,199,169,.055)");mist.addColorStop(1,"rgba(183,199,169,0)");
      ctx.fillStyle=mist;ctx.fillRect(0,y-30,w,70);
    }
    updatePrompt();
  }

  function nearestOverworldTarget() {
    let best=null,bestD=Infinity;
    for(const n of parkVisitors){
      const nx=n.baseX+(n.kind==='walker'?Math.sin(state.now*.00022+n.phase)*.46:0);
      const ny=n.baseY+(n.kind==='walker'?Math.cos(state.now*.00019+n.phase)*.30:0);
      const d=Math.hypot(state.player.x-nx,state.player.y-ny);
      if(d<1.12&&d<bestD){best={type:"npc",item:n};bestD=d;}
    }
    for(const house of houses){
      const d=distance(state.player,house.anchor);
      if(d<1.35 && d<bestD){best={type:"house",item:house};bestD=d;}
    }
    if(!state.handItem){
      for(const item of worldItems){const d=distance(state.player,item);if(d<.88&&d<bestD){best={type:"item",item};bestD=d;}}
    }
    const altarD=distance(state.player,altar);
    if(altarD<1.55 && altarD<bestD){best={type:"altar",item:altar};bestD=altarD;}
    return best;
  }

  function nearestRoomTarget() {
    const room=rooms[state.activeRoom];
    if(!room) return null;
    let best=null,bestD=Infinity;
    for(const display of room.displays){
      const d=distance(state.player,display);
      if(d<1.28 && d<bestD){best={type:"display",item:display};bestD=d;}
    }
    const exit={x:7,y:11.0,title:"THE COURTYARD"};
    const exitD=distance(state.player,exit);
    if(exitD<1.25 && exitD<bestD){best={type:"exit",item:exit};bestD=exitD;}
    return best;
  }

  function updatePrompt() {
    if(!displayOverlay.classList.contains("hidden")||!pauseOverlay.classList.contains("hidden")||!settingsOverlay.classList.contains("hidden")){
      prompt.classList.add("hidden");return;
    }
    let target=null;
    if(state.scene==="overworld") target=nearestOverworldTarget();
    else target=nearestRoomTarget();
    if(state.handItem&&state.scene==="overworld"&&!target){promptText.textContent=`HOLDING ${state.handItem.name} · Q TO DROP`;prompt.classList.remove("hidden");return;}
    const visible=!!target && state.gameRunning && displayOverlay.classList.contains("hidden") && pauseOverlay.classList.contains("hidden") && settingsOverlay.classList.contains("hidden");
    prompt.classList.toggle("hidden",!visible);
    if(!visible) return;
    if(target.type==="npc") promptText.textContent="TALK · E";
    else if(target.type==="house") promptText.textContent=`ENTER ${target.item.title}`;
    else if(target.type==="item") promptText.textContent=`PICK UP ${target.item.name}`;
    else if(target.type==="altar") promptText.textContent=state.found.size===4?"RESTORE THE CREST · E / CLICK":"EXAMINE THE ALTAR";
    else if(target.type==="display") promptText.textContent=`INSPECT ${target.item.title}`;
    else promptText.textContent="EXIT TO THE COURTYARD";
  }

  function enterRoom(house) {
    state.speechBubble=null;
    state.scene="interior";
    state.activeRoom=house.room;
    state.player={x:7,y:9.5,facing:"down",moving:false,walkTime:0};
    addRune(house.room);
    setSceneLabels();
    drawScene(performance.now());
  }

  function exitRoom() {
    const house=houses.find(h=>h.room===state.activeRoom);
    state.speechBubble=null;
    state.scene="overworld";
    state.activeRoom=null;
    state.player={x:house?.anchor.x ?? 42,y:house?.anchor.y ?? 42,facing:"down",moving:false,walkTime:0};
    setSceneLabels();
    drawScene(performance.now());
  }

  function showDisplay({title,kicker,text,detail,section}) {
    byId("display-kicker").textContent=kicker||"FIELD NOTES";
    byId("display-title").textContent=title||"EXHIBIT";
    byId("display-content").innerHTML=`<p>${text||""}</p><p><strong>BEHIND THE BUILD</strong><br>${detail||"More details coming soon."}</p>`;
    byId("display-open-portfolio").textContent="OPEN PORTFOLIO ENTRY";
    byId("display-open-portfolio").onclick=()=>openPortfolio(section||"about");
    displayOverlay.classList.remove("hidden");
    state.popupRemaining=AUTO_CLOSE_MS;
    startPopupTimer();
  }

  function startPopupTimer() {
    clearTimeout(state.popupTimer);
    state.popupStarted=performance.now();
    const bar=byId("auto-close-bar");
    bar.style.animation="none";
    void bar.offsetWidth;
    bar.style.animation=`auto-fade ${state.popupRemaining}ms linear forwards`;
    state.popupTimer=setTimeout(dismissDisplay,state.popupRemaining);
  }

  function pausePopupTimer() {
    if(!state.popupTimer) return;
    clearTimeout(state.popupTimer);
    state.popupTimer=0;
    const elapsed=performance.now()-state.popupStarted;
    state.popupRemaining=Math.max(1500,state.popupRemaining-elapsed);
    byId("auto-close-bar").style.animationPlayState="paused";
  }

  function resumePopupTimer() {
    if(displayOverlay.classList.contains("hidden") || state.popupTimer) return;
    byId("auto-close-bar").style.animationPlayState="running";
    startPopupTimer();
  }

  function dismissDisplay() {
    if(!displayOverlay) return;
    clearTimeout(state.popupTimer);
    state.popupTimer=0;
    state.popupRemaining=AUTO_CLOSE_MS;
    displayOverlay.classList.add("hidden");
  }

  function showRestoredCrest(){
    byId("display-kicker").textContent="QUEST COMPLETE · THE FOUR RUNES REMEMBER";
    byId("display-title").textContent="THE WORKSHOP CREST";
    byId("display-content").innerHTML=`<div class="restored-crest-wrap"><div class="restored-crest"><span class="crest-crown">✦</span><b>AP</b><small>THE FORGOTTEN WORKSHOP</small></div><p>The four fragments are whole again. Creation, knowledge, leadership, and achievement now share one mark.</p><p><strong>Built with curiosity. Refined by persistence.</strong></p></div>`;
    byId("display-open-portfolio").textContent="VIEW THE PORTFOLIO";
    byId("display-open-portfolio").onclick=()=>openPortfolio("about");
    displayOverlay.classList.remove("hidden");state.popupRemaining=AUTO_CLOSE_MS;startPopupTimer();
  }

  function inspectAltar() {
    if(state.found.size===4){showRestoredCrest();return;}
    showDisplay({title:"THE OLD ALTAR",kicker:"A SMALL SIDE QUEST",text:`Four rune fragments are hidden in the village houses. You have found ${state.found.size} of 4.`,detail:"Visit the Workshop, Library, Guild Hall, and Hall of Records. Each house has its own walkable interior and displays. The quest is optional.",section:"about"});
  }

  function interact() {
    if(!displayOverlay.classList.contains("hidden") || !pauseOverlay.classList.contains("hidden") || !settingsOverlay.classList.contains("hidden")) return;
    if(state.scene==="overworld"){
      const target=nearestOverworldTarget();
      if(!target) return;
      if(target.type==="house") enterRoom(target.item);
      else if(target.type==="item"){
        const index=worldItems.findIndex(x=>x.id===target.item.id);
        if(index>=0){state.handItem=worldItems.splice(index,1)[0];promptText.textContent=`HOLDING ${state.handItem.name} · Q TO DROP`;}
      }
      else if(target.type==="npc"){
        state.speechBubble={id:target.item.id,text:target.item.line,until:state.now+5200};
      }
      else inspectAltar();
    } else {
      const target=nearestRoomTarget();
      if(!target) return;
      if(target.type==="display") showDisplay(target.item);
      else if(target.type==="exit") exitRoom();
    }
  }

  function isBlocked(next) {
    if(state.scene==="overworld"){
      const radius=.30;
      if(next.x<.55||next.y<.55||next.x>WORLD_W-.55||next.y>WORLD_H-.55)return true;
      const hitsRect=(cx,cy,hw,hh,pad=radius)=>Math.abs(next.x-cx)<hw+pad&&Math.abs(next.y-cy)<hh+pad;
      for(const house of houses){
        const inBody=hitsRect(house.x,house.y,house.w/2-.10,house.d/2-.10);
        const doorClear=Math.abs(next.x-house.anchor.x)<.76&&next.y>house.y+house.d/2-1.25&&next.y<house.anchor.y+.58;
        if(inBody&&!doorClear)return true;
      }
      for(const cottage of cottages){if(hitsRect(cottage.x,cottage.y,cottage.w/2-.12,cottage.d/2-.12))return true;}
      // Separate stable: solid walls, open front aisle, and solid animals inside.
      const stableDoor=Math.abs(next.x-stable.x)<.85&&next.y>stable.y+stable.d/2-1.1&&next.y<stable.y+stable.d/2+.45;
      if(hitsRect(stable.x,stable.y,stable.w/2-.1,stable.d/2-.1)&&!stableDoor)return true;
      if(distance(next,altar)<1.08)return true;
      for(const tree of trees){if(Math.hypot(next.x-tree.x,next.y-tree.y)<.70)return true;}
      for(const d of decor){
        if(d.kind==="well"&&Math.hypot(next.x-d.x,next.y-d.y)<.62)return true;
        if(d.kind==="bench"&&hitsRect(d.x,d.y,.50,.22))return true;
        if(d.kind==="barrels"&&hitsRect(d.x,d.y,.42,.28))return true;
        if(d.kind==="rock"&&Math.hypot(next.x-d.x,next.y-d.y)<.42)return true;
        if(d.kind==="bush"&&Math.hypot(next.x-d.x,next.y-d.y)<.48)return true;
        if(d.kind==="sign"&&hitsRect(d.x,d.y,.20,.32))return true;
      }
      if(hitsRect(workbench.x,workbench.y,.72,.34))return true;
      for(const horse of horses){if(Math.hypot(next.x-horse.x,next.y-horse.y)<.66)return true;}
      for(const lantern of lanterns){if(Math.hypot(next.x-lantern.x,next.y-lantern.y)<.20)return true;}
      // Park border colliders exactly match the drawn hedge rectangle. The west gate is the only opening.
      const pl=park.x-park.w/2,pr=park.x+park.w/2,pt=park.y-park.h/2,pb=park.y+park.h/2;
      const inY=next.y>pt&&next.y<pb,inX=next.x>pl&&next.x<pr;
      const atWestGate=Math.abs(next.y-park.y)<park.gate/2;
      if(Math.abs(next.x-pl)<.34&&inY&&!atWestGate)return true;
      if(Math.abs(next.x-pr)<.34&&inY)return true;
      if(Math.abs(next.y-pt)<.34&&inX)return true;
      if(Math.abs(next.y-pb)<.34&&inX)return true;
      // Park furniture and people use full-size footprints, so the player cannot walk through them.
      for(const bx of [park.x-2.8,park.x+2.8])if(hitsRect(bx,park.y+1.2,.58,.30))return true;
      for(const visitor of parkVisitors){
        const vx=visitor.baseX+(visitor.kind==='walker'?Math.sin(state.now*.00022+visitor.phase)*.46:0);
        const vy=visitor.baseY+(visitor.kind==='walker'?Math.cos(state.now*.00019+visitor.phase)*.30:0);
        if(Math.hypot(next.x-vx,next.y-vy)<.34)return true;
      }
      // Fence around the Hall of Records is measured from the building's enclosure, not hard-coded elsewhere.
      const fx=recordsEnclosure.x,fy=recordsEnclosure.y,hw=recordsEnclosure.halfW,hh=recordsEnclosure.halfH;
      const left=fx-hw,right=fx+hw,top=fy-hh,bottom=fy+hh,gate=recordsEnclosure.gate;
      if(Math.abs(next.x-left)<.26+radius&&next.y>top-radius&&next.y<bottom+radius)return true;
      if(Math.abs(next.x-right)<.26+radius&&next.y>top-radius&&next.y<bottom+radius)return true;
      if(Math.abs(next.y-top)<.26+radius&&next.x>left-radius&&next.x<right+radius)return true;
      const inGate=Math.abs(next.x-fx)<gate/2;
      if(Math.abs(next.y-bottom)<.26+radius&&next.x>left-radius&&next.x<right+radius&&!inGate)return true;
      return false;
    }
    const w=14,h=12;
    if(next.x<1.0||next.y<1.0||next.x>w-1||next.y>h-1.0)return true;
    const room=rooms[state.activeRoom];
    for(const display of room.displays){if(distance(next,display)<.52)return true;}
    return false;
  }

  function update(dt) {
    state.altarLift += (state.found.size*7-state.altarLift)*Math.min(1,dt*1.35);
    if(state.speechBubble&&state.now>state.speechBubble.until)state.speechBubble=null;
    const k=state.keys;
    let dx=0,dy=0;
    if(state.scene==="overworld"){
      if(k.ArrowUp||k.w||k.W){dy-=1;}
      if(k.ArrowDown||k.s||k.S){dy+=1;}
      if(k.ArrowLeft||k.a||k.A){dx-=1;}
      if(k.ArrowRight||k.d||k.D){dx+=1;}
      if(Math.abs(dy)>Math.abs(dx))state.player.facing=dy<0?"up":"down";
      else if(dx!==0)state.player.facing=dx<0?"left":"right";
      const moving=dx!==0||dy!==0;state.player.moving=moving;
      if(!moving)return;
      const len=Math.hypot(dx,dy);dx/=len;dy/=len;
      const speed=3.15*dt;
      const next={x:state.player.x+dx*speed,y:state.player.y+dy*speed};
      if(!isBlocked(next)){state.player.x=next.x;state.player.y=next.y;}
      else{
        const nx={x:state.player.x+dx*speed,y:state.player.y};
        const ny={x:state.player.x,y:state.player.y+dy*speed};
        if(!isBlocked(nx))state.player.x=nx.x;
        if(!isBlocked(ny))state.player.y=ny.y;
      }
      state.player.walkTime+=dt;return;
    }
    if(k.ArrowUp||k.w||k.W){dx-=1;dy-=1;}
    if(k.ArrowDown||k.s||k.S){dx+=1;dy+=1;}
    if(k.ArrowLeft||k.a||k.A){dx-=1;dy+=1;state.player.facing="left";}
    if(k.ArrowRight||k.d||k.D){dx+=1;dy-=1;state.player.facing="right";}
    const moving=dx!==0||dy!==0;state.player.moving=moving;if(!moving)return;
    const length=Math.hypot(dx,dy);dx/=length;dy/=length;
    const speed=2.55*dt;const next={x:state.player.x+dx*speed,y:state.player.y+dy*speed};
    if(!isBlocked(next)){state.player.x=next.x;state.player.y=next.y;}
    else{const nx={x:state.player.x+dx*speed,y:state.player.y},ny={x:state.player.x,y:state.player.y+dy*speed};if(!isBlocked(nx))state.player.x=nx.x;if(!isBlocked(ny))state.player.y=ny.y;}
    state.player.walkTime+=dt;
  }

  function gameLoop(timestamp) {
    if(!state.gameRunning) return;
    const dt=Math.min((timestamp-state.lastFrame)/1000||0,.04);
    state.lastFrame=timestamp;
    state.now=timestamp;
    if(displayOverlay.classList.contains("hidden") && pauseOverlay.classList.contains("hidden") && settingsOverlay.classList.contains("hidden")) update(dt);
    drawScene(timestamp);
    state.raf=requestAnimationFrame(gameLoop);
  }

  function keyDown(event) {
    const key=event.key;
    const movement=["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","w","a","s","d","W","A","S","D"];
    if(movement.includes(key)&&state.gameRunning&&!displayOverlay.classList.contains("hidden")) event.preventDefault();
    if(key==="Escape"){
      event.preventDefault();
      if(!settingsOverlay.classList.contains("hidden")){closeSettings();return;}
      if(!displayOverlay.classList.contains("hidden")){dismissDisplay();return;}
      if(!pauseOverlay.classList.contains("hidden")){closePause();return;}
      if(state.screen==="world-screen"){openPause();return;}
      if(state.screen==="overview-screen"){returnToGame();return;}
      if(state.screen==="title-screen"){openPortfolio("about");return;}
    }
    if((key==="q"||key==="Q")&&state.gameRunning&&state.handItem&&state.scene==="overworld"){
      event.preventDefault();state.handItem.x=state.player.x+.55;state.handItem.y=state.player.y+.15;worldItems.push(state.handItem);state.handItem=null;return;
    }
    if((key==="e"||key==="E"||key==="Enter")&&state.screen==="title-screen"&&key==="Enter"){beginGame();return;}
    if((key==="e"||key==="E")&&state.gameRunning&&displayOverlay.classList.contains("hidden")&&pauseOverlay.classList.contains("hidden")&&settingsOverlay.classList.contains("hidden")){event.preventDefault();interact();return;}
    if(movement.includes(key)&&state.gameRunning&&displayOverlay.classList.contains("hidden")&&pauseOverlay.classList.contains("hidden")&&settingsOverlay.classList.contains("hidden"))event.preventDefault();
    if(!event.repeat)state.keys[key]=true;
  }
  function keyUp(event){delete state.keys[event.key];}

  canvas?.addEventListener("click",(event)=>{
    if(state.screen!=="world-screen"||state.scene!=="overworld"||!state.camera||!displayOverlay.classList.contains("hidden"))return;
    const rect=canvas.getBoundingClientRect();
    const sx=event.clientX-rect.left,sy=event.clientY-rect.top;
    const wx=(sx-state.camera.offsetX)/state.camera.zoom/TOP_TILE_W;
    const wy=(sy-state.camera.offsetY)/state.camera.zoom/TOP_TILE_H;
    if(Math.hypot(wx-altar.x,wy-altar.y)<1.45){inspectAltar();}
  });

  // Controls and menus.
  byId("enter-world").addEventListener("click",beginGame);
  byId("open-overview-title").addEventListener("click",()=>openPortfolio("about"));
  byId("open-settings-title").addEventListener("click",openSettings);
  byId("hud-overview").addEventListener("click",()=>openPortfolio("about"));
  byId("pause-button").addEventListener("click",openPause);
  byId("resume-game").addEventListener("click",closePause);
  byId("pause-portfolio").addEventListener("click",()=>openPortfolio("about"));
  byId("pause-settings").addEventListener("click",openSettings);
  byId("return-title").addEventListener("click",()=>{stopGame();pauseOverlay.classList.add("hidden");switchScreen("title-screen");});
  byId("return-world").addEventListener("click",returnToGame);
  byId("overview-home").addEventListener("click",(event)=>{event.preventDefault();stopGame();switchScreen("title-screen");});
  byId("fallback-portfolio").addEventListener("click",()=>openPortfolio("about"));
  byId("display-dismiss").addEventListener("click",dismissDisplay);
  byId("settings-close").addEventListener("click",closeSettings);
  const displayPanel=displayOverlay.querySelector(".display-panel");
  displayPanel.addEventListener("mouseenter",pausePopupTimer);
  displayPanel.addEventListener("mouseleave",resumePopupTimer);
  displayOverlay.addEventListener("click",(event)=>{if(event.target===displayOverlay)dismissDisplay();});
  window.addEventListener("keydown",keyDown);
  window.addEventListener("keyup",keyUp);
  window.addEventListener("blur",()=>{state.keys=Object.create(null);});
  window.addEventListener("resize",()=>{if(state.screen==="world-screen"){resizeCanvas();drawScene(performance.now());}});

  const directionKeys={up:"ArrowUp",down:"ArrowDown",left:"ArrowLeft",right:"ArrowRight"};
  document.querySelectorAll("[data-dir]").forEach((button)=>{
    const key=directionKeys[button.dataset.dir];
    const start=(event)=>{event.preventDefault();state.keys[key]=true;};
    const stop=(event)=>{event.preventDefault();delete state.keys[key];};
    button.addEventListener("pointerdown",start);
    button.addEventListener("pointerup",stop);
    button.addEventListener("pointerleave",stop);
    button.addEventListener("pointercancel",stop);
  });

  function bindRange(id,outputId){
    const input=byId(id),output=byId(outputId);
    const saved=localStorage.getItem(id);
    if(saved!==null)input.value=saved;
    output.textContent=`${input.value}%`;
    input.addEventListener("input",()=>{output.textContent=`${input.value}%`;localStorage.setItem(id,input.value);});
  }
  bindRange("music-volume","music-output");
  bindRange("sfx-volume","sfx-output");
  byId("reduced-motion").checked=state.reducedMotion;
  byId("reduced-motion").addEventListener("change",(event)=>{state.reducedMotion=event.target.checked;localStorage.setItem("reduced-motion",String(state.reducedMotion));});

  document.querySelectorAll(".photo-slot").forEach((img)=>{
    const placeholder=img.nextElementSibling;
    img.addEventListener("load",()=>{img.classList.add("loaded");placeholder?.classList.add("hidden");});
    img.addEventListener("error",()=>{img.classList.remove("loaded");placeholder?.classList.remove("hidden");});
    if(img.complete&&img.naturalWidth>0){img.classList.add("loaded");placeholder?.classList.add("hidden");}
  });

  // A page-load render is not needed until the player enters the game.
  if(!ctx){fallback?.classList.remove("hidden");}
  updateRuneUI();
})();
