(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const screens = ["title-screen", "world-screen", "overview-screen"];
  const canvas = byId("game-canvas");
  let ctx = canvas?.getContext("2d");
  const fallback = byId("canvas-fallback");
  const prompt = byId("location-prompt");
  const promptText = byId("prompt-text");
  const displayOverlay = byId("display-overlay");
  const pauseOverlay = byId("pause-overlay");
  const settingsOverlay = byId("settings-overlay");
  const AUTO_CLOSE_MS = 9000;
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
    doorTransition: null,
    keys: Object.create(null),
    found: new Set(JSON.parse(localStorage.getItem("rune-fragments-v7") || "[]")),
    altarLift: 0,
    handItem: null,
    popupTimer: 0,
    popupRemaining: AUTO_CLOSE_MS,
    popupStarted: 0,
    reducedMotion: localStorage.getItem("reduced-motion") === "true",
    now: 0,
    speechBubble: null,
    talkingNpcId: null
  };
  state.altarLift = state.found.size * 7;

  const houses = [
    { id: "workshop", title: "THE WORKSHOP", x: 17, y: 15.45, w: 10, d: 8, wall: "#62513f", roof: "#292a27", trim: "#c09a61", room: "workshop", style: "workshop", anchor: { x: 17, y: 20.25 } },
    { id: "library", title: "THE LIBRARY", x: 67, y: 16.5, w: 17.2, d: 10.0, wall: "#77766c", roof: "#293437", trim: "#b8a47b", room: "library", style: "library", anchor: { x: 67, y: 22.45 } },
    { id: "guild", title: "THE GUILD HALL", x: 17, y: 57, w: 15, d: 10, wall: "#68665d", roof: "#292c30", trim: "#a99a7a", room: "guild", style: "guild", anchor: { x: 17, y: 63 } },
    { id: "records", title: "HALL OF RECORDS", x: 67, y: 53.75, w: 15, d: 10, wall: "#88816e", roof: "#333735", trim: "#c4b184", room: "records", style: "records", anchor: { x: 67, y: 59.7 } }
  ];

  const altar = { id: "altar", title: "THE OLD ALTAR", x: 42, y: 35 };

  const cottages = [
    {x:7,y:7,w:3.8,d:2.8,roof:'#342d2b',wall:'#776650',trim:'#a88b5b',label:'THE INN',variant:'inn'},
    {x:77,y:7,w:3.8,d:2.8,roof:'#2d3938',wall:'#727b68',trim:'#a89a70',label:'COTTAGE',variant:'watch'},
    {x:7,y:64,w:3.8,d:2.8,roof:'#3b302d',wall:'#82725b',trim:'#b79a65',label:'FARMWORK',variant:'farm'},
    {x:77,y:64,w:3.8,d:2.8,roof:'#2e3834',wall:'#78806f',trim:'#b09b70',label:'WOODSHED',variant:'woodshed'},
    {id:"tanner",anchor:{x:31,y:20.0},x:31,y:17.8,w:4.3,d:3.2,roof:'#473333',wall:'#79634c',trim:'#b18b60',label:'TANNER',variant:'lean-to'},
    {id:"herbalist",anchor:{x:53,y:20.0},x:53,y:17.8,w:4.4,d:3.2,roof:'#303b3b',wall:'#77806e',trim:'#bca47a',label:'HERBALIST',variant:'herbalist'},
    {x:7.2,y:39.0,w:4.1,d:3.1,roof:'#40332d',wall:'#79664e',trim:'#b69667',label:'MILLER'},
    {x:77.0,y:44.5,w:4.3,d:3.2,roof:'#303a34',wall:'#7a795f',trim:'#bca477',label:'CARTWRIGHT'},
    {x:29.5,y:66.0,w:4.2,d:3.0,roof:'#43322e',wall:'#7c6953',trim:'#b08e62',label:'GARDENER',variant:'inn'},
    {x:53.5,y:67.0,w:4.3,d:3.1,roof:'#303b39',wall:'#7c806e',trim:'#b49d73',label:'FLETCHER',variant:'lean-to'},
    {x:10.0,y:31.0,w:4.1,d:3.0,roof:'#364039',wall:'#7e725a',trim:'#b89c6c',label:'MILLKEEP',variant:'watch'},
    {x:73.5,y:47.5,w:4.4,d:3.2,roof:'#3b3431',wall:'#82745e',trim:'#bd9d6a',label:'MASON',variant:'farm'}
  ];

  const grassClumps = Array.from({length:1650},(_,i)=>{
    const x=1.1+((i*173)%((WORLD_W-2)*100))/100;
    const y=1.1+((i*293)%((WORLD_H-2)*100))/100;
    return {x,y,phase:i*2.371,size:0.55+((i*17)%7)/10};
  });

  const pathSegments = [
    {a:[42,42],b:[42,35],width:1.35},
    {a:[42,35],b:[42,30],width:1.28},
    {a:[42,30],b:[30,25],width:1.22}, {a:[30,25],b:[31,20.0],width:.84}, {a:[30,25],b:[17,21.2],width:1.18},
    {a:[42,30],b:[55,25],width:1.22}, {a:[55,25],b:[53,20.0],width:.84}, {a:[55,25],b:[67,22.45],width:1.18},
    {a:[42,42],b:[42,49],width:1.30},
    {a:[42,49],b:[30,55],width:1.22}, {a:[73.2,33.3],b:[67,39],width:.96}, {a:[67,39],b:[60,45],width:1.00}, {a:[60,45],b:[55,50],width:1.05}, {a:[55,50],b:[50,55],width:1.08}, {a:[50,55],b:[50,62],width:1.1}, {a:[30,55],b:[24,58.6],width:1.18}, {a:[24,58.6],b:[17,59.2],width:1.12},
    {a:[42,49],b:[50,62],width:1.22}, {a:[50,62],b:[64,66.2],width:1.18},
    {a:[64,66.2],b:[67,64.5],width:1.32}, {a:[67,64.5],b:[67,59.7],width:1.18},
    {a:[67,22.45],b:[68.5,24.5],width:1.12}, {a:[68.5,24.5],b:[70.5,27.5],width:1.12},
    {a:[70.5,27.5],b:[74.2,29.2],width:1.0},
    {a:[74.2,29.2],b:[73.2,33.3],width:.88}, {a:[73.2,33.3],b:[80.5,33.3],width:.82},
    {a:[21,20.5],b:[28,20.5],width:.82}, {a:[17,21.2],b:[12.5,21.6],width:.82},
    {a:[17,20.5],b:[20.0,21.3],width:.78}, {a:[20.0,21.3],b:[20.8,23.0],width:.78},
    {a:[20.8,23.0],b:[16.5,24.0],width:.72}, {a:[20.8,23.0],b:[17,21.2],width:.78},
    {a:[42,35],b:[35,37],width:.9}, {a:[42,35],b:[49,37],width:.9},
    {a:[35,37],b:[20,38],width:.95},{a:[20,38],b:[7.2,39],width:.92},
    {a:[60,45],b:[68,46],width:.92},{a:[68,46],b:[73.5,47.5],width:.9},
    {a:[24,58.6],b:[29.5,66],width:.90},{a:[64,66.2],b:[59,67],width:.88}
  ];
  // Secondary lanes connect the outlying homes to the same worn stone road network.
  pathSegments.push(
    {a:[42,30],b:[30,20],width:1.0},{a:[30,20],b:[20,13],width:.9},{a:[20,13],b:[7,10],width:.92},
    {a:[55,25],b:[64,17],width:.95},{a:[64,17],b:[77,10],width:.92},
    {a:[24,58.6],b:[16,61],width:.9},{a:[16,61],b:[7,64],width:.92},
    {a:[64,66.2],b:[71,66.2],width:.9},{a:[71,66.2],b:[77,64],width:.92},
    {a:[30,25],b:[31,20],width:.85},{a:[55,25],b:[53,20],width:.85},
    {a:[42,42],b:[35,48],width:.92},{a:[35,48],b:[24,53],width:.9}
  );

  const inGrounds=(x,y,p=0)=>Math.abs(x-67)<12.4+p&&Math.abs(y-54.5)<10.8+p;
  for(let i=pathSegments.length-1;i>=0;i--){const g=pathSegments[i];for(let t=0;t<=1;t+=.05)if(inGrounds(g.a[0]+(g.b[0]-g.a[0])*t,g.a[1]+(g.b[1]-g.a[1])*t,.6)){pathSegments.splice(i,1);break;}}
  pathSegments.push({a:[50,62],b:[53,67.3],width:1.1},{a:[53,67.3],b:[67,67.3],width:1.1},{a:[67,67.3],b:[67,59],width:1.5},
    {a:[73.2,33.3],b:[62,39],width:.95},{a:[62,39],b:[49,42],width:.95},{a:[49,42],b:[48.5,55],width:.95},{a:[48.5,55],b:[50,62],width:1});
  for(let i=pathSegments.length-1;i>=0;i--){const g=pathSegments[i];if(g.b[0]===17&&g.b[1]===59.2)pathSegments.splice(i,1);}
  pathSegments.push({a:[30,55],b:[29,64],width:1.1},{a:[29,64],b:[17,64],width:1.1},{a:[17,64],b:[17,62.5],width:1});
  (()=>{
    const boxes=[...houses.map(h=>[h.x,h.y,h.w+1.5,h.d+2.5]),[72,29.8,18,13],[67,54.5,26,23],[27.1,18.25,5,4],[15,23,14,8],[42,35,6,6]];
    cottages.forEach(c=>{if(c.id)boxes.push([c.x,c.y,c.w,c.d]);});
    const spots=[];
    pathSegments.forEach(g=>{for(let t=0;t<=1;t+=.08)spots.push({x:g.a[0]+(g.b[0]-g.a[0])*t,y:g.a[1]+(g.b[1]-g.a[1])*t,g:g.width});});
    cottages.filter(c=>!c.id).slice().forEach(c=>{
      c.d=3.8;
      const W=c.w*1.5,D=c.d*1.5,ok=spots.map(p=>({x:p.x,y:p.y-c.d/2-p.g-.35})).filter(q=>
        q.x>4&&q.x<WORLD_W-4&&q.y>3.5&&
        !boxes.some(b=>Math.abs(q.x-b[0])<(W+b[2])/2+.4&&Math.abs(q.y+c.d/2-D/2-b[1])<(D+b[3])/2+.4)&&
        !pathSegments.some(g=>{for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(segmentDistance(q.x+i*c.w/4,q.y+j*c.d/4,g.a[0],g.a[1],g.b[0],g.b[1])<g.width)return true;return false;}));
      ok.sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y));
      if(ok[0]){c.x=ok[0].x;c.y=ok[0].y;}else if(inGrounds(c.x,c.y,3))cottages.splice(cottages.indexOf(c),1);
      boxes.push([c.x,c.y+c.d/2-D/2,W,D]);
    });
  })();

  // Dense woodland around the village edge and a protective ring around the altar.
  // Keep clear lanes through the paths and around every doorway.
  const trees = (() => {
    const out=[];
    const add=(x,y,v,phase)=>{
      if(x<1.0||y<1.0||x>WORLD_W-1||y>WORLD_H-1)return;
      if(houses.some(h=>{
        const upper=h.style==='guild'?9.2:h.style==='records'?6.6:h.style==='library'?5.4:1.1;
        return Math.abs(x-h.x)<h.w/2+1.5 && y>h.y-h.d/2-upper && y<h.y+h.d/2+1.1;
      }))return;
      if(cottages.some(c=>Math.abs(x-c.x)<c.w/2+.7&&Math.abs(y-c.y)<c.d/2+.7))return;
      if(Math.hypot(x-altar.x,y-altar.y)<5.6)return;
      if(Math.abs(x-27.1)<3.15&&Math.abs(y-18.25)<2.85)return; // clear stable footprint
      if(Math.abs(x-72.0)<10.2&&Math.abs(y-29.8)<7.5)return; // keep the integrated garden open
      if(Math.abs(x-67)<9.8&&Math.abs(y-54.5)<8.5)return; // clear civic courtyard
      if(x>8.5&&x<22&&y>20.5&&y<27.0)return; // open maker's testing yard
      if(Math.hypot(x-21.25,y-16.8)<1.8)return; // keep the attached windmill clear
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
    {x:17,y:25},{x:17,y:51},{x:67,y:52},
    {x:30,y:61},{x:54,y:61},{x:74,y:24},{x:77,y:36},
    {x:34,y:39},{x:50,y:39},{x:34,y:46},{x:50,y:46},{x:19.3,y:22.6},{x:25.2,y:22.8},{x:76.5,y:35.8}
  ];

  const decor = [
    {x:7.4,y:22.6,kind:"sign",label:"SANDBOX"},{x:73.5,y:22.5,kind:"sign",label:"LIBRARY"},
    {x:10.5,y:61.3,kind:"sign",label:"GUILD"},{x:73.5,y:61.3,kind:"sign",label:"RECORDS"},
    {x:38.0,y:33.0,kind:"rock"},{x:46.0,y:37.3,kind:"rock"},{x:38.0,y:38.0,kind:"rock"},
    {x:32.5,y:35.5,kind:"bush"},{x:51.0,y:36.5,kind:"bush"},{x:35.0,y:40.0,kind:"bush"},{x:49.0,y:32.0,kind:"bush"},
    {x:39.0,y:29.0,kind:"flowers",phase:1.2},{x:45.0,y:41.5,kind:"flowers",phase:2.8},
    {x:34.0,y:42.0,kind:"well"},{x:51.0,y:43.5,kind:"bench"},{x:8.0,y:24.5,kind:"barrels"},{x:72.5,y:23.0,kind:"barrels"},
    {x:12.0,y:22.5,kind:"rock"},{x:20.0,y:23.2,kind:"rock"},{x:14.0,y:24.1,kind:"rock"},
    {x:18.8,y:22.9,kind:"flowers",phase:3.4},{x:15.3,y:22.4,kind:"flowers",phase:4.4}
  ];

  const stable = {x:27.1,y:18.25,w:4.25,d:3.55};
  const horses = [
    {x:26.35,y:18.20,phase:.4,coat:"#855035",mane:"#241b18",mark:"#e0c8a5",scale:1.22},
    {x:27.92,y:18.20,phase:2.3,coat:"#a09b8e",mane:"#34383a",mark:"#eee0c5",scale:1.22}
  ];
  const worldItems = [
    {id:"servo",x:10.2,y:22.9,name:"MICRO SERVO",kind:"servo",color:"#c6a36b"},
    {id:"circuit",x:11.8,y:24.6,name:"CONTROL BOARD",kind:"circuit",color:"#719c80"},
    {id:"rover",x:14.1,y:23.5,name:"TINY ROBOT",kind:"robot",color:"#8e9db4"},
    {id:"gear",x:14.8,y:25.1,name:"BRASS GEAR",kind:"gear",color:"#c59a55"},
    {id:"sensor",x:12.7,y:25.5,name:"DISTANCE SENSOR",kind:"sensor",color:"#8ba7a4"}
  ];
  const workbench = {x:20.15,y:21.65};
  const sandbox = {x:12.6,y:24.2,w:8.2,d:3.7};
  const insideSandbox = (gx,gy,pad=0) => Math.abs(gx-sandbox.x)<=sandbox.w/2+pad && Math.abs(gy-sandbox.y)<=sandbox.d/2+pad;
  // The mill tower joins the workshop roofline instead of standing alone in the yard.
  const windmill = {x:21.25,y:16.8};
  const park = {x:72.0,y:29.8,w:18.0,h:13.0};
  const parkTrees = [
    {x:64.8,y:26.3,variant:1,phase:.4,fruit:"blossom"},
    {x:80.1,y:26.1,variant:2,phase:1.7,fruit:"apple"},
    {x:64.7,y:36.0,variant:0,phase:2.9,fruit:"blossom"},
    {x:80.2,y:36.4,variant:1,phase:4.1,fruit:"blossom"},
    {x:68.2,y:25.2,variant:2,phase:2.2,fruit:"blossom"},
    {x:76.9,y:25.0,variant:0,phase:3.5,fruit:"cherry"},
    {x:79.2,y:36.7,variant:1,phase:4.7,fruit:"blossom"},
    {x:77.3,y:37.5,variant:2,phase:5.8,fruit:"plum"}
  ];
  const parkFlowerBeds = [
    [66.1,27.8,"#c58e9c"],[67.5,36.0,"#dfb66d"],[70.0,25.7,"#b88eb4"],
    [76.5,25.8,"#d9b86e"],[78.8,34.8,"#c48f9b"],[66.0,32.0,"#d4c17d"],
    [75.0,37.2,"#b994bd"],[79.1,31.0,"#d2ad73"],[69.0,37.0,"#d6b8a1"]
  ];
  // Villagers roam the connected village paths. Readers remain seated in the library garden.
  const parkVisitors = [
    {id:"gardener",x:55,y:25,phase:.3,kind:"walker",speed:.62,visitHouseId:"library",path:[[55,25],[67,22.45],[68.5,24.5],[70.5,27.5],[74.2,29.2],[73.2,33.3],[80.5,33.3],[73.2,33.3],[74.2,29.2],[70.5,27.5],[68.5,24.5],[67,22.45],[55,25]],pathIndex:0,coat:"#596c5b",skin:"#c58c68",hair:"#332b25",line:"Have you heard of Aniket Patil? They say he can turn sketches into machines."},
    {id:"courier",x:42,y:49,phase:2.2,kind:"walker",speed:.72,visitHouseId:"guild",path:[[42,49],[30,55],[17,59.2],[30,55],[42,49],[50,62],[64,66.2],[67,64.5],[67,59.7],[67,64.5],[64,66.2],[50,62],[42,49]],pathIndex:0,coat:"#6b5360",skin:"#d0a078",hair:"#42352c",line:"Aniket built a tiny robot arm. That's pretty cool."},
    {id:"traveler",x:42,y:30,phase:4.1,kind:"walker",speed:.58,path:[[42,30],[30,25],[42,30],[55,25],[42,30]],pathIndex:0,coat:"#465b70",skin:"#b98160",hair:"#211f20",line:"The village says Aniket never gives up on a design."},
    {id:"tanner",x:30,y:25,phase:5.1,kind:"walker",speed:.48,visitHouseId:"tanner",path:[[30,25],[31,20.0],[30,25]],pathIndex:0,coat:"#6c5547",skin:"#bf8e6d",hair:"#3b2e28",line:"The village has a way of turning hard work into good stories."},
    {id:"herbalist",x:55,y:25,phase:1.9,kind:"walker",speed:.45,visitHouseId:"herbalist",path:[[55,25],[53,20.0],[55,25]],pathIndex:0,coat:"#637253",skin:"#d0a17c",hair:"#55433a",line:"Aniket has a knack for making little things work beautifully."},
    {id:"maker",x:20.4,y:23.1,phase:1.2,kind:"walker",speed:.46,visitHouseId:"workshop",path:[[20.4,23.1],[16.5,24.0],[20.8,23.0],[17,21.2],[17,20.25],[12.5,21.6],[17,21.2],[20.8,23.0],[20.4,23.1]],pathIndex:0,coat:"#6a6448",skin:"#d1a27e",hair:"#6b4c36",line:"Every good idea starts with a little tinkering."},
    {id:"reader",x:68.7,y:32.8,phase:2.8,kind:"reader",coat:"#6b5360",skin:"#d0a078",hair:"#42352c",line:"Aniket built a tiny robot arm. That's pretty cool."},
    {id:"reader-south",x:73.7,y:35.0,phase:5.3,kind:"reader",coat:"#6f6748",skin:"#d1a27e",hair:"#6b4c36",line:"Good things happen when curiosity meets patience."},
    {id:"elder",x:78.5,y:33.3,phase:3.4,kind:"walker",speed:.42,visitHouseId:"records",path:[[78.5,33.3],[80.5,33.3],[73.2,33.3],[67,39],[60,45],[55,50],[50,55],[50,62],[64,66.2],[67,64.5],[67,59.7],[67,64.5],[64,66.2],[50,62],[50,55],[55,50],[60,45],[67,39],[73.2,33.3],[78.5,33.3]],pathIndex:0,coat:"#6e5646",skin:"#c58f70",hair:"#b4b0a0",line:"A village is built one thoughtful detail at a time."}
  ];
  const recordsEnclosure = {x:67,y:54.5,halfW:12.4,halfH:10.8,gate:7};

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
  const pixelScaleForTransform = () => {
    if (!ctx?.getTransform) return 1;
    const m=ctx.getTransform();
    // Snap only axis-aligned world drawing. Screen-space text and rotating sprites stay untouched.
    if (Math.abs(m.b)<.0001 && Math.abs(m.c)<.0001 && Math.abs(m.a-m.d)<.0001 && Math.abs(m.a)>1.01) return Math.abs(m.a);
    return 1;
  };
  const nativeFillRect = ctx?.fillRect?.bind(ctx);
  if (ctx && nativeFillRect) {
    ctx.fillRect = function(x,y,w,h){
      const scale=pixelScaleForTransform();
      if(scale>1){
        const snap=v=>Math.round(v*scale)/scale;
        x=snap(x);y=snap(y);w=Math.max(1/scale,snap(w));h=Math.max(1/scale,snap(h));
      }
      return nativeFillRect(x,y,w,h);
    };
  }
  const polygon = (points, fill, stroke = null, lineWidth = 1) => {
    const scale=pixelScaleForTransform();
    const snap=v=>scale>1?Math.round(v*scale)/scale:v;
    ctx.beginPath();
    ctx.moveTo(snap(points[0].x), snap(points[0].y));
    for (let i=1;i<points.length;i++) ctx.lineTo(snap(points[i].x), snap(points[i].y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1,Math.round(lineWidth*scale))/scale; ctx.stroke(); }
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
    // Render at native CSS resolution. Zelda-like pixel art needs crisp authored pixels,
    // not a half-resolution filter that turns every sprite and speech bubble into huge blocks.
    state.dpr = Math.min(2, window.devicePixelRatio || 1);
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
    if(document.fonts?.load)document.fonts.load('8px "Press Start 2P"').catch(()=>{});

    state.found.clear();localStorage.removeItem("rune-fragments-v7");state.altarLift=0;
    if(state.handItem){worldItems.push(state.handItem);state.handItem=null;}
    state.doorTransition=null;state.speechBubble=null;state.started=true;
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
  const dirtCache=new Map();
  function drawGrassTile(tx,ty,time){
    const x=tx*TOP_TILE_W,y=ty*TOP_TILE_H;
    const edge=false;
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
    const path=false;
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
    const key=tx+','+ty;let cells=dirtCache.get(key);
    if(!cells){cells=[];for(let cy=0;cy<4;cy++)for(let cx=0;cx<4;cx++){const px=tx+(cx+.5)/4,py=ty+(cy+.5)/4;if(pathSegments.some(q=>segmentDistance(px,py,q.a[0],q.a[1],q.b[0],q.b[1])<q.width*.6))cells.push([cx,cy,Math.floor(hashNoise(tx*4+cx,ty*4+cy,3)*4)]);}dirtCache.set(key,cells);}
    cells.forEach(([cx,cy,n])=>{const X=x+cx*16,Y=y+cy*11;ctx.fillStyle=['#43352a','#4a3a2c','#3d3026','#46372a'][n];ctx.fillRect(X,Y,16,11);if(n<2){ctx.fillStyle=n?'#6a563d':'#2f251d';ctx.fillRect(X+4,Y+3,5,3);}});
  }
  function drawTopGround(time,left,top,right,bottom){
    for(let ty=Math.floor(top)-1;ty<=Math.ceil(bottom)+1;ty++)for(let tx=Math.floor(left)-1;tx<=Math.ceil(right)+1;tx++)drawGrassTile(tx,ty,time);
    drawGardens();
  }
  function drawGardens(){
    const R=(a,b,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(a,b,w,h)},cols=['#d9606e','#e8c45a','#a57ad6','#e6e2d6','#dd8a48'];
    const dirt=(x1,y1,x2,y2)=>{R(x1*64,y1*44,(x2-x1)*64,(y2-y1)*44,'#46372a');for(let y=y1*44+4,n=0;y<y2*44-6;y+=12)for(let x=x1*64+4;x<x2*64-8;x+=19,n++)R(x+(n*7)%9,y+(n*5)%6,5,3,n%3?'#382c22':'#68553c');};
    dirt(66.3,58.6,67.7,65.6);dirt(56.6,60.2,77.4,61.1);dirt(56.6,47,57.5,60.2);dirt(76.5,47,77.4,60.2);
    const beds=[];
    for(let y=46;y<59;y+=3.4)beds.push([55,y,.9,2.6],[78.2,y,.9,2.6]);
    for(const x of [56.5,60.7,69.6,73.8])beds.push([x,62.3,3.6,1.8]);
    beds.forEach(([bx,by,bw,bh],n)=>{
      const x=bx*64,y=by*44,w=bw*64,h=bh*44;
      R(x-6,y-6,w+12,h+12,'#8b8a80');R(x-6,y-6,w+12,4,'#bcbaac');R(x,y,w,h,'#4a3122');
      for(let j=8;j<h-8;j+=16)for(let i=8;i<w-10;i+=18){const c=cols[(n+Math.floor(j/16))%5];R(x+i-2,y+j+4,12,6,'#4f9a43');R(x+i,y+j-4,8,12,c);R(x+i-4,y+j,16,4,c);R(x+i+2,y+j,4,4,'#fff0a0');}
    });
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
  function drawParkTree(tree,time){
    const x=Math.round(tree.x*TOP_TILE_W),y=Math.round(tree.y*TOP_TILE_H);
    const sway=state.reducedMotion?0:Math.round(Math.sin(time*.0011+tree.phase)*2);
    const blossom=tree.fruit==='blossom'||tree.fruit==='cherry';
    ctx.fillStyle='rgba(4,13,10,.42)';ctx.fillRect(x-32,y+7,64,12);
    // A substantial wooden trunk and forked limbs make this read as a tree, not a flower bush.
    ctx.fillStyle='#211a16';ctx.fillRect(x-9,y-54,18,67);
    ctx.fillStyle='#69452e';ctx.fillRect(x-5,y-50,7,58);
    ctx.fillStyle='#8b6441';ctx.fillRect(x-3,y-44,3,45);
    for(let i=0;i<7;i++){
      const side=i%2?-1:1,baseY=y-29-i*4,baseX=x+side*(i%3)*2;
      for(let k=0;k<5;k++){
        ctx.fillStyle=k%2?'#3d2a20':'#765038';
        ctx.fillRect(baseX+side*k*5+sway*(k/5),baseY-k*6,6,6);
      }
    }
    const clusters=[[-27,-62,24],[-11,-81,26],[13,-77,25],[31,-58,22],[-2,-48,23]];
    if(blossom){
      // Separate rounded pixel crowns sit at the ends of visible branches.
      clusters.forEach(([ox,oy,rx],i)=>{
        drawPixelEllipse(x+ox+sway,y+oy,rx,18+(i%2)*3,4,'#59384d');
        drawPixelEllipse(x+ox+sway,y+oy-2,rx-4,14,4,i%2?'#9a5c78':'#824b69');
        drawPixelEllipse(x+ox+sway-4,y+oy-7,rx*.55,9,4,'#b97991');
      });
      for(let i=0;i<34;i++){
        const fx=x+(-39+hashNoise(tree.x,tree.y,i+4)*82)+sway;
        const fy=y+(-91+hashNoise(tree.y,tree.x,i+20)*61);
        const petal=i%4===0?'#f3d0d3':i%2?'#d99caf':'#e9b8c6';
        ctx.fillStyle=petal;ctx.fillRect(Math.round(fx/2)*2,Math.round(fy/2)*2,4,4);
        if(i%5===0){ctx.fillStyle='#f3e1bf';ctx.fillRect(Math.round(fx/2)*2+2,Math.round(fy/2)*2,2,2);}
      }
      if(!state.reducedMotion){
        for(let i=0;i<5;i++){
          const fall=(time*.018+tree.phase*13+i*29)%78,px=x-34+((i*19+Math.floor(time*.006+i*7))%68)+sway,py=y-54+fall;
          ctx.fillStyle='rgba(236,179,194,.86)';ctx.fillRect(Math.round(px/2)*2,Math.round(py/2)*2,4,3);
        }
      }
    }else{
      clusters.forEach(([ox,oy,rx],i)=>{
        drawPixelEllipse(x+ox+sway,y+oy,rx,18,4,'#173d2d');
        drawPixelEllipse(x+ox+sway,y+oy-3,rx-4,13,4,i%2?'#315f3d':'#28603a');
      });
      for(let i=0;i<16;i++){
        const fx=x+(-34+hashNoise(tree.x,tree.y,i+10)*70)+sway,fy=y+(-81+hashNoise(tree.y,tree.x,i+30)*55);
        ctx.fillStyle=tree.fruit==='plum'?'#795087':'#ba5540';ctx.fillRect(fx,fy,6,7);ctx.fillStyle='#a6b86a';ctx.fillRect(fx+3,fy-3,3,3);
      }
    }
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
  // Pixel geometry helpers. Curves are built from stepped rows, never smoothed SVG-like arcs.
  function drawPixelDome(cx,baseY,width,height,base='#bdb39b',light='#ddd2b8',shadow='#716e66'){
    const step=4,top=baseY-height;
    for(let yy=0;yy<height;yy+=step){
      const t=Math.min(1,(yy+step)/height);
      let half=width*.5*Math.sqrt(Math.max(.012,1-Math.pow(1-t,2)));
      half=Math.max(step,Math.floor(half/step)*step);
      ctx.fillStyle=shadow;ctx.fillRect(cx-half-5,top+yy,half*2+10,step+1);
      ctx.fillStyle=(Math.floor(yy/step)%4===0)?light:base;ctx.fillRect(cx-half,top+yy,half*2,step+1);
      ctx.fillStyle='rgba(48,53,51,.20)';ctx.fillRect(cx-half,top+yy+step-2,half*2,2);
      if(yy>height*.20&&yy<height*.92){
        for(const rib of [-.72,-.38,.38,.72]){
          const rx=cx+rib*half*.76;
          ctx.fillStyle='rgba(237,225,198,.32)';ctx.fillRect(Math.round(rx/4)*4,top+yy+1,4,step-1);
        }
      }
    }
    // Continuous stepped cornice at the dome's foot.
    ctx.fillStyle=shadow;ctx.fillRect(cx-width*.5-10,baseY-10,width+20,16);
    ctx.fillStyle=light;ctx.fillRect(cx-width*.5-6,baseY-8,width+12,5);
    ctx.fillStyle='#8e887a';ctx.fillRect(cx-width*.5-3,baseY-3,width+6,5);
  }
  function drawPixelGable(cx,baseY,halfW,height,colors=['#302523','#66483a','#8b6348']){
    const step=4,rows=Math.ceil(height/step);
    for(let row=0;row<rows;row++){
      const f=(row+1)/rows,half=Math.max(5,Math.floor((8+halfW*f)/step)*step),yy=baseY-height+row*step;
      ctx.fillStyle=colors[0];ctx.fillRect(cx-half-5,yy,half*2+10,step+1);
      ctx.fillStyle=row%3===0?colors[2]:colors[1];ctx.fillRect(cx-half,yy,half*2,step+1);
      for(let xx=cx-half+4+(row%2)*7;xx<cx+half-4;xx+=18){
        ctx.fillStyle=(Math.floor(xx/18)+row)%3===0?'#b18a5d':'#75513c';
        ctx.fillRect(xx,yy+1,12,4);ctx.fillStyle='rgba(231,198,147,.25)';ctx.fillRect(xx+2,yy+1,5,2);
        ctx.fillStyle='#49352b';ctx.fillRect(xx+11,yy+1,2,5);
      }
      if(row%2===0){ctx.fillStyle='rgba(15,17,16,.28)';ctx.fillRect(cx-half,yy+step-2,half*2,2);}
    }
    // Pixel-cut verge boards track both roof slopes.
    for(let row=0;row<rows;row++){
      const f=(row+1)/rows,half=Math.max(5,Math.floor((8+halfW*f)/step)*step),yy=baseY-height+row*step;
      ctx.fillStyle='#291f1b';ctx.fillRect(cx-half-6,yy,7,step+1);ctx.fillRect(cx+half-1,yy,7,step+1);
      ctx.fillStyle='#b18a60';ctx.fillRect(cx-half-2,yy,3,step-1);ctx.fillRect(cx+half-1,yy,3,step-1);
    }
  }
  function drawPixelArch(cx,baseY,width,height,color,step=5){
    const archH=height*.38;
    for(let yy=0;yy<height;yy+=step){
      let half=width*.5;
      if(yy<archH){const f=yy/archH;half=width*.5*Math.sqrt(Math.max(.025,1-Math.pow(1-f,2)));}
      half=Math.max(step,Math.floor(half/step)*step);
      ctx.fillStyle=color;ctx.fillRect(cx-half,baseY-height+yy,half*2,step+1);
    }
  }
  function drawPixelWindow(cx,baseY,width,height,tint='#8c6e63',glow='#e1bd79'){
    drawPixelArch(cx,baseY,width+14,height+12,'#211f1c',4);
    drawPixelArch(cx,baseY-5,width,height,'#b7a889',4);
    drawPixelArch(cx,baseY-10,width-12,height-10,'#152326',4);
    drawPixelArch(cx,baseY-13,width-20,height-16,tint,4);
    const top=baseY-height+16,innerW=width-22,innerH=height-28;
    ctx.fillStyle='rgba(229,205,143,.34)';ctx.fillRect(cx-2,top,4,innerH);
    ctx.fillStyle='#d4bd8e';ctx.fillRect(cx-2,top,4,innerH);
    ctx.fillStyle='rgba(22,34,37,.72)';ctx.fillRect(cx-innerW*.28,top,3,innerH);ctx.fillRect(cx+innerW*.25,top,3,innerH);
    ctx.fillStyle=glow;ctx.fillRect(cx-innerW*.28-2,baseY-height*.50,innerW*.56+4,4);
    ctx.fillStyle='rgba(239,210,145,.22)';ctx.fillRect(cx-innerW*.28+3,top+5,4,innerH*.36);
  }
  function drawPixelDoor(cx,base,open=0){
    const W=54,H=80,l=cx-W/2,t=base-H,R=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
    R(l-10,t-6,W+20,H+6,'#24211f');R(l-6,t-14,W+12,10,'#24211f');
    for(let y=t;y<base;y+=14){R(l-9,y,7,12,'#c4b595');R(l+W+2,y,7,12,'#8d8270');}
    R(l-3,t-11,W+6,9,'#d8c9a6');R(cx-6,t-14,12,14,'#b3a182');
    R(l,t,W,H,'#0b0807');R(l+6,t+14,W-12,H-14,'#4a2b16');R(l+12,t+30,W-24,H-30,'#8a5424');R(l+6,base-12,W-12,12,'#c98a3d');
    const a=open*2.3,len=W/2*Math.cos(a)*(open>.7?1.25:1),drop=W/2*Math.sin(a)*.95;
    [[l,1],[l+W,-1]].forEach(([h,d])=>{
      const P=(u,v)=>({x:h+d*len*u,y:t+v*H+drop*u});
      const q=(u0,u1,v0,v1,c)=>polygon([P(u0,v0),P(u1,v0),P(u1,v1),P(u0,v1)],c);
      q(0,1,0,1,d>0?'#8a5a34':'#70462a');
      for(const u of [.33,.66])q(u,u+.04,0,1,'#4a2d1b');
      for(const v of [.16,.72]){q(0,.94,v,v+.08,'#2b2b2c');q(.1,.18,v+.02,v+.05,'#a8a295');}
      q(.76,.9,.47,.55,'#f0c85a');
      if(open>.05){const e=P(1,0);R(e.x-3,e.y,6,H,'#c08a55');R(h-3,t,6,H,'#1a100a');}
    });
    R(l-14,base,W+28,6,'#b9ab8e');R(l-20,base+6,W+40,6,'#83796a');
  }
  function drawPixelWall(l,t,w,h,stone='#8b806a',shadow='#3d413b',light='#c0b293'){
    const r=l+w,b=t+h,cut=12;
    polygon([{x:l+cut,y:t},{x:r-cut,y:t},{x:r,y:t+cut},{x:r,y:b-cut},{x:r-cut,y:b},{x:l+cut,y:b},{x:l,y:b-cut},{x:l,y:t+cut}],stone,shadow,5);
    for(let yy=t+13;yy<b-8;yy+=19){
      const offset=(Math.floor(yy/19)%2)*18;
      for(let xx=l+7+offset;xx<r-8;xx+=38){
        ctx.fillStyle='rgba(36,39,35,.24)';ctx.fillRect(xx,yy,31,3);
        ctx.fillStyle=light;ctx.fillRect(xx+3,yy+4,17,3);
        ctx.fillStyle='rgba(221,205,166,.20)';ctx.fillRect(xx+5,yy+4,6,2);
      }
    }
    ctx.fillStyle=shadow;ctx.fillRect(l+cut,b-10,w-cut*2,6);
    ctx.fillStyle=light;ctx.fillRect(l+cut,b-13,w-cut*2,4);
  }
  function drawRoofDormer(cx,baseY,w,h,glass='#b16d59'){
    drawPixelGable(cx,baseY,w/2,h,['#211c1b','#644438','#987052']);
    drawPixelWindow(cx,baseY-8,w*.38,h*.5,glass,'#f0d28e');
  }
  function drawPixelPediment(cx,baseY,halfW,height,stone='#b9ad92',light='#e2d6bd',shadow='#55584f'){
    const step=6,rows=Math.ceil(height/step);
    for(let row=0;row<rows;row++){
      const f=(row+1)/rows,half=Math.max(step,Math.floor((halfW*f)/step)*step),yy=baseY-height+row*step;
      ctx.fillStyle=shadow;ctx.fillRect(Math.round((cx-half-6)/step)*step,yy,half*2+12,step+1);
      ctx.fillStyle=row%3===0?light:stone;ctx.fillRect(Math.round((cx-half)/step)*step,yy,half*2,step+1);
      if(row%3===0){ctx.fillStyle='rgba(45,48,44,.25)';ctx.fillRect(cx-half+8,yy+step-2,half*2-16,2);}
    }
    ctx.fillStyle=shadow;ctx.fillRect(cx-halfW-8,baseY-4,halfW*2+16,10);
    ctx.fillStyle=light;ctx.fillRect(cx-halfW-5,baseY-7,halfW*2+10,4);
  }
  function drawPixelSpire(cx,baseY,halfW,height,base='#49494c',light='#8b8580',shadow='#24282b'){
    const step=6,rows=Math.ceil(height/step);
    for(let row=0;row<rows;row++){
      const f=(row+1)/rows,half=Math.max(step,Math.floor((halfW*f)/step)*step),yy=baseY-height+row*step;
      ctx.fillStyle=shadow;ctx.fillRect(cx-half-4,yy,half*2+8,step+1);
      ctx.fillStyle=row%4===0?light:base;ctx.fillRect(cx-half,yy,half*2,step+1);
      if(row%3===1){ctx.fillStyle='rgba(15,18,20,.30)';ctx.fillRect(cx-half+3,yy+step-2,half*2-6,2);}
    }
    ctx.fillStyle=shadow;ctx.fillRect(cx-6,baseY-height-11,12,14);
    ctx.fillStyle=light;ctx.fillRect(cx-3,baseY-height-17,6,9);
  }
  function drawStoneColumn(cx,topY,height,shaft=13,stone='#bdb39a',shadow='#53564e',highlight='#e6ddc8'){
    ctx.fillStyle=shadow;ctx.fillRect(cx-shaft/2-7,topY+4,shaft+14,height-2);
    ctx.fillStyle=stone;ctx.fillRect(cx-shaft/2,topY+8,shaft,height-16);
    ctx.fillStyle=highlight;ctx.fillRect(cx-shaft/2+2,topY+9,3,height-20);
    ctx.fillStyle=shadow;ctx.fillRect(cx-shaft/2-9,topY+height-11,shaft+18,11);
    ctx.fillStyle=highlight;ctx.fillRect(cx-shaft/2-11,topY+2,shaft+22,8);
    ctx.fillStyle=stone;ctx.fillRect(cx-shaft/2-7,topY,shaft+14,7);
    // Deep cast shadow on the wall makes the column read as a separate architectural layer.
    ctx.fillStyle='rgba(13,17,17,.38)';ctx.fillRect(cx+shaft/2+4,topY+10,5,height-21);
  }

  const poly=(a,c)=>polygon(a.map(([X,Y])=>({x:X,y:Y})),c);
  const rect=(X,Y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(X,Y,w,h)};
  // block with a lit front, shaded side and top; (X,Y) is the front bottom-left, d the depth
  function box(X,Y,w,h,d,[front,side,cap],tex=true){
    const k=d*.55,t=Y-h;
    poly([[X+w,Y],[X+w+d,Y-k],[X+w+d,t-k],[X+w,t]],side);
    poly([[X,t],[X+d,t-k],[X+w+d,t-k],[X+w,t]],cap);
    rect(X,t,w,h,front);
    if(tex)for(let j=6,n=0;j<h-6;j+=12,n++)for(let i=(n%2)*12+3;i<w-14;i+=26){rect(X+i,t+j,18,2,'rgba(255,255,255,.10)');rect(X+i,t+j+8,21,2,'rgba(0,0,0,.28)');}
    rect(X,Y-8,w,8,'rgba(0,0,0,.3)');rect(X,t,3,h,'rgba(255,255,255,.14)');
  }
  // tiled roof: front slope plus receding right-hand end
  function roof(X,Y,w,rise,d,[main,hi,side]){
    const k=d*.55,i=Math.min(w*.18,rise*.7);
    poly([[X+w+8,Y],[X+w+d+4,Y-k],[X+w-i+d,Y-rise-k],[X+w-i,Y-rise]],side);
    for(let n=0,N=Math.ceil(rise/9);n<N;n++){
      const y0=Y-n*rise/N,y1=Y-(n+1)*rise/N,a=i*n/N,b=i*(n+1)/N;
      poly([[X-8+a,y0],[X+w+8-a,y0],[X+w+8-b,y1],[X-8+b,y1]],n%2?main:hi);
      rect(X+a-6,y0-2,w-2*a+12,2,'rgba(0,0,0,.35)');
      for(let q=X+a+(n%2)*7;q<X+w-a-4;q+=15)rect(q,y1,2,y0-y1,'rgba(0,0,0,.25)');
    }
    rect(X+i-10,Y-rise-5,w-2*i+20,6,'#1d1618');
  }
  // round tower, shaded left to right, with a conical roof
  function tower(cx,Y,r,h,cone,stone,[c1,c2],lit){
    [[-1,-.55,0],[-.55,.15,1],[.15,.62,2],[.62,1,3]].forEach(([a,b,n])=>rect(cx+a*r,Y-h,(b-a)*r+1,h,stone[n]));
    for(let y=Y-12;y>Y-h;y-=14)rect(cx-r,y,r*2,2,'rgba(0,0,0,.22)');
    for(let y=Y-h+22;y<Y-50;y+=58)pane(cx-r*.3,y,11,24,lit);
    rect(cx-r-5,Y-h-4,r*2+10,10,stone[1]);rect(cx-r-5,Y-h+6,r*2+10,4,'rgba(0,0,0,.35)');
    const t=Y-h-4;
    poly([[cx-r-9,t],[cx,t-cone],[cx,t]],c1);poly([[cx,t-cone],[cx+r+9,t],[cx,t]],c2);
    rect(cx-1,t-cone-14,3,18,'#15111d');
  }
  function pane(cx,y,w,h,lit){
    poly([[cx-w/2-3,y+h+3],[cx-w/2-3,y],[cx,y-w*.7-3],[cx+w/2+3,y],[cx+w/2+3,y+h+3]],'#0d0b14');
    poly([[cx-w/2,y+h],[cx-w/2,y],[cx,y-w*.6],[cx+w/2,y],[cx+w/2,y+h]],lit);
    rect(cx-1,y-4,2,h+4,'#1a1420');rect(cx-w/2,y+h*.45,w,2,'#1a1420');rect(cx-w/2-5,y+h+3,w+10,4,'rgba(255,255,255,.18)');
  }
  function darkCastle(x,base,stone,cap,lits,rock){
    const L=i=>lits[i%lits.length],S=[stone[0],stone[0],stone[1],stone[1]];
    // rocky crag base
    for(let i=-9;i<=9;i++){const X=x+i*46;if(Math.abs(i)<2)continue;poly([[X-36,base],[X-18,base-34-(i*i%5)*7],[X+12,base-20-(i*7%4)*6],[X+38,base]],i%2?rock[0]:rock[1]);}
    tower(x-190,base-70,30,240,96,S,cap,L(0));tower(x+190,base-70,30,260,104,S,cap,L(1));
    box(x-135,base-60,240,200,30,stone);roof(x-135,base-260,240,70,30,[cap[0],cap[0],cap[1]]);
    tower(x-78,base-200,22,110,100,S,cap,L(1));tower(x+66,base-200,26,128,86,S,cap,L(0));
    for(let i=-2;i<=2;i++){pane(x+i*44,base-224,14,30,L(i+2));if(i)pane(x+i*44,base-160,14,34,L(i+3));}
    for(const d of [-1,1]){
      const X=d<0?x-330:x+190;box(X,base-26,130,124,26,stone);
      for(let q=0;q<130;q+=22)box(X+q,base-150,12,12,8,stone,false);
      for(let q=24;q<120;q+=34)pane(X+q,base-112,13,34,L(q));
      tower(x+d*352,base-12,36,196,108,S,cap,L(d+2));
    }
    box(x-62,base-4,124,150,18,stone);poly([[x-72,base-154],[x,base-204],[x+86,base-164]],cap[1]);poly([[x-72,base-154],[x,base-204],[x,base-154]],cap[0]);
  }
  function lightCastle(x,base){
    const S=['#a9a2bd','#8f88a8','#726b90','#57527a'],B=['#8079a0','#57527a','#aaa4c0'],roofC=['#3f7fc4','#1f3f9e'],lit='#ffd27a';
    tower(x-150,base-90,34,200,100,S,roofC,lit);tower(x+165,base-90,30,185,92,S,roofC,lit);
    box(x-100,base-60,190,190,34,B);tower(x+40,base-220,38,104,100,S,roofC,lit);
    box(x-95,base-250,66,60,16,B);for(let q=0;q<66;q+=18)box(x-95+q,base-310,10,10,8,B,false);
    roof(x-100,base-250,120,62,34,['#3566b8','#3f7fc4','#1f3f9e']);
    for(let i=-2;i<=2;i++){pane(x+i*34,base-214,11,22,lit);pane(x+i*34,base-168,11,22,lit);}
    for(const d of [-1,1]){
      const X=d<0?x-300:x+90;box(X,base-14,210,116,24,B);
      for(let q=0;q<210;q+=26)box(X+q,base-130,14,13,8,B,false);
      for(let q=40;q<190;q+=50)pane(X+q,base-92,12,24,lit);
      tower(x+d*335,base-8,42,200,110,S,roofC,lit);tower(x+d*92,base-8,30,176,82,S,roofC,lit);
    }
    box(x-62,base-4,124,134,18,B);roof(x-62,base-138,124,56,18,['#3566b8','#3f7fc4','#1f3f9e']);
  }
  function workshopArt(x,base,time){
    const brick=['#8a4a36','#56302a','#a8684a'],metal=['#6d7782','#414a55','#9aa4ad'],still=state.reducedMotion;
    box(x-250,base-6,170,150,34,brick);roof(x-250,base-156,170,70,34,['#7d3a2c','#96482f','#4f271f']);
    box(x-90,base-4,180,200,36,['#6e5a4a','#453830','#8c755f']);roof(x-90,base-204,180,66,36,['#7d3a2c','#96482f','#4f271f']);
    tower(x+150,base-6,58,170,70,['#a77b55','#8c6244','#6f4b36','#50352a'],['#b5653a','#7a3d28'],'#ffcf6a');
    // domed boiler
    for(let i=0;i<7;i++){const w=44*Math.cos(i/8*1.57);rect(x-196-w,base-236-i*8,w*2,9,i%2?'#8d9aa3':'#a9b6bd');rect(x-196+w*.4,base-236-i*8,w*.6,9,'#57626e');}
    // glass conservatory
    box(x-236,base-10,120,64,22,['#e0c27a','#9a7e48','#f0dc9c'],false);for(let q=0;q<=120;q+=20)rect(x-236+q,base-74,3,64,'#4a3a24');roof(x-236,base-74,120,30,22,['#c9ae72','#e6d095','#8a7248']);
    const pipe=(X,Y,w,h)=>{rect(X-2,Y-2,w+4,h+4,'#191c22');rect(X,Y,w,h,'#7d8894');rect(X,Y,w>h?w:4,w>h?4:h,'#c3cbd2');for(let q=10;q<Math.max(w,h);q+=34)w>h?rect(X+q,Y-3,6,h+6,'#b5763f'):rect(X-3,Y+q,w+6,6,'#b5763f');};
    pipe(x-130,base-282,14,130);pipe(x-130,base-282,70,14);pipe(x+52,base-300,14,110);pipe(x+66,base-124,80,12);pipe(x-116,base-100,12,90);
    for(const X of [x-70,x+78]){box(X,base-250,18,62,9,metal,false);if(!still)for(let i=0;i<4;i++){const p=(time*.03+i*22+X)%88;rect(X+p*.25,base-326-p*.4,8+p*.12,8+p*.1,`rgba(170,175,185,${.4-p/240})`);}}
    const gear=(X,Y,r,dir)=>{ctx.save();ctx.translate(X,Y);ctx.rotate(still?0:time*.0008*dir);for(let i=0;i<8;i++){ctx.rotate(Math.PI/4);rect(-4,-r-6,8,10,'#c28b45');}ctx.restore();for(const [rr,c] of [[r,'#c28b45'],[r*.6,'#5d3f22'],[r*.22,'#e2bd73']]){ctx.fillStyle=c;ctx.beginPath();ctx.arc(X,Y,rr,0,7);ctx.fill();}};
    gear(x-62,base-112,20,1);gear(x-36,base-148,13,-1);gear(x+74,base-70,17,-1);
    for(const q of [-214,-160,62,140,166])pane(x+q,base-128,16,28,'#ffc45e');
    // windmill on the tower
    ctx.save();ctx.translate(x+150,base-222);ctx.rotate(still?0:time*.0004);
    for(let i=0;i<4;i++){ctx.rotate(Math.PI/2);rect(-4,0,8,92,'#2e1f16');rect(4,20,22,70,'#cdbd97');for(let q=26;q<88;q+=13)rect(4,q,22,3,'#7a5c3e');rect(24,20,3,70,'#7a5c3e');}
    ctx.restore();rect(x+141,base-231,18,18,'#c28b45');
  }
  function cottageArt(house,x,base,w,h){
    const v=Math.abs(Math.round(house.x))%3,W=w-56,X=x-w/2+10,wall=Math.round(h*.46),d=30;
    const R=[['#8a4034','#a5533e','#5a2a24'],['#7a4a32','#94603f','#4e2f22'],['#41606a','#537883','#2b424a']][v];
    box(X,base-4,W,wall,d,['#cdb894','#8d7a60','#e0cfae'],false);
    box(X,base-4,W,24,d,['#77726a','#504c47','#99928a']);
    for(const q of [0,W*.27,W*.68,W-7])rect(X+q,base-wall-4,7,wall-24,'#4a3020');
    rect(X,base-wall-4,W,7,'#4a3020');rect(X,base-wall*.55,W,5,'#4a3020');
    box(X+W*.72,base-wall-34,20,64,10,['#86635a','#59403b','#aa877c']);
    roof(X,base-wall-2,W,h-wall-34,d,R);
    if(v!==1){const gx=v?x+W*.18:x-W*.18,y=base-wall-4;poly([[gx-46,y],[gx,y-62],[gx+66,y-16]],R[2]);poly([[gx-40,y+4],[gx,y-52],[gx+40,y+4]],'#cdb894');poly([[gx-46,y],[gx,y-62],[gx,y-52],[gx-40,y+4]],R[1]);poly([[gx,y-62],[gx+46,y],[gx+40,y+4],[gx,y-52]],R[0]);rect(gx-3,y-46,6,48,'#4a3020');pane(gx,y-24,16,20,'#e9b665');}
    else for(const q of [-.22,.22]){const gx=x+W*q;box(gx-18,base-wall-20,36,32,10,['#cdb894','#8d7a60','#e0cfae'],false);roof(gx-18,base-wall-52,36,20,10,R);pane(gx,base-wall-44,14,18,'#e9b665');}
    for(const q of [-.3,.3]){const gx=x+W*q;pane(gx,base-wall+22,20,22,'#e9b665');for(let i=0;i<4;i++)rect(gx-14+i*8,base-wall+44,6,6,i%2?'#b9606a':'#5f8a4a');}
    if(v===2)for(let i=0;i<8;i++)poly([[x-40+i*10,base-92],[x-30+i*10,base-92],[x-28+i*11,base-76],[x-39+i*11,base-76]],i%2?'#d8cdb4':'#9c4a3c');
    for(const [q,r] of [[-.5,16],[.5,13]]){const gx=x+q*W;rect(gx-r,base-r,r*2,r,'#5aa84c');rect(gx-r+5,base-r-8,r*2-12,10,'#7cc95c');rect(gx-4,base-r-5,6,5,'#c4ee84');}
  }
  function pixelSprite(store,key,left,top,w,h,draw){
    if(store.spr&&store.spr.key===key)return store.spr;
    const S=3,c=store.spr?.c||document.createElement('canvas');c.width=Math.ceil(w/S);c.height=Math.ceil(h/S);
    const g=c.getContext('2d',{willReadFrequently:true}),main=ctx;
    g.setTransform(1/S,0,0,1/S,-left/S,-top/S);ctx=g;draw();ctx=main;
    const W=c.width,H=c.height,img=g.getImageData(0,0,W,H),d=img.data,solid=new Uint8Array(W*H),bayer=[0,2,3,1];
    for(let p=0;p<W*H;p++){
      const i=p*4;if(d[i+3]<90){d[i+3]=0;continue;}
      solid[p]=1;d[i+3]=255;const n=(bayer[(p%W%2)+2*(Math.floor(p/W)%2)]-1.5)*6;
      for(let k=0;k<3;k++)d[i+k]=Math.round((d[i+k]+n)/20)*20;
    }
    for(let p=0;p<W*H;p++)if(!solid[p]&&(solid[p-1]||solid[p+1]||solid[p-W]||solid[p+W])){d[p*4]=18;d[p*4+1]=13;d[p*4+2]=22;d[p*4+3]=255;}
    g.setTransform(1,0,0,1,0,0);g.putImageData(img,0,0);
    return store.spr={key,c,left,top,W,H,S,solid};
  }
  const stamp=p=>{ctx.imageSmoothingEnabled=false;ctx.drawImage(p.c,p.left,p.top,p.W*p.S,p.H*p.S);};
  function buildingSprite(house,time){
    const k=house.style?1.6:1.5;
    const w=Math.round((house.w||3)*TOP_TILE_W),h=Math.round((house.d||2.3)*TOP_TILE_H);
    const x=Math.round(house.x*TOP_TILE_W),base=Math.round(house.y*TOP_TILE_H+h/2),style=house.style,open=house.doorOpen||0;
    const tick=style==='workshop'&&!state.reducedMotion?Math.floor(time/120):0;
    return pixelSprite(house,open.toFixed(1)+':'+tick,x-(w/2+40)*k,base-(h+30)*k,(w+110)*k,(h+70)*k,()=>{
      ctx.translate(x,base);ctx.scale(k,k);ctx.translate(-x,-base);
      if(style==='guild')darkCastle(x,base,['#2b2a45','#191830','#45446a'],['#22203c','#121124'],['#ff5c8a','#ff9a4d','#d9446c'],['#232b3a','#19202d']);
      else if(style==='library'){ctx.translate(x,0);ctx.scale(1.1,1);darkCastle(0,base,['#24424a','#152a31','#3b626b'],['#1c3038','#0f1c23'],['#ffd27a','#7fe0d0','#f0a64a'],['#26362f','#1b2823']);ctx.scale(1/1.1,1);ctx.translate(-x,0);}
      else if(style==='records')lightCastle(x,base);
      else if(style==='workshop')workshopArt(x,base,tick*120);
      else cottageArt(house,x,base,w,h);
      drawPixelDoor(x,base-4,open);
    });
  }
  function solidAt(house,px,py){
    if(!house.mask){const was=house.doorOpen;house.doorOpen=0;house.mask=buildingSprite(house,0);house.spr=null;house.doorOpen=was;}
    const m=house.mask,i=Math.floor((px-m.left)/m.S),j=Math.floor((py-m.top)/m.S);
    return i>=0&&j>=0&&i<m.W&&j<m.H&&m.solid[j*m.W+i]===1;
  }
  const stalls=[[14.5,41.2,'#8e3f3f',['#d9606e','#e8a13c']],[20.5,41.4,'#3f6a8e',['#e8c45a','#c9a06a']],[26.5,40.8,'#5a7a3f',['#8acb58','#d98a48']]];
  stalls.forEach(([x,y,col],i)=>parkVisitors.push({id:'vendor'+i,x,y:y-.55,phase:i*2,kind:'walker',coat:col,skin:'#c9906c',hair:'#35241e',line:['Fresh apples! Picked this morning.','Warm bread, straight from the oven.','Herbs and greens for your stew!'][i]}));
  [[[35,37],[20,38],[8,39]],[[8,39],[20,38],[35,37]],[[20,38],[35,37],[42,35]],[[35,37],[20,38]]].forEach((path,i)=>parkVisitors.push({id:'shopper'+i,x:path[0][0],y:path[0][1],phase:i,kind:'walker',speed:.4+i*.08,path,pathIndex:1,coat:['#6b5360','#465b70','#6f6748','#637253'][i],skin:'#c99573',hair:'#3b2e28',line:'Market day is the best day.'}));
  function drawStall([sx,sy,col,goods],time){
    const x=sx*64,y=sy*44,R=(a,b,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x+a,y+b,w,h)};
    R(-58,8,122,10,'rgba(0,0,0,.35)');R(-52,-84,7,96,'#4a3020');R(45,-84,7,96,'#4a3020');
    R(-54,-20,108,32,'#6b452b');R(-54,-24,108,8,'#a87948');for(let i=-44;i<50;i+=18)R(i,-12,3,22,'#3d281a');
    for(let i=0;i<10;i++){R(-46+i*10,-32-(i%2)*3,8,8,goods[i%2]);R(-44+i*10,-31-(i%2)*3,3,2,'#fff0b0');}
    for(let i=0;i<8;i++){R(-60+i*15,-102,15,22,i%2?'#d8cdb4':col);R(-58+i*15,-80,11,6,i%2?'#d8cdb4':col);}
    R(-60,-106,120,5,'#2a1d12');
  }
  function drawForestEdge(time,left,top,right,bottom){
    for(let ty=Math.floor(top/2)*2-2;ty<bottom+2;ty+=2)for(let tx=Math.floor(left/2)*2-2;tx<right+2;tx+=2){
      const d=Math.max(-tx,-ty,tx+2-WORLD_W,ty+2-WORLD_H);if(d<=0)continue;
      ctx.fillStyle=`rgba(2,6,10,${Math.min(.62,d*.05)})`;ctx.fillRect(tx*64,ty*44,129,89);
      if(d>2&&hashNoise(tx,ty,7)>.45){
        const drift=state.reducedMotion?0:Math.sin(time*.0004+tx+ty*.7)*42,X=Math.round((tx*64+drift)/6)*6,Y=ty*44+18;
        ctx.fillStyle=`rgba(150,170,185,${Math.min(.17,d*.018)})`;ctx.fillRect(X,Y,150,24);ctx.fillRect(X+30,Y-12,90,12);ctx.fillRect(X-24,Y+24,120,12);
      }
    }
  }
  function drawTopHouse(house,small=false,time=0){
    if(!small&&!house.style)return;
    const w=Math.round((house.w||3)*TOP_TILE_W),h=Math.round((house.d||2.3)*TOP_TILE_H);
    const x=Math.round(house.x*TOP_TILE_W),base=Math.round(house.y*TOP_TILE_H+h/2);
    drawPixelEllipse(x+18,base,w*.5,22,6,'rgba(1,4,5,.45)');
    stamp(buildingSprite(house,time));
    const label=house.label||house.title;
    ctx.font='8px "Press Start 2P", monospace';ctx.textAlign='center';
    const lw=ctx.measureText(label).width+14;rect(x-lw/2,base-178,lw,18,'#2a1d12');rect(x-lw/2+2,base-176,lw-4,14,'#c9a66b');
    ctx.fillStyle='#241a12';ctx.fillText(label,x,base-165);
    if(['guild','library','records'].includes(house.style)){
      const t=state.reducedMotion?0:time*.012;
      for(let i=0;i<14;i++){
        const span=w*1.5,px=x-span/2+((i*197+t*(1+i%3*.5))%span),py=base-h*(.65+(i%5)*.19),a=.17*Math.sin(Math.PI*(px-x+span/2)/span);
        ctx.fillStyle=`rgba(190,205,215,${a})`;
        [[0,0,150,18],[24,-12,90,12],[-18,18,110,9],[54,27,60,9]].forEach(([ox,oy,pw,ph])=>ctx.fillRect(Math.round((px+ox-70)/6)*6,Math.round((py+oy)/6)*6,pw,ph));
      }
    }
  }
  function drawHorse(horse,time){
    const p=topPoint(horse.x,horse.y),x=p.x,y=p.y,scale=horse.scale||1.18;
    const breath=state.reducedMotion?0:Math.round(Math.sin(time*.0013+horse.phase)*1.2);
    const chew=state.reducedMotion?0:Math.round(Math.max(0,Math.sin(time*.0026+horse.phase))*3);
    const look=!state.reducedMotion&&Math.sin(time*.00043+horse.phase)>.78?2:0;
    const coat=horse.coat||'#855035',mane=horse.mane||'#241b18',mark=horse.mark||'#e0c8a5';
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    // Barrel-shaped body sits back in the stall, with a real shoulder and rump silhouette.
    ctx.fillStyle='rgba(2,4,4,.40)';ctx.fillRect(-33,25,66,8);
    ctx.fillStyle='#171513';
    ctx.fillRect(-25,3,7,28);ctx.fillRect(-13,5,7,27);ctx.fillRect(13,5,7,27);ctx.fillRect(25,3,7,28);
    ctx.fillStyle='#211b18';ctx.fillRect(-26,27,9,5);ctx.fillRect(-14,28,9,5);ctx.fillRect(12,28,9,5);ctx.fillRect(24,27,9,5);
    ctx.fillStyle=coat;ctx.fillRect(-28,-16,56,32);ctx.fillRect(-33,-10,8,22);ctx.fillRect(25,-10,8,22);
    ctx.fillStyle=mark;ctx.fillRect(-18,-12,34,4);ctx.fillRect(-22,7,11,4);ctx.fillRect(11,7,11,4);
    ctx.fillStyle='rgba(26,18,14,.35)';ctx.fillRect(-24,12,48,5);
    // Long neck rises from the chest. A stepped mane runs down the visible edge.
    ctx.fillStyle='#171412';ctx.fillRect(-15,-39,29,49);ctx.fillRect(-19,-31,9,36);
    ctx.fillStyle=coat;ctx.fillRect(-12,-37,24,44);ctx.fillRect(-15,-29,7,32);
    ctx.fillStyle=mane;ctx.fillRect(-17,-41,8,39);ctx.fillRect(-11,-34,7,31);ctx.fillRect(-5,-26,6,23);
    ctx.fillStyle=mark;ctx.fillRect(-3,-33,5,31);ctx.fillRect(-5,-8,9,15);
    // Forward-facing head with horse ears, cheek, long muzzle and visible nostrils.
    const hx=look,hy=15+chew+breath;
    ctx.fillStyle='#171412';
    ctx.fillRect(hx-14,hy-22,28,26);ctx.fillRect(hx-12,hy-4,24,24);ctx.fillRect(hx-9,hy+13,18,12);
    // Tall outward ears built from stepped pixel rows, with dark inner ear pixels.
    ctx.fillStyle='#171412';ctx.fillRect(hx-16,hy-26,8,15);ctx.fillRect(hx-14,hy-32,6,9);ctx.fillRect(hx-12,hy-36,4,6);
    ctx.fillRect(hx+8,hy-26,8,15);ctx.fillRect(hx+10,hy-32,6,9);ctx.fillRect(hx+12,hy-36,4,6);
    ctx.fillStyle=mane;ctx.fillRect(hx-13,hy-28,4,11);ctx.fillRect(hx+10,hy-28,4,11);
    ctx.fillStyle='#aa7860';ctx.fillRect(hx-12,hy-28,2,7);ctx.fillRect(hx+11,hy-28,2,7);
    ctx.fillStyle=coat;ctx.fillRect(hx-11,hy-20,22,23);ctx.fillRect(hx-9,hy-2,18,22);ctx.fillRect(hx-7,hy+15,14,9);
    ctx.fillStyle=mark;ctx.fillRect(hx-3,hy-17,6,23);ctx.fillRect(hx-4,hy+4,8,16);ctx.fillRect(hx-5,hy+20,10,4);
    ctx.fillStyle=mane;ctx.fillRect(hx-12,hy-24,23,7);ctx.fillRect(hx-15,hy-18,6,14);ctx.fillRect(hx+7,hy-20,6,9);
    // Eyes sit on the sides of the horse's head, above the muzzle, with no human-like face shape.
    ctx.fillStyle='#1a1310';ctx.fillRect(hx-10,hy-7,3,3);ctx.fillRect(hx+7,hy-7,3,3);
    ctx.fillStyle='#d9c5a2';ctx.fillRect(hx-9,hy-7,1,1);ctx.fillRect(hx+8,hy-7,1,1);
    ctx.fillStyle='#30201a';ctx.fillRect(hx-9,hy+19,18,9);ctx.fillStyle='#bd9570';ctx.fillRect(hx-7,hy+18,14,7);
    ctx.fillStyle='#211713';ctx.fillRect(hx-5,hy+22,3,3);ctx.fillRect(hx+3,hy+22,3,3);
    // Simple leather halter and cheek straps.
    ctx.fillStyle='#4b3023';ctx.fillRect(hx-13,hy-1,3,18);ctx.fillRect(hx+10,hy-1,3,18);ctx.fillRect(hx-10,hy+12,20,3);
    ctx.fillStyle='#d0ae73';ctx.fillRect(hx-2,hy+11,4,4);
    // Tail swishes slowly behind the rump.
    const tail=state.reducedMotion?0:Math.round(Math.sin(time*.0011+horse.phase)*3);
    ctx.fillStyle=mane;ctx.fillRect(-34,-7,6,21);ctx.fillRect(-37,8+tail,5,13);ctx.fillRect(-39,17+tail,5,8);
    ctx.restore();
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
    // A compact timber windmill tower grows out of the workshop roof, with a stone plinth.
    polygon([{x:x-46,y:y+62},{x:x-40,y:y-12},{x:x-31,y:y-86},{x:x-19,y:y-112},{x:x+19,y:y-112},{x:x+31,y:y-86},{x:x+40,y:y-12},{x:x+46,y:y+62}], '#181a19','#0a1010',5);
    polygon([{x:x-37,y:y+53},{x:x-32,y:y-12},{x:x-24,y:y-78},{x:x-14,y:y-99},{x:x+14,y:y-99},{x:x+24,y:y-78},{x:x+32,y:y-12},{x:x+37,y:y+53}], '#745039','#2c211a',3);
    ctx.fillStyle='#343b34';ctx.fillRect(x-41,y+31,82,31);ctx.fillStyle='#b7a47e';ctx.fillRect(x-44,y+26,88,7);
    // Timber braces, alternating courses, and small upper window.
    ctx.fillStyle='#34251c';ctx.fillRect(x-27,y-76,7,121);ctx.fillRect(x+20,y-76,7,121);
    ctx.fillStyle='#c19a66';ctx.fillRect(x-23,y-72,3,110);ctx.fillRect(x+21,y-72,3,110);
    for(let row=0;row<8;row++){const yy=y-59+row*13;ctx.fillStyle=row%2?'#8b6747':'#67472f';ctx.fillRect(x-15,yy,30,7);ctx.fillStyle='#c4a171';ctx.fillRect(x-12,yy+1,8,2);ctx.fillStyle='#38271d';ctx.fillRect(x+10,yy,4,7);}
    // Traditional cap, broad eaves, and timber shingles.
    polygon([{x:x-37,y:y-82},{x:x-25,y:y-116},{x:x-13,y:y-129},{x:x+13,y:y-129},{x:x+25,y:y-116},{x:x+37,y:y-82}], '#1a1b19','#0d1111',4);
    for(let row=0;row<5;row++){const yy=y-113+row*7,half=13+row*5;ctx.fillStyle=row%2?'#60402d':'#855c3c';ctx.fillRect(x-half,yy,half*2,5);ctx.fillStyle='#c29a62';ctx.fillRect(x-half+4,yy,half*2-8,1);}
    ctx.fillStyle='#38271e';ctx.fillRect(x-5,y-132,10,14);ctx.fillStyle='#b89967';ctx.fillRect(x-12,y-137,24,6);
    drawPixelWindow(x,y+24,25,39,'#415965','#d7b776');

    // Four broad timber-framed sails with tapered linen panels and ladder-like lattice.
    const raw=state.reducedMotion?0:time*.000037;
    const angle=Math.round(raw/(Math.PI/16))*(Math.PI/16)+Math.PI/4;
    ctx.save();ctx.translate(x,y-139);ctx.rotate(angle);
    for(let i=0;i<4;i++){
      ctx.save();ctx.rotate(i*Math.PI/2);
      polygon([{x:-10,y:-8},{x:10,y:-8},{x:19,y:-120},{x:12,y:-132},{x:-12,y:-132},{x:-19,y:-120}], '#241a13','#0c0b09',3);
      polygon([{x:-15,y:-22},{x:15,y:-22},{x:15,y:-57},{x:-15,y:-57}], '#d7c49a','#70543a',2);
      polygon([{x:-16,y:-66},{x:16,y:-66},{x:11,y:-111},{x:-11,y:-111}], '#c6b184','#70543a',2);
      ctx.fillStyle='#503824';ctx.fillRect(-3,-126,6,112);
      for(const yy of [-116,-97,-78,-59,-40,-21]){
        ctx.fillStyle='#543a25';ctx.fillRect(-19,yy,38,5);
        ctx.fillStyle='#d2b68a';ctx.fillRect(-14,yy+1,28,2);
      }
      ctx.fillStyle='rgba(244,230,197,.42)';ctx.fillRect(-7,-105,3,29);ctx.fillRect(4,-52,3,24);
      ctx.restore();
    }
    // Forged cross and brass hub cap.
    ctx.fillStyle='#1b1511';ctx.fillRect(-7,-35,14,70);ctx.fillRect(-35,-7,70,14);
    ctx.fillStyle='#785638';ctx.fillRect(-4,-31,8,62);ctx.fillRect(-31,-4,62,8);
    ctx.fillStyle='#34251a';ctx.fillRect(-18,-18,36,36);ctx.fillStyle='#c2a16b';ctx.fillRect(-11,-11,22,22);ctx.fillStyle='#3a2a1d';ctx.fillRect(-4,-4,8,8);
    ctx.restore();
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
    const x=stable.x*TOP_TILE_W,y=stable.y*TOP_TILE_H,w=stable.w*TOP_TILE_W,h=stable.d*TOP_TILE_H,l=x-w/2,t=y-h/2,r=x+w/2,b=y+h/2;
    // Compact attached-looking timber stable. Its dark interior is visible behind the animals.
    drawPixelEllipse(x,b-2,w*.62,18,5,'rgba(1,3,3,.42)');
    ctx.fillStyle='#33271f';ctx.fillRect(l+8,t+28,w-16,h-30);
    ctx.fillStyle='#775338';ctx.fillRect(l+15,t+34,w-30,h-47);
    ctx.fillStyle='#1a1c18';ctx.fillRect(l+22,t+41,w-44,h-60);
    for(let yy=t+48;yy<b-32;yy+=12){ctx.fillStyle='rgba(198,153,92,.20)';ctx.fillRect(l+25,yy,w-50,3);}
    // Two narrow stalls share one center post, with low half doors so heads can emerge.
    ctx.fillStyle='#5c3f2a';ctx.fillRect(x-4,t+39,8,h-70);ctx.fillStyle='#b18a55';ctx.fillRect(x-6,t+41,12,4);
    for(const sx of [l+13,r-21]){ctx.fillStyle='#38271c';ctx.fillRect(sx,t+30,9,h-33);ctx.fillStyle='#a37b4a';ctx.fillRect(sx+2,t+35,4,h-45);}
    // Hay bundles sit at the rear of each bay and a shared trough sits in front of the horses.
    for(const hx of [l+29,r-57]){
      ctx.fillStyle='#6f542d';ctx.fillRect(hx,t+49,31,20);ctx.fillStyle='#c8a356';ctx.fillRect(hx+3,t+45,24,13);
      for(let i=0;i<6;i++){ctx.fillStyle=i%2?'#e0c276':'#9b7a3e';ctx.fillRect(hx+4+i*4,t+47+(i%3)*3,3,9);}
    }
    // Roof gable is clipped to the stall footprint and layered in individual shingle courses.
    drawPixelGable(x,t+52,w*.60,58,['#211c19','#51382b','#916443']);
    for(let row=0;row<5;row++){
      const yy=t-2+row*11,half=8+row*(w*.60/5);
      for(let xx=x-half;xx<x+half-5;xx+=16){ctx.fillStyle=(row+Math.floor(xx/16))%3?'#72503b':'#a27a4e';ctx.fillRect(xx,yy,11,5);ctx.fillStyle='rgba(231,194,135,.2)';ctx.fillRect(xx+2,yy,5,2);}
    }
    // Horses are rendered inside the stall opening, not in front of the stable as separate props.
    horses.forEach(horse=>drawHorse(horse,time));
    // Low half doors and feed trough overlap the horse muzzles, making them visibly emerge from the shed.
    ctx.fillStyle='#39271c';ctx.fillRect(l+10,b-38,w-20,28);ctx.fillStyle='#a77e4b';ctx.fillRect(l+10,b-38,w-20,5);
    for(let xx=l+17;xx<r-17;xx+=21){ctx.fillStyle='#533b27';ctx.fillRect(xx,b-33,4,22);ctx.fillStyle='#bc925b';ctx.fillRect(xx-2,b-38,8,5);}
    ctx.fillStyle='#2a2018';ctx.fillRect(x-63,b-13,126,13);ctx.fillStyle='#855d36';ctx.fillRect(x-60,b-19,120,10);ctx.fillStyle='#d1aa63';ctx.fillRect(x-55,b-18,110,4);
    for(let i=0;i<30;i++){ctx.fillStyle=i%3?'#d5b86b':'#91a15a';ctx.fillRect(x-53+i*3.7,b-23-(i%4)*2,3,5);}
    // Open side lintels and carved signboard.
    ctx.fillStyle='#2c2119';ctx.fillRect(l-7,t+25,8,h-20);ctx.fillRect(r-1,t+25,8,h-20);
    ctx.fillStyle='#a77d4b';ctx.fillRect(l-10,t+25,14,6);ctx.fillRect(r-4,t+25,14,6);
    ctx.fillStyle='#38271c';ctx.fillRect(x-53,t-28,106,18);ctx.fillStyle='#c2a16d';ctx.fillRect(x-49,t-25,98,12);
    ctx.fillStyle='#211b16';ctx.font='7px "Press Start 2P", monospace';ctx.textAlign='center';ctx.fillText('STABLE',x,t-17);
  }
  function drawStableSignAndHay(){ /* hay and sign are included in drawWorkshopStable */ }

  function drawWorldItem(item){
    const p=topPoint(item.x,item.y),x=p.x,y=p.y;
    ctx.fillStyle='rgba(1,5,5,.4)';ctx.fillRect(x-9,y+3,18,5);
    ctx.fillStyle=item.color;ctx.fillRect(x-7,y-8,14,10);ctx.fillStyle='#111a19';ctx.fillRect(x-8,y-10,16,3);
    if(item.kind==='servo'){ctx.fillStyle='#e2d8c3';ctx.fillRect(x-3,y-13,6,5);ctx.fillStyle='#566067';ctx.fillRect(x-2,y-3,4,4);}
    else if(item.kind==='circuit'){ctx.fillStyle='#f1d17d';ctx.fillRect(x-4,y-6,3,3);ctx.fillRect(x+2,y-2,3,3);}
    else if(item.kind==='robot'){ctx.fillStyle='#d7e0dc';ctx.fillRect(x-4,y-13,8,6);ctx.fillStyle='#a34a42';ctx.fillRect(x-2,y-11,2,2);}
    else{ctx.fillStyle='#f0d18b';ctx.fillRect(x-2,y-12,4,8);ctx.fillRect(x-7,y-8,14,3);}
  }
  function drawPixelEllipse(cx,cy,rx,ry,step,fill){
    for(let yy=-ry;yy<=ry;yy+=step){
      const ratio=yy/ry,half=Math.max(step,Math.floor((rx*Math.sqrt(Math.max(0,1-ratio*ratio)))/step)*step);
      ctx.fillStyle=fill;ctx.fillRect(Math.round((cx-half)/step)*step,Math.round((cy+yy)/step)*step,half*2,step+1);
    }
  }
  function drawPixelEllipseRing(cx,cy,rx,ry,thickness,step,fill){
    for(let yy=-ry;yy<=ry;yy+=step){
      const ratio=yy/ry,outer=Math.max(step,Math.floor((rx*Math.sqrt(Math.max(0,1-ratio*ratio)))/step)*step);
      const innerRy=Math.max(1,ry-thickness),innerRx=Math.max(1,rx-thickness*1.25),ir=yy/innerRy;
      const inner=Math.abs(ir)<1?Math.max(0,Math.floor((innerRx*Math.sqrt(Math.max(0,1-ir*ir)))/step)*step):0;
      ctx.fillStyle=fill;ctx.fillRect(cx-outer,cy+yy,Math.max(step,outer-inner),step+1);ctx.fillRect(cx+inner,cy+yy,Math.max(step,outer-inner),step+1);
    }
  }
  function drawParkFountain(time,fx,fy){
    // Three stacked stone bowls, built from stepped ellipses and thick cut-stone rims.
    drawPixelEllipse(fx,fy+20,170,67,6,'rgba(1,4,6,.52)');
    drawPixelEllipse(fx,fy+10,164,62,6,'#333a3a');
    drawPixelEllipse(fx,fy+3,156,57,6,'#838b85');
    drawPixelEllipse(fx,fy-4,147,51,6,'#c0c4b8');
    drawPixelEllipse(fx,fy-11,137,44,6,'#31545a');
    drawPixelEllipse(fx,fy-15,128,39,6,'#5db6bf');
    // Lower bowl blocks are individually keyed so the rim stays circular, not a smooth ring.
    for(let i=0;i<48;i++){
      const a=i*Math.PI*2/48,px=Math.round((fx+151*Math.cos(a))/6)*6,py=Math.round((fy-4+51*Math.sin(a))/6)*6;
      ctx.fillStyle=i%4===0?'#ded7c4':i%3===0?'#858b82':'#a4a79a';ctx.fillRect(px-5,py-4,10,9);
      ctx.fillStyle='rgba(24,29,28,.55)';ctx.fillRect(px-4,py+4,8,3);
    }
    // Heavy central column and middle bowl.
    drawPixelEllipse(fx,fy-45,99,35,6,'#303838');
    drawPixelEllipse(fx,fy-52,94,33,6,'#899087');
    ctx.fillStyle='#555e59';ctx.fillRect(fx-40,fy-74,80,29);
    ctx.fillStyle='#b4b8a9';ctx.fillRect(fx-49,fy-78,98,8);
    ctx.fillStyle='#434d49';ctx.fillRect(fx-34,fy-105,68,32);
    drawPixelEllipse(fx,fy-105,76,27,6,'#353f3e');
    drawPixelEllipse(fx,fy-112,71,24,6,'#b2b5a7');
    drawPixelEllipse(fx,fy-118,62,19,6,'#31545a');
    drawPixelEllipse(fx,fy-121,55,16,6,'#61b8c1');
    // Upper tier: a short carved pedestal and a shallow bowl with a central water outlet.
    ctx.fillStyle='#424b47';ctx.fillRect(fx-20,fy-150,40,31);
    ctx.fillStyle='#c4c1ad';ctx.fillRect(fx-27,fy-153,54,7);
    drawPixelEllipse(fx,fy-153,45,16,6,'#7d877e');
    drawPixelEllipse(fx,fy-158,37,12,6,'#31565b');
    drawPixelEllipse(fx,fy-161,30,9,6,'#6cc7cd');
    ctx.fillStyle='#bfc6b8';ctx.fillRect(fx-5,fy-176,10,19);
    ctx.fillStyle='#eff0dd';ctx.fillRect(fx-3,fy-181,6,7);
    const phase=state.reducedMotion?0:time*.001;
    // Water ribbons cascade from the top bowl to the middle bowl, then spill into the lower basin.
    const splashes=[];
    function cascade(radiusX,radiusY,startY,endY,count,spread,offset){
      for(let i=0;i<count;i++){
        const a=(i/count)*Math.PI*2+offset;
        const sx=fx+Math.round(Math.cos(a)*radiusX),sy=fy+startY;
        const ex=fx+Math.round(Math.cos(a)*spread),ey=fy+endY+Math.round(Math.sin(a)*radiusY*.35);
        const peakY=Math.min(sy,ey)-18;
        for(let k=0;k<=18;k++){
          const u=k/18,v=1-u;
          const px=v*v*sx+2*v*u*((sx+ex)/2)+u*u*ex;
          const py=v*v*sy+2*v*u*peakY+u*u*ey+Math.sin(phase*2+a+k*.4)*1.1;
          const gx=Math.round(px/4)*4,gy=Math.round(py/4)*4;
          ctx.fillStyle=k%3===0?'#d4f0e5':'#72cbd0';ctx.fillRect(gx-2,gy-2,5,5);
          if(k%3===0){ctx.fillStyle='#f1f4e6';ctx.fillRect(gx-1,gy-2,3,2);}
        }
        splashes.push({x:ex,y:ey,phase:a});
      }
    }
    cascade(16,10,-158,-119,8,62,0);
    cascade(49,17,-112,-11,12,137,Math.PI/12);
    // White bubble bursts and tiny droplets pulse where each stream lands on the next tier.
    splashes.forEach((p,i)=>{
      const pulse=state.reducedMotion?0:(Math.sin(phase*3+i*1.7)+1)*2;
      const x=p.x,y=p.y;
      ctx.fillStyle='#f3f3df';ctx.fillRect(x-7,y-3-pulse,5,5);ctx.fillRect(x+4,y-5+pulse,4,4);
      ctx.fillStyle='#c9ece5';ctx.fillRect(x-3,y-7-pulse,5,4);ctx.fillRect(x+1,y+1,5,3);
      ctx.fillStyle='#85d4d4';ctx.fillRect(x-12,y+5,24,3);
      if(!state.reducedMotion){
        const drop=(time*.035+i*11)%18;
        ctx.fillStyle='#eff5e7';ctx.fillRect(x+((i%3)-1)*5,y-12+drop,3,4);
      }
    });
    // Pixel ripples shimmer across the water surfaces, with no statue or radial ornament.
    for(let i=0;i<7;i++){
      const shift=state.reducedMotion?0:(time*.025+i*17)%35;
      const rx=fx-39+i*12;
      ctx.fillStyle='rgba(222,248,235,.55)';ctx.fillRect(rx-shift/2,fy-119+i%2*3,12+shift,2);
      ctx.fillStyle='rgba(232,248,236,.42)';ctx.fillRect(fx-95+i*29,fy-10+(i%3)*5,10,2);
    }
  }
  function drawPark(time){
    const x=park.x*TOP_TILE_W,y=park.y*TOP_TILE_H,w=park.w*TOP_TILE_W,h=park.h*TOP_TILE_H,l=x-w/2,t=y-h/2;
    // The park is a soft extension of the village lawn, not a separate walled enclosure.
    for(let i=0;i<260;i++){
      const px=l+8+hashNoise(i,park.y,3)*(w-16),py=t+8+hashNoise(park.x,i,5)*(h-16);
      if(isTopPath(px/TOP_TILE_W,py/TOP_TILE_H))continue;
      ctx.fillStyle=i%9===0?'#bd9aa5':i%7===0?'#d1b978':i%4===0?'#58744d':'#3f6043';ctx.fillRect(px,py,3+(i%4)*2,3+(i%2));
    }
    const fx=(park.x-2.1)*TOP_TILE_W,fy=(park.y-.4)*TOP_TILE_H;
    drawParkFountain(time,fx,fy);
    // Koi pond with dark stone lip, clear blue water and three moving fish.
    const px=(park.x+5.5)*TOP_TILE_W,py=(park.y+.2)*TOP_TILE_H;
    drawPixelEllipse(px,py,126,68,6,'#343a37');drawPixelEllipse(px,py-3,116,59,6,'#4c777c');drawPixelEllipse(px,py-7,105,48,6,'#1b4853');
    for(let i=0;i<24;i++){const ox=-88+((i*37)%177),oy=-34+((i*19)%68);ctx.fillStyle=i%3?'rgba(151,204,194,.23)':'rgba(218,223,178,.30)';ctx.fillRect(px+ox,py+oy,9+(i%3)*4,3);}
    const fish=(ox,oy,phase,col)=>{const fx2=px+ox+Math.sin(time*.0011+phase)*17,fy2=py+oy+Math.cos(time*.0015+phase)*7;ctx.fillStyle=col;ctx.fillRect(fx2-10,fy2-4,18,8);ctx.fillRect(fx2+7,fy2-2,7,4);ctx.fillRect(fx2-14,fy2-6,5,5);ctx.fillStyle='#f7e9cf';ctx.fillRect(fx2-3,fy2-2,3,3);};
    fish(-50,-15,.4,'#d77b4d');fish(32,23,2.1,'#e6d6b2');fish(60,-25,3.7,'#ca684d');
    const duckX=px+75+Math.sin(time*.0007)*11,duckY=py+34+Math.cos(time*.001)*3;
    ctx.fillStyle='#e2d7ae';ctx.fillRect(duckX-10,duckY-5,19,11);ctx.fillRect(duckX+5,duckY-12,8,11);ctx.fillStyle='#f1c56f';ctx.fillRect(duckX+12,duckY-8,7,3);ctx.fillStyle='#26251f';ctx.fillRect(duckX+8,duckY-10,2,2);
    // Cherry-blossom canopy and abundant flower clusters are the park's main color accents.
    for(const [bx,by,color] of parkFlowerBeds){
      const bp=topPoint(bx,by);
      for(let i=0;i<12;i++){
        const px2=bp.x-18+(i*13)%38,py2=bp.y-11+Math.floor(i/4)*8;
        ctx.fillStyle='#31543a';ctx.fillRect(px2,py2+4,3,9);
        ctx.fillStyle=i%3===0?'#f0c6cb':i%2?color:'#e6b7c0';ctx.fillRect(px2-2,py2,6,5);ctx.fillStyle='#f5e2b0';ctx.fillRect(px2,py2+1,2,2);
      }
    }
    for(const [bx,by] of [[68.7,32.8],[73.7,35.0]]){
      const bp=topPoint(bx,by);ctx.fillStyle='#2f251d';ctx.fillRect(bp.x-34,bp.y-8,68,10);ctx.fillRect(bp.x-28,bp.y+2,7,15);ctx.fillRect(bp.x+21,bp.y+2,7,15);
      ctx.fillStyle='#a07b4e';ctx.fillRect(bp.x-37,bp.y-13,74,8);ctx.fillStyle='#d0b17a';ctx.fillRect(bp.x-30,bp.y-12,60,3);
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
  }
  function drawRecordsFence(front){
    const f=recordsEnclosure,l=(f.x-f.halfW)*64,r=(f.x+f.halfW)*64,t=(f.y-f.halfH)*44,b=(f.y+f.halfH)*44,gl=(f.x-f.gate/2)*64,gr=(f.x+f.gate/2)*64;
    const R=(a,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(a,y,w,h)};
    const post=(a,y,big)=>{const w=big?28:18,h=big?70:52;R(a-w/2-3,y-h-3,w+6,h+6,'#2b2f3a');R(a-w/2,y-h,w,h,'#d9d6c8');R(a+w/2-6,y-h,6,h,'#a5a294');R(a-w/2-3,y-h,w+6,8,'#f4f1e2');R(a-5,y-h-12,10,10,'#ffcf3f');};
    const run=(x1,x2,y)=>{for(let a=x1+12;a<x2-6;a+=16){R(a-2,y-38,10,40,'#1d2230');R(a,y-36,4,36,'#59657d');R(a,y-42,4,6,'#ffcf3f');}R(x1,y-28,x2-x1,6,'#2b3245');R(x1,y-10,x2-x1,6,'#2b3245');for(let a=x1;a<=x2;a+=128)post(a,y);post(x2,y);};
    if(front){run(l,gl,b);run(gr,r,b);post(gl,b,true);post(gr,b,true);return;}
    run(l,r,t);
    for(const a of [l,r]){R(a-5,t,10,b-t,'#2b3245');R(a-2,t,4,b-t,'#59657d');for(let y=t+88;y<b;y+=88)post(a,y);}
  }
  const ruins=[[38.7,32.2],[45.3,32.2],[38.7,37.6],[45.3,37.6]],ruinStore=[{},{},{},{}];
  function drawAltarPillar(px,py,h,v){
    const R=(a,b,w,hh,c)=>{ctx.fillStyle=c;ctx.fillRect(px+a,py+b,w,hh)};
    R(-36,0,72,12,'#77736a');R(-36,0,72,3,'#b9b4a4');R(-30,-12,60,12,'#98937f');R(-30,-12,60,3,'#d8d2bc');
    R(-21,-h,42,h-12,'#c9c3ad');for(const a of [-15,-3,9]){R(a,-h,6,h-12,'#8f8a78');R(a+6,-h,3,h-12,'#eee8d2');}R(12,-h,9,h-12,'rgba(40,40,50,.3)');
    for(let y=-40;y>-h;y-=33)R(-21,y,42,3,'#6f6b5e');
    if(v%2===0){R(-30,-h-12,60,12,'#d8d2bc');R(-24,-h,48,6,'#8f8a78');R(-36,-h-21,54,9,'#eee8d2');}
    else{R(-21,-h-12,15,12,'#c9c3ad');R(-6,-h-6,12,6,'#c9c3ad');R(12,-h-18,9,18,'#98937f');R(26,-3,27,12,'#a8a390');}
    for(let k=0;k<h-16;k+=6){const a=Math.round(Math.sin(k/22+v)*5)*3;R(a,-k-9,6,9,'#2f6b35');if(k%18===0){R(a-9,-k-9,9,6,'#5da845');R(a+6,-k-3,9,6,'#8acb58');}}
    R(-33,6,15,9,'#4f8f3d');R(18,3,18,9,'#5da845');
  }
  function drawTopAltar(time){
    const x=Math.round(altar.x*TOP_TILE_W),y=Math.round(altar.y*TOP_TILE_H),progress=state.found.size,complete=progress===4;
    // A true circular rune ring, rasterized as chunky horizontal stone pixels in an oval ground plane.
    drawPixelEllipse(x,y+8,116,101,6,'rgba(1,4,5,.48)');
    drawPixelEllipseRing(x,y,120,100,16,6,'#303b36');
    drawPixelEllipseRing(x,y-2,108,88,13,6,'#717b6c');
    drawPixelEllipseRing(x,y-3,96,77,8,6,'#a09f84');
    drawPixelEllipse(x,y-7,83,65,6,'#27352f');
    drawPixelEllipse(x,y-10,72,54,6,'#37463b');
    // Individually chipped stones follow the ellipse's circumference.
    for(let i=0;i<48;i++){
      const a=i*Math.PI*2/48,px=x+Math.cos(a)*108,py=y-2+Math.sin(a)*88;
      ctx.fillStyle=i%4===0?'#b9b69b':i%3===0?'#58695d':'#838b77';ctx.fillRect(Math.round(px/6)*6,Math.round(py/6)*6,6+(i%3)*2,6+(i%2)*3);
      ctx.fillStyle='rgba(27,35,30,.45)';ctx.fillRect(Math.round((px-2)/6)*6,Math.round((py+6)/6)*6,8,2);
    }
    // Four unequal vine-worn corner pillars frame the altar without enclosing it in a perfect fence.
    // Four runes are set into separate cardinal stones.
    for(let i=0;i<4;i++){
      const a=-Math.PI/2+i*Math.PI/2,rx=x+Math.cos(a)*92,ry=y+Math.sin(a)*66;
      ctx.fillStyle=state.found.size>i?'#e8ce88':'#586452';ctx.fillRect(rx-7,ry-7,14,14);
      ctx.fillStyle='#29342d';ctx.fillRect(rx-2,ry-5,4,10);ctx.fillStyle='#d8c58e';ctx.fillRect(rx-1,ry-3,2,5);
    }
    // Rock socket and shield rise incrementally as fragments return.
    const lift=state.altarLift;
    ctx.fillStyle='#171f1d';ctx.fillRect(x-41,y-29,82,47);ctx.fillStyle='#5b675d';ctx.fillRect(x-33,y-38,66,16);ctx.fillRect(x-28,y-47,56,12);
    ctx.fillStyle='#87907b';ctx.fillRect(x-22,y-35,44,8);ctx.fillRect(x-16,y-47,32,8);
    ctx.fillStyle='#111817';ctx.fillRect(x-20,y-85-lift,40,56);ctx.fillRect(x-15,y-99-lift,30,16);ctx.fillRect(x-12,y-29-lift,24,10);
    ctx.fillStyle='#9c7d4e';ctx.fillRect(x-16,y-81-lift,32,48);ctx.fillRect(x-12,y-93-lift,24,12);
    ctx.fillStyle='#273f42';ctx.fillRect(x-12,y-76-lift,24,39);ctx.fillStyle='#dcc58a';ctx.fillRect(x-3,y-70-lift,6,28);ctx.fillRect(x-9,y-56-lift,18,4);
    ctx.fillStyle='#e0c98c';ctx.fillRect(x-2,y-101-lift,4,7);
    if(complete&&!state.reducedMotion){for(let i=0;i<12;i++){const px=x-55+((i*17+Math.floor(time*.018))%110),py=y-67+((i*23)%112);ctx.fillStyle=`rgba(226,196,123,${.3+.35*Math.sin(time*.004+i)})`;ctx.fillRect(px,py,3,3);}}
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
      if(insideSandbox(d.x,d.y,.55)||isTopPath(d.x,d.y) || [...houses,...cottages].some(h=>{
        const upper=h.style==='guild'?9.2:h.style==='records'?6.6:h.style==='library'?5.4:1.1;
        return Math.abs(d.x-h.x)<h.w/2+1.0&&d.y>h.y-h.d/2-upper&&d.y<h.y+h.d/2+1.0;
      }))return;
      ctx.fillStyle='#4f9e48';ctx.fillRect(x-20,y-5,40,17);ctx.fillRect(x-13,y-14,28,13);ctx.fillStyle='#7cc95c';ctx.fillRect(x-11,y-12,13,8);ctx.fillRect(x+4,y-8,10,7);ctx.fillStyle='#c4ee84';ctx.fillRect(x-7,y-12,5,4);ctx.fillRect(x+8,y-8,4,3);
    }else if(d.kind==='sign'){
      ctx.fillStyle='#4b3422';ctx.fillRect(x-3,y-20,6,23);ctx.fillStyle='#a17b4a';ctx.fillRect(x-31,y-28,62,13);ctx.fillStyle='#30261c';ctx.font='6px "Press Start 2P", monospace';ctx.textAlign='center';ctx.fillText(d.label||'VILLAGE',x,y-19);
    }
  }
  function drawTuxedoPlayer(time){
    const p=topPoint(state.player.x,state.player.y),x=p.x,y=p.y;
    const moving=state.player.moving&&!state.reducedMotion;
    const step=moving?Math.sin(state.player.walkTime*13):0;
    const idle=state.reducedMotion?0:Math.sin(time*.0022+.7);
    const facing=state.player.facing||'down';
    const sideFacing=facing==='left'||facing==='right';
    const bob=moving?Math.abs(step)*-2:Math.round(idle*1.1);
    const armSwing=moving?step*4:Math.sin(time*.0017+1.1)*1.4;
    ctx.fillStyle='rgba(1,6,7,.52)';ctx.fillRect(x-20,y+8,40,9);ctx.fillRect(x-13,y+14,26,4);
    if(sideFacing){
      ctx.save();ctx.translate(x,0);ctx.scale(facing==='left'?-1:1,1);
      const R=(a,b,w,h,c,base=y+bob)=>{ctx.fillStyle=c;ctx.fillRect(a,Math.round(base+b),w,h)};
      const st=Math.round(step*6);
      [[-st,'#0b0f14'],[st,'#161c23']].forEach(([d,c])=>{R(-5+d,-12,10,18,c,y);R(-6+d,3,13,5,'#3b4246',y);R(-6+d,7,16,6,'#080d12',y);});
      R(-11,-40,22,29,'#0c1118');R(-9,-38,18,24,'#29313b');
      R(6,-39,5,22,'#eee8dc');R(8,-35,4,5,'#8e3737');R(8,-30,4,9,'#8e3737');R(3,-39,4,14,'#11151c');
      const a=Math.round(armSwing);
      R(-5,-36+a,9,18,'#111923');R(-4,-18+a,7,5,'#bd8967');
      const h=-44;
      R(-10,h-15,21,19,'#c9906c');R(11,h-6,3,5,'#c9906c');
      R(-13,h-20,26,8,'#1d1a1b');R(-8,h-25,19,8,'#1d1a1b');R(-14,h-14,10,16,'#201a1a');R(-6,h-18,15,4,'#3a2a24');
      R(-5,h-9,5,7,'#b98060');
      R(3,h-8,10,7,'#1a2028');R(6,h-6,5,3,'#a4c0c0');R(-4,h-7,8,2,'#1a2028');R(6,h+1,6,2,'#35241e');
      if(state.handItem){R(7,-18+a,6,5,'#bd8967');R(10,-27+a,12,10,state.handItem.color);}
      ctx.restore();return;
    }

    // Front and back views remain the original design, which you said already looked right.
    const stepY=moving?step:0;
    ctx.fillStyle='#11151a';ctx.fillRect(x-11,y-12+(stepY>0?2:0),9,18);ctx.fillRect(x+2,y-12+(stepY<0?2:0),9,18);
    ctx.fillStyle='#3b4246';ctx.fillRect(x-12,y+3+(stepY>0?2:0),11,5);ctx.fillRect(x+1,y+3+(stepY<0?2:0),12,5);
    ctx.fillStyle='#080d12';ctx.fillRect(x-14,y+7+(stepY>0?2:0),14,6);ctx.fillRect(x+1,y+7+(stepY<0?2:0),15,6);
    ctx.fillStyle='#0c1118';ctx.fillRect(x-15,y-40+bob,30,29);ctx.fillRect(x-19,y-36+bob,7,22);ctx.fillRect(x+12,y-36+bob,7,22);
    ctx.fillStyle='#29313b';ctx.fillRect(x-12,y-38+bob,24,24);
    ctx.fillStyle='#111923';ctx.fillRect(x-18,y-34+bob+armSwing,7,17);ctx.fillRect(x+11,y-34+bob-armSwing,7,17);
    ctx.fillStyle='#bd8967';ctx.fillRect(x-18,y-18+bob+armSwing,7,5);ctx.fillRect(x+11,y-18+bob-armSwing,7,5);
    if(facing!=='up'){
    ctx.fillStyle='#eee8dc';ctx.fillRect(x-4,y-39+bob,8,25);ctx.fillStyle='#11151c';ctx.fillRect(x-12,y-39+bob,7,12);ctx.fillRect(x+5,y-39+bob,7,12);
    ctx.fillStyle='#d9d0bf';ctx.fillRect(x-2,y-37+bob,4,10);ctx.fillStyle='#8e3737';ctx.fillRect(x-2,y-35+bob,4,5);ctx.fillRect(x-3,y-30+bob,6,7);
    ctx.fillStyle='#b99d69';ctx.fillRect(x-1,y-20+bob,2,2);ctx.fillRect(x-1,y-14+bob,2,2);
    }
    const hy=y-44+bob;
    if(facing==='up'){
      ctx.fillStyle='#101319';ctx.fillRect(x-14,hy-18,28,23);ctx.fillRect(x-17,hy-10,6,15);ctx.fillRect(x+11,hy-10,6,15);
      ctx.fillStyle='#1d1a1b';ctx.fillRect(x-11,hy-17,22,19);ctx.fillRect(x-14,hy-12,6,11);
      ctx.fillStyle='#3a2a24';ctx.fillRect(x-10,hy-21,19,6);ctx.fillRect(x-5,hy-24,12,5);
      ctx.fillStyle='#090f15';ctx.fillRect(x-10,hy+1,20,4);
    }else{
      ctx.fillStyle='#201a1a';ctx.fillRect(x-13,hy-17,26,22);ctx.fillRect(x-16,hy-11,5,13);ctx.fillRect(x+11,hy-11,5,13);
      ctx.fillStyle='#c9906c';ctx.fillRect(x-10,hy-15,20,18);ctx.fillRect(x-13,hy-8,4,6);ctx.fillRect(x+9,hy-8,4,6);
      ctx.fillStyle='#1d1a1b';ctx.fillRect(x-14,hy-20,28,8);ctx.fillRect(x-9,hy-25,20,8);ctx.fillRect(x-15,hy-14,6,8);
      ctx.fillStyle='#3a2a24';ctx.fillRect(x-8,hy-18,16,4);
      ctx.fillStyle='#1a2028';ctx.fillRect(x-10,hy-8,8,7);ctx.fillRect(x+2,hy-8,8,7);ctx.fillRect(x-2,hy-6,4,2);ctx.fillRect(x-14,hy-6,4,2);ctx.fillRect(x+10,hy-6,4,2);
      ctx.fillStyle='#a4c0c0';ctx.fillRect(x-8,hy-6,4,3);ctx.fillRect(x+4,hy-6,4,3);
      ctx.fillStyle='#35241e';ctx.fillRect(x-3,hy+1,6,2);
    }
    if(state.handItem){
      const hx=x+(facing==='left'?-22:22),hy2=y-19+bob+armSwing;
      ctx.fillStyle='#b98a60';ctx.fillRect(hx-3,hy2-1,7,6);
      ctx.fillStyle=state.handItem.color||'#c6a36b';ctx.fillRect(hx-6,hy2-9,12,8);
      ctx.fillStyle='#d7cfb8';ctx.fillRect(hx-3,hy2-7,6,4);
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
  function drawNpcSpeechBubbleOverlay(time,w,h,dpr){
    const bubble=state.speechBubble;
    if(!bubble||time>=bubble.until||!state.camera)return;
    const npc=parkVisitors.find(v=>v.id===bubble.id);
    if(!npc)return;
    const p=topPoint(npc.x,npc.y),cam=state.camera;
    const px=cam.offsetX+p.x*cam.zoom,py=cam.offsetY+p.y*cam.zoom;
    const words=bubble.text.split(/\s+/);const lines=[];let line='';
    for(const word of words){
      const next=line?`${line} ${word}`:word;
      if(next.length>34&&line){lines.push(line);line=word;}else line=next;
    }
    if(line)lines.push(line);
    const clean=lines.slice(0,3),lineH=17,bw=Math.min(312,w-20),bh=clean.length*lineH+18;
    let bx=clamp(px-bw/2,10,w-bw-10),by=py-124-bh;
    if(by<8)by=clamp(py+32,8,h-bh-8);
    ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
    // This is a UI layer, not a zoomed world sprite. Text stays sharp and at readable size.
    ctx.fillStyle='rgba(0,0,0,.50)';ctx.fillRect(bx-4,by-4,bw+8,bh+8);
    ctx.fillStyle='#c9ad75';ctx.fillRect(bx,by,bw,bh);
    ctx.fillStyle='#11191b';ctx.fillRect(bx+3,by+3,bw-6,bh-6);
    ctx.fillStyle='#f0e2bd';ctx.font='8px "Press Start 2P", monospace';ctx.textAlign='left';ctx.textBaseline='top';
    clean.forEach((text,i)=>ctx.fillText(text,bx+10,by+9+i*lineH));
    ctx.fillStyle='#c9ad75';ctx.fillRect(clamp(px,bx+14,bx+bw-20)-5,by+bh,10,6);ctx.fillRect(clamp(px,bx+14,bx+bw-20)-2,by+bh+5,4,4);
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
    const zoom=(w<650?1.20:clamp(Math.min(w/820,h/520),1.48,1.78))*.68;
    const cam=topPoint(state.player.x,state.player.y);
    const camGoal=houses.some(o=>Math.abs(state.player.x-o.x)<12&&state.player.y>o.y&&state.player.y<o.y+14)?.78:.62;
    const camStep=Math.min(.05,Math.max(0,(time-(state.camT||time))/1000));state.camT=time;
    state.camY=(state.camY??camGoal)+(camGoal-(state.camY??camGoal))*(1-Math.exp(-camStep*2.5));
    const offsetX=Math.round((w/2-cam.x*zoom)*dpr)/dpr,offsetY=Math.round((h*state.camY-cam.y*zoom)*dpr)/dpr;
    state.camera={offsetX,offsetY,zoom};
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#090f13';ctx.fillRect(0,0,w,h);
    ctx.setTransform(dpr*zoom,0,0,dpr*zoom,dpr*offsetX,dpr*offsetY);
    const left=-offsetX/(TOP_TILE_W*zoom),top=-offsetY/(TOP_TILE_H*zoom);
    const right=left+w/(TOP_TILE_W*zoom),bottom=top+h/(TOP_TILE_H*zoom);
    drawTopGround(time,left,top,right,bottom);
    drawFogTop(time,left,top,right,bottom);
    const trail=state.steps||(state.steps=[]),p=state.player,last=trail[trail.length-1];
    if(last&&Math.hypot(p.x-last.x,p.y-last.y)>2)trail.length=0;
    if(!trail.length||Math.hypot(p.x-last.x,p.y-last.y)>.48){
      const side=state.stepSide=-(state.stepSide||1),dx=last?p.x-last.x:0,dy=last?p.y-last.y:1,len=Math.hypot(dx,dy)||1;
      trail.push({x:p.x,y:p.y,ox:-dy/len*side*9,oy:dx/len*side*6,t:time});if(trail.length>7)trail.shift();
    }
    trail.slice(0,-1).forEach((f,i,a)=>{const alpha=(.6-(a.length-1-i)*.1)*clamp(1-(time-f.t-2500)/1500,0,1);if(alpha<=0)return;ctx.fillStyle=`rgba(8,12,10,${alpha})`;const X=Math.round((f.x*64+f.ox)/3)*3,Y=Math.round((f.y*44+f.oy+9)/3)*3;ctx.fillRect(X-6,Y-3,12,6);ctx.fillRect(X-3,Y+6,6,3);});
    const objects=[];
    trees.forEach(t=>{if(t.x>left-2&&t.x<right+2&&t.y>top-2&&t.y<bottom+4&&!insideSandbox(t.x,t.y,.35))objects.push({depth:t.y+.4,draw:()=>drawTopTree(t,time)});});
    parkTrees.forEach(t=>objects.push({depth:t.y+.42,draw:()=>drawParkTree(t,time)}));
    cottages.forEach(c=>objects.push({depth:c.y+c.d/2,draw:()=>drawTopHouse(c,true,time)}));
    // Draw the archive enclosure behind the building; its front and sides share the building's alignment.
    objects.push({depth:recordsEnclosure.y-recordsEnclosure.halfH,draw:()=>drawRecordsFence(false)},{depth:recordsEnclosure.y+recordsEnclosure.halfH,draw:()=>drawRecordsFence(true)});
    houses.forEach(house=>objects.push({depth:house.y+house.d/2,draw:()=>drawTopHouse(house,false,time)}));
    objects.push({depth:stable.y-1.0,draw:()=>stamp(pixelSprite(stable,Math.floor(time/120),stable.x*64-220,stable.y*44-200,440,330,()=>drawWorkshopStable(time)))});
    objects.push({depth:park.y-park.h/2+.2,draw:()=>drawPark(time)});
    objects.push({depth:sandbox.y-sandbox.d/2-.2,draw:()=>drawWorkshopSandbox(time)});
    objects.push({depth:workbench.y,draw:()=>drawWorkbench(time)});
    stalls.forEach(q=>objects.push({depth:q[1],draw:()=>drawStall(q,time)}));
    parkVisitors.forEach(n=>{if(!n.hidden)objects.push({depth:n.visitState==='entering'||n.visitState==='leaving'?n.y+2:n.y+.4,draw:()=>drawParkVisitor(n,time)});});
    worldItems.forEach(item=>objects.push({depth:item.y,draw:()=>drawWorldItem(item)}));
    lanterns.forEach(l=>objects.push({depth:l.y,draw:()=>drawTopLantern(l,time)}));
    decor.forEach(d=>objects.push({depth:d.y,draw:()=>drawTopDecor(d,time)}));
    objects.push({depth:altar.y,draw:()=>drawTopAltar(time)});
    ruins.forEach(([px,py],i)=>objects.push({depth:py,draw:()=>stamp(pixelSprite(ruinStore[i],'r',px*64-60,py*44-190,120,220,()=>drawAltarPillar(px*64,py*44,[150,104,128,86][i],i)))}));
    const tr=state.doorTransition;
    objects.push({depth:tr?state.player.y+3:state.player.y,draw:()=>{
      if(tr&&tr.phase==='open')return;
      ctx.save();
      if(tr&&tr.phase==='walking')ctx.globalAlpha=1-clamp(tr.elapsed/.58,0,1)*.8;
      if(tr&&tr.phase==='fade')ctx.globalAlpha=0;
      if(tr&&tr.phase==='push'){const q=clamp(tr.elapsed/.45,0,1);ctx.translate(0,-Math.sin(q*Math.PI)*26);ctx.fillStyle='rgba(200,185,150,.6)';for(let i=-2;i<=2;i++)ctx.fillRect(state.player.x*64+i*(10+q*22),state.player.y*44+8-Math.abs(i)*3,6,6);}
      drawTuxedoPlayer(time);ctx.restore();
    }});
    objects.sort((a,b)=>a.depth-b.depth).forEach(o=>o.draw());
    drawStableSignAndHay();
    // A subtle moonlit wash darkens the whole scene before warm lanterns cut through it.
    ctx.fillStyle='rgba(5,9,19,.25)';ctx.fillRect(left*TOP_TILE_W,top*TOP_TILE_H,(right-left)*TOP_TILE_W,(bottom-top)*TOP_TILE_H);
    // Foreground fog is deliberately the final world-space layer and passes OVER the player.
    drawForestEdge(time,left,top,right,bottom);
    lanterns.forEach(l=>{if(l.x>left-3&&l.x<right+3&&l.y>top-3&&l.y<bottom+3)drawLanternGlow(l,time);});
    ctx.setTransform(dpr,0,0,dpr,0,0);
    drawVignette(w,h);
    drawNpcSpeechBubbleOverlay(time,w,h,dpr);
    if(state.doorTransition&&state.doorTransition.phase==='fade'){
      ctx.fillStyle=`rgba(0,0,0,${state.doorTransition.fade})`;ctx.fillRect(0,0,w,h);
    }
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
    if(state.handItem&&state.scene==="overworld"&&!target){prompt.querySelector(".key").textContent="Q";promptText.textContent=`DROP ${state.handItem.name}`;prompt.classList.remove("hidden");return;}
    const visible=!!target && state.gameRunning && displayOverlay.classList.contains("hidden") && pauseOverlay.classList.contains("hidden") && settingsOverlay.classList.contains("hidden");
    prompt.classList.toggle("hidden",!visible);
    if(!visible) return;
    prompt.querySelector(".key").textContent="E";
    if(state.doorTransition){prompt.classList.add("hidden");return;}
    if(target.type==="npc") promptText.textContent="TALK";
    else if(target.type==="house") promptText.textContent=`ENTER ${target.item.title}`;
    else if(target.type==="item") promptText.textContent=`PICK UP ${target.item.name}`;
    else if(target.type==="altar") promptText.textContent=state.found.size===4?"RESTORE THE CREST":"EXAMINE THE ALTAR";
    else if(target.type==="display") promptText.textContent=`INSPECT ${target.item.title}`;
    else promptText.textContent="EXIT TO THE COURTYARD";
  }

  function enterRoom(house) {
    state.speechBubble=null;
    state.scene="interior";
    state.activeRoom=house.room;
    state.player={x:7,y:9.5,facing:"down",moving:false,walkTime:0};
    setSceneLabels();
    drawScene(performance.now());
  }

  function beginPlayerDoorEntry(house){
    if(state.doorTransition)return;
    state.keys=Object.create(null);
    house.doorOpen=0;
    state.doorTransition={
      houseId:house.id,phase:'opening',elapsed:0,
      from:{x:state.player.x,y:state.player.y},
      to:{x:house.x,y:house.y+house.d/2-.52},
      fade:0
    };
    state.player.moving=false;
  }
  function updatePlayerDoorEntry(dt){
    const tr=state.doorTransition;if(!tr)return false;
    const house=houses.find(h=>h.id===tr.houseId);if(!house){state.doorTransition=null;return false;}
    tr.elapsed+=dt;
    if(tr.phase==='open'){house.doorOpen=clamp(tr.elapsed/.35,0,1);if(tr.elapsed>=.35){tr.phase='push';tr.elapsed=0;}}
    else if(tr.phase==='push'){const q=clamp(tr.elapsed/.45,0,1),e=1-(1-q)**3;house.doorOpen=1;state.player.x=tr.from.x+(tr.to.x-tr.from.x)*e;state.player.y=tr.from.y+(tr.to.y-tr.from.y)*e;if(q>=1){tr.phase='close';tr.elapsed=0;}}
    else if(tr.phase==='close'){house.doorOpen=1-clamp(tr.elapsed/.45,0,1);if(tr.elapsed>=.45){house.doorOpen=0;state.doorTransition=null;}}
    else if(tr.phase==='opening'){
      const t=clamp(tr.elapsed/.62,0,1),e=t*t*(3-2*t);
      house.doorOpen=e;
      state.player.moving=false;
      if(t>=1){tr.phase='walking';tr.elapsed=0;}
    }else if(tr.phase==='walking'){
      house.doorOpen=1;
      const t=clamp(tr.elapsed/.58,0,1),e=t*t*(3-2*t);
      state.player.x=tr.from.x+(tr.to.x-tr.from.x)*e;
      state.player.y=tr.from.y+(tr.to.y-tr.from.y)*e;
      state.player.facing='up';state.player.moving=t<1;state.player.walkTime+=dt*8;
      if(t>=1){tr.phase='fade';tr.elapsed=0;state.player.moving=false;}
    }else if(tr.phase==='fade'){
      house.doorOpen=1;tr.fade=clamp(tr.elapsed/.32,0,1);
      if(tr.fade>=1){house.doorOpen=0;state.doorTransition=null;enterRoom(house);}
    }
    return true;
  }

  function exitRoom() {
    const house=houses.find(h=>h.room===state.activeRoom);
    state.speechBubble=null;state.talkingNpcId=null;
    state.scene="overworld";
    state.activeRoom=null;
    state.player={x:house?.anchor.x ?? 42,y:house?.anchor.y ?? 42,facing:"down",moving:false,walkTime:0};
    setSceneLabels();
    if(house){
      const from={x:house.x,y:house.y+house.d/2-.2};Object.assign(state.player,from);
      house.doorOpen=0;state.keys=Object.create(null);
      state.doorTransition={houseId:house.id,phase:'open',elapsed:0,from,to:house.anchor,fade:0};
    }
    drawScene(performance.now());
  }

  function showDisplay({title,kicker,text,detail,section}) {
    byId("display-kicker").textContent=kicker||"FIELD NOTES";
    byId("display-title").textContent=title||"EXHIBIT";
    byId("display-content").innerHTML=`<p>${text||""}</p><p><strong>BEHIND THE BUILD</strong><br>${detail||"More details coming soon."}</p>`;
    byId("display-open-portfolio").textContent="OPEN PORTFOLIO ENTRY";
    byId("display-open-portfolio").onclick=()=>openPortfolio(section||"about");
    state.keys=Object.create(null);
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
    state.popupStarted=performance.now();
    state.popupTimer=setTimeout(dismissDisplay,state.popupRemaining);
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
      if(target.type==="house") beginPlayerDoorEntry(target.item);
      else if(target.type==="item"){
        const index=worldItems.findIndex(x=>x.id===target.item.id);
        if(index>=0){state.handItem=worldItems.splice(index,1)[0];promptText.textContent=`HOLDING ${state.handItem.name} · Q TO DROP`;}
      }
      else if(target.type==="npc"){
        state.talkingNpcId=target.item.id;
        state.speechBubble={id:target.item.id,text:target.item.line,until:state.now+5200};
      }
      else inspectAltar();
    } else {
      const target=nearestRoomTarget();
      if(!target) return;
      if(target.type==="display") addRune(state.activeRoom),showDisplay(target.item);
      else if(target.type==="exit") exitRoom();
    }
  }

  function isBlocked(next) {
    if(state.scene==="overworld"){
      const radius=.30;
      if(next.x<-10||next.y<-10||next.x>WORLD_W+10||next.y>WORLD_H+10)return true;
      const hitsRect=(cx,cy,hw,hh,pad=radius)=>Math.abs(next.x-cx)<hw+pad&&Math.abs(next.y-cy)<hh+pad;
      const fx0=next.x*TOP_TILE_W,fy0=next.y*TOP_TILE_H;
      for(const h of [...houses,...cottages]){if([[-14,0],[14,0],[0,-6]].some(([ox,oy])=>solidAt(h,fx0+ox,fy0+oy)))return true;}
      for(const [sx,sy] of stalls){if(Math.abs(next.x-sx)<1.05&&Math.abs(next.y-sy+.2)<.5)return true;}
      for(const [px,py] of ruins){if(Math.hypot(next.x-px,next.y-py)<.55)return true;}
      // Separate stable: solid walls, open front aisle, and solid animals inside.
      const stableDoor=Math.abs(next.x-stable.x)<1.18&&next.y>stable.y+stable.d/2-.78&&next.y<stable.y+stable.d/2+.58;
      if(hitsRect(stable.x,stable.y,stable.w/2-.1,stable.d/2-.1)&&!stableDoor)return true;
      if(distance(next,altar)<1.08)return true;
      for(const tree of trees){if(Math.hypot(next.x-tree.x,next.y-tree.y)<.70)return true;}
      for(const tree of parkTrees){if(Math.hypot(next.x-tree.x,next.y-tree.y)<.76)return true;}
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
      for(const horse of horses){if(Math.hypot(next.x-horse.x,next.y-horse.y)<.68)return true;}
      for(const lantern of lanterns){if(Math.hypot(next.x-lantern.x,next.y-lantern.y)<.20)return true;}
      // The library garden is open to the world. Only its fountain, pond and furniture block movement.
      const fountain={x:park.x-2.1,y:park.y-.4};
      if(((next.x-fountain.x)/2.85)**2+((next.y-fountain.y)/1.65)**2<1)return true;
      const pond={x:park.x+5.5,y:park.y+.2};
      if(((next.x-pond.x)/2.15)**2+((next.y-pond.y)/1.7)**2<1)return true;
      for(const bench of [{x:68.7,y:32.8},{x:73.7,y:35.0}])if(hitsRect(bench.x,bench.y,.62,.28))return true;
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


  function npcOnRoad(x,y){
    // NPC feet stay inside the width of the shared village paths. This prevents wall/fence shortcuts.
    return pathSegments.some(seg=>segmentDistance(x,y,seg.a[0],seg.a[1],seg.b[0],seg.b[1])<Math.max(.38,seg.width*.62));
  }
  function npcBlockedByWorld(x,y,n){
    const inDoorTransition=n.visitState==='entering'||n.visitState==='leaving';
    const nearDoor=inDoorTransition&&[...houses,...cottages].some(h=>h.anchor&&Math.hypot(x-h.anchor.x,y-h.anchor.y)<.62&&n.visitHouseId===h.id);
    if(nearDoor)return false;
    // Walking villagers keep a small body-width buffer from every facade and wall corner.
    for(const h of houses){if(Math.abs(x-h.x)<h.w/2+.08&&Math.abs(y-h.y)<h.d/2+.08)return true;}
    for(const c of cottages){if(Math.abs(x-c.x)<c.w/2+.08&&Math.abs(y-c.y)<c.d/2+.08)return true;}
    if(Math.abs(x-stable.x)<stable.w/2-.15&&Math.abs(y-stable.y)<stable.d/2-.15)return true;
    if(Math.hypot(x-windmill.x,y-windmill.y)<.48)return true;
    if(trees.some(t=>Math.hypot(x-t.x,y-t.y)<.62))return true;
    if(parkTrees.some(t=>Math.hypot(x-t.x,y-t.y)<.70))return true;
    const pond={x:park.x+5.5,y:park.y+.2};if(Math.abs(x-pond.x)<1.72&&Math.abs(y-pond.y)<1.18)return true;
    const fountain={x:park.x-2.1,y:park.y-.4};if(Math.hypot(x-fountain.x,y-fountain.y)<.86)return true;
    if(Math.abs(x-workbench.x)<.8&&Math.abs(y-workbench.y)<.48)return true;
    const fx=recordsEnclosure.x,fy=recordsEnclosure.y,hw=recordsEnclosure.halfW,hh=recordsEnclosure.halfH;
    const left=fx-hw,right=fx+hw,top=fy-hh,bottom=fy+hh,gate=recordsEnclosure.gate;
    if(Math.abs(x-left)<.25&&y>top&&y<bottom)return true;
    if(Math.abs(x-right)<.25&&y>top&&y<bottom)return true;
    if(Math.abs(y-top)<.25&&x>left&&x<right)return true;
    if(Math.abs(y-bottom)<.25&&x>left&&x<right&&Math.abs(x-fx)>gate/2-.08)return true;
    return false;
  }
  function updateNpcDoorVisit(n,dt){
    const house=[...houses,...cottages].find(h=>h.id===n.visitHouseId);if(!house)return false;
    if(n.visitState==='entering'||n.visitState==='leaving'){
      const duration=n.visitState==='entering'?850:850;
      const t=clamp((state.now-n.transitionStart)/duration,0,1),e=t*t*(3-2*t);
      house.doorOpen=n.visitState==='entering'?e:1-e;
      n.x=n.transitionFrom.x+(n.transitionTo.x-n.transitionFrom.x)*e;
      n.y=n.transitionFrom.y+(n.transitionTo.y-n.transitionFrom.y)*e;
      n.hidden=false;
      if(t>=1){
        if(n.visitState==='entering'){n.hidden=true;n.visitState='inside';n.insideUntil=state.now+2600;house.doorOpen=0;}
        else{n.hidden=false;n.visitState='roam';n.pathIndex=(n.pathIndex+1)%n.path.length;n.nextVisitAt=state.now+7500;house.doorOpen=0;}
      }
      return true;
    }
    if(n.visitState==='inside'){
      house.doorOpen=0;n.hidden=true;
      if(state.now>=n.insideUntil){
        n.visitState='leaving';n.transitionStart=state.now;n.transitionFrom={x:house.x,y:house.y+house.d/2-.75};n.transitionTo={x:house.anchor.x,y:house.anchor.y};n.hidden=false;
      }
      return true;
    }
    return false;
  }
  function beginNpcDoorVisit(n){
    const house=[...houses,...cottages].find(h=>h.id===n.visitHouseId);if(!house)return false;
    n.visitState='entering';n.transitionStart=state.now;
    n.transitionFrom={x:n.x,y:n.y};n.transitionTo={x:house.x,y:house.y+house.d/2-.75};n.hidden=false;house.doorOpen=0;
    return true;
  }
  function updateVillagers(dt){
    for(const n of parkVisitors){
      if(n.kind!=='walker'||!n.path?.length)continue;
      if(state.speechBubble&&state.speechBubble.id===n.id&&state.now<state.speechBubble.until)continue;
      if(n.visitState&&updateNpcDoorVisit(n,dt))continue;
      const target=n.path[n.pathIndex%n.path.length];
      const dx=target[0]-n.x,dy=target[1]-n.y,dist=Math.hypot(dx,dy);
      if(dist<.12){
        const house=n.visitHouseId?[...houses,...cottages].find(h=>h.id===n.visitHouseId):null;
        if(house&&house.anchor&&distance({x:target[0],y:target[1]},house.anchor)<1.15&&state.now>=(n.nextVisitAt||0)){
          if(beginNpcDoorVisit(n))continue;
        }
        n.pathIndex=(n.pathIndex+1)%n.path.length;continue;
      }
      const step=Math.min(dist,(n.speed||.6)*dt),nx=n.x+dx/dist*step,ny=n.y+dy/dist*step;
      if(npcOnRoad(nx,ny)&&!npcBlockedByWorld(nx,ny,n)){
        n.x=nx;n.y=ny;n.walkTime=(n.walkTime||0)+dt;
      }else{
        // Slide around harmless edge collisions. If the next tile is blocked, pause instead of
        // jumping to a later waypoint, which used to make villagers appear to pass through walls.
        const sx=npcOnRoad(nx,n.y)&&!npcBlockedByWorld(nx,n.y,n),sy=npcOnRoad(n.x,ny)&&!npcBlockedByWorld(n.x,ny,n);
        if(sx){n.x=nx;n.blockedFor=0;n.walkTime=(n.walkTime||0)+dt;}
        else if(sy){n.y=ny;n.blockedFor=0;n.walkTime=(n.walkTime||0)+dt;}
        else{n.blockedFor=(n.blockedFor||0)+dt;if(n.blockedFor>2.2){
          // Reacquire the closest safe point on the route without crossing an obstacle.
          let best=-1,bestD=Infinity;
          for(let i=0;i<n.path.length;i++){const q=n.path[i],d=Math.hypot(q[0]-n.x,q[1]-n.y);if(d<bestD&&npcOnRoad(q[0],q[1])&&!npcBlockedByWorld(q[0],q[1],n)){bestD=d;best=i;}}
          if(best>=0&&bestD<1.7)n.pathIndex=best;
          n.blockedFor=0;
        }}
      }
    }
  }

  function update(dt) {
    updateVillagers(dt);
    state.altarLift += (state.found.size*7-state.altarLift)*Math.min(1,dt*1.35);
    if(state.doorTransition){updatePlayerDoorEntry(dt);return;}
    if(state.speechBubble&&state.now>state.speechBubble.until){state.speechBubble=null;state.talkingNpcId=null;}
    const k=state.keys;
    let dx=0,dy=0;
    if(state.scene==="overworld"){
      const leftPressed=!!(k.ArrowLeft||k.a||k.A),rightPressed=!!(k.ArrowRight||k.d||k.D);
      const upPressed=!!(k.ArrowUp||k.w||k.W),downPressed=!!(k.ArrowDown||k.s||k.S);
      if(upPressed)dy-=1;
      if(downPressed)dy+=1;
      if(leftPressed)dx-=1;
      if(rightPressed)dx+=1;
      // World X maps directly to screen X in the top-down 3/4 camera.
      if(dx<0)state.player.facing="left";
      else if(dx>0)state.player.facing="right";
      else if(dy<0)state.player.facing="up";
      else if(dy>0)state.player.facing="down";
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

  const keyName=(e)=>/^Key[A-Z]$/.test(e.code)?e.code.slice(3).toLowerCase():e.key;
  function keyDown(event) {
    const key=keyName(event);
    const movement=["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","w","a","s","d","W","A","S","D"];
    if(state.scene==="overworld"){
      if(key==="ArrowLeft"||key==="a"||key==="A")state.player.facing="left";
      else if(key==="ArrowRight"||key==="d"||key==="D")state.player.facing="right";
      else if(key==="ArrowUp"||key==="w"||key==="W")state.player.facing="up";
      else if(key==="ArrowDown"||key==="s"||key==="S")state.player.facing="down";
    }
    if(movement.includes(key)&&state.gameRunning&&!displayOverlay.classList.contains("hidden")) event.preventDefault();
    if(key==="Escape"){
      event.preventDefault();
      if(!settingsOverlay.classList.contains("hidden")){closeSettings();return;}
      if(!displayOverlay.classList.contains("hidden")){dismissDisplay();return;}
      if(!pauseOverlay.classList.contains("hidden")){closePause();return;}
      if(state.screen==="world-screen"){openPause();return;}
      if(state.screen==="overview-screen"){if(state.started)returnToGame();else switchScreen("title-screen");return;}
    }
    if((key==="q"||key==="Q")&&state.gameRunning&&state.handItem&&state.scene==="overworld"){
      event.preventDefault();state.handItem.x=state.player.x+.55;state.handItem.y=state.player.y+.15;worldItems.push(state.handItem);state.handItem=null;return;
    }
    if((key==="e"||key==="E"||key==="Enter")&&state.screen==="title-screen"&&key==="Enter"){beginGame();return;}
    if((key==="e"||key==="E")&&state.gameRunning&&displayOverlay.classList.contains("hidden")&&pauseOverlay.classList.contains("hidden")&&settingsOverlay.classList.contains("hidden")){event.preventDefault();interact();return;}
    if(movement.includes(key)&&state.gameRunning&&displayOverlay.classList.contains("hidden")&&pauseOverlay.classList.contains("hidden")&&settingsOverlay.classList.contains("hidden"))event.preventDefault();
    if(!event.repeat)state.keys[key]=true;
  }
  function keyUp(event){delete state.keys[keyName(event)];}

  canvas?.addEventListener("click",(event)=>{
    if(state.screen!=="world-screen"||state.scene!=="overworld"||!state.camera||!displayOverlay.classList.contains("hidden"))return;
    const rect=canvas.getBoundingClientRect();
    const sx=event.clientX-rect.left,sy=event.clientY-rect.top;
    const wx=(sx-state.camera.offsetX)/state.camera.zoom/TOP_TILE_W;
    const wy=(sy-state.camera.offsetY)/state.camera.zoom/TOP_TILE_H;
    if(Math.hypot(wx-altar.x,wy-altar.y)<1.45&&distance(state.player,altar)<2.5){inspectAltar();}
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
  const onGrass=(x,y)=>{
    for(const dx of [-.6,0,.6])for(const dy of [-1.7,-.9,0,.3])if(isTopPath(Math.floor(x+dx)+.5,Math.floor(y+dy)+.5))return false;
    if([...houses,...cottages].some(h=>[[0,0],[-40,-30],[40,-30],[0,-70]].some(([ox,oy])=>solidAt(h,x*64+ox,y*44+oy))))return false;
    return !inGrounds(x,y,4.5)&&!insideSandbox(x,y,2)&&![...houses,...cottages].some(h=>Math.abs(x-h.x)<h.w/2+.8&&y>h.y-h.d/2-.5&&y<h.y+h.d/2+2);
  };
  const keep=(list,ok)=>{for(let i=list.length-1;i>=0;i--)if(!ok(list[i]))list.splice(i,1);};
  keep(trees,t=>onGrass(t.x,t.y));
  keep(lanterns,l=>{for(const [dx,dy] of [[0,0],[1.6,0],[-1.6,0],[0,1.6],[0,-1.6]])if(onGrass(l.x+dx,l.y+dy)){l.x+=dx;l.y+=dy;return true;}return false;});
  keep(decor,d=>d.kind==='sign'?!inGrounds(d.x,d.y,1):onGrass(d.x,d.y));
  keep(parkVisitors,n=>n.id!=='elder');
  parkVisitors.forEach(n=>{if(n.id==='courier'){n.path=[[42,49],[30,55],[29,64],[30,55]];n.visitHouseId=null;}});
  keep(trees,t=>t.x>2&&t.y>2&&t.x<WORLD_W-2&&t.y<WORLD_H-2);
  for(let gy=-18;gy<WORLD_H+18;gy+=1.5)for(let gx=-18;gx<WORLD_W+18;gx+=1.6){
    const x=gx+hashNoise(gx,gy,1)*1.1,y=gy+hashNoise(gy,gx,2)*1.1,d=Math.max(-x,-y,x-WORLD_W,y-WORLD_H);
    if(d>-1.5&&hashNoise(gx,gy,3)<Math.min(1,.22+Math.max(0,d)*.09)&&onGrass(x,y))trees.push({x,y,variant:Math.floor(hashNoise(gx,gy,4)*3),phase:gx*7+gy,sway:0});
  }
  updateRuneUI();
})();
