// Obsidian Prism Authentic 4-Species Pixel Skeleton, Layered Sprite/Prop/Symbol Atlas & Seam-Aware Squash Grid
// Pure ESM, zero external dependencies, runs identically in Node tests and browser bundles.

export const PX = 3;
export const TICK = 100;
export const DOZE_TICK = 400;

const { max, min, round, abs, floor, sin, PI } = Math;
const clamp = (v, lo, hi) => max(lo, min(hi, v));
const isFn = (v) => typeof v === 'function';

export const OFFICIAL_OPEN_REF = Object.freeze([
  '..############..',
  '..############..',
  '..##o######o##..',
  '..##o######o##..',
  '..############..',
  '################',
  '################',
  '..############..',
  '...#.#....#.#...',
  '...#.#....#.#...',
]);

function decodePalette(spec, base) {
  const out = base ? { ...base } : {};
  for (const part of spec.split(';')) {
    if (!part) continue;
    out[part[0]] = part[1] === 'r' ? part.slice(1) : `#${part.slice(1)}`;
  }
  return Object.freeze(out);
}

export const SHARED_PROP_PALETTE = decodePalette(
  'k9c958c;wfbf8f1;cecdfc6;ga8a194;B5b8fb9;bcfe3ee;rcc4f45;ye8b64a;hrgba(20, 20, 19, 0.20);d9a8e80;D6f8ca6;pef9aa6;n8b5e3c;l6a6158;e78716a;F9e3324;fc9642a;Ye0a23c;Vfff1dc;mrgba(120, 112, 104, 0.55);G7dff9b;trgba(125, 255, 155, 0.38);Nff6bd6;urgba(255, 107, 214, 0.38);Weffff3;Z232120;z756f69;A3d8bff;Ed6e8ff;C2753a8;irgba(80, 150, 255, 0.78);Irgba(80, 150, 255, 0.32);Lff3b30;Hffd6d2;xb3312a;jrgba(255, 80, 60, 0.78);Jrgba(255, 80, 60, 0.32);Pd87e64;Mded6cc;Rff3b4f;ac6d9f7;v788eac;K9b72f2;S3f7f5c'
);

const PALETTE_RAW =
  'clawd:1:#d97757;sbf684c;o141413;Od97757;qe8a88e;Qf1cbbb|' +
  'cat:1:#947fd6;s735eb5;o141413;ka89fc4;B6a8fd6;O947fd6;qb6a7e6;Qd9cff6|' +
  'dragon:1:#d7dfef;s95a1c2;o1e1936;Oc6cce6;qbfbde6;Qe2e1f7;Uedf1fc;Ta3a5d6;X818ab2|' +
  'whale:1:#4e6fff;s3450cf;o141413;O4e6fff;q86a2ff;Qc7d6ff;Ue5f0ff;Ta8cbff;X38bdf8|' +
  'cowboy:0:#d97757;sbf684c;o141413;H8b5e3c;Ra6744e;hrgba(20, 20, 19, 0.18)|' +
  'shades:0:#e0896b;sc16f53;o141413;G141413;g6d778a;wffffff;hrgba(20, 20, 19, 0.18)|' +
  'wizard:0:#8a74cf;s6a56aa;o141413;M5c4b9e;ye8b64a;bcfe3ee;hrgba(20, 20, 19, 0.18)';

const palettesObj = {};
for (const row of PALETTE_RAW.split('|')) {
  const [name, shareFlag, spec] = row.split(':');
  palettesObj[name] = decodePalette(spec, shareFlag === '1' ? SHARED_PROP_PALETTE : null);
}
palettesObj.crab = palettesObj.clawd;
export const PALETTES = Object.freeze(palettesObj);

export const RIM_PALS = Object.freeze(
  Object.fromEntries(
    'default:164,208,255;155,114,203;37,99,235;124,58,237|warm:255,220,176;240,163,126;194,89,52;217,119,6|cobalt:148,228,255;66,133,244;29,78,216;2,132,199|iris:221,214,254;165,138,248;91,33,182;139,92,246|amber:253,230,138;242,184,75;180,83,9;245,158,11|mono:236,242,248;148,163,184;51,65,85;100,116,139'
      .split('|')
      .map((entry) => {
        const [key, val] = entry.split(':');
        return [key, Object.freeze(val.split(';'))];
      })
  )
);

const makeFrame = (rows, ox = 0, oy = 0, extra = null) =>
  extra ? { rows, ox, oy, ...extra } : { rows, ox, oy };

export function mirrorFrame(frame, partW = 16) {
  const w = max(1, ...frame.rows.map((r) => r.length));
  const rows = frame.rows.map((r) => r.padEnd(w, '.').split('').reverse().join(''));
  return makeFrame(rows, partW - (frame.ox + w), frame.oy, frame.grounded ? { grounded: true } : null);
}

export function recolorFrame(frame, colorMap) {
  return {
    ...frame,
    rows: frame.rows.map((r) => r.replace(/./g, (ch) => colorMap[ch] || ch)),
  };
}

