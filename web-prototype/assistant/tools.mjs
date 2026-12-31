// The tools Claude can use on the campus page: names, what they are for, and the inputs they take.
// Shared by the page (which runs them, src/assistant/) and the relay (which sends this list to Claude and accepts no other).
// Changing a word here changes what Claude reads on every request, and starts its prompt cache afresh.

const num = (description, minimum, maximum) => ({ type: 'number', description, ...(minimum !== undefined && { minimum }), ...(maximum !== undefined && { maximum }) });
const int = (description, minimum, maximum) => ({ ...num(description, minimum, maximum), type: 'integer' });
const str = (description, maxLength = 200) => ({ type: 'string', description, maxLength });
const bool = (description) => ({ type: 'boolean', description });
const pick = (values, description) => ({ type: 'string', enum: values, ...(description && { description }) });
const list = (items, description, maxItems = 40) => ({ type: 'array', items, description, maxItems });
const obj = (properties, required = [], description) => ({ type: 'object', properties, required, additionalProperties: false, ...(description && { description }) });

export const USES = ['academic', 'residential', 'commercial', 'civic', 'parking', 'other'];
const PLACE = 'A place: a building id (b356, +1), a building or street name or acronym, "Main Quad", or "east,north" in meters, such as "-120,430"';
const AREA = obj({
  north_of: str('Only north of this street, e.g. "Green Street"'), south_of: str('Only south of this street'),
  east_of: str('Only east of this street'), west_of: str('Only west of this street'),
  near: str(PLACE), within_m: num('Distance from `near` in meters (default 300)', 10, 4000),
}, [], 'Which part of the model. All conditions together. Leave out for everywhere.');
export const STRIPS = { car: 'l', turning: 't', bus: 'u', bike: 'b', parking: 'p', median: 'm', edge: 'h', sidewalk: 's', planting: 'g' };
const STRIP = obj({ type: pick(Object.keys(STRIPS)), width_m: num('Width in meters', 0.5, 20), direction: pick(['forward', 'back'], 'For lanes: forward runs from the segment\'s "from" to its "to". Right-hand traffic: forward lanes are on the right.') }, ['type', 'width_m']);
const SEGMENTS = list(str('Segment id from get_streets, or a whole street\'s name', 60), 'Which street segments', 60);
const RECT = { long_m: num('Length of the longer side in meters', 3, 300), deep_m: num('Length of the shorter side in meters', 3, 300) };

