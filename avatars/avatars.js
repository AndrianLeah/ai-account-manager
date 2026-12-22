// Draws the account avatars in the open VectorCraft document: one 100 x 100 artboard each, 8 per
// row, 150 apart. The artboard's colour is the one the avatar comes with; its name is the file name.
// The characters share ink, line widths and calm faces; the abstract ones use only ink and cream,
// so that they go with every colour.

var INK = '#2b2320', CREAM = '#fcf4e8', WHITE = '#ffffff', PINK = '#eea38c';
var RED = '#cf5a4a', ORANGE = '#e8894a', YELLOW = '#f6cf5f', GOLD = '#e9ae45', NAVY = '#3d4a66', BROWN = '#8f5c3f';
var PEACH = '#f3c9ae', TAN = '#c98d66';
var CLAY = '#e08d6f', BLUE = '#7fadd9', GREEN = '#93ab74', MAUVE = '#c792b2', SAND = '#ddb26a', TEAL = '#6fb5ae', LILAC = '#a59ddb', CORAL = '#db8279';

var ox = 0, oy = 0, parts = [], names = [];

// Moves absolute (upper case) coordinates onto the current artboard.
function place(d) {
  var tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g), out = [], cmd = 'M', n = 0;
  for (var i = 0; i < tokens.length; i++) {
    var t = tokens[i];
    if (/[A-Za-z]/.test(t)) { cmd = t; n = 0; out.push(t); continue; }
    var v = parseFloat(t), shift = 0;
    if (cmd === cmd.toUpperCase()) {
      if (cmd === 'H') shift = ox;
      else if (cmd === 'V') shift = oy;
      else if (cmd === 'A') shift = n % 7 === 5 ? ox : n % 7 === 6 ? oy : 0;
      else shift = n % 2 ? oy : ox;
    }
    out.push(String(Math.round((v + shift) * 1000) / 1000)); n++;
  }
  return out.join(' ');
}
function add(d) { var id = vc.run('path.create', { d: place(d) }).id; parts.push(id); return id; }
function fill(d, colour) {
  var id = add(d);
  vc.run('paint.setFill', { ids: [id], objectOnly: true, color: colour });
  vc.run('paint.setStroke', { ids: [id], objectOnly: true, none: true });
}
function line(d, width, colour) {
  var id = add(d);
  vc.run('paint.setFill', { ids: [id], objectOnly: true, none: true });
  vc.run('paint.setStroke', { ids: [id], objectOnly: true, color: colour || INK });
  vc.run('stroke.set', { ids: [id], objectOnly: true, weight: width || 2.8, cap: 'round', join: 'round' });
}
// A filled shape with soft corners: its outline in the same colour rounds them.
function soft(d, colour, width) {
  var id = add(d);
  vc.run('paint.setFill', { ids: [id], objectOnly: true, color: colour });
  vc.run('paint.setStroke', { ids: [id], objectOnly: true, color: colour });
  vc.run('stroke.set', { ids: [id], objectOnly: true, weight: width || 5, cap: 'round', join: 'round' });
}
function oval(x, y, rx, ry, colour, turn) {
  var a = (turn || 0) * Math.PI / 180, dx = rx * Math.cos(a), dy = rx * Math.sin(a), arc = 'A' + rx + ' ' + ry + ' ' + (turn || 0) + ' 1 0 ';
  fill('M' + (x - dx).toFixed(3) + ' ' + (y - dy).toFixed(3) + arc + (x + dx).toFixed(3) + ' ' + (y + dy).toFixed(3) + arc + (x - dx).toFixed(3) + ' ' + (y - dy).toFixed(3) + 'Z', colour);
}
function dot(x, y, r, colour) { oval(x, y, r, r, colour); }
// Draws something and its mirror image.
function both(draw) { draw(function (x) { return x; }, 1); draw(function (x) { return 100 - x; }, -1); }