const SPRITE_ATLAS_RAW =
  'c.shadow!w12=2,10,g:12h;w14=1,10,g:14h;w10=3,10,g:10h|c.body!stand=2,0:12#*8;tall=2,-1:12#*9;squash=1,2:.12s./14#*6;squash2=1,4:.12s./14#*4;flat=2,7:12s/12#*2;turnL=2,0:11#s*8;turnR=~turnL;leanR=2,0:.12#*4/12#.*4;leanL=~leanR;peek=2,2:12#*6|c.eyes!open=4,2:o6.o*2;openL=@open,3,2;openR=@open,5,2;half=4,3:o6.o;shut=3,3:oo6.oo;happy=3,2:.o6.o./o.o4.o.o;squint=4,2:o6.o/.o4.o./o6.o;wide=3,2:oo6.oo*2;peekOpen=@open,4,4;peekHalf=@half,4,5;flatEyes=4,8:oo4.oo;blink=3,3:ss6.ss;upL=@open,3,1;up=@open,4,1;upR=@open,5,1|c.mouth!small=6,5:.ss.;yawn=6,5:4s/.ss.|c.legs!stand=2,8:.#.#4.#.#.*2;crouch=2,9:.#.#4.#.#.;tuck=2,8:..#.#..#.#..*2;walkA=2,8:.#.s4.#.s./.#6.#3.;walkB=~walkA;dangle=2,8:.#.#4.#.#./.#.#8.*2;dangle2=~dangle;flailA=2,8:#3.#..#3.#/#10.#;flailB=2,8:..#.#..#.#../4.#..#4.;flailC=2,8:#..#4.#..#/3.#4.#..#|c.clawL!stub=0,5:##*2;front=0,5:ss*2;up=0,-2:##*2/#.;peekGrip=1,7:ss;flatLeft=@peekGrip,0,8;open=0,4:##/.#/##|c.clawR!stub=14,5:##*2;front=14,5:ss*2;up=14,-2:##*2/.#;low=14,8:3#*2;reach1=14,4:3.##/5#;write1=@front,13,6;write2=@front;peekGrip=13,7:ss;flatRight=@peekGrip,14,8;open=14,4:##/#./##;waveOut=14,-1:.##*2/#..|k.ears!stand=2,-1:#10.#/##8.##;nod=@stand,2,0;loaf=@stand,2,2;airplane=0,0:##12.##/3#10.3#;peek=@stand,2,1;flat=1,6:#12.#;twitchL=2,-1:11.#/##8.##;twitchR=~twitchL|k.body!stand=2,1:12#*7;loaf=1,4:.12s./14#*5;stretch=2,0:s11#/12#*2/.11#*2/..10#/12#*2;turnL=2,1:11#s*7;turnR=~turnL;leanR=2,1:.12#*4/12#.*3;leanL=~leanR|k.eyes!loafShut=3,6:oo6.oo;loafHalf=4,6:o6.o|k.paws!none=0,0:;groom1=12,4:ss*2;groom2=@groom1,12,3;cheer=0,2:#14.#*2;up=0,-1:##12.##*2;peekGrip=1,7:ss10.ss;write1=@groom1,13,5;write2=@groom1,14,6;upR=14,0:##*2|' +
  'k.tail!up=14,3:.s/.#*2/##;sway=14,3:.#*2/s#/#.;curl=14,4:##/.#/s#;loaf=14,6:.#*2/s#;puff=14,2:.#/##*2/s#/#.|' +
  'd.ears!stand=1,-1:.T12.T./..XT8.TX..;nod=@stand,1,0;loaf=@stand,1,0;airplane=1,-1:T14.T/.XT10.TX.;peek=@stand,1,1;flat=1,6:.T12.T.;twitchL=1,-1:.E12.T./..XT8.TX..;twitchR=~twitchL,1,-1|' +
  'd.body!stand=2,1:12#*4/3#6U3#/3#6q3#/3#6U3#;squash=1,2:.12s./14#*2/4#6U4#/4#6q4#/4#6U4#;loaf=@squash;stretch=2,0:s11#/12#*2/.11#*2/..3#6U#/3#6q3#/3#6U3#;flat=2,7:12s/12#/3#6U3#;turnL=2,1:11#s*4/##6U3#s/##6q3#s/##6U3#s;turnR=~turnL;leanR=2,1:.12#*4/3#6U3#./3#6q3#./3#6U3#.;leanL=~leanR;peek=2,2:12#*4/3#6U3#/3#6q3#|' +
  'd.legs!stand=2,8:.##6.##.*2;crouch=2,9:.##6.##.;tuck=2,8:..##4.##..*2;walkA=2,8:.##6.ss./.##9.;walkB=~walkA;dangle=2,8:.##6.##./.##9.*2;dangle2=~dangle;flailA=2,8:##8.##*2;flailB=2,8:..##4.##../3.##..##3.;flailC=2,8:##..##4.##/3.##4.##.|' +
  'd.paws!none=0,2:X14.X/Xq12.qX/.X12.X.;cheer=0,0:X14.X/Xq12.qX/.XX10.XX.;up=-1,1:XX14.XX/Xqq12.qqX/.XX12.XX.;upR=0,0:14.XX/13.qX/13.X.;groom1=0,2:X14.X/Xq11.ss/.X11.ss;groom2=@groom1,0,1;write1=0,3:X14./Xq11.ss/.X11.ss;write2=0,3:X14./Xq12.ss/.X12.ss;peekGrip=1,7:ss10.ss;tuck=1,4:X12.X*2|' +
  'd.tail!up=14,4:3.T/..XT/.##./##s.;sway=14,5:3.T/.##T/##s.;curl=14,6:.##T/##s.;loaf=@curl;puff=14,3:3.T/..#T/.##./##s.|' +
  'w.body!stand=2,1:.10#./12#*4/##8U##/#10U#/.#8U#./..8T..;squash=1,3:..10s../.12#./14#*2/##10U##/.#10U#./..10T..;loaf=2,4:.10s./12#*2/##8U##/#10U#/.10T.;stretch=2,0:.s9#./12#*4/##8U##/#10U#/.#8U#./..8T..;flat=2,7:.10s./12#/#10U#;turnL=2,1:.9#s./11#s*4/#8U##s/10U#s/.8U#s./..8T..;turnR=~turnL;leanR=2,1:..10#/.12#*4/.##8U##/#10U#./.#8U#../..8T..;leanL=1,1:.10#../12#.*4/##8U##./.#10U#/..#8U#./..8T..;peek=2,2:.10#./12#*4/##8T##|' +
  'w.paws!none=0,6:.s/ss;flap=0,5:ss/.s;cheer=0,4:ss12.ss/.s12.s.;up=@cheer,0,2;upR=14,4:ss/.s;groom1=0,5:.s11.ss/ss11.ss;groom2=@groom1,0,4;write1=@groom1,0,5;write2=0,6:.s12.ss/ss12.ss;peekGrip=1,7:ss10.ss;tuck=1,7:s|' +
  'w.tail!up=13,1:..#..#/..4#/3.##./..3#./.3#../##s3.;sway=13,2:3.#..#/..4#./..3#../.3#3./##s4.;curl=13,3:..#.#./..3#./.3#../##s3.;loaf=13,5:..#.#./.3#../##s3.;puff=13,0:..#..#/..4#/..3#./.3#../3#3./##s3.|' +
  'p!dragonFlame0=14,4:.f./YVf/.f.;dragonFlame1=14,3:..fF./.YVfF/VYYfF/.fF..;dragonFlame2=14,3:3.fF./.fYVfF/VYYfF./..fF..;whaleSpout0=5,-3:.B..B./..AA../..BA../..AA..;whaleSpout1=4,-5:.B4.B./B.A..A.B/..AB.BA./3.AA3./3.BA3./3.AA3.;whaleSpout2=3,-5:..B4.B../.A6.A./B3.BB3.B/4.AA4./.B..BA..B./4.AA4.;quill1=15,3:..B/.B./k..;quill2=@quill1,16,4;sheet=12,8:6c/ckk3c/6g;mug=13,4:..4D/3DbwD/D.DbbD/3DbbD/..4D;cloth1=13,2:cw../w3c/.cwc/..c.;cloth2=14,3:..cw/3cw/.cwc/..c.;bowl=12,7:5w/DBwBD/.3D.;bowlEmpty=12,8:D3gD/.3D.;chop1=12,4:3.n/..n./.n../n3.;chop2=12,3:3.n/..n./.n../w3.;fishDish=11,7:.PPsPP./7D/.5D.;fishBone=11,7:.M.M.M./7D/.5D.;envS=12,5:6d/ddwwdd/dwddwd/d4wd/6d;envSOpen=12,4:..dd../.dwwd./6d/d4wd*2/6d;letter=14,1:7d/d5cd/d3gccd/d5cd/d4gcd/d5cd/dggccrd/7d;seed=15,8,g:On/nO;p1=16,7,g:O/l*2;p2=16,6,g:O/l*3;p3=14,5,g:..O../..l../O.l.O/.3l./..l..;p4=14,3,g:..O../O.l.O/.3l./O.l.O/.3l./..l..*2;d1=13,0,g:3.O3./O5.O/.O3.O./7./O5.O/7.*2/3.O3.;d2=13,-2,g:.q3.q./3.q3./q5.q/7./.q3.q./7./3.q3.;wilt1=14,3,g:..q../q.l.q/.3l./q.l.q/.3l./..l..*2;wilt2=14,4,g:q4./.q.q./..ll./.q.l./..ll./..l..;wilt3=15,6,g:Q.Q/.l./Ql./.l.;bfUp=13,-4:B3.B/BB.BB/.BkB./..k..;bfDn=13,-4:5.*2/BBkBB/.BkB.;bfLeftUp=@bfUp,1,-5;bfLeftDn=@bfDn,1,-5;bfRest=7,-3:..B../.BB../..k..;stickUp=14,-9:WW/GG*6;stickLT=9,-9:5.tt/WG3.tt/.GG..tt/..GG.tt/3.GGtt/4.GGt/5.GG;stickRT=~stickLT,14,-9;sirenDim=5,-4:..LL../.4x.*2/6l;sirenL=5,-4:..Lx../.HLxx./.LLxx./6l;sirenF=5,-4:..HH../.LHHL./.4L./6l;sirenR=~sirenL;beamL=-1,-7:J5./.j4./..j3./6./J3j../6./.Jjj..;beamF=4,-7:J..JJ..J/.j.jj.j.;micStand=1,4,g:6.ZZ6./6.Zz6./6.ZZ6./6.Z7.*2/5.4Z5.;micSink1=1,6,g:6.ZZ6./6.Zz6./6.ZZ6./5.4Z5.;micSink2=1,8,g:6.ZZ6./5.4Z5.;smoke=6,-4:.m./mm./.mm/.m.;iceCrystal=5,-6:..av../.aavv./3a3v/.aavv./..av..;iceCrystalHi=@iceCrystal,5,-7;laser0=16,7,g:.p./pRp/.p.;laser1=18,8,g:.R./RpR;laser2=15,8,g:pRp/.R.;blueprint=12,2:7B/B4EBB/BE3BEB/B4EBB/BE3BEB/7B;headband=1,1:.12L.L/..10H..L;goalFlame0=4,-7,g:3.Y3./..fYf../.FfYfF./FfYVYfF;goalFlame1=4,-7,g:..Y4./.fYf..Y/FfYVYf./.FfYfF.;goggles=3,0:gAAg..gAAg/gEAg..gEAg;iceCrystalSpin=6,-7:.av./aavv*2/.av.;flag0=14,-6:l4A./lAAyA./l4A./l5.*4;flag1=14,-6:l..3A/lAAyAA/l3A../l5.*4;shadesProp=3,2:4Z..4Z/ZEZZ..ZEZZ;surfboard=1,8,g:..10A../.A10EA.;waveSplash0=-3,6,g:..E./E.A./.AA.;waveSplash1=-3,6,g:E3./.EA./AA..;cloudBig=12,2:..3w../.w3Ew./5wbw/.5b.;cloudMid=13,3:.3w./wEEbw/.3b.;cubeGlow=13,3:.y.y./A3EA/AEyEA/5A;hourglass0=13,1:5n/.byb./..y../.b.b./5n;hourglass1=13,1:5n/.b.b./..y../.byb./5n;pocketWatch=12,4:..y../.ywy./ywnwy/.3y.;micHand=13,2:.ZZ./ZwZZ/.gg./..g.*2;spotlight=5,-9:..VV../.VyyV./V.yy.V;book0=12,4:5B/B3wB/BwgwB/B3wB/5B;book1=12,4:BB.BB/BwBwB/BwgwB/BwBwB/BB.BB;bulbOff=5,-8:..gg../.g..g.*2/..cc..;bulbOn=5,-9:y.yy.y/.yVVy./y4Vy/..yy../..cc..;hotCup0=12,3:.m..m./m..m../5D./D3nDD/D3nD./.3D..;hotCup1=12,3:m..m../.m..m./5D./D3nDD/D3nD./.3D..;donut0=12,4:.3p./pywpp/pp.pn/5n/.3n.;donut1=12,4:.pp../pyw../pp.pn/5n/.3n.;donut2=12,5:..p../..pn./.3n.;habCactus=0,0,g:3.P3./..lGl../l.lGl../lGlGl.l/..lGlGl/.5n./..3n..;habLamp=0,0,g:3.yy3./..lYYl../.lYVVYl./.l4Vl./..yVVy../3.zy3./3.z4./..zzy3./.l4zl.;habLantern=0,0,g:3.kk3./..k..k../..4y../.l.VV.l./.lbVVbl./.lbYYbl./.l.ff.l./..4y../.nyYYyn./.6n.;habCandle=0,0,g:3.V4./..YV4./..fVf3./..3w3./..wcc3./..wcw3./..wcc.yy/.5y.y/..nyyn..;habCampfire=0,0,g:5.V../3.Y4./..fVY3./.fYVVf../.FfVYFf./.nnFFnn./z6ez/.z4lz.;habCrystal=0,0,g:4.E3./3.EAK../.E.EAK../.AKAAK.E/.AKCAKAK/.CKCCKKC/.z3ZKKz/3Zz4Z/.6Z.;habStarjar=0,0,g:3.nn3./..bnnb../.bEIIEb./.bIVVIb./.bIAEKb./.b.EV.b./.bIiiIb./.bbEEbb./..4b..;habHourglass=0,0,g:.5n./.nbybn./..byb../3.y3./..byb../.nbybn./.5n.;habCoffee=0,0,g:..m.m3./3.m.m../..m.m3./.w3nw../.wccwcww/.wccwc.w/.wccwcww/.g4wg.;habBooks=0,0,g:..rryrr./..r3wr./.BBy4B/.B4wB./4SyySS/S6cS/8S;habVinyl=0,0,g:6.kk/..4Zk./.ZZrrZk./.ZZyZZg./.6Z./8n/3nkkyyn|s!heart=5,-7:.r.r./5r/.3r./..r..;spark=5,-8:..y..*2/5y/..y..*2;z1=10,-6:4k/..k./.k../4k;z2=12,-9:3k/.k./3k;vein=5,-7:.r.r./rr.rr/5./rr.rr/.r.r.;bang=6,-8:.r.*3/3./.r.;q=5,-9:.3k./k3.k/3.k./..k../5./..k..;note=5,-8:..kk./..k.k/..k../3k../kk3.;sweat=13,-4:.B./BbB*2/.B.;tilde=5,-7:.k3./k.k.k/3.k.;dozeZ0=@z2,12,-3;dozeZ1=@z1,13,-7;dozeZ2=14,-12:5k/3.k./..k../.k3./5k;fireSpark0=5,-8:..Y../f3.V/..f..;fireSpark1=5,-9:.V..f/..Y../f4.;fireSpark2=5,-8:f..Y./4.V/.f3.;sleepBubble0=12,4:.b./bEb/.b.;sleepBubble1=12,3:.bb./bEwb/bEEb/.bb.|m!cowboy=0,-2:5.6H5./3.10H3./..12R../..12#../..##o6#o##../16#/..12#../3.#.#4.#.#3.;shades=0,0:..12#../..4Gg##g4G../..12G../16#/..12#../3.#.#4.#.#3.;wizard=0,-3:7.MM7./6.MyMM6./5.6M5./..12M../..12#../..##o6#o##../16#/..12#../3.#.#4.#.#3.|ma.cowboy!trick=0,-2:4.6H6./..10H4./.12R3./..12#../..##o6#o##../16#/..12#../..#..#4.#..#..|ma.shades!trick=0,0:..12#../..GwGGw##GwGGw../..12G../16#/..12#../3.#.#4.#.#3.|ma.wizard!trick=0,-3:5.y10./4.yMyMM7./5.6M5./..12M../..12#../..##o6#o##../16#/..12#y./3.#.#4.#.#.y.';