export const TOOLS = [
  {
    name: 'find_buildings',
    description: 'Searches all 1,814 buildings of the model as they stand in the current plan. Returns the number that match and the facts of the first ones. Facts we lack are left out: a missing year means unknown.',
    input_schema: obj({
      text: str('Name or acronym, e.g. "ARC", "Siebel"', 80), area: AREA, use: list(pick(USES), 'Uses', 6),
      owner: pick(['university', 'other', 'unknown'], 'university: in the University\'s own building list. unknown: not in that list, usually private'),
      heritage: bool('true: only buildings on the National Register. false: leave them out'),
      built_before: int('Only buildings known to be built before this year'), min_floors: int('Fewest floors'), max_floors: int('Most floors'),
      min_footprint_m2: num('Smallest footprint'), max_footprint_m2: num('Largest footprint'),
      sort: pick(['nearest', 'largest', 'smallest', 'tallest', 'lowest', 'oldest'], 'Default: nearest to `area.near`, otherwise largest'), limit: int('How many to describe (default 15)', 1, 40),
    }),
  },
  {
    name: 'get_building',
    description: 'Everything known about up to 8 buildings: size, floors, year, owner, heritage status, decided demolitions, what the campus master plan says, zoning, neighbours, nearest streets and bus stops, and what the plan changes. Each number says where it comes from.',
    input_schema: obj({ buildings: list(str('Building id, name or acronym', 80), 'Which buildings', 8) }, ['buildings']),
  },
  {
    name: 'find_sites',
    description: 'Finds places where a new building of a given size fits, for a new building or for one that has to move. Checks every 8 m: stays off streets, water, railways, National Register buildings, the quads and the Morrow Plots. For each site it lists the buildings that would have to go, trees, how much is lawn or paving, and what is nearby. A site can be passed to edit_buildings as it is. Land ownership, lot lines and what lies underground are not in the data.',
    input_schema: obj({
      ...RECT, for_building: str('Instead of a size: the building that needs a new place', 80), area: AREA,
      buildings_in_the_way: pick(['none', 'allowed'], 'none: open ground only. allowed: also sites where buildings must go, those with the least floor area lost first. Default: both kinds, listed apart'),
      max_removed: int('With allowed: at most this many buildings per site (default 4)', 1, 12),
      university_only: bool('Only sites where every building in the way is University-owned and that have University buildings within 60 m'),
      keep: list(str('Building id or name', 80), 'Buildings that must not be touched'), limit: int('Sites per kind (default 4)', 1, 8),
    }),
  },
  {
    name: 'get_streets',
    description: 'Street segments (a segment runs from one intersection to the next) with their strips from left to right, widths, traffic counts, bus lines and intersection controls.',
    input_schema: obj({ name: str('Street name, e.g. "Green Street"', 60), area: AREA, bus_lines_only: bool('Only segments that buses use'), limit: int('How many segments (default 20)', 1, 60) }),
  },
  { name: 'get_plan', description: 'The current plan: every change, the numbers today and in the plan, and the problems the checks found.', input_schema: obj({}) },
  { name: 'get_view', description: 'What the person sees now: camera, selected building or street, walking or not, and the state of every switch.', input_schema: obj({}) },
  {
    name: 'edit_buildings',
    description: 'Changes buildings in the plan. All changes of one request can be undone in one step. Returns each building\'s new state, overlaps and other problems, so fix those before you finish. Real data is never overwritten.',
    input_schema: obj({
      changes: list(obj({
        action: pick(['add', 'change', 'remove', 'reset'], 'reset: back to how it is today'),
        building: str('For change, remove and reset: id or name', 80),
        east: num('Middle of the building, meters east of the Main Quad centre'), north: num('Middle, meters north'),
        move_east_m: num('Instead of a position: move by this much', -3000, 3000), move_north_m: num('Move by this much', -3000, 3000),
        angle: num('Direction of its long side in degrees, clockwise from east, as find_sites gives it. New buildings line up with the nearest street if left out', -360, 360), turn_by: num('Turn by this many degrees, clockwise', -360, 360),
        ...RECT, floors: int('Floors above ground', 1, 60), use: pick(USES, 'Only for new or resized buildings'), name: str('Name', 80),
      }, ['action']), 'The changes, in order', 40),
    }, ['changes']),
  },
  {
    name: 'edit_streets',
    description: 'Changes streets and intersections in the plan. Returns new cross-sections, buildings in the way and problems.',
    input_schema: obj({
      changes: list(obj({
        action: pick(['set_strips', 'add_strip', 'remove_strips', 'remove', 'bend', 'add_street', 'intersection', 'rename', 'reset']),
        segments: SEGMENTS,
        strips: list(STRIP, 'set_strips: the whole cross-section, left to right', 20),
        strip: STRIP, side: pick(['left', 'right', 'both'], 'add_strip: which kerb it goes to (default both)'),
        take_from: pick(['car', 'parking', 'nothing'], 'add_strip: car narrows car lanes down to 3 m; parking removes parking; nothing widens the street (default). A side that already has a bike lane or sidewalk keeps it and gets no second one'),
        type: pick(Object.keys(STRIPS), 'remove_strips: which kind goes'), side_only: pick(['left', 'right'], 'remove_strips: only on this side of the middle'),
        east: num('bend: how far the middle of the street is pushed east (m). intersection: its new position'), north: num('The same, north'),
        from: str('add_street: an intersection id or "east,north"', 40), to: str('add_street: an intersection id or "east,north"', 40), name: str('Name of the new or renamed street', 60),
        intersection: str('Intersection id from get_streets', 40), control: pick(['signal', 'all_way_stop', 'stop', 'none']), crossings: bool('Marked crossings on all sides'), corner_radius_m: num('Corner radius', 0, 30),
      }, ['action']), 'The changes, in order', 30),
    }, ['changes']),
  },
  {
    name: 'plan',
    description: 'The plan as a whole. link shows a link for the person to copy; save_* downloads a file; show_impact opens the comparison box; open_file opens the box where the person can pick a file. clear removes every change, also ones the person made by hand: only when they ask for it.',
    input_schema: obj({ action: pick(['undo', 'redo', 'clear', 'show_today', 'show_plan', 'show_impact', 'rename', 'link', 'save_file', 'save_geojson', 'save_picture', 'open_file']), name: str('For rename', 80), steps: int('For undo and redo (default 1)', 1, 50) }, ['action']),
  },
  {
    name: 'set_view',
    description: 'Moves the camera. fly_to shows a place from above; walk_to stands in front of a building or on a spot; table ends walking; home is the opening view; turn, tilt and zoom adjust.',
    input_schema: obj({
      action: pick(['fly_to', 'walk_to', 'table', 'home', 'turn', 'tilt', 'zoom', 'deselect']), place: str(PLACE, 80), distance_m: num('fly_to: camera distance (default fits the place)', 60, 7500),
      degrees: num('turn: positive goes clockwise around the place. tilt: positive looks more from above', -360, 360), factor: num('zoom: 2 is twice as close, 0.5 twice as far', 0.05, 20),
    }, ['action']),
  },
  {
    name: 'set_options',
    description: 'Sets switches of the page. Only pass what should change.',
    input_schema: obj({
      season: pick(['auto', 'spring', 'summer', 'autumn', 'winter']), date: str('YYYY-MM-DD, moves the sun; with season auto also the season', 10), time: num('Hour of the day, 5 to 21, e.g. 18.5', 5, 21),
      look: pick(['model', 'photo', 'lidar'], 'photo: Google photo city; lidar: 2019 laser scan. Both show campus as it is, without the plan'),
      bus_routes: bool('Bus routes'), color_by_type: bool('Colour buildings by use'), typical_windows: bool('A window pattern, not the real ones'), corner_shadows: bool('Soft shadows in corners'), sun_map: bool('Hours of sun the plan adds or takes away on the ground'),
      layers: obj({ buildings: bool(), trees: bool(), roads: bool(), paths: bool(), grass: bool(), water: bool() }), lidar_point_size: num('Point size', 0.4, 2.5), lidar_bare_earth: bool('Show the ground under trees and buildings'),
      open_box: pick(['search', 'sun', 'layers', 'plan', 'hands', 'none'], 'Opens a box of the toolbar. hands: camera hand control and Wii Remote, which only the person can switch on, by pressing the button there'),
    }),
  },
  { name: 'measure', description: 'Measures between two places and draws the line on the model.', input_schema: obj({ from: str(PLACE, 80), to: str(PLACE, 80) }, ['from', 'to']) },
];