function body(colour, w, top) { fill('M' + (50 - w) + ' 104V' + (top + w) + 'A' + w + ' ' + w + ' 0 0 1 ' + (50 + w) + ' ' + (top + w) + 'V104Z', colour); }
function eyes(y, dx, r) { dot(50 - dx, y, r || 3.5, INK); dot(50 + dx, y, r || 3.5, INK); }
// Half closed: the lid is in the colour of the skin around the eye.
function lids(y, dx, skin, r) {
  r = r || 4.4; eyes(y, dx, r);
  both(function (x) { var m = x(50 - dx); fill('M' + (m - r - 1) + ' ' + (y - r - 1) + 'h' + (2 * r + 2) + 'v' + (r + 0.4) + 'h-' + (2 * r + 2) + 'z', skin); line('M' + (m - r - 0.6) + ' ' + (y - 0.6) + 'h' + (2 * r + 1.2), 2.4); });
}
function brows(y, dx, tilt) { line('M' + (45.5 - dx) + ' ' + y + 'l9 ' + tilt + 'M' + (54.5 + dx) + ' ' + y + 'l-9 ' + tilt, 2.6); }
function closed(y, dx) { line('M' + (45.5 - dx) + ' ' + y + 'q4.5 4 9 0M' + (45.5 + dx) + ' ' + y + 'q4.5 4 9 0', 2.6); }
function smile(y, w, d) { w = w || 6; line('M' + (50 - w) + ' ' + y + 'q' + w + ' ' + (d || 3.6) + ' ' + 2 * w + ' 0', 2.6); }
function smirk(y, x) { line('M' + ((x || 50) - 6) + ' ' + y + 'q7 3.6 13 -2.4', 2.6); }
function muzzle(y, w) { w = w || 6; line('M50 ' + (y - 3) + 'v3q-1 3.6 -' + w + ' 2.6M50 ' + y + 'q1 3.6 ' + w + ' 2.6', 2.3); }
function whiskers(y, colour) { line('M22 ' + y + 'l-9 -2M22 ' + (y + 6) + 'l-9 2M78 ' + y + 'l9 -2M78 ' + (y + 6) + 'l9 2', 1.8, colour); }
function star4(x, y, r, colour) { fill('M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z', colour); }


function avatar(name, colour, draw) {
  var i = names.length;
  ox = (i % 8) * 150; oy = Math.floor(i / 8) * 150; parts = [];
  if (i) vc.run('artboard.new', { x: ox, y: oy, width: 100, height: 100, name: name, color: colour });
  else vc.run('artboard.setProps', { index: 0, x: 0, y: 0, width: 100, height: 100, name: name, color: colour });
  draw();
  var group = vc.run('object.group', { ids: parts }).id;
  vc.run('object.setProps', { ids: [group], name: name });
  names.push(name);
}
var character = avatar, abstract = avatar;