export function decodeSpriteAtlas(raw) {
  const out = { c: {}, k: {}, d: {}, w: {}, p: {}, s: {}, m: {}, ma: {} };
  for (const sec of raw.split('|')) {
    const bi = sec.indexOf('!');
    const pk = sec.slice(0, bi).split('.');
    const grp = {};
    for (const item of sec.slice(bi + 1).split(';')) {
      const eq = item.indexOf('=');
      const name = item.slice(0, eq);
      const rhs = item.slice(eq + 1);
      const c0 = rhs[0];
      if (c0 === '@' || c0 === '~') {
        const [ref, ox, oy] = rhs.slice(1).split(',');
        const src = c0 === '~' ? mirrorFrame(grp[ref], 16) : grp[ref];
        grp[name] = ox !== undefined ? { ...src, ox: +ox, oy: +oy } : c0 === '~' ? src : { ...src };
        continue;
      }
      const co = rhs.indexOf(':');
      const [ox, oy, fl] = rhs.slice(0, co).split(',');
      const body = rhs.slice(co + 1);
      const rows = [];
      if (body) {
        for (const seg of body.split('/')) {
          const st = seg.indexOf('*');
          const rRaw = st >= 0 ? seg.slice(0, st) : seg;
          const count = st >= 0 ? +seg.slice(st + 1) : 1;
          const row = rRaw.replace(/(\d+)(.)/g, (_, cnt, ch) => ch.repeat(+cnt));
          for (let i = 0; i < count; i++) rows.push(row);
        }
      }
      grp[name] = fl === 'g' ? { ox: +ox, oy: +oy, grounded: true, rows } : { ox: +ox, oy: +oy, rows };
    }
    if (pk.length === 1) out[pk[0]] = grp;
    else out[pk[0]][pk[1]] = grp;
  }
  return out;
}

