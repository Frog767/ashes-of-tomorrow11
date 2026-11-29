/*
 * ASHES OF TOMORROW — standalone browser-game prototype
 * No frameworks, accounts, servers or external dependencies.
 * Edit sceneText() and sceneOptions() to expand the story.
 */
(() => {
  'use strict';

  const BUILD = '2.0.0-playtest';
  const SAVE_KEY = 'ashes-of-tomorrow-save-v2';
  const legacyKey = 'ashes-of-tomorrow-save-v1';
  const START_UTC = Date.UTC(2026, 10, 5, 22, 12); // 6 Nov 2026, 08:12 in Townsville (AEST)
  const DAY_62 = 61 * 1440 + 25; // 6 Jan 2027, 08:37 local
  const MAX_PACK = { layken: 25000, kirsty: 15000 }; // whole grams
  const $ = (id) => document.getElementById(id);
  let game = null;

  function objectItem(id, name, mass, tags = []) { return { id, name, mass, tags }; }
  const WATER_L = () => objectItem('water-layken', 'Water bottle (1 L)', 1050, ['water']);
  const WATER_K = () => objectItem('water-kirsty', 'Water bottle (1 L)', 1050, ['water']);

  function newPerson() {
    return { hp: 100, traumas: [], bleeding: 0, consciousness: 100, sheltered: true, wetTurns: 0 };
  }
  function createGame(day = 1, seed = Date.now()) {
    const late = day === 62;
    const minutes = late ? DAY_62 : 0;
    const state = {
      version: 2, revision: 0, minutes, startDay: day, seed: (Number(seed) >>> 0) || 1, rng: (Number(seed) >>> 0) || 1, history: [],
      scene: late ? 'gate-stranger' : 'home-alert',
      weather: late ? 'HEAVY RAIN' : 'CLEAR',
      weatherUntil: minutes + (late ? 260 : 280),
      location: late ? 'Rural cottage, Hervey Range' : 'Suburban home, Townsville',
      atmosphere: late ? 'Rain on the roof; visitor at the gate' : 'Sirens in the distance',
      people: { layken: newPerson(), kirsty: newPerson() }, trust: 85,
      dogs: {
        ziggy: { hp: 100, physical: 'Uninjured', mood: late ? 'Watchful' : 'Calm', fedAt: minutes - 180, lost: false },
        bella: { hp: 100, physical: 'Uninjured', mood: late ? 'Alert' : 'Calm', fedAt: minutes - 180, lost: false }
      },
      packs: {
        layken: [objectItem('knife', 'Pocket knife', 150, ['tool']), objectItem('keys', 'Car keys', 50)],
        kirsty: []
      },
      encounter: late ? 'Unknown woman at gate' : null,
      flags: {}, journal: [], lastResult: ''
    };
    if (day === 62) {
      state.packs.layken.push(WATER_L(), objectItem('torch', 'Torch', 240), objectItem('beans', 'Tinned beans', 420, ['food']));
      state.packs.kirsty.push(WATER_K(), objectItem('dressing', 'Sterile dressing', 110, ['dressing']), objectItem('dogfood', 'Dog food (800 g)', 800, ['dog_food']));
      state.journal = [{ when: formatShort(state), label: 'Two months after the outbreak: a woman arrived at the cottage gate.' }];
    }
    return state;
  }
  function startGame(day) { game = createGame(day); saveGame(); openGame(); }
  function random(s) { s.rng = (Math.imul(1664525, s.rng) + 1013904223) >>> 0; return s.rng / 4294967296; }
  function packWeight(s, owner) { return s.packs[owner].reduce((sum, item) => sum + item.mass, 0); }
  function has(s, owner, id) { return s.packs[owner].some(item => item.id === id); }
  function canAdd(s, owner, item) { return packWeight(s, owner) + item.mass <= MAX_PACK[owner] && !Object.values(s.packs).flat().some(x => x.id === item.id); }
  function add(s, owner, item) { if (!canAdd(s, owner, item)) return false; s.packs[owner].push(item); return true; }
  function take(s, owner, id) { const idx = s.packs[owner].findIndex(item => item.id === id); if (idx < 0) return null; return s.packs[owner].splice(idx, 1)[0]; }
  function changeTrust(s, n) { s.trust = Math.min(100, Math.max(0, s.trust + n)); }
  function trauma(s, owner, wound, hpLost, bleeding = 0) {
    const p = s.people[owner];
    p.hp = Math.max(0, p.hp - hpLost);
    if (!p.traumas.includes(wound)) p.traumas.push(wound);
    p.bleeding = Math.max(p.bleeding, bleeding);
  }
  function note(s, text) { s.lastResult = text; }
  function dogFoodAvailable(s) { return Object.values(s.packs).flat().some(i => i.tags.includes('dog_food') && i.mass >= 400); }
  function feedDog(s, name) {
    const dog = s.dogs[name];
    if (dog.lost || dog.hp <= 0) return false;
    for (const owner of Object.keys(s.packs)) {
      const item = s.packs[owner].find(i => i.tags.includes('dog_food') && i.mass >= 400);
      if (!item) continue;
      if (item.mass === 400) take(s,owner,item.id);
      else { item.mass -= 400; item.name = `Dog food portion (${item.mass} g)`; }
      dog.fedAt = s.minutes;
      if (dog.mood !== 'Terrified') dog.mood = 'Fed / attentive';
      note(s, `${name === 'ziggy' ? 'Ziggy' : 'Bella'} has been fed. The other dog still has separate needs.`);
      return true;
    }
    return false;
  }
  function move(s, where) { s.location = where; }
  function weatherAdvance(s, startingWeather, minutes, sheltered) {
    // The exposed-turn rule is deliberately an abstraction for gameplay.
    Object.keys(s.people).forEach(who => {
      const p = s.people[who];
      if (p.hp === 0) return;
      const protectedPerson = sheltered === true || (sheltered && sheltered[who] === true);
      p.sheltered = protectedPerson;
      if (protectedPerson || startingWeather !== 'HEAVY RAIN') p.wetTurns = 0;
      else {
        p.wetTurns++;
        if (p.wetTurns >= 3) {
          if (!p.traumas.includes('HYPOTHERMIA')) p.traumas.push('HYPOTHERMIA');
          p.hp = Math.max(0, p.hp - 10);
          note(s, 'Prolonged exposure to the rain is taking a serious toll. Find roofed shelter.');
        }
      }
      if (p.bleeding > 0) {
        const loss = Math.ceil(minutes * p.bleeding);
        p.hp = Math.max(0, p.hp - Math.ceil(loss / 2));
        p.consciousness = Math.max(0, p.consciousness - loss);
        if (p.hp === 0) note(s, `${who === 'layken' ? 'Layken' : 'Kirsty'} has died from untreated injuries.`);
      }
    });
    Object.values(s.dogs).forEach(dog => {
      if (dog.hp > 0 && !dog.lost && s.minutes - dog.fedAt >= 720 && dog.mood !== 'Terrified') dog.mood = 'Hungry / unsettled';
    });
    if (s.minutes >= s.weatherUntil) {
      const next = { CLEAR: ['FOGGY', 'HEAVY RAIN'], FOGGY: ['CLEAR', 'HEAVY RAIN'], 'HEAVY RAIN': ['CLEAR', 'FOGGY'] }[s.weather];
      s.weather = next[Math.floor(random(s) * next.length)];
      s.weatherUntil = s.minutes + 120 + Math.floor(random(s) * 240);
    }
    Object.values(s.people).forEach(p => {
      if (p.sheltered && p.traumas.includes('HYPOTHERMIA')) p.traumas = p.traumas.filter(t => t !== 'HYPOTHERMIA');
    });
  }
  function when(s) { return new Date(START_UTC + s.minutes * 60000); }
  function dayNumber(s) { return Math.floor((s.minutes + 492) / 1440) + 1; }
  function formatTime(s) { return new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Brisbane', hour: '2-digit', minute: '2-digit', hour12: true }).format(when(s)); }
  function formatDate(s) { return new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Brisbane', day: 'numeric', month: 'short', year: 'numeric' }).format(when(s)); }
  function formatShort(s) { return `Day ${dayNumber(s)} · ${formatTime(s)}`; }
  function trustStage(n) { if (n < 25) return 'HYSTERIC'; if (n < 40) return 'FRACTURED'; if (n < 50) return 'STRAINED'; if (n <= 80) return 'GUARDED'; if (n < 90) return 'STEADY'; return 'LOCKSTEP'; }
  function decide(label, minutes, next, details = {}) { return { label, minutes, next, ...details }; }
  const ready = (s, owner, id) => has(s, owner, id);

  // The only data attached to a choice describes the action currently available.
  // Unchosen branches do not advance, consume supplies or alter relationships.
  function sceneOptions(s) {
    const pantry = !s.flags.pantry;
    const shed = !s.flags.shed;
    const water = !s.flags.waterCache;
    switch (s.scene) {
      case 'home-alert': return [
        decide('Check the doors and windows', 20, 'home-door', { hint: 'Inspect the house before anyone comes inside' }),
        decide('Check household supplies', 20, 'home-supplies', { hint: 'See what food, water and equipment you have' }),
        decide('Talk with Kirsty', 5, 'home-talk', { hint: 'Make a plan together' })
      ];
      case 'home-door': return [
        decide('Brace the loose rear door', 15, 'home-braced', { hint: 'Use a dining chair to obstruct the track', effect: x => note(x, 'The chair obstructs the door. It could still fail under force.') }),
        decide('Observe the back fence from inside', 8, 'home-fence', { hint: 'Keep the glass between you and the noise' }),
        decide('Gather water and food supplies', 22, 'home-supplies')
      ];
      case 'home-braced': return [
        decide('Prepare the car for an evacuation', 25, 'home-load'),
        decide('Quietly check the fence again', 8, 'home-fence'),
        decide('Check the pantry before leaving', 15, 'home-supplies')
      ];
      case 'home-talk': return [
        decide('Agree to prepare for evacuation', 16, 'home-load', { effect: x => { changeTrust(x, 3); note(x, 'Kirsty agrees that the car should be ready.'); } }),
        decide('Take inventory together', 18, 'home-supplies', { effect: x => changeTrust(x, 1) }),
        decide('Check the rear door first', 15, 'home-door')
      ];
      case 'home-supplies': return [
        decide('Pack sealed water and canned food', 12, 'home-load', {
          disabled: !pantry || !canAdd(s, 'layken', objectItem('home-water', 'Sealed water (1 L)', 1050, ['water'])) || !canAdd(s, 'kirsty', objectItem('home-food', 'Canned food', 480, ['food'])),
          hint: pantry ? 'Adds weight to both packs' : 'This cupboard has already been emptied',
          effect: x => { add(x, 'layken', objectItem('home-water', 'Sealed water (1 L)', 1050, ['water'])); add(x, 'kirsty', objectItem('home-food', 'Canned food', 480, ['food'])); x.flags.pantry = true; note(x, 'Packed one sealed bottle of water and one can of food.'); }
        }),
        decide('Check the emergency radio', 8, 'home-radio'),
        decide('Return to the rear door', 5, 'home-door')
      ];
      case 'home-radio': return [
        decide('Prepare the vehicle immediately', 20, 'home-load'),
        decide('Check the fence before moving outside', 8, 'home-fence'),
        decide('Look for more supplies', 12, 'home-supplies')
      ];
      case 'home-fence': return [
        decide('Retreat and prepare the car', 17, 'home-load'),
        decide('Call out to the neighbour from inside', 4, 'home-contact', { effect: x => { x.dogs.bella.mood = 'Alert'; note(x, 'No one gives an intelligible reply.'); } }),
        decide('Return to secure the house', 7, 'home-door')
      ];
      case 'home-contact': return [
        decide('Get the dogs into the car', 22, 'home-load', { effect: x => { x.dogs.ziggy.mood = 'Restless'; x.dogs.bella.mood = 'Watchful'; } }),
        decide('Leave the neighbour alone', 6, 'home-door'),
        decide('Take stock of supplies', 15, 'home-supplies')
      ];
      case 'home-load': return [
        decide('Leave Townsville by car', 50, 'road-exit', { hint: 'Avoid busy arterial roads', sheltered: true, effect: x => { move(x, 'Western outskirts, Townsville'); x.atmosphere = 'Traffic abandoned along the road'; } }),
        decide('Check household supplies one last time', 14, 'home-supplies'),
        decide('Wait behind the secured doors', 40, 'home-door', { effect: x => note(x, 'The sirens grow farther apart. There is still no reliable information.') })
      ];
      case 'road-exit': return [
        decide('Continue towards Hervey Range', 75, 'rural-arrival', { sheltered: true, effect: x => move(x, 'Rural cottage, Hervey Range') }),
        decide('Stop beside an abandoned service station', 18, 'roadside', { sheltered: false, effect: x => move(x, 'Abandoned service station, Townsville outskirts') }),
        decide('Stay in the vehicle and assess the road', 15, 'road-exit', { sheltered: true })
      ];
      case 'roadside': return [
        decide('Search a small, visible water cache', 12, 'road-exit', { sheltered: false, disabled: Boolean(s.flags.roadside) || !canAdd(s,'layken',objectItem('road-water', 'Sealed water (500 mL)',550,['water'])), hint: s.flags.roadside ? 'The cache is empty' : 'Stay within sight of the vehicle', effect: x => { x.flags.roadside = true; add(x, 'layken', objectItem('road-water', 'Sealed water (500 mL)', 550, ['water'])); note(x, 'Found a sealed 500 mL water bottle.'); move(x, 'Western outskirts, Townsville'); } }),
        decide('Abandon the stop and drive west', 75, 'rural-arrival', { sheltered: true, effect: x => move(x, 'Rural cottage, Hervey Range') }),
        decide('Return to the vehicle immediately', 5, 'road-exit', { sheltered: true, effect: x => move(x, 'Western outskirts, Townsville') })
      ];
      case 'rural-arrival': return [
        decide('Check the cottage and settle inside', 35, 'rural-hub', { sheltered: true }),
        decide('Search the nearby tool shed', 24, 'shed-search', { sheltered: true }),
        decide('Inspect the fence and gate', 17, 'perimeter-check', { sheltered: false })
      ];
      case 'gate-stranger': return [
        decide('Ask what happened to her brother', 4, 'gate-questions', { hint: 'Keep the security screen locked', sheltered: true }),
        decide('Step onto the covered porch to assess her', 4, 'gate-porch', { hint: 'Leave Kirsty and the dogs inside', sheltered: true }),
        decide('Close the door and refuse involvement', 4, 'gate-refuse', { effect: x => { changeTrust(x, -7); x.encounter = null; note(x, 'Kirsty watches the woman retreat into the rain without speaking.'); } })
      ];
      case 'gate-questions': return [
        decide('Ask her to bring her brother closer', 6, 'gate-negotiation', { hint: 'Do not open the property gate yet' }),
        decide('Go to the porch and check the ute', 5, 'gate-porch', { hint: 'Evaluate the situation from cover' }),
        decide('Refuse to risk the group', 4, 'gate-refuse', { effect: x => { changeTrust(x, -5); x.encounter = null; } })
      ];
      case 'gate-negotiation': return [
        decide('Agree to approach the ute together', 10, 'ute-approach', { sheltered: { layken: false, kirsty: true }, hint: 'Kirsty stays in the cottage with the dogs' }),
        decide('Ask the woman for more details', 5, 'gate-questions'),
        decide('Tell her you cannot help', 4, 'gate-refuse', { effect: x => { changeTrust(x, -5); x.encounter = null; } })
      ];
      case 'gate-porch': return [
        decide('Walk to the ute with the woman', 10, 'ute-approach', { sheltered: { layken: false, kirsty: true }, hint: 'Cross the muddy track in heavy rain' }),
        decide('Ask her to bring the injured man to the porch', 7, 'gate-negotiation', { sheltered: true }),
        decide('Return inside and end the conversation', 4, 'gate-refuse', { sheltered: true, effect: x => { changeTrust(x, -4); x.encounter = null; } })
      ];
      case 'ute-approach': return [
        decide('Fetch and use the sterile dressing', 15, 'ute-treated', { sheltered: { layken: false, kirsty: true }, disabled: !ready(s, 'kirsty', 'dressing'), hint: ready(s, 'kirsty', 'dressing') ? 'Consumes Kirsty’s dressing' : 'No sterile dressing remains', effect: x => { take(x,'kirsty','dressing'); changeTrust(x, 5); x.flags.brotherHelped = true; note(x, 'The dressing helps control external bleeding but cannot repair the underlying injury.'); } }),
        decide('Assess the injury and ask what happened', 6, 'ute-evaluate', { sheltered: { layken: false, kirsty: true } }),
        decide('Back away and return to the cottage', 12, 'gate-retreat', { sheltered: true, effect: x => { changeTrust(x, -3); x.encounter = null; } })
      ];
      case 'ute-evaluate': return [
        decide('Fetch and use the sterile dressing', 15, 'ute-treated', { sheltered: { layken: false, kirsty: true }, disabled: !ready(s,'kirsty','dressing'), hint: ready(s,'kirsty','dressing') ? 'Dressing will be consumed' : 'You have no dressing', effect: x => { take(x,'kirsty','dressing'); x.flags.brotherHelped = true; changeTrust(x,5); note(x,'The wound is still serious; definitive care is unavailable here.'); } }),
        decide('Apply direct pressure while she assists', 12, 'ute-treated', { sheltered: { layken: false, kirsty: true }, effect: x => { x.flags.brotherHelped = true; changeTrust(x, 3); note(x,'The bleeding appears reduced under sustained pressure, but the man remains in danger.'); } }),
        decide('Withdraw to the house', 12, 'gate-retreat', { sheltered: true, effect: x => { x.encounter = null; changeTrust(x,-3); } })
      ];
      case 'ute-treated': return [
        decide('Offer temporary cover in the open shed', 22, 'shed-guests', { sheltered: true, effect: x => { changeTrust(x,4); x.encounter = 'Injured man and his sister'; note(x,'The shed is dry but not secured; their stay cannot be guaranteed safe.'); } }),
        decide('Help them prepare to leave in the ute', 20, 'gate-after', { sheltered: true, effect: x => { x.encounter = null; changeTrust(x,2); note(x,'The woman thanks you and drives away slowly with her brother.'); } }),
        decide('Ask what they saw on the roads', 8, 'trade-news', { sheltered: { layken: false, kirsty: true } })
      ];
      case 'trade-news': return [
        decide('Give them the tinned beans for the road', 9, 'gate-after', { sheltered: true, disabled: !ready(s,'layken','beans'), hint: ready(s,'layken','beans') ? 'Consumes one can of beans' : 'No beans to give', effect: x => { take(x,'layken','beans'); x.encounter = null; changeTrust(x,3); note(x,'They leave with the food. Kirsty sees you chose to share scarce supplies.'); } }),
        decide('Let them depart with what they have', 10, 'gate-after', { sheltered: true, effect: x => { x.encounter = null; note(x,'The ute disappears behind the rain.'); } }),
        decide('Offer shelter in the open shed', 22, 'shed-guests', { sheltered: true, effect: x => { x.encounter = 'Injured man and his sister'; changeTrust(x, 4); } })
      ];
      case 'shed-guests': return [
        decide('Bring fresh water to the shed', 12, 'gate-after', { disabled: !ready(s,'layken','water-layken') && !ready(s,'kirsty','water-kirsty'), hint: 'Consumes one full water bottle', sheltered: true, effect: x => { const who = has(x,'layken','water-layken') ? 'layken' : 'kirsty'; take(x,who,who === 'layken' ? 'water-layken' : 'water-kirsty'); x.encounter = null; changeTrust(x,3); note(x,'The siblings have water and cover. They promise to leave after the storm.'); } }),
        decide('Ask them to leave when the rain eases', 10, 'gate-after', { sheltered: true, effect: x => { x.encounter = null; note(x,'They agree to remain in the open shed only until the rain slows.'); } }),
        decide('Keep watch from the cottage', 35, 'gate-after', { sheltered: true, effect: x => { x.encounter = null; x.dogs.bella.mood = 'Watchful'; note(x,'The siblings eventually drive away. The shed is empty again.'); } })
      ];
      case 'gate-refuse': return [
        decide('Return to the cottage routine', 12, 'rural-hub', { sheltered: true }),
        decide('Observe the ute from behind a window', 15, 'gate-observe', { sheltered: true }),
        decide('Listen to the battery radio', 18, 'radio-monitor', { sheltered: true })
      ];
      case 'gate-observe': return [
        decide('Remain inside and let her leave', 25, 'gate-after', { sheltered: true }),
        decide('Call out and offer to reconsider', 7, 'gate-porch', { sheltered: true, disabled: !!s.flags.visitorsDeparted, effect: x => x.encounter = 'Unknown woman at gate' }),
        decide('Turn away and check your supplies', 10, 'rural-hub', { sheltered: true })
      ];
      case 'gate-retreat': return [
        decide('Secure the doors and remain inside', 12, 'rural-hub', { sheltered: true }),
        decide('Observe the ute from the window', 15, 'gate-observe', { sheltered: true }),
        decide('Check how Kirsty and the dogs are coping', 10, 'rural-hub', { sheltered: true, effect: x => { x.dogs.bella.mood = 'Watchful'; changeTrust(x,1); } })
      ];
      case 'gate-after': return [
        decide('Return to the cottage and reassess supplies', 20, 'rural-hub', { sheltered: true }),
        decide('Search the tool shed', 23, 'shed-search', { sheltered: true }),
        decide('Inspect the gate after the visitors leave', 12, 'perimeter-check', { sheltered: false })
      ];
      case 'rural-hub': return [
        decide('Search the cottage tool shed', 25, 'shed-search', { sheltered: true, hint: 'Find equipment that might help secure the property' }),
        decide('Collect and treat drinking water', 35, 'water-collection', { sheltered: true, hint: 'Rainwater must be made safe before storing' }),
        decide('Plan the next few hours', 5, 'rural-plan', { sheltered: true, hint: 'Care, rest, repairs or a supply trip' })
      ];
      case 'rural-plan': return [
        decide('Check the dogs and supplies', 6, 'dog-care'),
        decide('Inspect the gate and cottage', 12, 'perimeter-check', { sheltered: false }),
        decide('Plan a trip to the nearby farm', 10, 'farm-plan')
      ];
      case 'farm-plan': return [
        decide('Walk to the abandoned farm together', 45, 'farm-arrival', { sheltered: false, effect: x => move(x, 'Abandoned farm, Hervey Range') }),
        decide('Rest in the cottage for two hours', 120, 'rural-hub', { effect: x => { if (!x.flags.gateRepaired) note(x,'You rest fitfully. The damaged gate leaves you uneasy.'); else note(x,'The repaired gate holds during a quiet rest.'); } }),
        decide('Return to the cottage routine', 5, 'rural-hub')
      ];
      case 'farm-arrival': return [
        decide('Search the old feed room', 20, 'farm-feed'),
        decide('Check the farm storage shelves', 20, 'farm-store'),
        decide('Walk back to the cottage', 45, 'rural-hub', { sheltered: false, effect: x => move(x,'Rural cottage, Hervey Range') })
      ];
      case 'farm-feed': return [
        decide('Pack a sealed bag of dog food', 8, 'farm-arrival', { disabled: !!s.flags.farmFeed || !canAdd(s,'kirsty',objectItem('farm-dogfood','Dog food (800 g)',800,['dog_food'])), effect: x => { add(x,'kirsty',objectItem('farm-dogfood','Dog food (800 g)',800,['dog_food'])); x.flags.farmFeed=true; note(x,'Kirsty packs the last sealed bag.'); } }),
        decide('Look in the storage room', 8, 'farm-store'),
        decide('Leave the feed room', 5, 'farm-arrival')
      ];
      case 'farm-store': return [
        decide('Pack a sealed water bottle and food tin', 10, 'farm-arrival', { disabled: !!s.flags.farmStore || !canAdd(s,'layken',objectItem('farm-water','Sealed water (1 L)',1050,['water'])) || !canAdd(s,'kirsty',objectItem('farm-food','Food tin',450,['food'])), effect: x => { add(x,'layken',objectItem('farm-water','Sealed water (1 L)',1050,['water'])); add(x,'kirsty',objectItem('farm-food','Food tin',450,['food'])); x.flags.farmStore=true; note(x,'The last intact supplies are now packed.'); } }),
        decide('Check the feed room', 8, 'farm-feed'),
        decide('Return outside', 5, 'farm-arrival')
      ];
      case 'shed-search': return [
        decide('Take the hammer and short lumber offcuts', 18, 'rural-hub', { sheltered: true, disabled: !shed || !canAdd(s,'layken',objectItem('hammer','Claw hammer',650,['construction_tool'])) || !canAdd(s,'kirsty',objectItem('lumber','Lumber offcuts (3 kg)',3000,['lumber'])), hint: shed ? 'Layken takes the hammer; Kirsty carries timber' : 'Already collected', effect: x => { x.flags.shed=true; add(x,'layken',objectItem('hammer','Claw hammer',650,['construction_tool'])); add(x,'kirsty',objectItem('lumber','Lumber offcuts (3 kg)',3000,['lumber'])); note(x,'The tools and lumber are now assigned to separate packs.'); } }),
        decide('Inspect the shed doors for weaknesses', 16, 'perimeter-check', { sheltered: false }),
        decide('Return and check on the dogs', 10, 'dog-care', { sheltered: true })
      ];
      case 'dog-care': return [
        decide('Feed Ziggy one 400 g portion', 6, 'dog-care', { sheltered: true, disabled: !dogFoodAvailable(s) || s.dogs.ziggy.lost || s.dogs.ziggy.hp <= 0, hint: dogFoodAvailable(s) ? 'A portion of the dog food is consumed' : 'No suitable food remains', effect: x => feedDog(x, 'ziggy') }),
        decide('Feed Bella one 400 g portion', 6, 'dog-care', { sheltered: true, disabled: !dogFoodAvailable(s) || s.dogs.bella.lost || s.dogs.bella.hp <= 0, hint: dogFoodAvailable(s) ? 'A portion of the dog food is consumed' : 'No suitable food remains', effect: x => feedDog(x, 'bella') }),
        decide('Go back to the cottage routine', 6, 'rural-hub', { sheltered: true })
      ];
      case 'water-collection': return [
        decide('Boil and bottle one litre of rainwater', 28, 'rural-hub', { sheltered: true, disabled: !water || !canAdd(s,'kirsty',objectItem('stored-water','Boiled rainwater (1 L)',1080,['water'])), hint: water ? 'Uses the last gas for the small stove' : 'The remaining stove fuel is gone', effect: x => { add(x,'kirsty',objectItem('stored-water','Boiled rainwater (1 L)',1080,['water'])); x.flags.waterCache=true; note(x,'One litre has been treated and stored. There is no stove gas left for a second batch.'); } }),
        decide('Check the water tank for leaks', 18, 'water-tank', { sheltered: false }),
        decide('Return inside without collecting water', 7, 'rural-hub', { sheltered: true })
      ];
      case 'water-tank': return [
        decide('Mark the cracked fitting for repair', 17, 'rural-hub', { sheltered: false, effect: x => { x.flags.tankDamaged = true; note(x,'A fitting is cracked. You lack a replacement part.'); } }),
        decide('Check the gate while outside', 13, 'perimeter-check', { sheltered: false }),
        decide('Head back into the cottage', 9, 'rural-hub', { sheltered: true })
      ];
      case 'perimeter-check': return [
        decide('Repair the loose gate latch', 35, 'rural-hub', { sheltered: false, disabled: !has(s,'layken','hammer') || !has(s,'kirsty','lumber') || Boolean(s.flags.gateRepaired), hint: s.flags.gateRepaired ? 'Latch already reinforced' : 'Requires hammer and lumber offcuts', effect: x => { const plank=take(x,'kirsty','lumber'); if(plank) { x.flags.gateRepaired=true; note(x,'The gate has a basic temporary repair, not a secure perimeter.'); } } }),
        decide('Check the road from behind the fence', 12, 'road-watch', { sheltered: false }),
        decide('Get back under the roof', 9, 'rural-hub', { sheltered: true })
      ];
      case 'road-watch': return [
        decide('Retreat to the cottage', 12, 'rural-hub', { sheltered: true }),
        decide('Continue observing for a short while', 30, 'road-watch', { sheltered: false, effect: x => { x.dogs.ziggy.mood='Watchful'; note(x,'Nothing approaches. Distance and rain still limit what you can see.'); } }),
        decide('Check the water tank on the way back', 18, 'water-tank', { sheltered: false })
      ];
      case 'radio-monitor': return [
        decide('Write down the broken radio transmission', 14, 'rural-hub', { sheltered: true, effect: x => { x.flags.radioMessage=true; note(x,'You record the frequency and fragments, but cannot verify the message.'); } }),
        decide('Return to the cottage window', 10, 'road-watch', { sheltered: true }),
        decide('Switch off the radio and rest', 40, 'rural-hub', { sheltered: true })
      ];
      default: return [
        decide('Return to shelter', 10, 'rural-hub', { sheltered: true }),
        decide('Check your supplies', 10, 'shed-search', { sheltered: true }),
        decide('Inspect the perimeter', 10, 'perimeter-check', { sheltered: false })
      ];
    }
  }

  // Story prose for the CURRENT scene only, kept separate from simulation logic.
  function sceneText(s) {
    const wet = s.weather === 'HEAVY RAIN';
    const prior = s.flags.radioMessage ? 'The unverified radio message is still written in your notebook.' : 'The battery radio remains quiet.';
    switch (s.scene) {
      case 'home-alert': return ['Day 1 — Something is wrong', '08:12 · THE FIRST ALERT', [
        'Your phone vibrates against the bedside table. EMERGENCY ALERT — REMAIN INDOORS. Outside, sirens overlap somewhere along the main road.',
        'Kirsty stands by the window in her Army PT shirt. “Layken, come look at this.” A car sits abandoned in the street, its driver’s door open. Ziggy raises his head. Bella watches the hallway. Then three hard knocks come from the neighbouring house.'
      ]];
      case 'home-door': return ['The back door', 'DAY 1 · HOME SECURITY', [
        'The front door is locked and the windows appear intact. But the rear sliding door latch slips when you pull on it.',
        '“That won’t hold if someone pushes,” Kirsty says. There is a dull thud beyond the back fence. Bella’s ears lift. Kirsty lowers her voice. “Something is out there.”'
      ]];
      case 'home-braced': return ['Temporary protection', 'DAY 1 · SECURING HOME', [
        'A heavy chair wedges against the sliding door track. It buys some resistance, not certainty.',
        'Kirsty tests it once. “Better than nothing. But if we need to leave, I want the car ready.” Ziggy circles back into the living room.'
      ]];
      case 'home-talk': return ['Make a decision', 'DAY 1 · KIRSTY', [
        'Kirsty sits at the kitchen table, phone in hand. There are missed calls but no service reliable enough to return them.',
        '“We can’t just stand here,” she says. “We need water, the dogs, and a way out if things get worse.”'
      ]];
      case 'home-supplies': return ['What you can carry', 'DAY 1 · INVENTORY', [
        'You pull open the kitchen cupboards. There is some canned food, a sealed water bottle and ordinary household items. You cannot take everything.',
        'Kirsty looks toward the garage. “Take what matters, not what looks useful.” Every kilogram carried is a kilogram you have to move later.'
      ]];
      case 'home-radio': return ['No clear answers', 'DAY 1 · BROADCAST', [
        'The emergency radio crackles with fragments of traffic warnings and a request to remain indoors. Then the broadcast drops.',
        '“They’re not telling us what’s happening,” Kirsty says, lowering the volume.'
      ]];
      case 'home-fence': return ['Beyond the fence', 'DAY 1 · UNCONFIRMED THREAT', [
        'Through the kitchen window you see movement between fence palings, but the angle is wrong to identify a person.',
        'Another dull knock comes from the neighbouring property. You cannot tell whether someone needs help or is trying to get through.'
      ]];
      case 'home-contact': return ['No reply', 'DAY 1 · NEIGHBOUR', [
        'Your call carries across the fence. The noise stops briefly, then returns as an uneven scrape.',
        'Kirsty touches your shoulder. “Whatever that is, we’re not getting an answer.” Bella stands stiffly behind her.'
      ]];
      case 'home-load': return ['The vehicle is ready', 'DAY 1 · PREPARING TO LEAVE', [
        'You gather the car keys and check the vehicle. The dogs stay close as you work. The road outside is less busy than it should be.',
        'Kirsty watches the street from the doorway. “If we go now, we might get ahead of this.”'
      ]];
      case 'road-exit': return ['The western road', 'DAY 1 · LEAVING TOWNSVILLE', [
        'A bus sits across one lane and several cars are abandoned near the intersection. You take a slower route out of the suburbs.',
        'Kirsty keeps an eye on the dogs in the back. There is no useful traffic information, and fuel is finite.'
      ]];
      case 'roadside': return ['The abandoned service station', 'DAY 1 · ROADSIDE', [
        'The station forecourt is empty. Shattered glass lies close to the entrance. A few sealed supplies remain near a toppled drinks stand.',
        'The car stays in sight. This is not a place to search for long.'
      ]];
      case 'rural-arrival': return ['A cottage beyond the range', 'DAY 1 · TEMPORARY SHELTER', [
        'The small cottage looks intact from the driveway. There is a corrugated roof, a tool shed and a fence that has seen better days.',
        '“It’s not a fortress,” Kirsty says, “but we can at least get out of sight.” Ziggy noses the grass. Bella remains close.'
      ]];
      case 'gate-stranger': return ['The stranger at the gate', 'DAY 62 · THE VISITOR', [
        'Rain hammers the tin roof of the rural cottage. You hold the locked security screen between yourself and a soaked woman at the gate.',
        '“My brother! He’s in the ute down the track. He’s bleeding badly from his leg.” Her hands tremble as she points into the rain. Kirsty stands beside you. “Layken,” she whispers, “we’ve got one sterile dressing left.” You can barely make out the vehicle.'
      ]];
      case 'gate-questions': return ['Her brother in the ute', 'DAY 62 · QUESTIONS', [
        '“He caught his leg on some torn metal,” the woman says. “We tried to stop the bleeding, but the cloth is soaked through.” Her voice cracks on the last word.',
        'Kirsty studies her from inside the screen. “Ask her who else is out there,” she murmurs. The woman says it is only the two of them, but you have no way to verify that.'
      ]];
      case 'gate-negotiation': return ['An impossible distance', 'DAY 62 · THE GATE', [
        'The woman looks back toward the ute. “He can’t walk,” she says. “Please, just come and see.”',
        'From the doorway, Kirsty catches your eye. “We can help, but we need to be careful. And that rain is getting worse.”'
      ]];
      case 'gate-porch': return ['Under the porch roof', 'DAY 62 · FIRST CONTACT', [
        'You step onto the covered porch. The woman keeps her hands visible and stops beyond the gate.',
        'Her clothes are muddy and her face is exhausted. “I’m Sarah,” she says. “Please. The ute’s right there.” You still cannot see inside it clearly.'
      ]];
      case 'ute-approach': return ['The injured man', 'DAY 62 · AT THE VEHICLE', [
        'You reach the ute. A pale man sits in the passenger seat with blood on the fabric around his lower leg. He is conscious, breathing quickly and struggling to speak.',
        '“My name’s Ben,” he manages. His sister grips the door frame. You cannot know the full extent of the damage without proper medical equipment. Kirsty is back at the cottage with the dogs.'
      ]];
      case 'ute-evaluate': return ['More than a bandage', 'DAY 62 · ASSESSING THE WOUND', [
        'Ben says the injury happened while climbing over debris. His trouser leg is torn and he looks faint.',
        'Sarah asks what you can do. You have no ambulance, no way to test for internal injuries and only limited supplies. Remaining exposed in the storm will not help.'
      ]];
      case 'ute-treated': return ['The price of helping', 'DAY 62 · DIFFICULT CARE', [
        'The bleeding appears more controlled for now, but Ben is still pale and weak. The injury remains serious. Sarah exhales, then immediately looks frightened again.',
        '“Thank you,” she says. “But where do we go?” The cottage has limited space; the shed offers cover without making it secure.'
      ]];
      case 'trade-news': return ['News from the roads', 'DAY 62 · SURVIVOR REPORT', [
        'Sarah says the western road is littered with abandoned vehicles. She heard distant machinery yesterday, but could not find the source.',
        '“Some people are still moving between properties,” she says. “That’s all I know.” Her account is first-hand but incomplete.'
      ]];
      case 'shed-guests': return ['Two strangers under your roofline', 'DAY 62 · OPEN SHED', [
        'Sarah helps Ben into the open shed, where he can sit out of the downpour. Kirsty stays near the cottage entrance, watching without threatening them.',
        '“Not inside the house,” she says quietly to you. “We don’t know them, and we don’t have much.”'
      ]];
      case 'gate-refuse': return ['A door closed', 'DAY 62 · CONSEQUENCES', [
        'You close the security screen and step away. The woman calls once more before her voice fades into the sound of rainfall.',
        'Kirsty does not argue. She looks at the dressing in her bag, then at the dogs. Neither of you knows what will happen to the strangers.'
      ]];
      case 'gate-observe': return ['The ute remains', 'DAY 62 · WATCHING', [
        'Water streams down the window, breaking the ute into dark shapes. Its engine has not started.',
        'Kirsty stands a step behind you. “We could still change our minds,” she says. “Or leave this alone.”'
      ]];
      case 'gate-retreat': return ['Back from the track', 'DAY 62 · WITHDRAWAL', [
        'You return to the cottage soaked through. Kirsty helps get the door shut. Ziggy sniffs at your wet clothes and backs away.',
        '“What happened?” she asks. Outside, you hear the ute door close.'
      ]];
      case 'gate-after': return ['An uncertain quiet', 'DAY 62 · AFTER THE VISIT', [
        'The track is quiet again. The gate stands where it did before, and the cottage has the same weak points.',
        'Kirsty pours a little water into a cup and sets it down between you. “All right,” she says. “What do we need most now?”'
      ]];
      case 'rural-hub': return ['Another day to survive', `DAY ${dayNumber(s)} · THE COTTAGE`, [
        `${wet ? 'Rain rattles against the roof and the ground around the gate has turned to mud.' : 'The weather has shifted, exposing the long track and the neglected fence.'} The cottage remains only a temporary shelter.`,
        `Kirsty checks the remaining supplies while Bella watches the door. ${prior} Food, drinking water and the condition of the property remain pressing concerns.`
      ]];
      case 'rural-plan': return ['The next few hours', 'COTTAGE · PLANNING', ['Kirsty spreads the remaining supplies on the table. “We need to make these last.” The dogs watch the door.']];
      case 'farm-plan': return ['Beyond the cottage', 'HERVEY RANGE · TRAVEL', ['An old farm lies within walking distance. The road is exposed and the weather could change while you are away.']];
      case 'farm-arrival': return ['The abandoned farm', 'SCAVENGING · FARM', ['The small outbuildings are quiet. A feed room and storage room remain accessible. You cannot tell when someone last visited.']];
      case 'farm-feed': return ['The feed room', 'SCAVENGING · ANIMAL SUPPLIES', [s.flags.farmFeed ? 'The shelf where the sealed food sat is empty.' : 'An unopened bag of dog food sits on a dry shelf.']];
      case 'farm-store': return ['The storage room', 'SCAVENGING · FOOD AND WATER', [s.flags.farmStore ? 'Only damaged packaging remains.' : 'One sealed bottle and one intact tin remain on the shelves.']];
      case 'shed-search': return ['The tool shed', 'SUPPLIES · OUTBUILDING', [
        s.flags.shed ? 'The hammer and timber have already been collected.' : 'Inside the little shed are a usable hammer and several short timber offcuts. Neither is enough to secure the whole cottage.',
        'The roof is sound enough to keep off the rain. Dust covers the shelves. You check each item before deciding what to carry.'
      ]];
      case 'dog-care': return ['Four paws at the door', 'THE DOGS · DAILY CARE', [
        'Ziggy noses the bag as Kirsty brings it down from the shelf. Bella sits a little farther back, watching every movement.',
        `${Object.values(s.packs).flat().filter(i => i.tags.includes('dog_food')).reduce((n,i)=>n+i.mass,0)} g of suitable food remains. Feeding one dog does not automatically feed the other.`
      ]];
      case 'water-collection': return ['What the rain provides', 'SUPPLIES · DRINKING WATER', [
        'A roof gutter carries rainwater into a dirty collection area. Untreated runoff could make you sick, and the little stove has very little gas left.',
        s.flags.waterCache ? 'The stove fuel has been used. No second batch can be prepared here.' : 'Kirsty finds one clean spare container in the cottage. You can prepare a single batch if you spend the fuel.'
      ]];
      case 'water-tank': return ['The cracked fitting', 'SUPPLIES · WATER TANK', [
        'The water tank is still standing, but a cracked fitting is letting water seep down the side.',
        'You cannot fix it with a pocket knife or wishful thinking. You would need a compatible part and tools.'
      ]];
      case 'perimeter-check': return ['A weak gate', 'DEFENCE · PROPERTY', [
        'The gate hangs slightly out of square, and one latch plate is loose. The fence offers privacy but little reliable protection.',
        'You can make a small repair with proper materials, but two people cannot make this whole rural property impregnable.'
      ]];
      case 'road-watch': return ['The empty track', 'OBSERVATION · HERVEY RANGE', [
        'From behind the fence you watch the track toward the road. There is distant movement in the trees, but nothing identifiable.',
        'The longer you stay outside, the more vulnerable you are to weather and anyone approaching from another direction.'
      ]];
      case 'radio-monitor': return ['Voices through static', 'COMMUNICATIONS · COTTAGE', [
        'A weak signal sputters from the battery radio. You make out “western route” and “supplies,” then a burst of interference.',
        'Kirsty turns the dial twice. “Could be an old rebroadcast,” she says. You cannot verify who is speaking or whether the message is current.'
      ]];
      default: return ['Under the same sky', 'SURVIVAL · NEXT STEPS', [ 'The day moves on. The shelter, your supplies and the people around you still need attention.' ]];
    }
  }

  function transition(state, index, expectedRevision) {
    if (state.revision !== expectedRevision || !Number.isInteger(index)) return {ok:false, reason:'stale or invalid choice', state};
    if (state.people.layken.hp === 0) return {ok:false, reason:'campaign ended', state};
    const selected = sceneOptions(state)[index];
    if (!selected || selected.disabled) return {ok:false, reason:'choice unavailable', state};
    const next = JSON.parse(JSON.stringify(state));
    const from = next.scene, beforeWeather = next.weather;
    const before = {minutes:next.minutes, trust:next.trust, hp:[next.people.layken.hp,next.people.kirsty.hp]};
    next.lastResult = '';
    if (typeof selected.effect === 'function') selected.effect(next);
    next.minutes += selected.minutes;
    weatherAdvance(next, beforeWeather, selected.minutes, selected.sheltered ?? true);
    next.scene = selected.next;
    if (next.scene === 'gate-porch') next.encounter = 'Sarah — woman at the gate';
    if (['ute-approach','ute-evaluate','ute-treated','trade-news'].includes(next.scene)) next.encounter = 'Sarah and Ben — injured travellers';
    if (['gate-after','rural-hub'].includes(next.scene)) {
      if (from.startsWith('gate-') || ['ute-treated','trade-news','shed-guests'].includes(from)) next.flags.visitorsDeparted = true;
      next.encounter = null;
    }
    if (next.scene === 'rural-hub') next.flags.ruralSettled = true;
    next.revision++;
    next.journal.unshift({when:formatShort(next),label:selected.label});
    next.journal = next.journal.slice(0,14);
    next.history.push({revision:next.revision, from, index, choice:selected.label, to:next.scene, before, after:{minutes:next.minutes,trust:next.trust,hp:[next.people.layken.hp,next.people.kirsty.hp]}, result:next.lastResult});
    validate(next);
    return {ok:true,state:next};
  }
  function validate(s) {
    const check=(v,m)=>{if(!v) throw Error(m);};
    check(s.version===2 && Number.isInteger(s.revision) && s.revision>=0,'invalid save version/revision');
    check(Number.isFinite(s.minutes) && s.minutes>=0,'invalid time');
    check(s.trust>=0 && s.trust<=100,'invalid trust');
    check(['CLEAR','FOGGY','HEAVY RAIN'].includes(s.weather),'invalid weather');
    check(Array.isArray(s.history),'invalid history');
    const ids=new Set();
    for(const owner of ['layken','kirsty']) {
      const p=s.people[owner];
      check(p.hp>=0 && p.hp<=100 && p.consciousness>=0 && p.consciousness<=100,'invalid health');
      check(packWeight(s,owner)<=MAX_PACK[owner],'pack over capacity');
      for(const i of s.packs[owner]) {check(Number.isInteger(i.mass)&&i.mass>0,'invalid item mass');check(!ids.has(i.id),'duplicate item');ids.add(i.id);}
    }
    for(const dog of Object.values(s.dogs)) check(dog.hp>=0&&dog.hp<=100&&Number.isFinite(dog.fedAt),'invalid dog');
    if(s.people.layken.hp>0) {const opts=sceneOptions(s);check(opts.length===3 && opts.some(o=>!o.disabled),'invalid choice menu');check(sceneText(s)[0]!=='Under the same sky','unknown scene: '+s.scene);}
    return true;
  }
  function migrate(s) {
    if(s.version===1) { s.version=2; s.startDay=null; s.seed=null; s.rng=(Date.now()>>>0)||1; s.history=[]; s.migrated=true; }
    validate(s); return s;
  }
  let lastTests=null, errors=[];
  function recordError(e) { errors.push(String(e?.stack || e)); if(errors.length>100) errors.shift(); }
  function onChoice(index, revision=game?.revision) {
    if (!game) return;
    if(game.people.layken.hp===0) { if(index===0 && revision===game.revision) startGame(1); return; }
    try {
      const result=transition(game,index,revision);
      if(!result.ok) return;
      game=result.state; saveGame(); render();
      window.scrollTo({top:0,behavior:'smooth'});
    } catch(e) { recordError(e); $('saveStatus').textContent='TURN ERROR — EXPORT REPORT'; }
  }
  function saveGame() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)); $('saveStatus').textContent = 'PROGRESS SAVED'; }
    catch (e) { recordError(e); $('saveStatus').textContent = 'LOCAL SAVING UNAVAILABLE'; }
  }
  function loadGame() {
    try {
      const raw=localStorage.getItem(SAVE_KEY)||localStorage.getItem(legacyKey);
      return raw?migrate(JSON.parse(raw)):null;
    } catch(e) {recordError(e);return null;}
  }
  const api={BUILD,createGame,transition,validate,sceneOptions,sceneText,packWeight,add,take,objectItem,feedDog,weatherAdvance,trauma,migrate,trustStage};
  if(typeof module!=='undefined' && module.exports) {module.exports=api;return;}
  window.AshesEngine=api;
  window.addEventListener('error', e=>recordError(e.error||e.message));
  window.addEventListener('unhandledrejection',e=>recordError(e.reason));
  function downloadReport() {
    const payload={build:BUILD,exportedAt:new Date().toISOString(),browser:navigator.userAgent,feedback:$('feedback').value,tests:lastTests,errors,state:game||loadGame()};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download=`ashes-playtest-${Date.now()}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function runBrowserTests() {
    try { lastTests=window.AshesTests.run(api); $('testOutput').textContent=`${lastTests.passed}/${lastTests.total} passed · ${lastTests.transitions} simulated turns\n`+lastTests.results.map(r=>`${r.ok?'PASS':'FAIL'}  ${r.name}${r.error?' — '+r.error:''}`).join('\n'); }
    catch(e) {recordError(e);$('testOutput').textContent=String(e);}
  }
  function openGame() {
    $('startScreen').classList.add('hidden');
    $('gameScreen').classList.remove('hidden');
    $('menuButton').classList.remove('hidden');
    render();
  }
  function showTitle() {
    $('startScreen').classList.remove('hidden');
    $('gameScreen').classList.add('hidden');
    $('menuButton').classList.add('hidden');
    $('continueButton').classList.toggle('hidden', !loadGame());
  }
  function setText(id, text) { $(id).textContent = String(text); }
  function renderPerson(id, p) {
    setText(id + 'HP', `${p.hp} / 100 HP`);
    $(id + 'Bar').style.width = `${p.hp}%`;
    $(id + 'Bar').classList.toggle('low', p.hp < 40);
    setText(id + 'Trauma', p.hp <= 0 ? 'DECEASED' : p.traumas.length ? p.traumas.join(' · ') : 'UNINJURED');
  }
  function appendTextEl(parent, tag, cls, value) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = value;
    parent.append(el);
    return el;
  }
  function renderPack(name, label, el) {
    const head = document.createElement('div');
    head.className = 'pack-heading';
    appendTextEl(head, 'span', '', label.toUpperCase() + ' PACK');
    appendTextEl(head, 'span', 'weight', `${(packWeight(game,name)/1000).toFixed(3)} / ${(MAX_PACK[name]/1000).toFixed(1)} kg`);
    el.append(head);
    if (!game.packs[name].length) { appendTextEl(el, 'div', 'inventory-empty', 'Empty'); return; }
    for (const item of game.packs[name]) {
      const row = document.createElement('div'); row.className = 'inventory-row';
      appendTextEl(row, 'span', '', item.name);
      appendTextEl(row, 'span', '', `${(item.mass/1000).toFixed(3)} kg`);
      el.append(row);
    }
  }
  function render() {
    if (!game) return;
    const dead = game.people.layken.hp <= 0;
    const [title, tag, paragraphs] = dead ? [
      'Game over', 'END OF THE ROAD', ['Layken can no longer continue. Your decisions, injuries and limited supplies brought this attempt to an end. Restart to try a different path.']
    ] : sceneText(game);
    const home = game.location.includes('Suburban home');
    const road = game.location.includes('Western outskirts') || game.location.includes('service station');
    const visual = $('sceneVisual');
    visual.className = `scene-visual ${home ? 'home-scene' : road ? 'road-scene' : 'rain-scene'} ${game.weather === 'HEAVY RAIN' ? '' : 'clear-scene'}`;
    setText('sceneEyebrow', tag);
    setText('sceneTimestamp', `${formatDate(game)} · ${formatTime(game)}`);
    setText('sceneTitle', title);
    setText('sceneLocation', `${game.location.toUpperCase()} · QLD`);
    setText('visualDay', `DAY ${dayNumber(game)}`);
    const body = $('sceneBody'); body.replaceChildren();
    paragraphs.forEach(p => appendTextEl(body, 'p', '', p));
    $('resultText').classList.toggle('hidden', !game.lastResult);
    setText('resultText', game.lastResult);
    setText('hudLocation', game.location);
    setText('hudWeather', game.weather);
    setText('hudDay', `Day ${dayNumber(game)}`);
    setText('hudTime', formatTime(game));
    setText('hudEncounter', game.encounter || 'None active');
    renderPerson('layken', game.people.layken);
    renderPerson('kirsty', game.people.kirsty);
    setText('trustStatus', trustStage(game.trust));
    setText('trustValue', `${game.trust}% TRUST`);
    for (const dogName of ['ziggy', 'bella']) {
      const el = $(dogName + 'Status'); el.replaceChildren();
      const dog = game.dogs[dogName];
      appendTextEl(el, 'strong', '', `${dogName === 'ziggy' ? '🐕 ZIGGY' : '🐕 BELLA'}`);
      appendTextEl(el, 'span', '', `${dog.physical} · ${dog.mood}`);
    }
    const inventory = $('inventories'); inventory.replaceChildren();
    renderPack('layken', 'Layken', inventory);
    renderPack('kirsty', 'Kirsty', inventory);
    const journal = $('journal'); journal.replaceChildren();
    (game.journal || []).slice(0, 7).forEach(entry => {
      const li = document.createElement('li');
      appendTextEl(li, 'time', '', entry.when);
      appendTextEl(li, 'span', '', entry.label);
      journal.append(li);
    });
    const options = dead ? [{ label: 'Restart from Day 1', minutes: 0, hint: 'Begin a fresh campaign' }] : sceneOptions(game);
    const choices = $('choices'); choices.replaceChildren();
    options.forEach((item,i) => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'choice'; button.disabled = !!item.disabled;
      appendTextEl(button, 'span', 'choice-number', `0${i+1}`);
      const text = document.createElement('span'); text.className = 'choice-copy';
      appendTextEl(text, 'span', 'choice-main', item.label);
      appendTextEl(text, 'span', 'choice-hint', item.hint || (item.minutes ? `Takes approximately ${item.minutes} minutes` : ''));
      button.append(text);
      appendTextEl(button, 'span', 'choice-arrow', '→');
      const revision=game.revision; button.addEventListener('click', () => onChoice(i,revision));
      choices.append(button);
    });
  }

  // Controls and title screen. Existing saves are never overwritten without a deliberate restart.
  $('day62Button').addEventListener('click', () => {
    if (loadGame() && !confirm('Start Day 62 again and replace the current saved game?')) return;
    startGame(62);
  });
  $('day1Button').addEventListener('click', () => {
    if (loadGame() && !confirm('Start Day 1 again and replace the current saved game?')) return;
    startGame(1);
  });
  $('continueButton').addEventListener('click', () => {
    game = loadGame();
    if (game) openGame();
  });
  $('menuButton').addEventListener('click', () => $('menuDialog').showModal());
  $('menuDay62').addEventListener('click', () => { if (!confirm('Restart from Day 62 and replace your save?')) return; $('menuDialog').close(); startGame(62); });
  $('menuDay1').addEventListener('click', () => { if (!confirm('Restart from Day 1 and replace your save?')) return; $('menuDialog').close(); startGame(1); });
  $('menuToTitle').addEventListener('click', () => { $('menuDialog').close(); showTitle(); });
  document.addEventListener('keydown', (event) => {
    if ($('gameScreen').classList.contains('hidden') || $('menuDialog').open || $('playtestDialog').open || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || '') || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (/^[123]$/.test(event.key)) onChoice(Number(event.key) - 1);
  });
  $('playtestButton').addEventListener('click',()=> $('playtestDialog').showModal());
  $('runTestsButton').addEventListener('click',runBrowserTests);
  $('exportButton').addEventListener('click',downloadReport);
  showTitle();
})();
