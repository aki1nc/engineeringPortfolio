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
    found: new Set(JSON.parse(localStorage.getItem("rune-fragments-v7") || "[]")),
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
    { id: "library", title: "THE LIBRARY", x: 67, y: 16.5, w: 17.2, d: 10.0, wall: "#77766c", roof: "#293437", trim: "#b8a47b", room: "library", style: "library", anchor: { x: 67, y: 22.45 } },
    { id: "guild", title: "THE GUILD HALL", x: 17, y: 54.5, w: 11.5, d: 7.5, wall: "#68665d", roof: "#292c30", trim: "#a99a7a", room: "guild", style: "guild", anchor: { x: 17, y: 59.2 } },
    { id: "records", title: "HALL OF RECORDS", x: 67, y: 54.5, w: 14.0, d: 8.5, wall: "#88816e", roof: "#333735", trim: "#c4b184", room: "records", style: "records", anchor: { x: 67, y: 59.7 } }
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
    {a:[42,42],b:[42,35],width:1.35},
    {a:[42,35],b:[42,30],width:1.28},
    {a:[42,30],b:[30,25],width:1.22}, {a:[30,25],b:[17,21.2],width:1.18},
    {a:[42,30],b:[55,25],width:1.22}, {a:[55,25],b:[67,22.45],width:1.18},
    {a:[42,42],b:[42,49],width:1.30},
    {a:[42,49],b:[30,55],width:1.22}, {a:[30,55],b:[17,59.2],width:1.18},
    {a:[42,49],b:[50,62],width:1.22}, {a:[50,62],b:[64,66.2],width:1.18},
    {a:[64,66.2],b:[67,62.0],width:1.16}, {a:[67,62.0],b:[67,59.7],width:1.05},
    {a:[67,22.45],b:[68.5,24.5],width:1.12}, {a:[68.5,24.5],b:[70.5,27.5],width:1.12},
    {a:[70.5,27.5],b:[74.2,29.2],width:1.0},
    {a:[74.2,29.2],b:[73.2,33.3],width:.88}, {a:[73.2,33.3],b:[80.5,33.3],width:.82},
    {a:[21,20.5],b:[28,20.5],width:.82}, {a:[17,21.2],b:[12.5,21.6],width:.82},
    {a:[17,20.5],b:[20.0,21.3],width:.78}, {a:[20.0,21.3],b:[20.8,23.0],width:.78},
    {a:[20.8,23.0],b:[16.5,24.0],width:.72},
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
      if(Math.abs(x-72.0)<10.2&&Math.abs(y-29.8)<7.5)return; // keep the integrated garden open
      if(Math.abs(x-67)<9.8&&Math.abs(y-54.5)<8.5)return; // clear civic courtyard
      if(x>8.5&&x<22&&y>20.5&&y<27.0)return; // open maker's testing yard
      if(Math.hypot(x-23.7,y-22.0)<1.3)return; // keep the windmill clear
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
    {x:34,y:39},{x:50,y:39},{x:34,y:46},{x:50,y:46},{x:19.3,y:22.6},{x:25.2,y:22.8},{x:68.5,y:25.5},{x:76.5,y:35.8}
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

  const stable = {x:28.2,y:16.8,w:6.6,d:4.8};
  const horses = [
    {x:26.8,y:17.25,phase:.4,coat:"#7b4a31",mane:"#241b18"},
    {x:29.5,y:17.25,phase:2.3,coat:"#8d8a82",mane:"#34383a"}
  ];
  const worldItems = [
    {id:"servo",x:10.2,y:22.9,name:"MICRO SERVO",kind:"servo",color:"#c6a36b"},
    {id:"circuit",x:11.8,y:24.6,name:"CONTROL BOARD",kind:"circuit",color:"#719c80"},
    {id:"rover",x:14.1,y:23.5,name:"TINY ROBOT",kind:"robot",color:"#8e9db4"},
    {id:"gear",x:14.8,y:25.1,name:"BRASS GEAR",kind:"gear",color:"#c59a55"},
    {id:"sensor",x:12.7,y:25.5,name:"DISTANCE SENSOR",kind:"sensor",color:"#8ba7a4"}
  ];
  const workbench = {x:20.25,y:21.45};
  const sandbox = {x:12.6,y:24.2,w:8.2,d:3.7};
  const windmill = {x:23.7,y:22.0};
  const park = {x:72.0,y:29.8,w:18.0,h:13.0};
  // Villagers roam the connected village paths. Readers remain seated in the library garden.
  const parkVisitors = [
    {id:"gardener",x:55,y:25,phase:.3,kind:"walker",speed:.62,path:[[55,25],[67,22.45],[68.5,24.5],[70.5,27.5],[74.2,29.2],[73.2,33.3],[80.5,33.3],[73.2,33.3],[70.5,27.5],[55,25]],pathIndex:0,coat:"#596c5b",skin:"#c58c68",hair:"#332b25",line:"Have you heard of Aniket Patil? They say he can turn sketches into machines."},
    {id:"courier",x:42,y:49,phase:2.2,kind:"walker",speed:.72,path:[[42,49],[30,55],[17,59.2],[30,55],[42,49],[50,62],[64,66.2],[67,62]],pathIndex:0,coat:"#6b5360",skin:"#d0a078",hair:"#42352c",line:"Aniket built a tiny robot arm. That's pretty cool."},
    {id:"traveler",x:42,y:30,phase:4.1,kind:"walker",speed:.58,path:[[42,30],[30,25],[42,30],[55,25],[42,30]],pathIndex:0,coat:"#465b70",skin:"#b98160",hair:"#211f20",line:"The village says Aniket never gives up on a design."},
    {id:"maker",x:20.4,y:23.1,phase:1.2,kind:"walker",speed:.46,path:[[20.4,23.1],[17,21.2],[12.5,21.6],[17,21.2],[20.4,23.1]],pathIndex:0,coat:"#6a6448",skin:"#d1a27e",hair:"#6b4c36",line:"Every good idea starts with a little tinkering."},
    {id:"reader",x:68.7,y:32.8,phase:2.8,kind:"reader",coat:"#6b5360",skin:"#d0a078",hair:"#42352c",line:"Aniket built a tiny robot arm. That's pretty cool."},
    {id:"reader-south",x:73.7,y:35.0,phase:5.3,kind:"reader",coat:"#6f6748",skin:"#d1a27e",hair:"#6b4c36",line:"Good things happen when curiosity meets patience."},
    {id:"elder",x:66.5,y:34.5,phase:3.4,kind:"walker",speed:.42,path:[[66.5,34.5],[73.2,33.3],[80.5,33.3],[73.2,33.3],[74.2,29.2],[66.5,34.5]],pathIndex:0,coat:"#6e5646",skin:"#c58f70",hair:"#b4b0a0",line:"A village is built one thoughtful detail at a time."}
  ];
  const recordsEnclosure = {x:67,y:54.5,halfW:8.65,halfH:7.45,gate:2.35};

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
    byId("quest-status").textContent = `${state.found.size} / 4`;
    byId("rune-pips").querySelectorAll("i").forEach((pip,i) => pip.classList.toggle("found", i < state.found.size));
    const task=byId("quest-task");
    if(task) task.textContent = state.found.size===4 ? "NEW TASK: RETURN TO THE ALTAR" : "NEW TASK: DISCOVER THE FOUR RUNES";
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
    localStorage.setItem("rune-fragments-v7",JSON.stringify([...state.found]));
    updateRuneUI();
  }

  function setSceneLabels() {
    const inside = state.scene === "interior" && state.activeRoom;
    const title = inside ? rooms[state.activeRoom].title : "THE FORGOTTEN WORKSHOP";
    byId("scene-title").textContent = title;
    byId("scene-label").textContent = inside ? `${title}  /  INTERIOR` : "THE ASHEN VILLAGE";
    const status=byId("hud-scene-mode");
    if(status) status.textContent = inside ? "INSIDE" : "EXPLORING";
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
    ctx.fillStyle='rgba(1,4,5,.58)';ctx.fillRect(l-22,t+22,w+44,h+42);
    ctx.fillStyle='#171c1a';ctx.fillRect(l+3,t+20,w-6,h-8);
    ctx.fillStyle=house.wall||'#756b59';ctx.fillRect(l+10,t+24,w-20,h-23);
    // Foundation stones and timber framing are shared, but each landmark gets its own silhouette.
    for(let xx=l+15;xx<l+w-12;xx+=30){ctx.fillStyle='#343a34';ctx.fillRect(xx,t+h-10,25,6);ctx.fillStyle='#8c8068';ctx.fillRect(xx+3,t+h-12,8,2);}
    if(style==="guild"){
      // The Guild Hall is an ancient order-house: cathedral-scale stonework without religious symbols.
      ctx.fillStyle='#171d20';ctx.fillRect(l-22,t+4,w+44,h*.75);
      ctx.fillStyle='#343d40';ctx.fillRect(l-14,t+9,w+28,h*.58);
      ctx.fillStyle='#5e655e';ctx.fillRect(l-8,t+14,w+16,11);
      // Tall crenellated side towers and slate spires.
      for(const tx of [l+24,l+w-24]){
        ctx.fillStyle='#20292b';ctx.fillRect(tx-22,t-46,44,h*.88);
        ctx.fillStyle='#59615a';ctx.fillRect(tx-17,t-39,34,h*.82);
        ctx.fillStyle='#252d30';ctx.fillRect(tx-25,t-54,50,13);
        for(let i=0;i<5;i++){ctx.fillStyle=i%2?'#333e40':'#687068';ctx.fillRect(tx-22+i*11,t-68+(i<2?i*7:(4-i)*7),11,10);}
        ctx.fillStyle='#9b9279';ctx.fillRect(tx-4,t-77,8,10);ctx.fillRect(tx-2,t-86,4,9);
      }
      // Long dark roof, ridges, and buttress shoulders.
      ctx.fillStyle='#20292c';ctx.fillRect(l+42,t-19,w-84,42);
      ctx.fillStyle='#414a4a';ctx.fillRect(l+50,t-25,w-100,10);
      for(let i=0;i<8;i++){const xx=l+55+i*((w-110)/7);ctx.fillStyle='#657068';ctx.fillRect(xx,t-18,3,36);}
      // Gothic pointed windows with amber stained glass.
      const cols=7;
      for(let i=0;i<cols;i++){
        const wx=l+42+i*((w-84)/(cols-1));
        ctx.fillStyle='#171e20';ctx.fillRect(wx-12,t+35,24,68);ctx.fillRect(wx-8,t+23,16,18);
        ctx.fillStyle=i%2?'#987b51':'#b49a66';ctx.fillRect(wx-7,t+42,14,51);
        ctx.fillStyle='#263236';ctx.fillRect(wx-2,t+42,4,51);ctx.fillRect(wx-7,t+64,14,3);
      }
      // Entry arch, buttresses, and guild crest.
      ctx.fillStyle='#151b1d';ctx.fillRect(x-53,t+h-94,106,96);ctx.fillRect(x-39,t+h-110,78,24);
      ctx.fillStyle='#7c7969';ctx.fillRect(x-47,t+h-91,94,90);ctx.fillRect(x-37,t+h-105,74,18);
      ctx.fillStyle='#1b2426';ctx.fillRect(x-31,t+h-83,62,82);ctx.fillRect(x-22,t+h-96,44,20);
      ctx.fillStyle='#bda574';ctx.fillRect(x-4,t+h-81,8,80);ctx.fillRect(x-15,t+h-60,30,4);
      ctx.fillStyle='#b79b65';ctx.fillRect(x-17,t+3,34,26);ctx.fillStyle='#293b3b';ctx.fillRect(x-12,t+8,24,16);drawPixelCrest(x,t+18,.34);
      for(const bx of [l+4,l+w-12]){ctx.fillStyle='#303a3a';ctx.fillRect(bx,t+45,18,h*.43);ctx.fillStyle='#888675';ctx.fillRect(bx+5,t+47,8,h*.40);}
      ctx.fillStyle='#9a8e72';ctx.fillRect(l+7,t+h-11,w-14,7);
    }else if(style==="library"){
      // A civic-scale modern library: broad glass curtain wall, visible stacks, and a deep roof canopy.
      ctx.fillStyle='#202a2d';ctx.fillRect(l-18,t+5,w+36,h*.82);
      ctx.fillStyle='#46585a';ctx.fillRect(l-10,t+13,w+20,h*.66);
      ctx.fillStyle='#27383a';ctx.fillRect(l+7,t+26,w-14,h*.53);
      // Floor-to-ceiling window bays with shelves readable behind the glass.
      for(let i=0;i<9;i++){
        const wx=l+24+i*((w-48)/8);
        ctx.fillStyle='#121d20';ctx.fillRect(wx-24,t+31,44,h*.49);
        ctx.fillStyle=i%3===0?'#7e997f':'#a28a5d';ctx.fillRect(wx-20,t+36,36,h*.43);
        ctx.fillStyle='#1b2a2b';ctx.fillRect(wx-15,t+44,4,h*.30);ctx.fillRect(wx-5,t+44,4,h*.30);ctx.fillRect(wx+6,t+44,4,h*.30);
        ctx.fillStyle='#d7bb7d';ctx.fillRect(wx-20,t+36,36,3);
        ctx.fillStyle='#243333';ctx.fillRect(wx-2,t+31,3,h*.49);
      }
      // Long roof lip and high clerestory windows.
      ctx.fillStyle='#161f22';ctx.fillRect(l-24,t-15,w+48,30);
      ctx.fillStyle='#6b7169';ctx.fillRect(l-17,t-17,w+34,7);
      for(let xx=l+8;xx<l+w-5;xx+=31){ctx.fillStyle='#bca577';ctx.fillRect(xx,t-10,18,4);}
      // Central library sign and large double entrance.
      ctx.fillStyle='#1a2425';ctx.fillRect(x-100,t-43,200,25);ctx.strokeStyle='#bca77a';ctx.lineWidth=3;ctx.strokeRect(x-100,t-43,200,25);
      ctx.fillStyle='#ead7a4';ctx.font='10px "Press Start 2P", monospace';ctx.textAlign='center';ctx.fillText('LIBRARY',x,t-27);
      ctx.fillStyle='#161f21';ctx.fillRect(x-61,t+h-95,122,96);ctx.fillStyle='#b6a17a';ctx.fillRect(x-54,t+h-91,108,88);
      ctx.fillStyle='#273b3d';ctx.fillRect(x-45,t+h-84,42,79);ctx.fillRect(x+3,t+h-84,42,79);
      ctx.fillStyle='#d6c18e';ctx.fillRect(x-3,t+h-85,6,82);ctx.fillRect(x-42,t+h-48,84,4);
      // Book emblems and stone stairs.
      ctx.fillStyle='#a88b5b';ctx.fillRect(l+24,t+8,25,7);ctx.fillRect(l+w-49,t+8,25,7);
      ctx.fillStyle='#d4c08f';ctx.fillRect(x-80,t+h-8,160,6);ctx.fillRect(x-67,t+h-2,134,5);
    }else if(style==="records"){
      // U.S. Capitol-inspired civic building: central rotunda and dome, balanced wings, and colonnade.
      ctx.fillStyle='#55574f';ctx.fillRect(l-18,t+30,w+36,h*.52);
      ctx.fillStyle='#92907e';ctx.fillRect(l-11,t+38,w+22,h*.44);
      ctx.fillStyle='#65695f';ctx.fillRect(l+1,t+49,w-2,h*.39);
      // Long east and west wings with regularly spaced windows.
      for(const side of [-1,1]){
        const wingX=x+side*w*.29;
        ctx.fillStyle='#77796e';ctx.fillRect(wingX-w*.22,t+26,w*.42,h*.49);
        ctx.fillStyle='#b1a78f';ctx.fillRect(wingX-w*.22,t+26,w*.42,8);
        for(let i=0;i<5;i++){
          const wx=wingX-w*.18+i*(w*.36/4);
          ctx.fillStyle='#282e2b';ctx.fillRect(wx-8,t+53,16,35);
          ctx.fillStyle='#d2bd8b';ctx.fillRect(wx-4,t+57,8,27);
        }
      }
      // Central rotunda with a stepped white dome and lantern cupola.
      ctx.fillStyle='#3b4140';ctx.fillRect(x-112,t+14,224,h*.54);
      ctx.fillStyle='#b0a991';ctx.fillRect(x-104,t+17,208,12);
      ctx.fillStyle='#777b72';ctx.fillRect(x-96,t+29,192,h*.42);
      for(let i=0;i<8;i++){
        const colX=x-84+i*24;
        ctx.fillStyle='#363c39';ctx.fillRect(colX-7,t+53,14,h*.30);
        ctx.fillStyle='#d0c5aa';ctx.fillRect(colX-4,t+55,8,h*.28);
        ctx.fillStyle='#eee1c3';ctx.fillRect(colX-9,t+51,18,5);
      }
      // Dome rises in broad pixel tiers, then narrows to the lantern.
      ctx.fillStyle='#333a39';ctx.fillRect(x-94,t+8,188,24);
      ctx.fillStyle='#c0b8a2';ctx.fillRect(x-88,t+3,176,16);
      ctx.fillStyle='#a7a18f';ctx.fillRect(x-78,t-11,156,18);
      ctx.fillStyle='#d0c8b4';ctx.fillRect(x-66,t-27,132,20);
      ctx.fillStyle='#b6b09f';ctx.fillRect(x-51,t-43,102,20);
      ctx.fillStyle='#d5ceb9';ctx.fillRect(x-34,t-58,68,18);
      ctx.fillStyle='#aaa58f';ctx.fillRect(x-19,t-72,38,17);
      ctx.fillStyle='#ddd4bf';ctx.fillRect(x-10,t-85,20,16);
      ctx.fillStyle='#575e58';ctx.fillRect(x-4,t-102,8,19);ctx.fillStyle='#d8cda9';ctx.fillRect(x-12,t-105,24,5);
      ctx.fillStyle='#202927';ctx.fillRect(x-42,t+h-84,84,86);
      ctx.fillStyle='#c7b999';ctx.fillRect(x-34,t+h-80,68,79);
      ctx.fillStyle='#232a29';ctx.fillRect(x-25,t+h-73,50,72);
      ctx.fillStyle='#bda879';ctx.fillRect(x-5,t+h-73,10,72);
      ctx.fillStyle='#d2c4a0';ctx.fillRect(l+4,t+h-10,w-8,7);ctx.fillRect(l+20,t+h-3,w-40,5);
      // Broad portico and flagpole silhouette.
      ctx.fillStyle='#343b38';ctx.fillRect(x-130,t+35,260,18);ctx.fillStyle='#c6bda4';ctx.fillRect(x-125,t+34,250,6);
      for(let i=0;i<9;i++){const cx=x-112+i*28;ctx.fillStyle='#393f3b';ctx.fillRect(cx-6,t+55,12,h*.31);ctx.fillStyle='#e2d7bc';ctx.fillRect(cx-4,t+57,8,h*.29);}
      ctx.fillStyle='#b3a98d';ctx.fillRect(x-132,t+h-13,264,7);ctx.fillRect(x-114,t+h-6,228,5);
    }else if(style==="workshop"){
      // A cozy hobbit-like craft cottage, built into a mossy earth bank.
      ctx.fillStyle='#253326';ctx.fillRect(l-20,t+17,w+40,h-10);
      ctx.fillStyle='#596247';ctx.fillRect(l-12,t+20,w+24,h-28);
      ctx.fillStyle='#846d4c';ctx.fillRect(l+8,t+34,w-16,h-50);
      ctx.fillStyle='#473b2d';ctx.fillRect(l+15,t+40,w-30,h-57);
      // Turf roof, rounded earth mound, layered sod and scattered moss pixels.
      ctx.fillStyle='#18271e';ctx.fillRect(l-27,t-12,w+54,46);
      ctx.fillStyle='#29472d';ctx.fillRect(l-20,t-23,w+40,25);
      ctx.fillStyle='#3e6039';ctx.fillRect(l-12,t-31,w+24,14);
      for(let i=0;i<34;i++){
        const mx=l-12+((i*47)%(w+20)),my=t-29+((i*13)%12);
        ctx.fillStyle=i%3?'#70854d':'#98a85c';ctx.fillRect(mx,my,5+(i%4),3);
      }
      // Dark exposed beams and stones around the facade.
      for(let xx=l+8;xx<l+w-7;xx+=42){ctx.fillStyle='#40392c';ctx.fillRect(xx,t+30,7,h-43);ctx.fillStyle='#b08b58';ctx.fillRect(xx+2,t+35,2,h-55);}
      ctx.fillStyle='#59624b';ctx.fillRect(l-5,t+h-20,w+10,11);
      for(let i=0;i<8;i++){ctx.fillStyle=i%2?'#777d5a':'#8d875d';ctx.fillRect(l+i*(w/8),t+h-17,18,7);}
      // Round porthole windows with warm glass.
      for(const wx of [x-w*.30,x+w*.30]){
        ctx.fillStyle='#201d18';ctx.fillRect(wx-17,t+h-82,34,34);ctx.fillRect(wx-11,t+h-88,22,6);
        ctx.fillStyle='#ba9458';ctx.fillRect(wx-12,t+h-77,24,24);ctx.fillStyle='#f3d18a';ctx.fillRect(wx-7,t+h-72,14,14);
        ctx.fillStyle='#4b3b29';ctx.fillRect(wx-2,t+h-82,4,34);ctx.fillRect(wx-15,t+h-67,30,4);
      }
      // A little chimney and overgrown vine pixels.
      ctx.fillStyle='#4a4035';ctx.fillRect(l+w-73,t-47,25,35);ctx.fillStyle='#8c7654';ctx.fillRect(l+w-78,t-52,35,7);
      ctx.fillStyle='#557044';ctx.fillRect(l+15,t+4,8,35);ctx.fillRect(l+23,t+16,18,5);ctx.fillRect(l+w-29,t+7,7,37);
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
    // One consistent, player-sized threshold for every landmark.
    const doorW=94,doorH=104,doorY=t+h-doorH+2;
    ctx.fillStyle='#111715';ctx.fillRect(x-doorW/2-7,doorY-6,doorW+14,doorH+8);
    ctx.fillStyle='#76583c';ctx.fillRect(x-doorW/2,doorY,doorW,doorH);
    ctx.fillStyle='#18201d';ctx.fillRect(x-doorW/2+8,doorY+7,doorW-16,doorH-7);
    ctx.fillStyle='#332a22';ctx.fillRect(x-3,doorY+8,6,doorH-8);
    ctx.fillStyle='#d6b36f';ctx.fillRect(x+doorW/2-17,doorY+doorH*.53,5,6);
    ctx.fillStyle='#b99b66';ctx.fillRect(x-doorW/2-7,doorY-6,doorW+14,6);
    // Hobbit workshop's requested window to the right of the main door.
    if(style==="workshop"){
      const wx=x+82,wy=doorY+18;
      ctx.fillStyle='#201b17';ctx.fillRect(wx-19,wy-18,38,38);ctx.fillStyle='#b1874e';ctx.fillRect(wx-14,wy-13,28,28);
      ctx.fillStyle='#f2d08a';ctx.fillRect(wx-9,wy-8,18,18);ctx.fillStyle='#473725';ctx.fillRect(wx-2,wy-13,4,28);ctx.fillRect(wx-14,wy-1,28,4);
    }
    // Broad stone doorstep sized to the same entrance on every building.
    ctx.fillStyle='#242a26';ctx.fillRect(x-55,t+h+3,110,8);ctx.fillStyle='#958a71';ctx.fillRect(x-49,t+h+4,98,5);ctx.fillRect(x-38,t+h+11,76,5);
    const label=house.label||house.title.replace('THE ','');
    ctx.fillStyle='#111714';ctx.fillRect(x-82,t-113,164,18);ctx.strokeStyle=house.trim||'#b99b66';ctx.lineWidth=2;ctx.strokeRect(x-82,t-113,164,18);
    ctx.fillStyle='#dfc58c';ctx.font='8px "Press Start 2P", monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label.length>18?label.slice(0,17):label,x,t-104);
  }

  function drawHorse(horse,time){
    const p=topPoint(horse.x,horse.y),x=p.x,y=p.y;
    const breath=state.reducedMotion?0:Math.round(Math.sin(time*.0015+horse.phase)*1.2);
    const look=(time/1000+horse.phase)%6.4>4.1?Math.sin((time/1000+horse.phase-4.1)*1.25):0;
    const headX=x+Math.round(look*4),headY=y+17+breath;
    const coat=horse.coat||'#7b4a31',mane=horse.mane||'#241b18';
    ctx.fillStyle='rgba(2,4,4,.50)';ctx.fillRect(x-27,y+20,54,8);
    // Four legs with visible joints and hooves.
    ctx.fillStyle=coat;ctx.fillRect(x-18,y-1,8,27);ctx.fillRect(x+10,y-1,8,27);
    ctx.fillRect(x-16,y+5,7,23);ctx.fillRect(x+9,y+5,7,23);
    ctx.fillStyle='#211b18';ctx.fillRect(x-19,y+24,10,5);ctx.fillRect(x+9,y+24,10,5);
    // Broad barrel, haunches and shoulders build a recognizable equine silhouette.
    ctx.fillStyle='#181716';ctx.fillRect(x-22,y-19,44,34);
    ctx.fillStyle=coat;ctx.fillRect(x-19,y-18,38,30);ctx.fillRect(x-24,y-12,9,18);ctx.fillRect(x+15,y-12,9,18);
    ctx.fillStyle=horse.coat==='#8d8a82'?'#a6a39a':'#96603d';ctx.fillRect(x-14,y-18,25,7);ctx.fillRect(x-10,y+5,20,5);
    // Neck slopes forward toward the camera, with a heavy pixel mane.
    ctx.fillStyle='#181716';ctx.fillRect(x-12,y-5,24,29);ctx.fillRect(x-9,y+3,23,25);
    ctx.fillStyle=coat;ctx.fillRect(x-9,y-4,18,25);ctx.fillRect(x-7,y+5,20,17);
    ctx.fillStyle=mane;ctx.fillRect(x-9,y-8,7,26);ctx.fillRect(x-7,y+7,7,16);ctx.fillRect(x-12,y+14,8,10);
    // Forward-facing head, ears, eyes, muzzle and a small blaze.
    ctx.fillStyle='#171514';ctx.fillRect(headX-12,headY-13,24,25);ctx.fillRect(headX-9,headY-20,6,10);ctx.fillRect(headX+3,headY-20,6,10);
    ctx.fillStyle=coat;ctx.fillRect(headX-9,headY-12,18,21);ctx.fillRect(headX-7,headY+4,14,8);
    ctx.fillStyle=mane;ctx.fillRect(headX-9,headY-14,18,6);ctx.fillRect(headX-12,headY-8,5,16);
    ctx.fillStyle='#f0dfbf';ctx.fillRect(headX-2,headY-10,4,13);
    ctx.fillStyle='#151719';ctx.fillRect(headX-8,headY-5,3,3);ctx.fillRect(headX+5,headY-5,3,3);
    ctx.fillStyle='#2b201c';ctx.fillRect(headX-5,headY+8,10,4);ctx.fillStyle='#b68b6c';ctx.fillRect(headX-3,headY+8,6,2);
    // A quiet ear flick and head turn every few seconds.
    if(!state.reducedMotion&&Math.sin(time*.003+horse.phase)>.94){ctx.fillStyle='#a88a6b';ctx.fillRect(headX-9,headY-22,4,3);}
  }
  function drawWorkbench(){
    const p=topPoint(workbench.x,workbench.y),x=p.x,y=p.y;
    ctx.fillStyle='rgba(3,7,6,.52)';ctx.fillRect(x-55,y+14,112,11);
    ctx.fillStyle='#30231b';ctx.fillRect(x-48,y-7,96,14);ctx.fillRect(x-39,y+6,9,27);ctx.fillRect(x+30,y+6,9,27);
    ctx.fillStyle='#8b6038';ctx.fillRect(x-53,y-20,106,14);ctx.fillStyle='#d1a96c';ctx.fillRect(x-47,y-18,94,4);
    // Carpenter's vise and hand tools laid out on the bench.
    ctx.fillStyle='#303b39';ctx.fillRect(x-34,y-31,23,10);ctx.fillStyle='#bfc3b4';ctx.fillRect(x-26,y-39,5,23);ctx.fillRect(x-38,y-34,14,5);
    ctx.fillStyle='#8d6841';ctx.fillRect(x-3,y-34,6,23);ctx.fillRect(x-12,y-36,24,6);
    ctx.fillStyle='#596b6b';ctx.fillRect(x+18,y-31,18,12);ctx.fillStyle='#c3c8b7';ctx.fillRect(x+22,y-36,10,5);
    ctx.fillStyle='#c5a26a';ctx.fillRect(x+38,y-25,9,4);ctx.fillRect(x+41,y-31,3,16);
    // A brighter Minecraft-like hanging lantern on the bench corner.
    ctx.fillStyle='#302a20';ctx.fillRect(x+54,y-28,4,30);ctx.fillStyle='#9a7545';ctx.fillRect(x+48,y-39,16,14);
    ctx.fillStyle='#fff0b0';ctx.fillRect(x+52,y-35,8,7);ctx.fillStyle='rgba(255,195,89,.18)';ctx.fillRect(x+40,y-48,32,31);
    for(const [bx,by,c] of [[-73,23,'#6d716b'],[-57,31,'#8a887a'],[68,23,'#6d716b'],[83,14,'#9d917a'],[-28,37,'#777b70']]){
      ctx.fillStyle='#1b201e';ctx.fillRect(x+bx-5,y+by+2,13,5);ctx.fillStyle=c;ctx.fillRect(x+bx-6,y+by-4,12,7);ctx.fillRect(x+bx-2,y+by-7,6,4);
    }
  }
  function drawWorkshopSandbox(time){
    const x=sandbox.x*TOP_TILE_W,y=sandbox.y*TOP_TILE_H,w=sandbox.w*TOP_TILE_W,h=sandbox.d*TOP_TILE_H,l=x-w/2,t=y-h/2,r=x+w/2,b=y+h/2;
    ctx.fillStyle='rgba(1,4,4,.45)';ctx.fillRect(l-6,t+8,w+12,h+12);
    ctx.fillStyle='#3a352c';ctx.fillRect(l,t,w,h);
    ctx.fillStyle='#655a43';ctx.fillRect(l+8,t+7,w-16,h-14);
    for(let i=0;i<74;i++){
      const px=l+14+hashNoise(i,3,17)*(w-28),py=t+12+hashNoise(6,i,29)*(h-24);
      ctx.fillStyle=i%3?'#89806a':'#b09b70';ctx.fillRect(px,py,3+(i%3),2+(i%2));
    }
    // Low timber lips on three sides make this read as a deliberately placed test tray.
    ctx.fillStyle='#241e18';ctx.fillRect(l,t,w,7);ctx.fillRect(l,t,7,h);ctx.fillRect(r-7,t,7,h);
    ctx.fillStyle='#a37b49';ctx.fillRect(l+5,t+2,w-10,3);ctx.fillRect(l+3,t+7,3,h-12);ctx.fillRect(r-6,t+7,3,h-12);
    ctx.fillStyle='#d0b17a';ctx.fillRect(l+16,t+13,34,4);ctx.fillRect(r-62,b-18,43,4);
  }
  function drawWorkshopWindmill(time){
    const p=topPoint(windmill.x,windmill.y),x=p.x,y=p.y;
    ctx.fillStyle='rgba(2,4,4,.42)';ctx.fillRect(x-18,y+8,36,7);
    ctx.fillStyle='#302a22';ctx.fillRect(x-7,y-76,14,84);ctx.fillStyle='#8b7654';ctx.fillRect(x-4,y-73,5,75);
    ctx.fillStyle='#514434';ctx.fillRect(x-16,y-62,32,6);ctx.fillRect(x-13,y-32,26,6);
    const angle=state.reducedMotion?0:time*.00020;
    ctx.save();ctx.translate(x,y-78);ctx.rotate(angle);
    for(let i=0;i<4;i++){
      ctx.rotate(Math.PI/2);ctx.fillStyle='#211f1b';ctx.fillRect(-5,-57,10,53);ctx.fillRect(-10,-57,20,8);
      ctx.fillStyle='#a8895b';ctx.fillRect(-3,-53,6,43);ctx.fillStyle='#d0b681';ctx.fillRect(-2,-49,3,33);
    }
    ctx.restore();ctx.fillStyle='#171a19';ctx.fillRect(x-9,y-87,18,18);ctx.fillStyle='#d0b681';ctx.fillRect(x-5,y-83,10,10);ctx.fillStyle='#f2dda5';ctx.fillRect(x-2,y-80,4,4);
  }
  function drawWorkshopTrinkets(){
    worldItems.forEach(item=>{
      const p=topPoint(item.x,item.y),x=p.x,y=p.y;
      ctx.fillStyle='rgba(1,5,5,.38)';ctx.fillRect(x-11,y+5,23,4);
      ctx.fillStyle=item.color;ctx.fillRect(x-9,y-9,18,13);ctx.fillStyle='#20282a';ctx.fillRect(x-11,y-12,22,4);
      if(item.kind==='servo'){ctx.fillStyle='#e1dac9';ctx.fillRect(x-5,y-17,10,6);ctx.fillStyle='#64696a';ctx.fillRect(x-4,y-4,8,5);ctx.fillStyle='#d5b46c';ctx.fillRect(x-2,y-20,4,4);}
      if(item.kind==='circuit'){ctx.fillStyle='#e3c77a';ctx.fillRect(x-6,y-6,3,3);ctx.fillRect(x+3,y-2,3,3);ctx.fillStyle='#c4d6bb';ctx.fillRect(x-1,y-14,3,5);}
      if(item.kind==='robot'){ctx.fillStyle='#d9e1da';ctx.fillRect(x-6,y-16,12,9);ctx.fillStyle='#a34a42';ctx.fillRect(x-3,y-13,2,2);ctx.fillRect(x+2,y-13,2,2);ctx.fillStyle='#293d49';ctx.fillRect(x-10,y-4,20,4);}
      if(item.kind==='gear'){ctx.fillStyle='#f0d28c';ctx.fillRect(x-4,y-8,8,8);ctx.fillRect(x-10,y-5,20,4);ctx.fillRect(x-2,y-13,4,4);}
      if(item.kind==='sensor'){ctx.fillStyle='#d7e1da';ctx.fillRect(x-8,y-15,16,9);ctx.fillStyle='#8ad4cb';ctx.fillRect(x-5,y-13,4,4);ctx.fillRect(x+2,y-13,4,4);}
    });
  }
  function drawWorkshopStable(time){
    const x=stable.x*TOP_TILE_W,y=stable.y*TOP_TILE_H,w=stable.w*TOP_TILE_W,h=stable.d*TOP_TILE_H;
    const l=x-w/2,t=y-h/2;
    ctx.fillStyle='rgba(2,6,6,.55)';ctx.fillRect(l-12,t+14,w+24,h+18);
    // Smaller freestanding shed: open front, stalls pushed behind the horses.
    ctx.fillStyle='#2b241d';ctx.fillRect(l,t+7,w,h-10);
    ctx.fillStyle='#624b32';ctx.fillRect(l+9,t+14,w-18,h-27);
    ctx.fillStyle='#1c211d';ctx.fillRect(l+15,t+20,w-30,h-36);
    ctx.fillStyle='#8b6b45';ctx.fillRect(l-5,t+4,10,h-6);ctx.fillRect(l+w-5,t+4,10,h-6);
    ctx.fillStyle='#b08b58';ctx.fillRect(l-9,t+1,w+18,8);
    // Deep roof with exposed rafters; the lower frontage stays open to the camera.
    ctx.fillStyle='#171e1c';ctx.fillRect(l-15,t-17,w+30,23);ctx.fillStyle='#3a3a30';ctx.fillRect(l-10,t-25,w+20,12);
    ctx.fillStyle='#6c553c';ctx.fillRect(l-4,t-30,w+8,7);
    for(let xx=l+7;xx<l+w-5;xx+=20){ctx.fillStyle='#95764d';ctx.fillRect(xx,t-16,5,18);}
    // Back stall partitions and doors.
    for(let i=1;i<2;i++){const sx=l+i*w/2;ctx.fillStyle='#8d6e48';ctx.fillRect(sx-4,t+20,8,h-30);ctx.fillStyle='#c1a06b';ctx.fillRect(sx-7,t+19,14,5);}
    ctx.fillStyle='#211d18';ctx.fillRect(l+12,t+h-27,w-24,6);ctx.fillStyle='#b18b58';ctx.fillRect(l+12,t+h-25,w-24,4);
    // Stable sign and straw tucked against the rear wall.
    ctx.fillStyle='#3b2c20';ctx.fillRect(x-2,t-45,4,24);ctx.fillStyle='#8e6b42';ctx.fillRect(x-61,t-53,122,15);
    ctx.fillStyle='#dbc18a';ctx.fillRect(x-56,t-50,112,8);ctx.fillStyle='#29251d';ctx.font='7px "Press Start 2P", monospace';ctx.textAlign='center';ctx.fillText('STABLE',x,t-44);
    for(const [hx,hy] of [[l+24,t+h-33],[l+w-49,t+h-33]]){ctx.fillStyle='#98743d';ctx.fillRect(hx,hy,25,13);ctx.fillStyle='#d3b36b';ctx.fillRect(hx+3,hy-3,18,4);}
  }
  function drawStableSignAndHay(){ /* details are drawn as part of the stable sprite */ }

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
    const x=park.x*TOP_TILE_W,y=park.y*TOP_TILE_H,w=park.w*TOP_TILE_W,h=park.h*TOP_TILE_H,l=x-w/2,t=y-h/2,r=x+w/2,b=y+h/2;
    // No hedge perimeter: the garden is continuous with the village grass and stone paths.
    ctx.fillStyle='rgba(41,61,43,.24)';ctx.fillRect(l,t,w,h);
    for(let i=0;i<145;i++){
      const px=l+12+hashNoise(i,park.y,3)*(w-24),py=t+12+hashNoise(park.x,i,5)*(h-24);
      ctx.fillStyle=i%5===0?'#82915d':i%3===0?'#3e6042':'#506b49';ctx.fillRect(px,py,4+(i%4)*2,3+(i%2));
    }
    // A connected flagstone promenade enters from the library, passes beside the fountain,
    // then bends around the west/south edge of the pond. It never crosses the water.
    const gardenPath=[[67.0,24.2],[68.5,25.1],[70.5,27.5],[74.2,29.2],[73.2,33.3],[80.5,33.3]];
    ctx.lineCap='square';ctx.lineJoin='miter';
    const traceGardenPath=()=>{ctx.beginPath();const first=topPoint(gardenPath[0][0],gardenPath[0][1]);ctx.moveTo(first.x,first.y);for(const node of gardenPath.slice(1)){const q=topPoint(node[0],node[1]);ctx.lineTo(q.x,q.y);}};
    traceGardenPath();ctx.strokeStyle='#3a3b34';ctx.lineWidth=48;ctx.stroke();
    traceGardenPath();ctx.strokeStyle='#777361';ctx.lineWidth=39;ctx.stroke();
    traceGardenPath();ctx.strokeStyle='#969078';ctx.lineWidth=3;ctx.stroke();
    // Offset paving slabs make the walk read as hand-laid stone, not a flat stripe.
    for(let i=0;i<gardenPath.length-1;i++){
      const a=topPoint(gardenPath[i][0],gardenPath[i][1]),bq=topPoint(gardenPath[i+1][0],gardenPath[i+1][1]);
      const dx=bq.x-a.x,dy=bq.y-a.y,len=Math.hypot(dx,dy)||1,px=-dy/len,py=dx/len;
      for(let d=22;d<len-14;d+=34){const qx=a.x+dx*d/len,qy=a.y+dy*d/len;ctx.fillStyle='#aaa188';ctx.fillRect(qx+px*12-5,qy+py*12-2,13,3);ctx.fillStyle='#55564d';ctx.fillRect(qx-px*13-4,qy-py*13-2,11,3);}
    }
    ctx.lineCap='butt';
    // Central stone fountain, assembled from stepped pixel tiers.
    const fx=(park.x-2.1)*TOP_TILE_W,fy=(park.y-.4)*TOP_TILE_H;
    ctx.fillStyle='rgba(1,5,6,.45)';ctx.fillRect(fx-57,fy+26,114,15);
    ctx.fillStyle='#313a37';ctx.fillRect(fx-57,fy-5,114,39);ctx.fillRect(fx-48,fy-14,96,12);
    ctx.fillStyle='#858577';ctx.fillRect(fx-49,fy-9,98,29);ctx.fillRect(fx-42,fy-18,84,11);
    ctx.fillStyle='#343f3d';ctx.fillRect(fx-35,fy-6,70,20);ctx.fillStyle='#5c7675';ctx.fillRect(fx-30,fy-5,60,14);
    ctx.fillStyle='#9bb5ae';ctx.fillRect(fx-24,fy-4,48,5);
    ctx.fillStyle='#9aa08c';ctx.fillRect(fx-9,fy-40,18,28);ctx.fillRect(fx-5,fy-52,10,14);ctx.fillRect(fx-2,fy-61,4,11);
    ctx.fillStyle='#b8d0c5';ctx.fillRect(fx-3,fy-58,6,8);ctx.fillRect(fx-13,fy-37,5,8);ctx.fillRect(fx+8,fy-33,5,7);
    // Koi pond on the eastern side, with pixel-stone bank and moving fish.
    const px=(park.x+5.5)*TOP_TILE_W,py=(park.y+.2)*TOP_TILE_H;
    ctx.fillStyle='rgba(2,5,8,.48)';ctx.fillRect(px-119,py-67,238,134);
    ctx.fillStyle='#5a6155';ctx.fillRect(px-116,py-64,232,128);ctx.fillRect(px-105,py-72,210,8);ctx.fillRect(px-105,py+64,210,8);
    ctx.fillStyle='#183c43';ctx.fillRect(px-105,py-56,210,112);ctx.fillStyle='#24535a';ctx.fillRect(px-96,py-49,192,98);
    ctx.fillStyle='#42747a';ctx.fillRect(px-72,py-39,130,4);ctx.fillRect(px-42,py+29,112,4);ctx.fillStyle='#6b8b85';ctx.fillRect(px-80,py-19,39,3);ctx.fillRect(px+25,py+13,46,3);
    const fish=(ox,oy,phase,col)=>{const fx2=px+ox+Math.sin(time*.0011+phase)*13,fy2=py+oy+Math.cos(time*.0015+phase)*5;ctx.fillStyle=col;ctx.fillRect(fx2-8,fy2-3,15,7);ctx.fillRect(fx2+6,fy2-1,5,3);ctx.fillRect(fx2-12,fy2-5,5,4);ctx.fillStyle='#f4e4bf';ctx.fillRect(fx2-3,fy2-2,3,3);};
    fish(-50,-15,.4,'#d77b4d');fish(32,23,2.1,'#e6d6b2');fish(60,-25,3.7,'#ca684d');
    // A small duck paddles near the south-east bank.
    const duckX=px+78+Math.sin(time*.0007)*9,duckY=py+39+Math.cos(time*.001)*3;
    ctx.fillStyle='#e2d7ae';ctx.fillRect(duckX-9,duckY-4,17,10);ctx.fillRect(duckX+4,duckY-11,8,10);ctx.fillStyle='#f1c56f';ctx.fillRect(duckX+11,duckY-7,7,3);ctx.fillStyle='#26251f';ctx.fillRect(duckX+8,duckY-9,2,2);
    // Reading benches sit beside the garden path, not behind a hedge.
    for(const [bx,by] of [[68.7,32.8],[73.7,35.0]]){
      const bp=topPoint(bx,by);ctx.fillStyle='#2f251d';ctx.fillRect(bp.x-34,bp.y-8,68,10);ctx.fillRect(bp.x-28,bp.y+2,7,15);ctx.fillRect(bp.x+21,bp.y+2,7,15);
      ctx.fillStyle='#a07b4e';ctx.fillRect(bp.x-37,bp.y-13,74,8);ctx.fillStyle='#d0b17a';ctx.fillRect(bp.x-30,bp.y-12,60,3);
    }
    // Low flower beds and clipped shrubs frame the fountain without enclosing the park.
    for(const [bx,by] of [[65.2,26.2],[68.0,35.2],[78.2,25.2],[79.1,35.0]]){
      const bp=topPoint(bx,by);ctx.fillStyle='#332b21';ctx.fillRect(bp.x-18,bp.y-4,36,13);ctx.fillStyle='#2d5338';ctx.fillRect(bp.x-15,bp.y-14,30,13);ctx.fillStyle='#819456';ctx.fillRect(bp.x-8,bp.y-17,8,5);ctx.fillRect(bp.x+5,bp.y-12,7,4);
    }
  }
  function drawParkVisitor(n,time){
    const x=n.x??n.baseX,y=n.y??n.baseY,p=topPoint(x,y),px=p.x,py=p.y;
    const moving=n.kind==='walker',walk=moving?Math.sin((n.walkTime||time*.001)*8+n.phase):0;
    const bob=moving?Math.abs(walk)*1.5:Math.sin(time*.001+n.phase)*.4;
    ctx.fillStyle='rgba(2,6,7,.42)';ctx.fillRect(px-16,py+7,32,7);
    if(n.kind==='reader'){
      // Seated reader: bent legs, compact coat, and an open book resting on their lap.
      ctx.fillStyle='#202326';ctx.fillRect(px-15,py-9,13,12);ctx.fillRect(px+2,py-9,13,12);ctx.fillRect(px-15,py,30,5);
      ctx.fillStyle=n.coat||'#59665c';ctx.fillRect(px-15,py-39,30,30);ctx.fillRect(px-19,py-32,7,19);ctx.fillRect(px+12,py-32,7,19);
      ctx.fillStyle='#d6d0bf';ctx.fillRect(px-4,py-35,8,19);
      ctx.fillStyle=n.skin||'#c58c68';ctx.fillRect(px-10,py-61,20,19);ctx.fillRect(px-13,py-56,4,7);ctx.fillRect(px+9,py-56,4,7);
      ctx.fillStyle=n.hair||'#332b25';ctx.fillRect(px-12,py-66,24,9);ctx.fillRect(px-10,py-61,4,6);ctx.fillRect(px+6,py-61,4,6);
      ctx.fillStyle='#e9dfc4';ctx.fillRect(px-16,py-18,15,9);ctx.fillRect(px+1,py-18,15,9);ctx.fillStyle='#987a52';ctx.fillRect(px-2,py-18,4,9);
    }else{
      const step=walk*2;
      ctx.fillStyle='#171a1b';ctx.fillRect(px-10,py-23+bob+step,9,25);ctx.fillRect(px+2,py-23+bob-step,9,25);
      ctx.fillStyle='#27292a';ctx.fillRect(px-12,py-1+bob+step,12,6);ctx.fillRect(px+1,py-1+bob-step,13,6);
      ctx.fillStyle=n.coat||'#53665a';ctx.fillRect(px-15,py-50+bob,30,30);ctx.fillRect(px-19,py-45+bob,7,21);ctx.fillRect(px+12,py-45+bob,7,21);
      ctx.fillStyle='#d8d0bc';ctx.fillRect(px-4,py-48+bob,8,20);ctx.fillStyle='#5f3030';ctx.fillRect(px-2,py-45+bob,4,12);
      ctx.fillStyle=n.skin||'#c58c68';ctx.fillRect(px-10,py-69+bob,20,19);ctx.fillRect(px-13,py-63+bob,4,7);ctx.fillRect(px+9,py-63+bob,4,7);
      ctx.fillStyle=n.hair||'#332b25';ctx.fillRect(px-12,py-73+bob,24,8);ctx.fillRect(px-11,py-67+bob,4,5);ctx.fillRect(px+7,py-67+bob,4,5);
      ctx.fillStyle='#211d1c';ctx.fillRect(px-6,py-60+bob,3,3);ctx.fillRect(px+3,py-60+bob,3,3);
      ctx.fillStyle=n.skin||'#c58c68';ctx.fillRect(px-20,py-37+bob+step,7,6);ctx.fillRect(px+14,py-37+bob-step,7,6);
    }
    if(state.speechBubble&&state.speechBubble.id===n.id&&time<state.speechBubble.until){
      const lines=state.speechBubble.text.match(/.{1,27}(?:\s|$)/g)||[state.speechBubble.text];
      const clean=lines.slice(0,3).map(v=>v.trim());const bw=226,bh=clean.length*13+15,bx=px-bw/2,by=py-(n.kind==='reader'?103:118)-bh;
      ctx.fillStyle='rgba(8,13,14,.96)';ctx.fillRect(bx-3,by-3,bw+6,bh+6);ctx.fillStyle='#d4bd85';ctx.fillRect(bx,by,bw,bh);ctx.fillStyle='#171e1b';ctx.fillRect(bx+3,by+3,bw-6,bh-6);
      ctx.fillStyle='#f0e2bd';ctx.font='6px "Press Start 2P", monospace';ctx.textAlign='left';ctx.textBaseline='top';clean.forEach((line,i)=>ctx.fillText(line,bx+9,by+8+i*13));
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
      // Side profile glasses: a thick pixel frame, bright lens, bridge, and temple arm.
      ctx.fillStyle='#0d141b';ctx.fillRect(x+1,hy-11,12,9);ctx.fillRect(x+9,hy-9,8,4);ctx.fillRect(x-2,hy-10,5,3);
      ctx.fillStyle='#c5d5cd';ctx.fillRect(x+3,hy-9,7,5);ctx.fillStyle='#718f91';ctx.fillRect(x+4,hy-8,3,3);
      ctx.fillStyle='#182129';ctx.fillRect(x+10,hy-8,3,5);ctx.fillRect(x+13,hy-7,5,2);
      ctx.fillStyle='#1a2028';ctx.fillRect(x+12,hy-3,5,3);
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
    objects.push({depth:sandbox.y-sandbox.d/2-.2,draw:()=>drawWorkshopSandbox(time)});
    objects.push({depth:windmill.y,draw:()=>drawWorkshopWindmill(time)});
    objects.push({depth:workbench.y,draw:()=>drawWorkbench(time)});
    horses.forEach(h=>objects.push({depth:h.y+.9,draw:()=>drawHorse(h,time)}));
    parkVisitors.forEach(n=>objects.push({depth:n.y+.4,draw:()=>drawParkVisitor(n,time)}));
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
      const d=Math.hypot(state.player.x-n.x,state.player.y-n.y);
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
        if(inBody)return true;
      }
      for(const cottage of cottages){if(hitsRect(cottage.x,cottage.y,cottage.w/2-.12,cottage.d/2-.12))return true;}
      // Separate stable: solid walls, open front aisle, and solid animals inside.
      const stableDoor=Math.abs(next.x-stable.x)<1.00&&next.y>stable.y+stable.d/2-1.05&&next.y<stable.y+stable.d/2+.55;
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
      if(hitsRect(workbench.x,workbench.y,.82,.42))return true;
      if(Math.hypot(next.x-windmill.x,next.y-windmill.y)<.48)return true;
      for(const horse of horses){if(Math.hypot(next.x-horse.x,next.y-horse.y)<.78)return true;}
      for(const lantern of lanterns){if(Math.hypot(next.x-lantern.x,next.y-lantern.y)<.20)return true;}
      // The library garden is open to the world. Only its fountain, pond and furniture block movement.
      const fountain={x:park.x-2.1,y:park.y-.4};
      if(Math.hypot(next.x-fountain.x,next.y-fountain.y)<.92)return true;
      const pond={x:park.x+5.5,y:park.y+.2};
      if(Math.abs(next.x-pond.x)<1.88&&Math.abs(next.y-pond.y)<1.36)return true;
      for(const bench of [{x:68.7,y:32.8},{x:73.7,y:35.0}])if(hitsRect(bench.x,bench.y,.62,.28))return true;
      for(const visitor of parkVisitors){
        if(Math.hypot(next.x-visitor.x,next.y-visitor.y)<.38)return true;
      }
      // Fence around the Hall of Records is measured from the building's enclosure, not hard-coded elsewhere.
      const fx=recordsEnclosure.x,fy=recordsEnclosure.y,hw=recordsEnclosure.halfW,hh=recordsEnclosure.halfH;
      const left=fx-hw,right=fx+hw,top=fy-hh,bottom=fy+hh,gate=recordsEnclosure.gate;
      if(Math.abs(next.x-left)<.26+radius&&next.y>top-radius&&next.y<bottom+radius)return true;
      if(Math.abs(next.x-right)<.26+radius&&next.y>top-radius&&next.y<bottom+radius)return true;
      if(Math.abs(next.y-top)<.26+radius&&next.x>left-radius&&next.x<right+radius)return true;
      const inGate=Math.abs(next.x-fx)<gate/2-.08;
      if(Math.abs(next.y-bottom)<.26+radius&&next.x>left-radius&&next.x<right+radius&&!inGate)return true;
      return false;
    }
    const w=14,h=12;
    if(next.x<1.0||next.y<1.0||next.x>w-1||next.y>h-1.0)return true;
    const room=rooms[state.activeRoom];
    for(const display of room.displays){if(distance(next,display)<.52)return true;}
    return false;
  }


  function updateVillagers(dt){
    for(const n of parkVisitors){
      if(n.kind!=="walker"||!n.path?.length)continue;
      const target=n.path[n.pathIndex%n.path.length];
      const dx=target[0]-n.x,dy=target[1]-n.y,dist=Math.hypot(dx,dy);
      if(dist<.10){n.pathIndex=(n.pathIndex+1)%n.path.length;continue;}
      const step=Math.min(dist,(n.speed||.6)*dt);
      n.x+=dx/dist*step;n.y+=dy/dist*step;n.walkTime=(n.walkTime||0)+dt;
    }
  }

  function update(dt) {
    updateVillagers(dt);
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