const ATLAS = decodeSpriteAtlas(SPRITE_ATLAS_RAW);

export const CLAWD_PARTS = ATLAS.c;

export const CAT_PARTS = {
  shadow: CLAWD_PARTS.shadow,
  ...ATLAS.k,
  mouth: CLAWD_PARTS.mouth,
  legs: CLAWD_PARTS.legs,
};
CAT_PARTS.body.squash = CLAWD_PARTS.body.squash;
CAT_PARTS.body.flat = CLAWD_PARTS.body.flat;
CAT_PARTS.body.peek = CLAWD_PARTS.body.peek;
for (const [eyeKey, eyeFrame] of Object.entries(CLAWD_PARTS.eyes)) {
  if (eyeKey === 'peekHalf') continue;
  CAT_PARTS.eyes[eyeKey] = eyeKey === 'peekOpen' || eyeKey === 'flatEyes' ? eyeFrame : { ...eyeFrame, oy: eyeFrame.oy + 1 };
}

export const DRAGON_PARTS = {
  shadow: CLAWD_PARTS.shadow,
  ...ATLAS.d,
  eyes: CAT_PARTS.eyes,
  mouth: CLAWD_PARTS.mouth,
};

export const WHALE_PARTS = {
  shadow: CLAWD_PARTS.shadow,
  ...ATLAS.w,
  ears: {},
  legs: {},
  eyes: {
    ...CAT_PARTS.eyes,
    loafShut: { ...CAT_PARTS.eyes.loafShut, oy: 5 },
    loafHalf: { ...CAT_PARTS.eyes.loafHalf, oy: 5 },
  },
  mouth: CLAWD_PARTS.mouth,
};