character('wolf', CLAY, function () {
  soft('M12 104L16 80L10 71L17 62L15 20Q15 15 20 18L38 36H62L80 18Q85 15 85 20L83 62L90 71L84 80L88 104Z', '#5f6a7d', 3);
  fill('M22 28l2 16 11 -8zM78 28l-2 16 -11 -8z', '#3c4454'); fill('M15 74Q36 70 43 56L50 64L57 56Q64 70 85 74L88 104H12Z', '#dfe3e8');
  eyes(59, 16, 3.4); brows(51, 15, 4.5); oval(50, 80, 6, 4.4, INK); muzzle(88, 7);
});
character('cat', BLUE, function () {
  fill('M17 104V44l3 -20c1 -5 5 -6 9 -3l13 11h16l13 -11c4 -3 8 -2 9 3l3 20V104Z', '#3d3a44'); fill('M24 37l2 -10 9 8zM76 37l-2 -10 -9 8z', '#6c6470');
  oval(36, 58, 7.4, 6.4, '#e9d27a'); oval(64, 58, 7.4, 6.4, '#e9d27a'); oval(36, 58, 2, 5.4, INK); oval(64, 58, 2, 5.4, INK);
  fill('M27 50h18v4.6h-18zM55 50h18v4.6h-18z', '#3d3a44'); fill('M46.5 69h7l-3.5 4z', PINK); line('M50 72v3q-1 3.6 -6 2.6M50 75q1 3.6 6 2.6', 2.2, '#b9b3bd'); whiskers(69, '#b9b3bd');
});
character('robot', GREEN, function () {
  line('M50 36V22', 3.4, CREAM); dot(50, 19, 5, RED);
  fill('M11 57a5 5 0 0 1 10 0v10a5 5 0 0 1 -10 0zM79 57a5 5 0 0 1 10 0v10a5 5 0 0 1 -10 0z', '#6b7754');
  fill('M18 51a17 17 0 0 1 17 -17h30a17 17 0 0 1 17 17v20a17 17 0 0 1 -17 17h-30a17 17 0 0 1 -17 -17z', CREAM);
  fill('M26 56a10 10 0 0 1 10 -10h28a10 10 0 0 1 10 10v8a10 10 0 0 1 -10 10h-28a10 10 0 0 1 -10 -10z', INK);
  line('M37 60h7M56 60h7', 4.6, '#a9c488'); line('M42 81h16', 2.4, '#c9bda9'); fill('M30 104q0 -11 10 -11h20q10 0 10 11z', CREAM);
});
character('fox', TEAL, function () {
  soft('M15 104V56L19 23Q20 18 24 21L43 35H57L76 21Q80 18 81 23L85 56V104Z', ORANGE, 4); fill('M24 30l2 13 9 -8zM76 30l-2 13 -9 -8z', '#6d3f2c');
  fill('M13 68Q36 66 50 88Q64 66 87 68V104H13Z', CREAM); lids(61, 16, ORANGE); oval(50, 84, 5.4, 4, INK); muzzle(91, 6);
});
character('ghost', MAUVE, function () {
  fill('M20 84V48a30 30 0 0 1 60 0v36c0 5 -5 6 -8 2 -3 -4 -7 -4 -10 0 -3 5 -7 5 -10 1 -1 -2 -3 -2 -4 0 -3 4 -7 4 -10 -1 -3 -4 -7 -4 -10 0 -3 4 -8 3 -8 -2z', CREAM);
  oval(40, 50, 4.2, 6.2, INK); oval(60, 50, 4.2, 6.2, INK); oval(50, 64, 3, 3.6, INK);
});
character('sun', SAND, function () {
  for (var a = 0; a < 360; a += 30) {
    var r = a * Math.PI / 180, p = function (x, y) { return (50 + x * Math.cos(r) - y * Math.sin(r)).toFixed(3) + ' ' + (53 + x * Math.sin(r) + y * Math.cos(r)).toFixed(3); };
    fill('M' + p(0, a % 60 ? -41 : -46) + 'L' + p(5, -31) + 'L' + p(-5, -31) + 'Z', CREAM);
  }
  dot(50, 53, 27, CREAM); closed(51, 10); line('M50 52v8h3', 2.2, '#c99c4f'); smile(66, 5, 2.6);
});
character('bunny', LILAC, function () {
  fill('M31 52C22 36 22 12 31 9s15 20 14 38zM69 52C74 38 72 30 78 24c5 -5 14 -3 13 5 -1 9 -9 9 -12 27z', CREAM); fill('M33 43c-5 -11 -6 -26 -2 -28s8 14 8 26z', '#e3bfae');
  fill('M17 104V72a33 32 0 0 1 66 0V104Z', CREAM); eyes(66, 13, 3.2); fill('M46.5 76h7l-3.5 3.5z', '#b9705c'); muzzle(82);
  line('M46 65a9 9 0 1 0 -18 0a9 9 0 1 0 18 0M72 65a9 9 0 1 0 -18 0a9 9 0 1 0 18 0M46 64q4 -3 8 0M28 64l-10 -3M72 64l10 -3', 2.3);
});
character('cool', CORAL, function () {
  body(CREAM, 36, 30); fill('M15 59C13 32 33 21 52 24c22 2 34 14 33 35 -6 -12 -16 -17 -27 -18 2 4 2 7 1 9 -7 -7 -14 -9 -24 -7 -9 2 -16 7 -20 16z', '#6e4742');
  fill('M25 63.5a6.5 6.5 0 0 1 6.5 -6.5h8a6.5 6.5 0 0 1 6.5 6.5v1a6.5 6.5 0 0 1 -6.5 6.5h-8a6.5 6.5 0 0 1 -6.5 -6.5zM54 63.5a6.5 6.5 0 0 1 6.5 -6.5h8a6.5 6.5 0 0 1 6.5 6.5v1a6.5 6.5 0 0 1 -6.5 6.5h-8a6.5 6.5 0 0 1 -6.5 -6.5z', INK);
  line('M46 62q4 -2 8 0M25 62l-9 -2M75 62l9 -2', 2.6); line('M30 61l4 6M59 61l4 6', 1.8, '#a5a09c'); smirk(82);
});