/** Checks an input against its schema. Returns a list of what is wrong, in words Claude can act on. */
export function problems(schema, value, at = '') {
  const here = at || 'input', t = schema.type;
  if (t === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${here} must be an object`];
    const out = [];
    for (const k of schema.required ?? []) if (value[k] === undefined) out.push(`${at ? `${at}.` : ''}${k} is missing`);
    for (const [k, v] of Object.entries(value)) { if (!Object.hasOwn(schema.properties, k)) out.push(`${at ? `${at}.` : ''}${k} is not known here`); else out.push(...problems(schema.properties[k], v, `${at ? `${at}.` : ''}${k}`)); }
    return out;
  }
  if (t === 'array') { if (!Array.isArray(value)) return [`${here} must be a list`]; if (value.length > schema.maxItems) return [`${here} has more than ${schema.maxItems} entries`]; return value.flatMap((v, i) => problems(schema.items, v, `${here}[${i}]`)); }
  if (t === 'string') { if (typeof value !== 'string') return [`${here} must be text`]; if (schema.enum && !schema.enum.includes(value)) return [`${here} must be one of ${schema.enum.join(', ')}`]; return value.length > (schema.maxLength ?? 1e4) ? [`${here} is longer than ${schema.maxLength} characters`] : []; }
  if (t === 'boolean') return typeof value === 'boolean' ? [] : [`${here} must be true or false`];
  if (typeof value !== 'number' || !Number.isFinite(value) || (t === 'integer' && !Number.isInteger(value))) return [`${here} must be a ${t === 'integer' ? 'whole ' : ''}number`];
  if (value < schema.minimum || value > schema.maximum) return [`${here} must be between ${schema.minimum ?? '−∞'} and ${schema.maximum ?? '∞'}`];
  return [];
}
