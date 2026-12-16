/* Hollowkeep: the generated epitaph. Reads the finished run state; no DOM. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  const OPEN = {
    keep: ['The gates gave way on night %d.', 'The keep fell on night %d, loudly and without ceremony.', 'Night %d was the one the walls had been dreading.'],
    famine: ['The pantry emptied on day %d, and the soup became a rumour.', 'By day %d the granary held only echoes.', 'On day %d the last turnip was declared a state secret, then eaten.'],
    revolt: ['On day %d the people stopped asking and started carrying things.', 'By day %d the court had more pitchforks than petitioners.', 'Day %d: the hall filled with people who had stopped being polite.'],
    promise: ['On day %d an old promise arrived, collecting.', 'A kept word is a shield; a broken one, as proved on day %d, is a door.', 'Day %d proved that a promise is only a debt with better manners.'],
    victory: ['Twenty nights passed, and the keep stood on the twenty-first morning.', 'The Ashen Ram-Lord was seen leaving, slowly and with feeling.', 'On the twentieth night the walls held, mostly out of habit.']
  };
  const TRAIT = {
    yes: ['Known for saying yes to nearly everyone, including once to a goose.', 'So generous that the treasury filed a formal complaint.', 'Agreed to most things, then lived inside the consequences.'],
    no: ['Known for saying no with great consistency and little warmth.', 'Refused so many petitioners that the queue began to form for sport.', 'Said no so often the word was carved over the door.'],
    counter: ['A tireless dealmaker; nobody left quite satisfied, which is the art.', 'Always had a counter-offer, usually half of what was asked.', 'Haggled with petitioners, raiders and, once, a weathervane.'],
    betray: ['Was betrayed by at least one person who had been promised something.', 'Collected promises like others collect debts, and learned they are the same thing.'],
    builder: ['Built enthusiastically; the raiders admired the architecture.', 'Raised walls where a wiser ruler might have raised questions.'],
    lean: ['Built almost nothing, trusting the soldiers and the weather.', 'Defended the keep chiefly with optimism.'],
    rich: ['Died with the treasury full, which helps nobody.', 'Left a heap of gold, and a heap of reasons not to have spent it.']
  };
  const CLOSE = {
    win: ['The bards were told to make it sound easier.', 'The keep still stands, and is hereby declared slightly less hollow.', 'They say the soup tasted better that spring.'],
    lose: ['The keep was left to the crows, who gave it a fair review.', 'The bards were paid in advance, and wrote very little.', 'May the next warden read this stone before the petitions.', 'The soup was cold. It was always cold.']
  };

  function make(s, end) {
    const rnd = HK.engine.rnd, pick = HK.engine.pick;
    const st = s.stats, parts = [];
    parts.push(pick(s, OPEN[end.cause]).replace('%d', end.day));
    const tot = st.yes + st.no + st.counter;
    let trait = 'yes';
    if (st.no >= st.yes && st.no >= st.counter) trait = 'no'; else if (st.counter >= st.yes) trait = 'counter';
    if (tot >= 3) parts.push(pick(s, TRAIT[trait]));
    if (st.betrayals > 0 && end.cause !== 'promise') parts.push(pick(s, TRAIT.betray));
    else if (st.built >= 18) parts.push(pick(s, TRAIT.builder));
    else if (st.built <= 3 && end.day > 3) parts.push(pick(s, TRAIT.lean));
    else if (s.gold >= 120 && !end.win) parts.push(pick(s, TRAIT.rich));
    parts.push(pick(s, end.win ? CLOSE.win : CLOSE.lose));
    return parts.join(' ');
  }

  HK.epitaph = { make };
  if (typeof module !== 'undefined') module.exports = HK.epitaph;
})(typeof window !== 'undefined' ? window : globalThis);
