(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const screens = ["title-screen", "world-screen", "overview-screen"];
  const showScreen = (id) => screens.forEach((screen) => $(screen).classList.toggle("hidden", screen !== id));

  const canvas = $("world");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    $("world-tip").textContent = "THIS BROWSER DOES NOT SUPPORT THE WORLD CANVAS.";
    return;
  }

  const modal = $("modal-backdrop");
  const pause = $("pause-overlay");
  const settings = $("settings-overlay");
  const modalTimerFill = $("modal-timebar-fill");
  const TILE_W = 68;
  const TILE_H = 34;
  const MAP_W = 22;
  const MAP_H = 19;
  const MODAL_DURATION = 9000;

  let gameActive = false;
  let currentBuilding = null;
  let collected = new Set();
  let player = { x: 10.7, y: 11.0, facing: "down", moving: false };
  let keys = Object.create(null);
  let lastTime = 0;
  let animationId = null;
  let resizeObserver = null;
  let modalTimeout = null;
  let reducedMotion = localStorage.getItem("reduced-motion") === "true";
  let worldTime = 0;

  const buildings = [
    { id: "altar", name: "THE ANCIENT ALTAR", x: 10.5, y: 8.3, w: 1.55, d: 1.35, color: "#9ba68a", roof: "#75866d", desc: "Four empty rune sockets wait beneath a layer of moss. Explore the four corners of the workshop and bring the fragments back here. The quest is optional. Every portfolio section stays open either way.", section: "about" },
    { id: "workshop", name: "THE WORKSHOP", x: 5.0, y: 5.0, w: 2.35, d: 1.75, color: "#ab7b4d", roof: "#79523b", desc: "A place for mechanisms, prototypes, and ideas that refused to stay on paper. Take a closer look at the desk assistant and the competition robots.", section: "projects" },
    { id: "library", name: "THE LIBRARY", x: 16.1, y: 5.0, w: 2.2, d: 1.7, color: "#8f9d81", roof: "#596c60", desc: "Notes, tools, and technical skills gathered along the way. Find the software, electronics, manufacturing methods, and engineering tools used across each build.", section: "skills" },
    { id: "guild", name: "THE GUILD HALL", x: 5.0, y: 14.0, w: 2.5, d: 1.8, color: "#a28b70", roof: "#66584c", desc: "Teams, leadership, and the people who make ambitious builds possible. This hall holds robotics, Formula SAE, research, and teaching experience.", section: "experience" },
    { id: "records", name: "THE HALL OF RECORDS", x: 16.1, y: 14.0, w: 2.35, d: 1.8, color: "#ad9867", roof: "#776246", desc: "Milestones, awards, training, and a few hard-earned lessons. A record of what worked, what broke, and what each project taught along the way.", section: "experience" }
  ];

  const trees = [
    [1,1,0],[3,1,1],[6,1,2],[9,1,0],[13,1,1],[17,1,0],[20,2,2],
    [1,4,1],[2,7,0],[1,11,2],[1,16,0],[3,18,1],[7,18,2],[11,18,0],[15,18,1],[19,18,2],[21,15,0],[20,10,2],[21,6,1],
    [4,3,0],[8,3,1],[12,3,2],[19,4,0],[3,9,1],[18,9,0],[3,16,2],[18,16,1],[8,16,0],[12,16,2],
    [7,7,1],[14,8,0],[8,11,2],[13,12,1],[2,13,0],[19,12,2]
  ].map(([x,y,v]) => ({x:x+.5,y:y+.5,v}));

  const lanterns = [
    {x:8.5,y:7.2},{x:12.5,y:7.2},{x:8.3,y:10.2},{x:12.7,y:10.2},
    {x:7.2,y:8.9},{x:14.3,y:8.9},{x:5.9,y:9.1},{x:16.2,y:9.1},
    {x:8.8,y:12.1},{x:12.2,y:12.1}
  ];

  const decor = [
    {x:3.5,y:5.8,kind:"sign"},{x:18.3,y:5.9,kind:"sign"},
    {x:3.5,y:14.8,kind:"sign"},{x:18.5,y:14.8,kind:"sign"},
    {x:10.5,y:5.8,kind:"rock"},{x:10.8,y:16.3,kind:"rock"},
    {x:6.2,y:10.5,kind:"bush"},{x:15.6,y:10.4,kind:"bush"}
  ];

  const project = (gx, gy) => ({ x: (gx - gy) * TILE_W / 2, y: (gx + gy) * TILE_H / 2 });
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  if ("ResizeObserver" in window) {
    resizeObserver = new ResizeObserver(() => resizeCanvas());
    resizeObserver.observe(canvas);
  }
  window.addEventListener("resize", resizeCanvas);

  function startWorld() {
    showScreen("world-screen");
    pause.classList.add("hidden");
    modal.classList.add("hidden");
    settings.classList.add("hidden");
    gameActive = true;
    player = { x: 10.7, y: 11.0, facing: "up", moving: false };
    $("quest-status").textContent = `RUNE FRAGMENTS ${collected.size} / 4`;
    updateRunePips();
    // The canvas was hidden on the title screen. Size it only after it becomes visible.
    requestAnimationFrame(() => {
      resizeCanvas();
      render();
      if (animationId) cancelAnimationFrame(animationId);
      lastTime = 0;
      animationId = requestAnimationFrame(loop);
    });
  }

  function openOverview(sectionId = null) {
    gameActive = false;
    if (animationId) cancelAnimationFrame(animationId);
    closeModal();
    pause.classList.add("hidden");
    showScreen("overview-screen");
    window.scrollTo(0, 0);
    if (sectionId) {
      requestAnimationFrame(() => $(sectionId)?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" }));
    }
  }

  function closeModal() {
    modal.classList.add("hidden");
    if (modalTimeout) clearTimeout(modalTimeout);
    modalTimeout = null;
    currentBuilding = null;
  }

  function updateRunePips() {
    const pips = $("rune-pips").querySelectorAll("i");
    pips.forEach((pip, index) => pip.classList.toggle("found", index < collected.size));
    $("quest-status").textContent = `RUNE FRAGMENTS ${collected.size} / 4`;
  }

  function modalContent(building) {
    if (building.id === "workshop") {
      return `<p><strong>PERSONAL ROBOTIC DESK ASSISTANT</strong><br>Explore the multi-joint arm, Fin Ray gripper, planetary gearbox, and embedded control system.</p><p><strong>FIRST ROBOTICS TEAM 2854</strong><br>Mechanical assemblies, a dual-game-piece intake, fabrication, and integration.</p>`;
    }
    if (building.id === "library") {
      return `<p><strong>TECHNICAL TOOLKIT</strong><br>Mechanical CAD, manufacturing, simulation, embedded systems, and programming.</p><p><strong>EDUCATION</strong><br>B.S. Robotics Engineering, University of California, Santa Cruz (2026–2030).</p>`;
    }
    if (building.id === "guild") {
      return `<p><strong>TEAMWORK AND LEADERSHIP</strong><br>Design Lead for FIRST Robotics Team 2854, research work, and teaching swimmers across age groups.</p><p><strong>CURRENT TEAM</strong><br>UCSC Formula Slug Racing, Aerodynamics Subsystem.</p>`;
    }
    if (building.id === "records") {
      return `<p><strong>RECOGNITION</strong><br>FIRST Robotics Engineering Inspiration Award and Quality Award, plus qualification for the 2024 FIRST Championship.</p><p><strong>TRAINING</strong><br>Onshape Fundamentals, UCSC CNC and laser cutter safety, and Harvard CS50x.</p>`;
    }
    return `<p>${building.desc}</p><p>Fragments found: <strong>${collected.size} / 4</strong>. The quest is optional. Every portfolio section remains open without completing it.</p>`;
  }

  function showModal(building) {
    currentBuilding = building;
    if (modalTimeout) clearTimeout(modalTimeout);
    $("modal-kicker").textContent = building.id === "altar" ? "A SMALL MYSTERY" : "LOCATION DISCOVERED · RUNE FRAGMENT";
    $("modal-title").textContent = building.name;
    $("modal-body").innerHTML = modalContent(building);
    const action = $("modal-action");
    action.textContent = building.id === "altar" && collected.size === 4 ? "RESTORE THE ALTAR" : "VIEW FULL SECTION";
    action.onclick = () => {
      if (building.id !== "altar" && !collected.has(building.id)) {
        collected.add(building.id);
        updateRunePips();
      }
      if (building.id === "altar" && collected.size === 4) {
        closeModal();
        showRestoration();
        return;
      }
      openOverview(building.section);
    };
    $("modal-secondary").onclick = closeModal;
    modal.classList.remove("hidden");
    modalTimeout = setTimeout(closeModal, MODAL_DURATION);
    if (modalTimebarFill) {
      modalTimebarFill.style.animation = "none";
      void modalTimebarFill.offsetWidth;
      modalTimebarFill.style.animation = `modal-countdown ${MODAL_DURATION}ms linear forwards`;
    }
  }

  function showRestoration() {
    const title = $("modal-title");
    const body = $("modal-body");
    $("modal-kicker").textContent = "THE OLD WORKSHOP REMEMBERS";
    title.textContent = "THE ALTAR IS RESTORED.";
    body.innerHTML = `<p>The four fragments find their places. Warm light spills through the stone, and a small golden crest rises above the altar.</p><p>Thanks for exploring. The full portfolio is always available from the menu.</p>`;
    $("modal-action").textContent = "RETURN TO THE WORLD";
    $("modal-action").onclick = closeModal;
    $("modal-secondary").textContent = "VIEW PORTFOLIO";
    $("modal-secondary").onclick = () => openOverview("about");
    modal.classList.remove("hidden");
    modalTimeout = setTimeout(closeModal, MODAL_DURATION);
    modalTimebarFill.style.animation = "none";
    void modalTimebarFill.offsetWidth;
    modalTimebarFill.style.animation = `modal-countdown ${MODAL_DURATION}ms linear forwards`;
  }

  function nearestBuilding() {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const building of buildings) {
      const d = distance(player, building);
      if (d < 2.05 && d < nearestDistance) {
        nearest = building;
        nearestDistance = d;
      }
    }
    return nearest;
  }

  function interact() {
    if (modal.classList.contains("hidden") && !pause.classList.contains("hidden")) return;
    const building = nearestBuilding();
    if (building) showModal(building);
  }

  function poly(points, fill, stroke = null, lineWidth = 1) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function drawGround() {
    ctx.fillStyle = "#182c25";
    ctx.fillRect(-1500, -1000, 3000, 2200);
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const center = project(x + .5, y + .5);
        const corners = [project(x,y), project(x+1,y), project(x+1,y+1), project(x,y+1)];
        const edge = x === 0 || y === 0 || x === MAP_W-1 || y === MAP_H-1;
        const variation = (x * 17 + y * 29 + x * y * 3) % 5;
        const grass = edge ? ["#183026","#1a332a","#1b352b"][variation % 3] : ["#24402e","#294633","#2b4935","#274331","#2d4936"][variation];
        poly(corners, grass, "#1a3328", 1);
        if (!edge && (x * 7 + y * 11) % 13 === 0) {
          ctx.fillStyle = "#3e5b3c";
          ctx.fillRect(center.x - 5, center.y - 2, 3, 2);
          ctx.fillRect(center.x + 4, center.y + 2, 2, 2);
        }
        if (!edge && (x * 19 + y * 5) % 31 === 0) {
          ctx.fillStyle = "#b1ad71";
          ctx.fillRect(center.x - 2, center.y - 3, 3, 3);
        }
      }
    }

    // Worn stone-and-dirt trails winding between the buildings and altar.
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        if (!isPathTile(x + .5, y + .5)) continue;
        const corners = [project(x,y), project(x+1,y), project(x+1,y+1), project(x,y+1)];
        const center = project(x + .5,y + .5);
        poly(corners, (x+y)%3===0 ? "#65704f" : "#59674a", "#40533c", 1);
        ctx.fillStyle = "#7e8060";
        ctx.fillRect(center.x - 9, center.y - 2, 4, 3);
        ctx.fillRect(center.x + 5, center.y + 5, 3, 2);
        ctx.fillStyle = "#3c513a";
        ctx.fillRect(center.x - 3, center.y + 8, 3, 2);
      }
    }

    // The outer woodland floor falls away into a dark, soft-edged forest.
    const edgeFade = ctx.createRadialGradient(0, 270, 170, 0, 270, 1020);
    edgeFade.addColorStop(0, "#00000000");
    edgeFade.addColorStop(1, "#07110dcc");
    ctx.fillStyle = edgeFade;
    ctx.fillRect(-900, -500, 1800, 1500);
  }

  function isPathTile(x, y) {
    const segments = [
      [[10.5,8.5],[5.0,5.0]], [[10.5,8.5],[16.1,5.0]],
      [[10.5,8.5],[5.0,14.0]], [[10.5,8.5],[16.1,14.0]],
      [[8.0,8.5],[13.0,8.5]], [[10.5,6.3],[10.5,15.4]]
    ];
    for (const [[x1,y1],[x2,y2]] of segments) {
      const dx=x2-x1, dy=y2-y1;
      const t=clamp(((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy),0,1);
      const px=x1+t*dx, py=y1+t*dy;
      if (Math.hypot(x-px,y-py)<.68) return true;
    }
    return false;
  }

  function drawTree(tree, time) {
    const p = project(tree.x, tree.y);
    const sway = reducedMotion ? 0 : Math.sin(time * .0012 + tree.x * 2) * 1.4;
    const scale = tree.v === 1 ? .86 : tree.v === 2 ? 1.12 : 1;
    ctx.fillStyle = "#10231b";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 3, 23*scale, 9*scale, 0, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = "#65482f";
    ctx.fillRect(p.x - 5*scale, p.y - 28*scale, 10*scale, 30*scale);
    ctx.fillStyle = "#3c5938";
    ctx.fillRect(p.x - 24*scale + sway, p.y - 54*scale, 48*scale, 26*scale);
    ctx.fillRect(p.x - 18*scale - sway, p.y - 68*scale, 36*scale, 20*scale);
    ctx.fillRect(p.x - 10*scale + sway, p.y - 79*scale, 20*scale, 17*scale);
    ctx.fillStyle = "#2e4b32";
    ctx.fillRect(p.x - 28*scale + sway, p.y - 43*scale, 11*scale, 21*scale);
    ctx.fillRect(p.x + 17*scale - sway, p.y - 48*scale, 11*scale, 21*scale);
    ctx.fillStyle = "#66804b";
    ctx.fillRect(p.x - 14*scale + sway, p.y - 62*scale, 11*scale, 7*scale);
    ctx.fillRect(p.x + 6*scale - sway, p.y - 49*scale, 8*scale, 6*scale);
    ctx.fillRect(p.x - 3*scale + sway, p.y - 77*scale, 8*scale, 6*scale);
    ctx.fillStyle = "#203c2c";
    ctx.fillRect(p.x - 5*scale, p.y - 28*scale, 4*scale, 20*scale);
  }

  function drawLantern(lantern, time) {
    const p = project(lantern.x, lantern.y);
    const flicker = reducedMotion ? 0 : Math.sin(time * .009 + lantern.x) * 1.8;
    ctx.fillStyle = "#382c1d";
    ctx.fillRect(p.x - 2, p.y - 19, 4, 20);
    ctx.fillStyle = "#8a6b3d";
    ctx.fillRect(p.x - 6, p.y - 22, 12, 9);
    ctx.fillStyle = "#f2cf7b";
    ctx.fillRect(p.x - 3, p.y - 20, 6, 6);
    ctx.fillStyle = `rgba(246,203,112,${.15 + Math.abs(flicker)*.04})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 17, 21 + flicker, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBuilding(building, time) {
    if (building.id === "altar") return drawAltar(building, time);
    const p = project(building.x, building.y);
    const w = building.w, d = building.d, h = 43;
    const A = project(building.x-w/2, building.y-d/2);
    const B = project(building.x+w/2, building.y-d/2);
    const C = project(building.x+w/2, building.y+d/2);
    const D = project(building.x-w/2, building.y+d/2);
    const lift = (q) => ({x:q.x,y:q.y-h});
    const a=lift(A), b=lift(B), c=lift(C), d0=lift(D);
    ctx.fillStyle = "#102019";
    ctx.beginPath(); ctx.ellipse(p.x,p.y+4,54,18,0,0,Math.PI*2); ctx.fill();
    poly([A,B,C,D], "#4f6146", "#20372a", 2);
    // The two visible walls create the three-quarter, raised-building look.
    poly([B,C,c,b], "#66503a", "#322b22", 2);
    poly([D,C,c,d0], "#806447", "#3c3024", 2);
    poly([a,b,c,d0], building.roof, "#2b3025", 2);
    // Roof cap and patchy shingle pattern.
    poly([{x:a.x,y:a.y-5},{x:b.x,y:b.y-5},{x:c.x,y:c.y-5},{x:d0.x,y:d0.y-5}], building.color, "#372f25", 2);
    const roofTopY = (a.y+b.y+c.y+d0.y)/4 - 5;
    ctx.fillStyle = "rgba(238,204,135,.23)";
    ctx.fillRect(p.x - 18, roofTopY - 5, 12, 3);
    ctx.fillRect(p.x + 7, roofTopY + 5, 10, 3);
    ctx.fillStyle = "#d6bd83";
    ctx.fillRect(p.x - 2, roofTopY - 13, 4, 10);
    // Door on the front-facing wall.
    const doorX = (D.x + C.x) / 2;
    const doorY = (D.y + C.y) / 2 - 27;
    ctx.fillStyle = "#2c271f";
    ctx.fillRect(doorX - 8, doorY, 16, 28);
    ctx.fillStyle = "#b98b51";
    ctx.fillRect(doorX - 5, doorY + 4, 10, 24);
    ctx.fillStyle = "#e6c777";
    ctx.fillRect(doorX + 3, doorY + 14, 2, 2);
    // Warm windows, one on each visible side.
    ctx.fillStyle = "#e8bd69";
    ctx.fillRect((B.x+C.x)/2 - 5, (B.y+C.y)/2 - 26, 10, 10);
    ctx.fillRect((D.x+C.x)/2 - 30, (D.y+C.y)/2 - 27, 10, 10);
    ctx.fillStyle = "#3d3426";
    ctx.fillRect((B.x+C.x)/2 - 1, (B.y+C.y)/2 - 26, 2, 10);
    ctx.fillRect((D.x+C.x)/2 - 30, (D.y+C.y)/2 - 22, 10, 2);
    // Roof ridge and a chimney make the silhouettes distinct.
    ctx.fillStyle = "#3a3026";
    ctx.fillRect(p.x + 10, roofTopY - 24, 10, 16);
    ctx.fillStyle = building.color;
    ctx.fillRect(p.x + 8, roofTopY - 28, 14, 5);
    if (building.id === "workshop") {
      ctx.fillStyle = "#d5a45e";
      ctx.fillRect(p.x - 5, roofTopY - 7, 9, 4);
    }
    drawNamePlaque(building.name, p.x, roofTopY - 48);
  }

  function drawNamePlaque(name, x, y) {
    const label = name.replace("THE ", "");
    ctx.font = "8px 'Press Start 2P', monospace";
    const width = Math.min(150, ctx.measureText(label).width + 16);
    ctx.fillStyle = "#101b17";
    ctx.fillRect(x-width/2, y-11, width, 16);
    ctx.strokeStyle = "#77825e";
    ctx.strokeRect(x-width/2, y-11, width, 16);
    ctx.fillStyle = "#e5d8ac";
    ctx.textAlign = "center";
    ctx.fillText(label, x, y);
  }

  function drawAltar(building, time) {
    const p = project(building.x, building.y);
    const glow = reducedMotion ? 0 : Math.sin(time * .003) * 2;
    ctx.fillStyle = "rgba(222,180,104,.13)";
    ctx.beginPath(); ctx.ellipse(p.x,p.y-10,52+glow,p.y ? 24+glow*.5 : 24,0,0,Math.PI*2); ctx.fill();
    const A=project(building.x-1.0,building.y-.7), B=project(building.x+1.0,building.y-.7), C=project(building.x+1.0,building.y+.7), D=project(building.x-1.0,building.y+.7);
    poly([A,B,C,D],"#66735a","#26382b",3);
    poly([{x:A.x,y:A.y-9},{x:B.x,y:B.y-9},{x:C.x,y:C.y-9},{x:D.x,y:D.y-9}],"#9b9a78","#475541",2);
    ctx.fillStyle = "#606c57";
    ctx.fillRect(p.x-10,p.y-54,20,42);
    ctx.fillStyle = "#aeb18c";
    ctx.fillRect(p.x-13,p.y-58,26,7);
    ctx.fillStyle = "#314536";
    ctx.fillRect(p.x-5,p.y-47,10,26);
    // Four rune sockets.
    for (let i=0;i<4;i++) {
      const sx=p.x-18+(i%2)*36;
      const sy=p.y-3+Math.floor(i/2)*13;
      ctx.fillStyle = collected.size>i ? "#f0cf82" : "#283c30";
      ctx.fillRect(sx-4,sy-4,8,8);
      ctx.strokeStyle = collected.size>i ? "#fff0b2" : "#a5a181";
      ctx.strokeRect(sx-4,sy-4,8,8);
    }
    ctx.fillStyle = "#e5c578";
    ctx.fillRect(p.x-2,p.y-70,4,6);
    drawNamePlaque(building.name,p.x,p.y-93);
  }

  function drawPlayer(time) {
    const p = project(player.x, player.y);
    const bob = player.moving && !reducedMotion ? Math.sin(time * .018) * 2 : 0;
    ctx.fillStyle = "#0c1812";
    ctx.beginPath(); ctx.ellipse(p.x,p.y+2,15,6,0,0,Math.PI*2); ctx.fill();
    // Boots
    ctx.fillStyle = "#302a22";
    ctx.fillRect(p.x-9,p.y-3+bob,7,7);
    ctx.fillRect(p.x+3,p.y-3-bob,7,7);
    // Cloak and shoulders
    ctx.fillStyle = "#273e39";
    ctx.fillRect(p.x-12,p.y-22+bob,24,22);
    ctx.fillStyle = "#47644f";
    ctx.fillRect(p.x-10,p.y-22+bob,20,9);
    ctx.fillStyle = "#e2bd78";
    ctx.fillRect(p.x-7,p.y-31+bob,14,12);
    ctx.fillStyle = "#705039";
    ctx.fillRect(p.x-9,p.y-35+bob,18,8);
    ctx.fillRect(p.x-10,p.y-31+bob,3,7);
    ctx.fillRect(p.x+7,p.y-31+bob,3,7);
    if (player.facing === "up") {
      ctx.fillStyle = "#432e22";
      ctx.fillRect(p.x-5,p.y-30+bob,10,7);
    } else {
      ctx.fillStyle = "#382d23";
      ctx.fillRect(p.x-5,p.y-27+bob,3,3);
      ctx.fillRect(p.x+3,p.y-27+bob,3,3);
    }
    // Small golden pack / clasp.
    ctx.fillStyle = "#d4ae68";
    ctx.fillRect(p.x-2,p.y-19+bob,4,5);
  }

  function drawDecor(item) {
    const p = project(item.x,item.y);
    if (item.kind === "sign") {
      ctx.fillStyle = "#4b3825";
      ctx.fillRect(p.x-2,p.y-25,4,26);
      ctx.fillStyle = "#a77f4b";
      ctx.fillRect(p.x-15,p.y-27,30,12);
      ctx.strokeStyle = "#3d3022"; ctx.strokeRect(p.x-15,p.y-27,30,12);
      ctx.fillStyle = "#e4c784";
      ctx.fillRect(p.x-7,p.y-23,14,3);
    } else if (item.kind === "rock") {
      ctx.fillStyle = "#61715b";
      ctx.fillRect(p.x-8,p.y-10,16,9);
      ctx.fillRect(p.x-5,p.y-15,10,7);
      ctx.fillStyle = "#8c9876";
      ctx.fillRect(p.x-4,p.y-12,4,3);
    } else {
      ctx.fillStyle = "#284633";
      ctx.fillRect(p.x-14,p.y-12,28,13);
      ctx.fillRect(p.x-10,p.y-18,20,9);
      ctx.fillStyle = "#6c874b";
      ctx.fillRect(p.x-6,p.y-16,5,4);
    }
  }

  function render(time = 0) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    ctx.clearRect(0,0,width,height);
    ctx.fillStyle = "#142820";
    ctx.fillRect(0,0,width,height);
    const camera = project(player.x,player.y);
    const offsetX = width/2 - camera.x;
    const offsetY = height*.55 - camera.y;
    ctx.save();
    ctx.translate(offsetX,offsetY);

    drawGround();

    const objects = [];
    trees.forEach(tree => objects.push({ depth:tree.x+tree.y, draw:()=>drawTree(tree,time) }));
    decor.forEach(item => objects.push({ depth:item.x+item.y, draw:()=>drawDecor(item) }));
    lanterns.forEach(lantern => objects.push({ depth:lantern.x+lantern.y, draw:()=>drawLantern(lantern,time) }));
    buildings.forEach(building => objects.push({ depth:building.x+building.y, draw:()=>drawBuilding(building,time) }));
    objects.push({ depth:player.x+player.y, draw:()=>drawPlayer(time) });
    objects.sort((a,b)=>a.depth-b.depth);
    objects.forEach(item=>item.draw());

    // Fireflies wander in the shadowed parts of the courtyard.
    if (!reducedMotion) {
      for (let i=0;i<12;i++) {
        const fx = Math.sin(time*.00045+i*2.7)*210 + Math.cos(i*1.2)*75;
        const fy = Math.cos(time*.00032+i*1.9)*90 + 65;
        const alpha = .24 + (Math.sin(time*.003+i)*.5+.5)*.48;
        ctx.fillStyle = `rgba(238,218,143,${alpha})`;
        ctx.fillRect(fx,fy,3,3);
      }
    }
    ctx.restore();

    // A little moving mist gives the forest depth without obscuring the paths.
    if (!reducedMotion) {
      const fogY = height * .29 + Math.sin(time * .00018) * 14;
      const fog = ctx.createLinearGradient(0,fogY-22,0,fogY+50);
      fog.addColorStop(0,"rgba(177,195,159,0)");
      fog.addColorStop(.5,"rgba(177,195,159,.045)");
      fog.addColorStop(1,"rgba(177,195,159,0)");
      ctx.fillStyle = fog;
      ctx.fillRect(0,fogY-22,width,74);
    }

    const nearby = nearestBuilding();
    $("interaction-prompt").classList.toggle("hidden",!nearby || !gameActive || !modal.classList.contains("hidden"));
    if (nearby) $("interaction-prompt").innerHTML = `<span class="keycap">E</span> ${nearby.id === "altar" ? "EXAMINE" : "ENTER"} ${nearby.name.replace("THE ","")}`;
    if (nearby) $("location-label").textContent = nearby.name;
    else if (distance(player,{x:10.5,y:8.3}) < 4.5) $("location-label").textContent = "THE OLD COURTYARD";
    else $("location-label").textContent = "THE WHISPERING GROVE";
  }

  function blocked(next) {
    if (next.x < 1.1 || next.y < 1.1 || next.x > MAP_W-1.2 || next.y > MAP_H-1.2) return true;
    for (const building of buildings) {
      const radius = building.id === "altar" ? 1.2 : 1.65;
      if (distance(next,building) < radius) return true;
    }
    for (const tree of trees) {
      if (distance(next,tree) < .58) return true;
    }
    return false;
  }

  function update(dt) {
    let dx=0,dy=0;
    // Map screen-cardinal controls onto the isometric grid.
    if (keys.ArrowUp || keys.w || keys.W) { dx-=1; dy-=1; player.facing="up"; }
    if (keys.ArrowDown || keys.s || keys.S) { dx+=1; dy+=1; player.facing="down"; }
    if (keys.ArrowLeft || keys.a || keys.A) { dx-=1; dy+=1; player.facing="left"; }
    if (keys.ArrowRight || keys.d || keys.D) { dx+=1; dy-=1; player.facing="right"; }
    const moving = dx !== 0 || dy !== 0;
    player.moving = moving;
    if (moving) {
      const length=Math.hypot(dx,dy);
      dx/=length; dy/=length;
      const speed=3.0*dt;
      const nextX={x:player.x+dx*speed,y:player.y};
      const nextY={x:player.x,y:player.y+dy*speed};
      const next={x:player.x+dx*speed,y:player.y+dy*speed};
      if (!blocked(next)) { player.x=next.x; player.y=next.y; }
      else {
        if (!blocked(nextX)) player.x=nextX.x;
        if (!blocked(nextY)) player.y=nextY.y;
      }
    }
  }

  function loop(timestamp) {
    if (!gameActive) return;
    const dt=Math.min((timestamp-lastTime)/1000 || 0, .04);
    lastTime=timestamp;
    worldTime=timestamp;
    if (pause.classList.contains("hidden") && settings.classList.contains("hidden") && modal.classList.contains("hidden")) update(dt);
    render(timestamp);
    animationId=requestAnimationFrame(loop);
  }

  function openPause() {
    pause.classList.remove("hidden");
    keys=Object.create(null);
  }
  function closePause() { pause.classList.add("hidden"); }

  window.addEventListener("keydown", (event) => {
    const key=event.key;
    const isMovement=["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","w","a","s","d","W","A","S","D"].includes(key);
    if (isMovement && gameActive && modal.classList.contains("hidden") && pause.classList.contains("hidden") && settings.classList.contains("hidden")) event.preventDefault();
    if (key === "Escape") {
      event.preventDefault();
      if (!settings.classList.contains("hidden")) settings.classList.add("hidden");
      else if (!modal.classList.contains("hidden")) closeModal();
      else if (!pause.classList.contains("hidden")) closePause();
      else if (gameActive) openPause();
      else if (!$("overview-screen").classList.contains("hidden")) startWorld();
      else if (!$("title-screen").classList.contains("hidden")) openOverview("about");
      return;
    }
    if (key.toLowerCase() === "e" && gameActive && modal.classList.contains("hidden") && pause.classList.contains("hidden") && settings.classList.contains("hidden")) interact();
    keys[key]=true;
  });

  window.addEventListener("keyup", (event) => { delete keys[event.key]; });
  window.addEventListener("blur", () => { keys=Object.create(null); });

  $("enter-world").addEventListener("click", startWorld);
  $("open-overview-title").addEventListener("click", () => openOverview("about"));
  $("hud-overview").addEventListener("click", () => openOverview("about"));
  $("pause-overview").addEventListener("click", () => openOverview("about"));
  $("return-world").addEventListener("click", startWorld);
  $("overview-home").addEventListener("click", (event) => { event.preventDefault(); showScreen("title-screen"); });
  $("hud-title").addEventListener("click", (event) => { event.preventDefault(); gameActive=false; showScreen("title-screen"); });
  $("pause-button").addEventListener("click", openPause);
  $("resume-game").addEventListener("click", closePause);
  $("return-title").addEventListener("click", () => { closePause(); gameActive=false; showScreen("title-screen"); });

  $("modal-close").addEventListener("click", closeModal);
  $("modal-secondary").addEventListener("click", closeModal);
  modal.addEventListener("click", (event) => { if (event.target === modal) closeModal(); });
  $("open-settings-title").addEventListener("click", () => settings.classList.remove("hidden"));
  $("pause-settings").addEventListener("click", () => { closePause(); settings.classList.remove("hidden"); });
  $("settings-close").addEventListener("click", () => settings.classList.add("hidden"));
  settings.addEventListener("click", (event) => { if (event.target === settings) settings.classList.add("hidden"); });

  function bindRange(id, output) {
    const input=$(id);
    const updateValue=() => {
      $(output).textContent=input.value+"%";
      localStorage.setItem(id,input.value);
    };
    const saved=localStorage.getItem(id);
    if (saved !== null) input.value=saved;
    $(output).textContent=input.value+"%";
    input.addEventListener("input",updateValue);
  }
  bindRange("music-volume","music-value");
  bindRange("sfx-volume","sfx-value");
  $("reduced-motion").checked=reducedMotion;
  $("reduced-motion").addEventListener("change",(event)=>{
    reducedMotion=event.target.checked;
    localStorage.setItem("reduced-motion",String(reducedMotion));
  });

  // Touch controls use the same movement map as the keyboard.
  const directionKeys={up:"ArrowUp",down:"ArrowDown",left:"ArrowLeft",right:"ArrowRight"};
  document.querySelectorAll("[data-direction]").forEach((button)=>{
    const direction=button.dataset.direction;
    const key=directionKeys[direction];
    const start=(event)=>{event.preventDefault();keys[key]=true;};
    const stop=(event)=>{event.preventDefault();delete keys[key];};
    button.addEventListener("pointerdown",start);
    button.addEventListener("pointerup",stop);
    button.addEventListener("pointerleave",stop);
    button.addEventListener("pointercancel",stop);
  });

  // Keyboard focus makes the automatic popup dismissal easy to pause while reading.
  modal.addEventListener("mouseenter",()=>{
    if (modalTimeout) clearTimeout(modalTimeout);
    modalTimeout=null;
    modalTimebarFill.style.animationPlayState="paused";
  });
  modal.addEventListener("mouseleave",()=>{
    if (!modal.classList.contains("hidden")) {
      modalTimebarFill.style.animation="none";
      void modalTimebarFill.offsetWidth;
      modalTimebarFill.style.animation=`modal-countdown 3500ms linear forwards`;
      modalTimeout=setTimeout(closeModal,3500);
    }
  });

  // An image appears automatically when you drop a file at its placeholder path.
  document.querySelectorAll(".slot-image").forEach((image) => {
    image.addEventListener("load", () => image.classList.add("loaded"));
    image.addEventListener("error", () => image.classList.remove("loaded"));
    if (image.complete && image.naturalWidth > 0) image.classList.add("loaded");
  });

  // Keep the HUD responsive if the page starts in the world through a restored browser state.
  resizeCanvas();
})();