export const PROPS = ATLAS.p;
export const SYMS = ATLAS.s;
export const MINI_SPRITES = ATLAS.m;
export const MINI_ANIM_FRAMES = ATLAS.ma;

const MINI_BLINK_CACHE = new WeakMap();
export function miniBlinkFrame(frame) {
  let out = MINI_BLINK_CACHE.get(frame);
  if (!out) {
    out = recolorFrame(frame, { o: 's' });
    MINI_BLINK_CACHE.set(frame, out);
  }
  return out;
}

for (const id of ['cowboy', 'shades', 'wizard']) {
  const base = MINI_SPRITES[id];
  MINI_ANIM_FRAMES[id].walk = base;
  MINI_ANIM_FRAMES[id].walkA = base;
  MINI_ANIM_FRAMES[id].walkB = { ox: base.ox, oy: base.oy, rows: [...base.rows.slice(0, -1), '..s#.#....#.#s..'] };
  MINI_ANIM_FRAMES[id].blink = miniBlinkFrame(base);
}

for (const stickKey of ['stickUp', 'stickLT', 'stickRT']) {
  PROPS[`${stickKey}M`] = recolorFrame(mirrorFrame(PROPS[stickKey], 16), { G: 'N', t: 'u' });
}
PROPS.beamR = mirrorFrame(PROPS.beamL, 16);
for (const sirenKey of ['sirenDim', 'sirenL', 'sirenF', 'sirenR', 'beamL', 'beamR', 'beamF']) {
  PROPS[`${sirenKey}B`] = recolorFrame(PROPS[sirenKey], { L: 'A', H: 'E', x: 'C', j: 'i', J: 'I' });
}

// Procedural multi-tier fire frames around mascot silhouette
(() => {
  const sil = new Set();
  for (let y = 0; y <= 7; y++) for (let x = 2; x <= 13; x++) sil.add(`${x},${y}`);
  for (let y = 5; y <= 6; y++) for (const x of [0, 1, 14, 15]) sil.add(`${x},${y}`);
  for (let y = 8; y <= 9; y++) for (const x of [3, 5, 10, 12]) sil.add(`${x},${y}`);
  const isGlow = (x, y) =>
    y <= 9 && !sil.has(`${x},${y}`) && [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => sil.has(`${x + dx},${y + dy}`)));
  const X0 = -3;
  const W = 22;
  const TONGUES = [
    [[-1, 15, 3, 3, 1], [3, 2, 3, 3, 0], [7, 10, 2, 3, -1.5], [11, 4, 3, 3, 0], [16, 14, 3, 3, -0.5]],
    [[-1, 14, 3, 3, 1.5], [3, 3, 3, 3, 0], [7, 11, 3, 2, -2], [11, 3, 3, 3, 0], [16, 15, 3, 3, -1]],
  ];
  const baseRow = (x) => (x >= 2 && x <= 13 ? 0 : x >= 0 && x <= 15 ? 5 : 8);
  const buildFire = (scale, frame) => {
    const tips = TONGUES[frame % 2].map(([cx, h, sl, sr, lean], idx) => {
      const by = baseRow(cx);
      return { cx, by, ty: by - round(h * scale), sl, sr, h, sw: lean + 2.4 * sin((frame * PI) / 2 + idx * 1.3) };
    });
    const heat = (x, y) =>
      max(-1, ...tips.map(({ cx, by, ty, sl, sr, sw }) => {
        const rel = max(0, min(1, (by - y) / max(1, by - ty)));
        const center = cx + sw * rel * rel;
        return y - ty - (x < center ? sl : sr) * abs(x - center);
      }));
    const embers = new Set();
    tips.forEach(({ cx, ty, h, sw }, idx) => {
      if (idx % 3 === frame % 3 && h * scale >= 4) embers.add(`${round(cx + sw + (idx % 2 ? 1 : -1))},${ty - 2}`);
    });
    let y0 = 0;
    for (let y = -16; y <= 9; y++) {
      for (let i = 0; i < W; i++) {
        if (heat(X0 + i, y) >= 0 || embers.has(`${X0 + i},${y}`)) y0 = min(y0, y);
      }
    }
    const cells = [];
    for (let y = y0 - 1; y <= 9; y++) {
      cells.push(Array.from({ length: W }, (_, i) => {
        const x = X0 + i;
        if (sil.has(`${x},${y}`)) return '.';
        if (isGlow(x, y)) return 'V';
        if (embers.has(`${x},${y}`)) return 'f';
        const energy = heat(x, y);
        return energy < 0 ? '.' : energy < 1 ? 'F' : energy < 4 ? 'f' : 'Y';
      }).join(''));
    }
    return makeFrame(cells, X0, y0 - 1, { grounded: true });
  };
  for (const [lv, scale] of [[1, 0.35], [2, 0.7], [3, 1.05]]) {
    for (let f = 0; f < 4; f++) PROPS[`fire${lv}${f}`] = buildFire(scale, f);
  }
})();