character('panda', GREEN, function () {
  dot(23, 38, 13, INK); dot(77, 38, 13, INK); body(CREAM, 36, 30); oval(35, 63, 8, 11, INK, 25); oval(65, 63, 8, 11, INK, -25);
  line('M33 62h6M61 62h6', 2.6, CREAM); oval(50, 74, 5, 3.6, INK); muzzle(81);
});
character('whale', CORAL, function () {
  line('M50 40V27Q49 16 38 17M50 27Q51 16 62 17', 5, CREAM); fill('M6 104V76A44 36 0 0 1 94 76V104Z', '#46698f'); fill('M6 90Q50 78 94 90V104H6Z', CREAM);
  eyes(68, 27, 3.6); smile(74, 7, 3); line('M34 93v8M50 91v10M66 93v8', 2, '#dccfbd');
});
character('bee', LILAC, function () {
  oval(14, 58, 13, 20, '#e8e4f7', -28); oval(86, 58, 13, 20, '#e8e4f7', 28); line('M41 36Q38 24 31 21M59 36Q62 24 69 21', 3); dot(30, 20, 3.4, INK); dot(70, 20, 3.4, INK);
  body('#efc04e', 32, 32); fill('M18 82H82V90H18ZM18 97H82V104H18Z', INK); eyes(61, 13); brows(54, 12, 2.6); line('M45 72h10', 2.6);
});
character('frog', MAUVE, function () {
  dot(29, 42, 15, '#6f9d5c'); dot(71, 42, 15, '#6f9d5c'); fill('M8 104V78A42 34 0 0 1 92 78V104Z', '#6f9d5c'); dot(29, 41, 10, CREAM); dot(71, 41, 10, CREAM); dot(29, 43, 5, INK); dot(71, 43, 5, INK);
  fill('M18.4 41A10.6 10.6 0 0 1 39.6 41ZM60.4 41A10.6 10.6 0 0 1 81.6 41Z', '#5c874b'); line('M19 41h20M61 41h20', 2.4); dot(46, 64, 1.5, INK); dot(54, 64, 1.5, INK); line('M28 77Q50 84 72 77', 3);
});
character('moon', BLUE, function () {
  fill('M66 12A41 41 0 1 0 91 68A35 35 0 0 1 66 12Z', '#f5e3b3'); dot(34, 31, 4.5, '#e2cb91'); dot(24, 78, 3.4, '#e2cb91'); dot(60, 82, 5, '#e2cb91');
  line('M22 55q4.5 4 9 0M42 55q4.5 4 9 0', 2.6); line('M33 67q4 2.4 8 0', 2.6); star4(78, 28, 8, CREAM); star4(90, 46, 5, CREAM);
});
character('lion', TEAL, function () {
  for (var a = 0; a < 14; a++) { var r = a * Math.PI / 7; dot(+(50 + 31 * Math.cos(r)).toFixed(3), +(58 + 31 * Math.sin(r)).toFixed(3), 12, '#8f4a2c'); }
  dot(28, 37, 8, '#e0a655'); dot(72, 37, 8, '#e0a655'); dot(50, 60, 29, '#e0a655'); oval(50, 74, 13, 10, CREAM); oval(50, 68.5, 5.4, 3.8, INK); muzzle(76, 6); eyes(57, 13, 3.4);
});
character('mushroom', SAND, function () {
  fill('M29 60H71V84Q71 104 50 104Q29 104 29 84Z', CREAM); fill('M6 56Q8 14 50 14Q92 14 94 56Q94 64 86 64H14Q6 64 6 56Z', '#b9483b');
  oval(27, 41, 9, 8, CREAM); oval(55, 28, 10, 8, CREAM); oval(77, 46, 8, 7, CREAM); lids(78, 10, CREAM, 3.8); line('M46 88h8', 2.4);
});
character('alien', CLAY, function () {
  fill('M32 104Q34 90 50 90Q66 90 68 104Z', '#5b8f66'); fill('M50 12Q90 12 87 48Q84 76 62 89Q50 96 38 89Q16 76 13 48Q10 12 50 12Z', '#7bb083');
  oval(33, 54, 9.5, 14, INK, -24); oval(67, 54, 9.5, 14, INK, 24); line('M29 46l4 -2M67 44l4 2', 2.2, '#8b8380'); line('M45 79h10', 2.6);
});

