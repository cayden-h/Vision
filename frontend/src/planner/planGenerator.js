/**
 * Rule-based floor plans. No AI and no network.
 *
 * Coordinates are feet. x runs left to right and y runs from the street (0) to
 * the back. Rooms tile the footprint with no gaps. Every opening stores the
 * CENTRE of the opening on its wall, which is what buildHouseGeometry expects.
 */

/** Assumed setbacks. Real ones depend on the lot's zoning. */
export const SETBACKS = { front: 25, side: 5, rear: 5 };

const HALL = 4;
const EPS = 0.05;
const GARAGE_WIDTH = { 0: 0, 1: 13, 2: 22 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const areaOf = (rooms) => rooms.reduce((sum, r) => sum + r.w * r.h, 0);
const room = (type, label, x, y, w, h, extra) => ({ type, label, x, y, w, h, ...extra });

/** Lay items side by side across `width`, sized by weight. */
function row(items, x, y, width, height) {
  const total = items.reduce((s, it) => s + it.weight, 0);
  let cursor = x;
  return items.flatMap((it) => {
    const w = (it.weight / total) * width;
    const placed = it.split
      ? it.split(cursor, y, w, height)
      : [room(it.type, it.label, cursor, y, w, height, it.extra)];
    cursor += w;
    return placed;
  });
}

/** Closet and private bath stacked in one column beside the primary bedroom. */
const suiteColumn = (hasBath) => (x, y, w, h) =>
  hasBath
    ? [
        room("bathroom", "Primary bath", x, y, w, h * 0.6, { suite: true }),
        room("closet", "Closet", x, y + h * 0.6, w, h * 0.4, { suite: true }),
      ]
    : [room("closet", "Closet", x, y, w, h, { suite: true })];

// ── One story ────────────────────────────────────────────────────────────────

function oneStory({ width, depth, front, beds, baths, garage }) {
  const garageW = GARAGE_WIDTH[garage];
  const hasSuiteBath = baths >= 2;
  let sharedBaths = hasSuiteBath ? baths - 1 : 1;
  let otherBeds = beds - 1;
  const rooms = [];

  // With many bedrooms, one moves to the front so the back row is not cramped.
  let left = 0;
  if (otherBeds >= 3) {
    const columnW = 12;
    const bathH = sharedBaths >= 2 ? 8 : 0;
    rooms.push(room("bedroom", `Bedroom ${beds}`, 0, 0, columnW, front - bathH));
    if (bathH) {
      rooms.push(room("bathroom", `Bath ${baths}`, 0, front - bathH, columnW, bathH));
      sharedBaths -= 1;
    }
    otherBeds -= 1;
    left = columnW;
  }

  const publicW = width - garageW - left;
  const entryW = publicW >= 27 ? 5.5 : 0;
  const livingW = (publicW - entryW) * 0.56;
  const kitchenW = publicW - entryW - livingW;
  const kitchenX = left + livingW + entryW;
  rooms.push(room("living", "Living", left, 0, livingW, front));
  if (entryW) rooms.push(room("entry", "Entry", left + livingW, 0, entryW, front));
  rooms.push(room("dining", "Dining", kitchenX, 0, kitchenW, front * 0.44));
  rooms.push(room("kitchen", "Kitchen", kitchenX, front * 0.44, kitchenW, front * 0.56));
  if (garageW) rooms.push(room("garage", garage === 2 ? "2-car garage" : "Garage", width - garageW, 0, garageW, front));

  rooms.push(room("hallway", "Hall", 0, front, width, HALL));

  const back = [
    { type: "bedroom", label: "Primary bedroom", weight: 15 },
    { weight: hasSuiteBath ? 9 : 6, split: suiteColumn(hasSuiteBath) },
  ];
  let bathNumber = hasSuiteBath ? 2 : 1;
  const steps = Math.max(otherBeds, sharedBaths);
  for (let i = 0; i < steps; i++) {
    if (i < otherBeds) back.push({ type: "bedroom", label: `Bedroom ${i + 2}`, weight: 11 });
    if (i < sharedBaths) {
      back.push({ type: "bathroom", label: baths === 1 ? "Bath" : `Bath ${bathNumber++}`, weight: 6.5 });
    }
  }
  back.push({ type: "laundry", label: "Laundry", weight: 7 });
  rooms.push(...row(back, 0, front + HALL, width, depth - front - HALL));
  return [rooms];
}

// ── Two stories ──────────────────────────────────────────────────────────────

const STAIR_COLUMN = 8;
/** Garage below and the primary suite above, so it is never narrower than a suite. */
const blockWidth = (garage) => (garage === 2 ? 22 : 20);
const TWO_STORY_MIN = { living: 10, depth: 29 };
const FRONT_MIN = { 1: 20, 2: 19 };

/** Smallest home the layouts can draw without squashing rooms. */
export function minHomeSize({ stories, garage }) {
  if (stories === 1) return 1200;
  const width = TWO_STORY_MIN.living + STAIR_COLUMN + blockWidth(garage);
  const sqft = 2 * width * TWO_STORY_MIN.depth - GARAGE_WIDTH[garage] * FRONT_MIN[2];
  return Math.ceil(sqft / 50) * 50;
}

function twoStories({ width, depth, front, beds, baths, garage }) {
  const block = blockWidth(garage);
  const livingW = width - STAIR_COLUMN - block;
  const coreX = livingW;
  const blockX = livingW + STAIR_COLUMN;
  const entryH = front - 15;
  const stair = () => room("stair", "Stairs", coreX, entryH, 4, 11, { isStair: true });
  const landing = () => [
    stair(),
    room("hallway", "", coreX + 4, entryH, 4, 11),
  ];

  // Ground floor: shared rooms.
  const groundBath = baths >= 3;
  const ground = [
    room("living", "Living", 0, 0, livingW, front),
    room("entry", "Entry", coreX, 0, STAIR_COLUMN, entryH),
    ...landing(),
    room("hallway", "Hall", coreX, front - HALL, STAIR_COLUMN, HALL),
  ];
  if (garage === 2) ground.push(room("garage", "2-car garage", blockX, 0, block, front));
  if (garage === 1) {
    ground.push(room("garage", "Garage", blockX + block - 13, 0, 13, front));
    ground.push(room("office", "Study", blockX, 0, block - 13, front));
  }
  if (garage === 0) {
    ground.push(room("office", "Study", blockX, 0, block, front * 0.5));
    ground.push(room("dining", "Dining", blockX, front * 0.5, block, front * 0.5));
  }
  const backRow = [
    { type: "living", label: "Family room", weight: 17 },
    { type: "kitchen", label: "Kitchen", weight: 13 },
  ];
  if (garage !== 0) backRow.push({ type: "dining", label: "Dining", weight: 10 });
  backRow.push({
    weight: 7.5,
    split: (x, y, w, h) =>
      groundBath
        ? [
            room("laundry", "Laundry", x, y, w, h * 0.45),
            room("bathroom", `Bath ${baths}`, x, y + h * 0.45, w, h * 0.55),
          ]
        : [room("laundry", "Laundry", x, y, w, h)],
  });
  ground.push(...row(backRow, 0, front, width, depth - front));

  // Upper floor: bedrooms around a hall.
  const hasSuiteBath = baths >= 2;
  const rowH = front - HALL;
  const upper = [
    beds >= 2
      ? room("bedroom", "Bedroom 2", 0, 0, livingW, rowH)
      : room("living", "Loft", 0, 0, livingW, rowH),
    room("hallway", "Landing", coreX, 0, STAIR_COLUMN, entryH),
    ...landing(),
    ...row(
      [
        { type: "bedroom", label: "Primary bedroom", weight: 14 },
        { weight: 8, split: suiteColumn(hasSuiteBath) },
      ],
      blockX, 0, block, rowH,
    ),
    room("hallway", "Hall", 0, rowH, width, HALL),
  ];
  const upperBack = [];
  const sharedBaths = Math.max(1, baths - (hasSuiteBath ? 1 : 0) - (groundBath ? 1 : 0));
  const backBeds = Math.max(0, beds - 2);
  let bathNumber = hasSuiteBath ? 2 : 1;
  for (let i = 0; i < Math.max(backBeds, sharedBaths); i++) {
    if (i < backBeds) upperBack.push({ type: "bedroom", label: `Bedroom ${i + 3}`, weight: 11.5 });
    if (i < sharedBaths) {
      upperBack.push({ type: "bathroom", label: baths === 1 ? "Bath" : `Bath ${bathNumber++}`, weight: 7 });
    }
  }
  if (backBeds < 3) upperBack.push({ type: "living", label: "Game room", weight: 12 * (3 - backBeds) });
  upper.push(...row(upperBack, 0, front, width, depth - front));
  return [ground, upper];
}

// ── Openings ─────────────────────────────────────────────────────────────────

const OPEN = new Set(["living", "dining", "kitchen", "entry", "hallway"]);
const DOOR_TARGETS = ["hallway", "entry", "living", "kitchen", "dining", "shop"];

/** The wall two rooms share, or null if they do not touch for at least 2.5 ft. */
export function sharedWall(a, b) {
  const min = 2.5;
  const y1 = Math.max(a.y, b.y), y2 = Math.min(a.y + a.h, b.y + b.h);
  const x1 = Math.max(a.x, b.x), x2 = Math.min(a.x + a.w, b.x + b.w);
  if (y2 - y1 >= min) {
    if (Math.abs(a.x + a.w - b.x) < EPS) return { side: "right", x: b.x, y: (y1 + y2) / 2, length: y2 - y1 };
    if (Math.abs(b.x + b.w - a.x) < EPS) return { side: "left", x: a.x, y: (y1 + y2) / 2, length: y2 - y1 };
  }
  if (x2 - x1 >= min) {
    if (Math.abs(a.y + a.h - b.y) < EPS) return { side: "bottom", x: (x1 + x2) / 2, y: b.y, length: x2 - x1 };
    if (Math.abs(b.y + b.h - a.y) < EPS) return { side: "top", x: (x1 + x2) / 2, y: a.y, length: x2 - x1 };
  }
  return null;
}

/** One door per private room, and wide openings between shared rooms. */
export function interiorOpenings(rooms) {
  const doors = [];
  const add = (wall, width, open, swingOut = false) =>
    doors.push({ type: "door", side: wall.side, x: wall.x, y: wall.y, width, height: 7, isExterior: false, open, swingOut });

  rooms.forEach((a, i) => {
    if (a.type === "stair") {
      // Step on from the entry downstairs, and step off into the hall upstairs.
      const entry = rooms.find((b) => b.type === "entry");
      const landing = entry || rooms.find((b) => b.label === "Hall");
      const wall = landing && sharedWall(a, landing);
      if (wall) add(wall, wall.length - 0.8, true);
      return;
    }
    if (OPEN.has(a.type)) {
      rooms.slice(i + 1).forEach((b) => {
        const wall = OPEN.has(b.type) && sharedWall(a, b);
        if (wall) add(wall, Math.min(wall.length - 0.8, 8), true);
      });
      return;
    }
    const targets = a.suite ? ["bedroom"] : DOOR_TARGETS;
    for (const type of targets) {
      const wall = rooms
        .filter((b) => (b.kind || b.type) === type && b !== a)
        .map((b) => sharedWall(a, b))
        .find(Boolean);
      if (wall) {
        add(wall, Math.min(2.8, wall.length - 0.4), false, Boolean(a.suite));
        break;
      }
    }
  });
  return doors;
}

const NO_WINDOWS = new Set(["garage", "hallway", "closet", "stair", "laundry"]);

function windowsFor(rooms, width, depth, exteriorDoors) {
  const windows = [];
  rooms.forEach((r) => {
    if (NO_WINDOWS.has(r.type)) return;
    const small = r.type === "bathroom";
    const add = (side, x, y, wallLength) => {
      const w = small ? 2.5 : clamp(wallLength * 0.4, 3, 7);
      if (wallLength < w + 1.5) return;
      const alongX = side === "top" || side === "bottom";
      const blocked = exteriorDoors.some(
        (d) => d.side === side && Math.abs((alongX ? d.x : d.y) - (alongX ? x : y)) < (d.width + w) / 2 + 0.5,
      );
      if (!blocked) {
        windows.push({ type: "window", side, x, y, width: w, height: small ? 2 : 4.5, sillHeight: small ? 5 : 2.5, isExterior: true });
      }
    };
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    if (r.y < EPS) add("top", cx, 0, r.w);
    if (r.y + r.h > depth - EPS) add("bottom", cx, depth, r.w);
    if (r.x < EPS) add("left", 0, cy, r.h);
    if (r.x + r.w > width - EPS) add("right", width, cy, r.h);
  });
  return windows;
}

function frontDoor(rooms) {
  const target = rooms.find((r) => r.type === "entry") || rooms.find((r) => r.type === "living" && r.y < EPS);
  // Without an entry hall, keep the door to one side so the living room gets a window.
  const x = target.type === "entry" ? target.x + target.w / 2 : target.x + target.w - 2.6;
  return { type: "door", side: "top", x, y: 0, width: 3.2, height: 7, isExterior: true, isFrontDoor: true };
}

function garageDoor(rooms) {
  const g = rooms.find((r) => r.type === "garage");
  return g && { type: "door", side: "top", x: g.x + g.w / 2, y: 0, width: g.w - 4, height: 7.5, isExterior: true, isGarageDoor: true };
}

const flipSide = { left: "right", right: "left", top: "top", bottom: "bottom" };
function mirror(story, width) {
  const flipOpening = (o) => ({ ...o, x: width - o.x, side: flipSide[o.side] });
  return {
    ...story,
    rooms: story.rooms.map((r) => ({ ...r, x: width - r.x - r.w })),
    doors: story.doors.map(flipOpening),
    windows: story.windows.map(flipOpening),
  };
}

// ── Public API ───────────────────────────────────────────────────────────────

function finish(floors, { width, depth, style, flipped, lot, id, outside: exteriorDoors }) {
  const stories = floors.map((rooms, i) => {
    const outside = exteriorDoors[i] || [];
    const story = {
      id: `${id}-${i}`,
      width, depth, style,
      stories: floors.length,
      totalSF: areaOf(rooms),
      rooms,
      doors: [...outside, ...interiorOpenings(rooms)],
      windows: windowsFor(rooms, width, depth, outside),
    };
    return flipped ? mirror(story, width) : story;
  });
  const maxWidth = lot.width - SETBACKS.side * 2;
  const maxDepth = lot.depth - SETBACKS.front - SETBACKS.rear;
  const issues = [];
  if (width > maxWidth + EPS) issues.push(`needs a lot at least ${Math.ceil(width + SETBACKS.side * 2)} ft wide`);
  if (depth > maxDepth + EPS) issues.push(`needs a lot at least ${Math.ceil(depth + SETBACKS.front + SETBACKS.rear)} ft deep`);
  return {
    stories, width, depth,
    livingArea: areaOf(floors.flat().filter((r) => r.type !== "garage")),
    fitsLot: issues.length === 0,
    issues,
  };
}

export function generateHome({ sqft, beds, baths, stories, garage, lot, flipped = false }) {
  const two = stories === 2;
  const garageW = GARAGE_WIDTH[garage];
  const minWidth = two ? blockWidth(garage) + STAIR_COLUMN + TWO_STORY_MIN.living : garageW + 22;
  const maxWidth = Math.max(minWidth, lot.width - SETBACKS.side * 2);
  const targetRatio = two ? 1.3 : 1.45;
  const minDepth = two ? TWO_STORY_MIN.depth : 36;
  const minFront = FRONT_MIN[stories];

  // The garage depth depends on the footprint, so settle both together.
  let front = minFront, width = 0, depth = 0;
  for (let i = 0; i < 30; i++) {
    const footprint = (sqft + garageW * front) / stories;
    depth = Math.max(minDepth, Math.sqrt(footprint / targetRatio));
    width = clamp(footprint / depth, minWidth, maxWidth);
    depth = footprint / width;
    front = clamp(depth * 0.55, minFront, 25);
  }

  const build = two ? twoStories : oneStory;
  const floors = build({ width, depth, front, beds, baths, garage });
  const outside = [[frontDoor(floors[0]), garageDoor(floors[0])].filter(Boolean)];
  const plan = finish(floors, { width, depth, style: "Simple", flipped, lot, id: "home", outside });
  const tightest = Math.min(
    ...floors.flat().filter((r) => r.type === "bedroom").map((r) => Math.min(r.w, r.h)),
  );
  return { ...plan, tight: tightest < 9 };
}

export function generateWorkshop({ sqft, officeShare, lot, flipped = false }) {
  const depth = Math.sqrt(sqft / 1.6);
  const width = sqft / depth;
  const officeW = width * officeShare;
  const shopW = width - officeW;
  const restroomH = Math.min(9, depth * 0.2);
  const rooms = [
    room("office", "Office", 0, 0, officeW, depth - restroomH, { kind: "office" }),
    room("bathroom", "Restroom", 0, depth - restroomH, officeW, restroomH),
    room("garage", "Workshop", officeW, 0, shopW, depth, { kind: "shop" }),
  ];
  const doorW = Math.min(12, shopW / 3.2);
  const overhead = [0.27, 0.73].map((at) => ({
    type: "door", side: "top", x: officeW + shopW * at, y: 0, width: doorW, height: 12, isExterior: true, isGarageDoor: true,
  }));
  const entry = { type: "door", side: "top", x: officeW - 3, y: 0, width: 3.2, height: 7, isExterior: true, isFrontDoor: true };
  const outside = [[entry, ...overhead]];
  const plan = finish([rooms], { width, depth, style: "Workshop", flipped, lot, id: "shop", outside });
  return { ...plan, livingArea: areaOf(rooms), tight: false };
}