// Canonical semantic aliases for prop & symbol lookups
PROPS.iceCrystalSpin0 = PROPS.iceCrystal;
PROPS.iceCrystalSpin1 = PROPS.iceCrystalSpin;
PROPS.iceCrystalSpin2 = PROPS.iceCrystalHi;
PROPS.coffee0 = PROPS.hotCup0;
PROPS.coffee1 = PROPS.hotCup1;
PROPS.rag1 = PROPS.cloth1;
PROPS.rag2 = PROPS.cloth2;
PROPS.letterClosed = PROPS.envS;
PROPS.letterOpen = PROPS.envSOpen;
PROPS.glowStickL = PROPS.stickLT;
PROPS.glowStickR = PROPS.stickRTM;
PROPS.sirenBeam = PROPS.beamF;

SYMS.fireSpark = SYMS.fireSpark0;
SYMS.laser0 = PROPS.laser0;
SYMS.laser1 = PROPS.laser1;
SYMS.laser2 = PROPS.laser2;
SYMS.bf1 = PROPS.bfUp;
SYMS.bf2 = PROPS.bfDn;

export const RIGID_LAYERS = new WeakSet();
export const SYM_LAYERS = new WeakSet();
for (const layer of Object.values(PROPS)) {
  if (layer && typeof layer === 'object') RIGID_LAYERS.add(layer);
}
for (const layer of Object.values(SYMS)) {
  if (layer && typeof layer === 'object') {
    RIGID_LAYERS.add(layer);
    SYM_LAYERS.add(layer);
  }
}

const SHIFT_CACHE = new WeakMap();
export function shiftFrame(frame, dx, dy) {
  if (!frame || (!dx && !dy)) return frame;
  let bucket = SHIFT_CACHE.get(frame);
  if (!bucket) {
    bucket = new Map();
    SHIFT_CACHE.set(frame, bucket);
  }
  const key = `${dx},${dy}`;
  let out = bucket.get(key);
  if (!out) {
    out = { ...frame, ox: frame.ox + dx, oy: frame.oy + dy };
    bucket.set(key, out);
    if (RIGID_LAYERS.has(frame)) RIGID_LAYERS.add(out);
    if (SYM_LAYERS.has(frame)) SYM_LAYERS.add(out);
  }
  return out;
}

export function resolveClawdStandGrid() {
  const grid = Array.from({ length: 10 }, () => Array(16).fill('.'));
  const paint = (part) => {
    part.rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx];
        if (ch !== '.' && ch !== ' ') {
          const x = part.ox + rx;
          const y = part.oy + ry;
          if (y >= 0 && y < 10 && x >= 0 && x < 16) grid[y][x] = ch;
        }
      }
    });
  };
  paint(CLAWD_PARTS.legs.stand);
  paint(CLAWD_PARTS.body.stand);
  paint(CLAWD_PARTS.eyes.open);
  paint(CLAWD_PARTS.clawL.stub);
  paint(CLAWD_PARTS.clawR.stub);
  return grid.map((r) => r.join(''));
}

export function compositeGrid(layers) {
  if (!Array.isArray(layers) || layers.length === 0) return null;
  const scan = (fn) => {
    for (const part of layers) {
      if (!part?.rows) continue;
      part.rows.forEach((row, ry) => {
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx];
          if (ch !== '.' && ch !== ' ') fn(part.ox + rx, part.oy + ry, ch);
        }
      });
    }
  };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  scan((x, y) => {
    minX = min(minX, x);
    maxX = max(maxX, x);
    minY = min(minY, y);
    maxY = max(maxY, y);
  });
  if (minX === Infinity) return null;
  const W = maxX - minX + 1;
  const H = maxY - minY + 1;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  scan((x, y, ch) => {
    g[y - minY][x - minX] = ch;
  });
  return { g, minX, minY, W, H };
}