character('penguin', LILAC, function () {
  body(NAVY, 36, 24); dot(38, 58, 16, CREAM); dot(62, 58, 16, CREAM); fill('M25 66Q50 58 75 66L79 104H21Z', CREAM); eyes(57, 12); soft('M45 66H55L50 72Z', GOLD, 4);
  soft('M50 90L38 84V96ZM50 90L62 84V96Z', '#b9483b', 3); dot(50, 90, 3.4, '#93352b');
});
character('avocado', MAUVE, function () {
  fill('M50 6Q67 6 71 28Q74 42 82 56Q93 78 79 92Q67 102 50 102Q33 102 21 92Q7 78 18 56Q26 42 29 28Q33 6 50 6Z', '#476848'); fill('M50 13Q61 13 64 30Q67 45 75 59Q84 77 73 87Q64 95 50 95Q36 95 27 87Q16 77 25 59Q33 45 36 30Q39 13 50 13Z', '#cfd891');
  dot(50, 77, 14, BROWN); line('M42 74q2 -5 7 -6', 2.4, '#b98766'); eyes(43, 7.5, 3); line('M46 51h8', 2.4);
});
character('monster', SAND, function () {
  fill('M27 36Q12 30 14 12Q26 16 38 28ZM73 36Q88 30 86 12Q74 16 62 28Z', CREAM); body('#5c69a8', 35, 24); dot(50, 54, 18, CREAM); dot(50, 56, 10, '#4f9b94'); dot(50, 56, 5.4, INK);
  fill('M31 50A19 19 0 0 1 69 50Z', '#4c5890'); line('M32 50h36', 2.8); line('M34 82h32', 3); fill('M38 83l3.5 6.5 3.5 -6.5zM55 83l3.5 6.5 3.5 -6.5z', CREAM);
});
character('koala', CORAL, function () {
  dot(18, 47, 17, '#8f8d8f'); dot(82, 47, 17, '#8f8d8f'); dot(19, 48, 9.5, '#d9c3ba'); dot(81, 48, 9.5, '#d9c3ba'); body('#aeabab', 33, 30); lids(60, 17, '#aeabab'); oval(50, 69, 7, 10, INK); smile(87, 5, 2.6);
});
character('wizard', BLUE, function () {
  fill('M22 50H78V76H22Z', PEACH); fill('M18 60Q34 74 50 68Q66 74 82 60Q84 104 50 104Q16 104 18 60Z', CREAM); eyes(61, 12, 3.2); oval(50, 67, 5.4, 4.2, '#e3a184'); line('M45 80h10', 2.4); line('M33 84q2 8 8 12M67 84q-2 8 -8 12', 2, '#dccfbd');
  fill('M20 48Q37 38 41 10Q55 -1 72 14Q62 15 64 24Q67 40 80 48Z', NAVY); oval(50, 48, 42, 7.5, '#303b54'); star4(52, 25, 7, YELLOW); star4(43, 37, 4, YELLOW);
});
character('cactus', TEAL, function () {
  line('M30 78H22Q15 78 15 70V58', 14, '#4f7c55'); line('M70 70H78Q85 70 85 62V50', 14, '#4f7c55'); body('#5f9166', 24, 22); eyes(56, 10); line('M45 66h10', 2.6);
  line('M38 82v5M50 88v5M62 82v5M40 40v4M60 40v4M50 32v4', 2.4, CREAM); dot(14, 50, 4, '#e58f8a'); dot(86, 42, 4, '#e58f8a');
});
character('dog', GREEN, function () {
  body(CREAM, 35, 28); oval(65, 58, 12, 15, '#cf9462'); eyes(60, 14); fill('M28 36Q7 32 6 60Q5 86 17 85Q29 83 29 58ZM72 36Q93 32 94 60Q95 86 83 85Q71 83 71 58Z', '#8a5233');
  oval(50, 69, 6.6, 5, INK); muzzle(77, 7); fill('M15 90H85V96H15Z', '#b9483b'); dot(50, 96, 4, GOLD);
});
character('octopus', CLAY, function () {
  line('M31 72Q30 92 13 89M43 78Q43 98 31 103M57 78Q57 98 69 103M69 72Q70 92 87 89', 13, '#64589b'); fill('M17 48a33 33 0 0 1 66 0V66Q83 80 69 80H31Q17 80 17 66Z', '#7468ae');
  dot(34, 29, 4, '#978bcb'); dot(43, 22, 2.8, '#978bcb'); dot(68, 32, 3.4, '#978bcb'); eyes(55, 13); smirk(66);
});