function pickSeams(lines, count, remove, protectTail) {
  const n = lines.length;
  if (!count || n < 3) return new Set();
  const center = (n - 1) / 2;
  const candidates = [];
  for (let i = 0; i < n; i++) {
    const line = lines[i];
    const blank = !/[^.]/.test(line);
    const pure = !blank && /^[#.]+$/.test(line);
    const same = (i > 0 && lines[i - 1] === line) || (i < n - 1 && lines[i + 1] === line);
    let score = abs(i - center) + (pure ? 0 : same ? 2 : 20);
    if (blank) score += 40;
    if (protectTail && i >= n - protectTail) score += 30;
    if (i === 0 || i === n - 1) score += 8;
    candidates.push({ i, score, pure });
  }
  candidates.sort((a, b) => a.score - b.score || a.i - b.i);
  const chosen = new Set();
  const limit = min(count, n - 2);
  for (const cand of candidates) {
    if (chosen.size >= limit) break;
    if (remove && !cand.pure) {
      const ok = (j) => j >= 0 && j < n && !chosen.has(j) && lines[j] === lines[cand.i];
      if (!ok(cand.i - 1) && !ok(cand.i + 1)) continue;
    }
    chosen.add(cand.i);
  }
  for (const cand of candidates) {
    if (chosen.size >= limit) break;
    chosen.add(cand.i);
  }
  return chosen;
}

function buildSeamMap(n, removeSet, dupSet) {
  const map = [];
  for (let i = 0; i < n; i++) {
    if (removeSet.has(i)) continue;
    map.push(i);
    if (dupSet.has(i)) map.push(i);
  }
  return map;
}

/**
 * Integer-grid seam-aware squash-and-stretch.
 * Accepts either integer grid deltas (e.g. sqW=2, sqH=-1) OR positive float scale pairs
 * (e.g. flat [1.6, 0.52], squash [1.2, 0.8], stretch [0.86, 1.18]), keeping horizontal center
 * and grounded bottom feet strictly anchored on integer pixel cells.
 */
export function squashLayersToGrid(bodyLayers, sqW = 0, sqH = 0) {
  if (!Array.isArray(bodyLayers) || bodyLayers.length === 0) return null;
  const groundedLayers = [];
  const elasticInput = [];
  const rigidLayers = [];
  for (const layer of bodyLayers) {
    if (!layer) continue;
    if (layer.grounded) groundedLayers.push(layer);
    else if (RIGID_LAYERS.has(layer)) rigidLayers.push(layer);
    else elasticInput.push(layer);
  }
  const targetBody = elasticInput.length > 0 ? elasticInput : bodyLayers;
  const comp = compositeGrid(targetBody);
  if (!comp) return null;
  const { g, minX, minY, W, H } = comp;
  const isScalePair =
    typeof sqW === 'number' &&
    typeof sqH === 'number' &&
    sqW > 0.15 &&
    sqH > 0.15 &&
    sqW < 4 &&
    sqH < 4 &&
    (!Number.isInteger(sqW) || !Number.isInteger(sqH));
  const rawDw = isScalePair ? round(W * (sqW - 1)) : round(sqW || 0);
  const rawDh = isScalePair ? round(H * (sqH - 1)) : round(sqH || 0);
  const dw = max(-(W - 2), rawDw);
  const dh = max(-(H - 2), rawDh);
  const rowsStr = g.map((r) => r.join(''));
  const colsStr = Array.from({ length: W }, (_, x) => g.map((r) => r[x]).join(''));
  const colPick = pickSeams(colsStr, abs(dw), dw < 0, 0);
  const rowPick = pickSeams(rowsStr, abs(dh), dh < 0, 2);
  const colMap = buildSeamMap(W, dw < 0 ? colPick : new Set(), dw > 0 ? colPick : new Set());
  const rowMap = buildSeamMap(H, dh < 0 ? rowPick : new Set(), dh > 0 ? rowPick : new Set());
  const newW = colMap.length;
  const newH = rowMap.length;
  const left = minX + round((W - newW) / 2);
  const top = minY + (H - newH);
  const rows = rowMap.map((ry) => colMap.map((cx) => g[ry][cx]).join(''));

  const targetOf = (map, src, n) => {
    for (let s = src; s < n; s++) {
      const t = map.indexOf(s);
      if (t >= 0) return t;
    }
    return map.length;
  };
  const shiftY = (y) => {
    if (y > minY + H - 1) return 0;
    const src = max(0, y - minY);
    return top + targetOf(rowMap, src, H) - (minY + src);
  };
  const shiftX = (x) => {
    const src = clamp(x - minX, 0, W - 1);
    return left + targetOf(colMap, src, W) - (minX + src);
  };

  const layer = { rows, ox: left, oy: top };
  const shiftedRigid = rigidLayers.map((r) => {
    const rw = max(1, ...r.rows.map((row) => row.length));
    const dx = round((shiftX(r.ox) + shiftX(r.ox + rw - 1)) / 2);
    const dy = shiftY(r.oy + r.rows.length - 1);
    return shiftFrame(r, dx, dy);
  });

  return {
    layer,
    layers: [...groundedLayers, layer, ...shiftedRigid],
    shiftX,
    shiftY,
    sqW: dw,
    sqH: dh,
  };
}

export const CHROMA_HEX = Object.freeze(['#4285F4', '#9B72CB', '#EA4335', '#FBBC04', '#5CC6FC']);
const CHROMA_STOPS = CHROMA_HEX.map((h) => [0, 2, 4].map((o) => parseInt(h.slice(o + 1, o + 3), 16)));
const CHROMA_CACHE = Object.create(null);

export function evalChromaColorAt(gx, gy, phase = 0, isShadow = false) {
  const sum = gx + gy;
  const pNorm = ((phase % 1) + 1) % 1;
  const pStep = round(pNorm * 12);
  const cacheable = Number.isInteger(sum) && sum >= -64 && sum <= 128 && abs(pNorm * 12 - pStep) < 1e-5;
  let cKey = 0;
  if (cacheable) {
    cKey = ((pStep % 12) << 9) | ((sum + 64) << 1) | (isShadow ? 1 : 0);
    const hit = CHROMA_CACHE[cKey];
    if (hit) return hit;
  }
  const raw = (sum * 0.068 - (cacheable ? (pStep % 12) / 12 : phase)) % 1;
  const u = (raw < 0 ? raw + 1 : raw) * CHROMA_STOPS.length;
  const i0 = floor(u) % CHROMA_STOPS.length;
  const i1 = (i0 + 1) % CHROMA_STOPS.length;
  const t = u - floor(u);
  const s = t * t * (3 - 2 * t);
  const c0 = CHROMA_STOPS[i0];
  const c1 = CHROMA_STOPS[i1];
  let r = c0[0] + (c1[0] - c0[0]) * s;
  let g = c0[1] + (c1[1] - c0[1]) * s;
  let b = c0[2] + (c1[2] - c0[2]) * s;
  if (isShadow) {
    r = r * 0.68 + 18 * 0.14;
    g = g * 0.68 + 22 * 0.14;
    b = b * 0.72 + 40 * 0.14;
  }
  const toHex = (v) => clamp(round(v), 0, 255).toString(16).padStart(2, '0');
  const out = `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  if (cacheable) CHROMA_CACHE[cKey] = out;
  return out;
}

export function drawLayerSet(ctx, oxGrid, oyGrid, pxSize, palette, layers, colorResolver = null, dpr = 0) {
  let lastFill = '';
  const m = isFn(ctx?.getTransform) ? ctx.getTransform() : null;
  const ax = !!(m && !m.b && !m.c && m.a && m.d);
  const d0 = dpr > 0 && dpr % 1 ? dpr : 0;
  const axis = (s, t) => (m ? (ax && (s % 1 || t % 1) ? s : 0) : d0);
  const sx = axis(m?.a, m?.e);
  const sy = axis(m?.d, m?.f);
  const ex = ax ? m.e : 0;
  const ey = ax ? m.f : 0;
  const snap = (v, s, e) => (s ? (round(v * s + e) - e) / s : v);
  for (const part of layers) {
    if (!part || !part.rows || !part.rows.length) continue;
    for (let ry = 0; ry < part.rows.length; ry++) {
      const row = part.rows[ry];
      const py = (oyGrid + part.oy + ry) * pxSize;
      const gy = part.oy + ry;
      const y0 = snap(py, sy, ey);
      const rh = sy ? snap(py + pxSize, sy, ey) - y0 : pxSize;
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx];
        if (ch === '.' || ch === ' ') continue;
        const gx = part.ox + rx;
        const color = colorResolver ? colorResolver(ch, gx, gy, palette) : palette[ch];
        if (!color) continue;
        let run = 1;
        while (rx + run < row.length) {
          const nc = row[rx + run];
          if (nc === '.' || nc === ' ') break;
          if ((colorResolver ? colorResolver(nc, gx + run, gy, palette) : palette[nc]) !== color) break;
          run++;
        }
        if (color !== lastFill) ctx.fillStyle = lastFill = color;
        const x0 = snap((oxGrid + gx) * pxSize, sx, ex);
        const rw = sx ? snap((oxGrid + gx + run) * pxSize, sx, ex) - x0 : pxSize * run;
        ctx.fillRect(x0, y0, rw, rh);
        rx += run - 1;
      }
    }
  }
}

export function renderPixelLayers(canvas, dpr, oxGrid, oyGrid, pxSize, palette, layers, options = {}) {
  const ctx = options.ctx || canvas?._ctx || (canvas ? (canvas._ctx = canvas.getContext('2d')) : null);
  if (!ctx) return;
  const cssW = canvas.width / dpr;
  const cssH = canvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.imageSmoothingEnabled = false;

  const mirror = !!options.mirror;
  const rTy = round(Number(options.tyPx || 0) / pxSize) * pxSize;
  const tyPx = dpr > 0 && dpr % 1 ? round(rTy * dpr) / dpr : rTy;
  const rotDeg = Number(options.rotDeg || 0);
  const clipBottomY = options.clipBottomY;
  const sqW = options.sqW !== undefined ? options.sqW : round(16 * (Number(options.sxScale || 1) - 1));
  const sqH = options.sqH !== undefined ? options.sqH : round(10 * (Number(options.syScale || 1) - 1));
  const anchorX = (oxGrid + 8) * pxSize;
  const anchorY = (oyGrid + 10) * pxSize;

  const groundedLayers = [];
  const bodyLayers = [];
  const rigidLayers = [];
  for (const layer of layers) {
    if (!layer) continue;
    if (layer.grounded) groundedLayers.push(layer);
    else if (RIGID_LAYERS.has(layer)) rigidLayers.push(layer);
    else bodyLayers.push(layer);
  }

  let elasticLayers = null;
  const hasSquash = (sqW !== 0 && sqW !== 1) || (sqH !== 0 && sqH !== 1) || (sqW === 1 && sqH !== 1) || (sqH === 1 && sqW !== 1);
  if ((options.sqW !== undefined ? (sqW || sqH) : hasSquash) && bodyLayers.length) {
    const sq = squashLayersToGrid(bodyLayers, sqW, sqH);
    if (sq) {
      elasticLayers = [sq.layer];
      for (const r of rigidLayers) {
        const w = max(1, ...r.rows.map((row) => row.length));
        const dx = round((sq.shiftX(r.ox) + sq.shiftX(r.ox + w - 1)) / 2);
        const dy = sq.shiftY(r.oy + r.rows.length - 1);
        elasticLayers.push(shiftFrame(r, dx, dy));
      }
    }
  }
  if (!elasticLayers) elasticLayers = [...bodyLayers, ...rigidLayers];

  ctx.save();
  if (typeof clipBottomY === 'number' && isFn(ctx.clip)) {
    ctx.beginPath();
    if (isFn(ctx.rect)) ctx.rect(0, 0, cssW, clipBottomY);
    ctx.clip();
  }
  const flipX = (c) => { c.translate(anchorX, 0); c.scale(-1, 1); c.translate(-anchorX, 0); };
  const res = options.colorResolver || null;
  const draw = (c, ls, cr = res) => drawLayerSet(c, oxGrid, oyGrid, pxSize, palette, ls, cr, dpr);
  if (groundedLayers.length) {
    ctx.save();
    if (mirror) flipX(ctx);
    draw(ctx, groundedLayers, null);
    ctx.restore();
  }
  const paintElastic = (c2) => {
    c2.save();
    c2.translate(0, tyPx);
    if (mirror) {
      const flipSet = [];
      const symSet = [];
      for (const l of elasticLayers) (SYM_LAYERS.has(l) ? symSet : flipSet).push(l);
      c2.save();
      flipX(c2);
      draw(c2, flipSet);
      if (isFn(options.overlayPainter)) options.overlayPainter(c2, oxGrid, oyGrid, pxSize);
      c2.restore();
      if (symSet.length) {
        draw(c2, symSet.map((s) => ({ ...s, ox: 16 - (s.ox + max(1, ...s.rows.map((r) => r.length))) })));
      }
    } else {
      draw(c2, elasticLayers);
      if (isFn(options.overlayPainter)) options.overlayPainter(c2, oxGrid, oyGrid, pxSize);
    }
    if (isFn(options.rimPainter)) options.rimPainter(c2, cssW, oxGrid, oyGrid, pxSize);
    c2.restore();
  };
  if (!rotDeg) {
    paintElastic(ctx);
  } else {
    ctx.translate(anchorX, anchorY);
    ctx.rotate((rotDeg * PI) / 180);
    ctx.translate(-anchorX, -anchorY);
    paintElastic(ctx);
  }
  ctx.restore();
}