character('deer', BLUE, function () {
  line('M39 40Q26 30 24 8M27 26Q18 24 13 14M32 33Q22 35 12 30M61 40Q74 30 76 8M73 26Q82 24 87 14M68 33Q78 35 88 30', 4, CREAM); fill('M36 86H64L70 104H30Z', '#7f5236');
  fill('M32 50Q18 40 7 47Q14 60 32 58ZM68 50Q82 40 93 47Q86 60 68 58Z', '#8f5f40'); fill('M29 52Q29 34 50 34Q71 34 71 52L65 82Q62 97 50 97Q38 97 35 82Z', '#a87250');
  oval(50, 86, 11.5, 10.5, CREAM); oval(50, 80, 6, 4.4, INK); muzzle(88, 5); eyes(60, 14, 3.4);
});
character('pig', SAND, function () {
  soft('M23 45L19 26Q31 26 39 34ZM77 45L81 26Q69 26 61 34Z', '#c98474', 4); body('#e2a596', 36, 30); oval(50, 74, 14, 10, '#c98474'); oval(45, 74, 2.2, 3.4, INK); oval(55, 74, 2.2, 3.4, INK); eyes(58, 18); smile(90, 5, 2.4);
});
character('knight', LILAC, function () {
  fill('M50 26Q44 6 62 4Q80 3 92 18Q78 16 72 24Q64 32 50 30Z', RED); fill('M17 104V54A33 33 0 0 1 83 54V104Z', '#a9b1bb'); fill('M15 53a4 4 0 0 1 4 -4h62a4 4 0 0 1 4 4v14a4 4 0 0 1 -4 4h-62a4 4 0 0 1 -4 -4z', '#7d8692');
  fill('M23 57a3 3 0 0 1 3 -3h48a3 3 0 0 1 3 3v3a3 3 0 0 1 -3 3h-48a3 3 0 0 1 -3 -3z', INK); dot(39, 58.5, 2.4, CREAM); dot(61, 58.5, 2.4, CREAM); line('M50 24V49M50 71V104', 3, '#7d8692');
  line('M34 80v12M41 80v12M59 80v12M66 80v12', 2.8, '#5f6874');
});
character('ninja', CORAL, function () {
  soft('M84 44L97 35L94 45L98 54Z', '#a93f36', 3); body('#333b4f', 36, 24); fill('M21 61a10 10 0 0 1 10 -10h38a10 10 0 0 1 10 10v3a10 10 0 0 1 -10 10h-38a10 10 0 0 1 -10 -10z', PEACH);
  eyes(63.5, 12, 3.4); brows(56, 11, 3); fill('M14.5 45Q50 31 85.5 45L86 53Q50 39 14 53Z', '#cc5144');
});
character('axolotl', TEAL, function () {
  line('M22 58Q12 52 9 40M18 68Q8 66 3 58M20 78Q11 82 5 79M78 58Q88 52 91 40M82 68Q92 66 97 58M80 78Q89 82 95 79', 6.5, '#c25e5e'); fill('M13 104V74A37 32 0 0 1 87 74V104Z', '#efbcb0'); eyes(69, 21, 3.2); line('M36 80Q50 86 64 80', 2.6);
});
character('chick', MAUVE, function () {
  line('M50 34Q48 24 41 21M50 34V17M50 34Q53 25 60 23', 5, '#efc04e'); fill('M17 74Q4 80 5 94Q17 96 22 86ZM83 74Q96 80 95 94Q83 96 78 86Z', '#d9a03d'); body('#efc04e', 34, 29); eyes(60, 14); brows(52, 13, 3.4); soft('M43 69L50 65L57 69L50 73Z', '#d9762f', 3);
});
character('flame', GREEN, function () {
  fill('M52 4Q57 22 71 35Q87 50 85 70Q82 99 50 99Q18 99 15 70Q14 53 27 40Q31 50 38 50Q35 24 52 4Z', '#d8622f'); fill('M50 45Q73 62 71 77Q69 95 50 95Q31 95 29 77Q28 64 50 45Z', '#f3c264'); eyes(75, 9, 3.2); brows(68.5, 8, 2.6); smirk(86);
});
character('astronaut', BLUE, function () {
  fill('M12 104Q12 84 34 84H66Q88 84 88 104Z', '#e9dfd0'); fill('M7 46h10v16h-10a4 4 0 0 1 -4 -4v-8a4 4 0 0 1 4 -4zM83 46h10a4 4 0 0 1 4 4v8a4 4 0 0 1 -4 4h-10z', RED); dot(50, 50, 38, CREAM);
  soft('M25 47Q25 31 41 31H59Q75 31 75 47V53Q75 69 59 69H41Q25 69 25 53Z', NAVY, 5); line('M33 46Q35 39 43 38', 4, '#8a9bbd'); dot(66, 60, 2.4, '#8a9bbd'); line('M57 64Q61 64 62 62', 2.4, '#8a9bbd'); fill('M42 92h16v6h-16z', '#5b86b5');
});

character('raven', CLAY, function () {
  body('#31343f', 33, 20); soft('M58 48Q82 46 95 62Q78 60 60 66Z', '#6b7180', 3); line('M62 58Q78 55 91 61', 2, '#31343f');
  dot(46, 46, 7.6, '#e3d9c4'); dot(47.5, 46, 4, INK); fill('M37 36H56V42.5H37Z', '#31343f'); line('M38 42.5h17', 2.4, '#1c1e25'); line('M34 80q4 4.5 8 0q4 4.5 8 0q4 4.5 8 0M30 91q4 4.5 8 0q4 4.5 8 0q4 4.5 8 0q4 4.5 8 0', 2.2, '#555b6b');
});
character('mouse', BLUE, function () {
  dot(23, 37, 18, '#a59c94'); dot(77, 37, 18, '#a59c94'); dot(23, 37, 11, '#d9a798'); dot(77, 37, 11, '#d9a798'); body('#c4bab0', 33, 32); eyes(62, 13); oval(50, 72, 4, 3.2, '#a85847'); muzzle(79); whiskers(72);
});
character('pirate', GREEN, function () {
  soft('M84 50L95 46L92 53L97 60L85 56Z', '#8f342c', 3); body(TAN, 34, 28); fill('M50 104Q18 104 16 74Q30 82 38 78Q50 72 62 78Q70 82 84 74Q82 104 50 104Z', '#4b3630'); fill('M15 58Q11 22 50 22Q89 22 85 58Q50 44 15 58Z', '#b9483b'); dot(34, 38, 3, CREAM); dot(50, 33, 3, CREAM); dot(66, 38, 3, CREAM);
  line('M58 61L36 51M70 60L83 56', 2.4); oval(64, 65, 8.5, 8, INK); dot(37, 65, 3.5, INK); line('M44 85h12', 2.6, TAN); line('M16 70a4 4 0 1 0 3 7', 2.6, YELLOW);
});
character('dino', MAUVE, function () {
  soft('M27 40L30 24L41 30L50 14L59 30L70 24L73 40Z', '#c98d3a', 4); body('#558c79', 35, 27); oval(50, 80, 27, 16, '#7fb09d'); lids(57, 17, '#558c79', 4.8); dot(43, 74, 1.8, INK); dot(57, 74, 1.8, INK); line('M33 85h34', 2.8); fill('M38 86l3 6 3 -6zM56 86l3 6 3 -6z', WHITE);
});
character('bear', CORAL, function () {
  dot(25, 38, 13, '#7a4f3a'); dot(75, 38, 13, '#7a4f3a'); dot(25, 38, 6.5, '#a87a5e'); dot(75, 38, 6.5, '#a87a5e'); body('#7a4f3a', 35, 31); oval(50, 78, 16, 12, '#c79b7b'); oval(50, 72.5, 5.4, 3.8, INK); muzzle(80, 7); eyes(61, 15);
});
character('owl', LILAC, function () {
  soft('M16 104V50L19 25Q30 29 38 33H62Q70 29 81 25L84 50V104Z', '#75503b', 4); oval(50, 98, 22, 24, '#b88c68'); dot(34, 56, 16, CREAM); dot(66, 56, 16, CREAM); dot(34, 58, 7.5, INK); dot(66, 58, 7.5, INK);
  fill('M17 53A17 17 0 0 1 51 53ZM49 53A17 17 0 0 1 83 53Z', '#5f3f2d'); line('M19 53h30M51 53h30', 2.6); soft('M46 67H54L50 74Z', GOLD, 4); line('M42 84q4 4.5 8 0q4 4.5 8 0M37 92q4.33 4.5 8.67 0q4.33 4.5 8.67 0q4.33 4.5 8.67 0', 2.2, '#75503b');
});
character('viking', TEAL, function () {
  fill('M19 47Q1 44 3 17Q12 30 27 33ZM81 47Q99 44 97 17Q88 30 73 33Z', CREAM); fill('M20 50H80V80H20Z', PEACH); fill('M17 62Q32 76 50 70Q68 76 83 62V80Q83 104 50 104Q17 104 17 80Z', '#b85f30'); fill('M16 54A34 33 0 0 1 84 54Z', '#a5adb7');
  fill('M12 53a4 4 0 0 1 4 -4h68a4 4 0 0 1 4 4v2a4 4 0 0 1 -4 4h-68a4 4 0 0 1 -4 -4zM46 24h8v28h-8z', '#77808c'); dot(24, 54, 2, CREAM); dot(76, 54, 2, CREAM); eyes(65.5, 12, 3.2); oval(50, 69, 5, 4, '#e3a184'); line('M44 82h12', 2.6); line('M42 104v-9M50 104v-10M58 104v-9', 2.2, '#8f4a26');
});
character('detective', SAND, function () {
  body(PEACH, 30, 34); fill('M20 104Q22 84 38 88L50 104L62 88Q78 84 80 104Z', '#4a4e5c'); fill('M26 44Q24 14 38 14Q46 14 50 19Q54 14 62 14Q76 14 74 44Z', '#6b4a3a'); fill('M26 38H74V46H26Z', INK); oval(50, 47, 40, 6.5, '#5a3d30');
  eyes(63, 12, 3.3); fill('M50 74Q44 69 38 73Q34 76 30 75Q34 83 42 81Q47 80 50 77Q53 80 58 81Q66 83 70 75Q66 76 62 73Q56 69 50 74Z', '#5a3d30'); line('M71 63a8.5 8.5 0 1 0 -17 0a8.5 8.5 0 1 0 17 0M70 68L76 84', 2, GOLD);
});

// Abstract. Only ink and cream, at full strength or let through.
function shade(d, colour, opacity) { fill(d, colour); vc.run('object.setProps', { ids: [parts[parts.length - 1]], opacity: opacity }); }
function disc(x, y, r) { return 'M' + (x - r) + ' ' + y + 'A' + r + ' ' + r + ' 0 1 0 ' + (x + r) + ' ' + y + 'A' + r + ' ' + r + ' 0 1 0 ' + (x - r) + ' ' + y + 'Z'; }

abstract('arches', TEAL, function () { line('M14 110V58A36 36 0 0 1 86 58V110', 11, CREAM); line('M31 110V58A19 19 0 0 1 69 58V110', 11, INK); fill('M44 104V60A6 6 0 0 1 56 60V104Z', CREAM); });
abstract('orbit', LILAC, function () {
  shade(disc(50, 52, 42), CREAM, 22); shade(disc(50, 52, 30), CREAM, 34); dot(50, 52, 16, CREAM); dot(83, 34, 6.5, INK); dot(26, 70, 4, INK);
});
abstract('petals', CORAL, function () {
  for (var a = 0; a < 6; a++) { var r = a * Math.PI / 3, x = +(50 + 20 * Math.sin(r)).toFixed(3), y = +(52 - 20 * Math.cos(r)).toFixed(3); oval(x, y, 10, 21, a % 2 ? CREAM : INK, a * 60); }
  dot(50, 52, 7, YELLOW);
});
abstract('hills', BLUE, function () { dot(70, 34, 13, CREAM); shade('M4 104V92A35 40 0 0 1 74 92V104Z', CREAM, 50); fill('M34 104V98A31 28 0 0 1 96 98V104Z', INK); });
abstract('tiles', SAND, function () {
  fill('M14 50V14A36 36 0 0 1 50 50Z', CREAM); fill('M86 14V50H50A36 36 0 0 1 86 14Z', INK); fill('M14 54H50V90A36 36 0 0 1 14 54Z', INK); dot(68, 72, 18, CREAM);
});
abstract('steps', MAUVE, function () {
  fill('M12 104V76a8 8 0 0 1 16 0V104Z', CREAM); fill('M32 104V58a8 8 0 0 1 16 0V104Z', INK); fill('M52 104V40a8 8 0 0 1 16 0V104Z', CREAM); fill('M72 104V22a8 8 0 0 1 16 0V104Z', INK);
});
abstract('eclipse', CLAY, function () { dot(38, 52, 27, CREAM); dot(62, 52, 27, INK); fill('M50 27.815A27 27 0 0 1 50 76.185A27 27 0 0 1 50 27.815Z', YELLOW); });
abstract('pinwheel', GREEN, function () {
  fill('M50 52V12A20 20 0 0 1 50 52Z', CREAM); fill('M50 52H90A20 20 0 0 1 50 52Z', INK); fill('M50 52V92A20 20 0 0 1 50 52Z', CREAM); fill('M50 52H10A20 20 0 0 1 50 52Z', INK);
});
abstract('sunset', LILAC, function () {
  fill('M12 56A38 38 0 0 1 88 56Z', CREAM); line('M16 65H84M23 75H77M34 85H66', 5, CREAM);
});
abstract('ripple', TEAL, function () { for (var i = 0; i < 5; i++) line('M10 ' + (24 + i * 15) + 'q10 -11 20 0t20 0t20 0t20 0', 5.5, i % 2 ? INK : CREAM); });
abstract('prism', BLUE, function () { fill('M50 12L50 88L10 78Z', CREAM); shade('M50 12L50 88L90 78Z', CREAM, 45); fill('M50 88L50 62L10 78Z', INK); shade('M50 88L50 62L90 78Z', INK, 55); });
abstract('dots', CORAL, function () {
  for (var y = 0; y < 4; y++) for (var x = 0; x < 4; x++) dot(17 + x * 22, 19 + y * 22, 3.2 + ((x + y) * 1.05), (x + y) % 3 === 2 ? INK : CREAM);
});
abstract('hourglass', GREEN, function () { fill('M16 14H84A34 34 0 0 1 16 14Z', CREAM); fill('M16 90H84A34 34 0 0 0 16 90Z', INK); dot(50, 52, 4, CREAM); });
abstract('knot', SAND, function () { line('M62 52a22 22 0 1 0 -44 0a22 22 0 1 0 44 0', 9, CREAM); line('M82 52a22 22 0 1 0 -44 0a22 22 0 1 0 44 0', 9, INK); line('M41.9 30.1A22 22 0 0 1 56.85 37.86', 9, CREAM); });
abstract('cube', CLAY, function () { fill('M50 10L86 31L50 52L14 31Z', CREAM); shade('M14 31L50 52V94L14 73Z', CREAM, 50); fill('M86 31L50 52V94L86 73Z', INK); });
abstract('bloom', MAUVE, function () {
  shade(disc(50, 32, 20), CREAM, 70); shade(disc(69, 46, 20), CREAM, 70); shade(disc(62, 69, 20), CREAM, 70); shade(disc(38, 69, 20), CREAM, 70); shade(disc(31, 46, 20), CREAM, 70); dot(50, 53, 9, INK);
});

vc.log(names.length + ' avatars');
