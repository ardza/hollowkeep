/* Hollowkeep: petitions and promise flags. Data only, easy to extend.

   PETITION  { id, who, title, look, tint, minDay, maxDay, weight?, requires?, unless?,
               text, again?, choices:[CHOICE, ...] }
     requires / unless : a flag id (petition only appears when that flag is / is not pending)
     look : hood | crown | helm | cap | veil | bald | hat | wimple   (drawn portrait)
     again: optional text used when this petitioner returns
   CHOICE    { kind:'yes'|'no'|'counter', label, fx:{gold,food,troops,loyalty}, res, set?, clear? }
     set   : promise flag id; its consequence arrives on a later morning (see FLAGS)
     clear : cancels a pending flag (you honoured or dodged it)
   FLAG      { label, due:[minDays, maxDays], outcomes:[OUTCOME, ...] }
   OUTCOME   { p, text, fx?, set?, betrayal?, night?:{ raid:[{type,n,lane?}], ally?, towerMult?, keepHp? } }
     night effects apply to the night of the day the flag comes due.

   STORY CHAINS (a follow-up petition 'requires' a pending flag, so it appears while the
   promise is still ticking, and can clear it, keep it, or set the next link):
     Hobb Skelly   smuggler -> smugglerCargo -> skellyBack -> skelly2 -> skellyOwes
                              smugglerCargo (bad) -> skellyCaught -> skellygallows -> skellyBack
     Brackenwick   brackenwick -> lentSpears -> brackenTurns -> brackenwick2 (ransom)
                              lentSpears (good) -> brackenAsk -> brackenwick3 -> lentSpears2
     Harrowgate    ladytribute -> harrowgateRaid -> harrowgate2 (herald); counter -> harrowgateTruce
     The Prophecy  hermitprophecy -> cheeseProphecy -> tallman
     The Rumour    rumourmonger -> rumourPrepared | rumourIgnored (the raid is real)
     The Sickness  healer (no) -> plagueSeed -> plaguedoctor
     The Debt      chandler -> grainLoan -> chandlerbailiff
     The Pardon    deserters -> deserterPardon -> deserterspy
     The Betrothal warden -> wardenPact -> wardennephew
     The Relic     friar -> blessedBones -> pilgrims
     The Bell      bellringer -> silentBell -> bellringer2
     The Claimant  claimant -> claimantPlot -> claimant2
     Also: widow -> widowKitchen, ghosttax -> ghostAccount, prisoner -> ransomPrisoner. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  const FLAGS = {
    // ---------- Brackenwick ----------
    lentSpears: {
      label: 'Soldiers lent to Lord Brackenwick', due: [4, 6],
      outcomes: [
        { p: 0.6, text: `Lord Brackenwick returns your soldiers, wounded but grateful, along with a ham of uncertain origin.`, fx: { troops: 4, food: 5, loyalty: 1 }, set: 'brackenAsk' },
        { p: 0.4, text: `Your lent soldiers do not come back. A letter arrives instead: "Borrowing is a kind of keeping. Regards, O. Brackenwick."`, fx: { loyalty: -3 }, set: 'brackenTurns' }
      ]
    },
    brackenTurns: {
      label: 'Brackenwick has turned on you', due: [5, 7],
      outcomes: [
        { p: 1, text: `Lord Brackenwick has come for his "ham money". He brings your own soldiers, now in his colours, and some siege brutes he borrowed from someone else.`,
          fx: { loyalty: -2 }, betrayal: true, night: { raid: [{ type: 'foot', n: 5 }, { type: 'brute', n: 1 }] } }
      ]
    },
    brackenAsk: {
      label: 'Brackenwick is thinking of borrowing again', due: [3, 5],
      outcomes: [
        { p: 1, text: `Lord Brackenwick, finding you slow to reply, borrows soldiers from a lord who is less particular about return dates.` }
      ]
    },
    lentSpears2: {
      label: 'More soldiers lent to Lord Brackenwick', due: [4, 6],
      outcomes: [
        { p: 0.45, text: `Brackenwick returns your soldiers with a captured cousin, who is promptly sold back to his family at a markup.`, fx: { troops: 3, gold: 14 } },
        { p: 0.3, text: `Half your soldiers come back and swear the marsh ate the rest. The marsh is unavailable for comment.`, fx: { troops: 2, loyalty: -2 } },
        { p: 0.25, text: `Brackenwick has concluded that your soldiers fight better for him, and that your keep would look better with his name on it.`,
          fx: { loyalty: -2 }, betrayal: true, night: { raid: [{ type: 'foot', n: 4 }, { type: 'rider', n: 3 }] } }
      ]
    },
    // ---------- the Chandlers ----------
    grainLoan: {
      label: 'Grain borrowed from the Chandlers', due: [6, 8],
      outcomes: [
        { p: 1, text: `The Chandlers' Guild sends bailiffs to collect. They are polite the way a trap is polite.`, fx: { gold: -30, loyalty: -3 } }
      ]
    },
    // ---------- the relic ----------
    blessedBones: {
      label: 'Relic of Saint Orrin kept in the chapel', due: [3, 5],
      outcomes: [
        { p: 0.5, text: `Saint Orrin's bones are declared miraculous after a chilblain mysteriously clears. Pilgrims arrive with offerings and opinions.`, fx: { gold: 12, loyalty: 8 } },
        { p: 0.5, text: `Saint Orrin, famously mildly unlucky, is blamed for a cough going round the barracks.`, fx: { troops: -3, food: -5, loyalty: -2 } }
      ]
    },
    // ---------- the Warden ----------
    wardenPact: {
      label: 'Betrothal promised to the Warden of the Pass', due: [3, 5],
      outcomes: [
        { p: 1, text: `Warden Ysolde Crowe's archers arrive for the wedding they were promised, and are told it will be "discussed after the raid". They stay for the raid anyway.`,
          fx: { food: -4 }, night: { ally: 9 } }
      ]
    },
    // ---------- Hobb Skelly ----------
    smugglerCargo: {
      label: `Smuggler's cargo hidden in the cellar`, due: [3, 5],
      outcomes: [
        { p: 0.65, text: `Hobb Skelly collects his barrels and leaves a purse. Nobody asks what was in them. The cellar smells of cinnamon for a week.`, fx: { gold: 30 }, set: 'skellyBack' },
        { p: 0.35, text: `The Crown's tax-men trace the barrels to your cellar. They are apologetic, but they take things.`, fx: { gold: -20, loyalty: -8 }, set: 'skellyCaught' }
      ]
    },
    skellyBack: {
      label: 'Hobb Skelly will be back', due: [3, 6],
      outcomes: [
        { p: 1, text: `Hobb Skelly waited at the gate for a day, got bored, and left a note: "Another time. Keep the cellar warm."` }
      ]
    },
    skellyCaught: {
      label: 'Hobb Skelly in the Crown\'s custody', due: [2, 4],
      outcomes: [
        { p: 1, text: `The Crown's inquiry into Hobb Skelly ends as such inquiries do: a different man is hanged and Hobb's barrels reappear on a different cart.`, fx: { loyalty: -1 } }
      ]
    },
    skellyOwes: {
      label: `Hobb Skelly's associates hired`, due: [3, 5],
      outcomes: [
        { p: 0.5, text: `Hobb's "associates" prove exactly as unsavoury as promised, which makes them excellent on a wall. They hold a lane and take the credit.`, fx: { food: -3 }, night: { ally: 6 } },
        { p: 0.5, text: `Hobb's associates leave in the night with the cutlery, the candlesticks, and one wall hanging that, to be fair, was ugly.`, fx: { gold: -12, loyalty: -2 } }
      ]
    },
    // ---------- deserters ----------
    deserterPardon: {
      label: 'Deserters pardoned', due: [5, 8],
      outcomes: [
        { p: 0.65, text: `The pardoned deserters prove surprisingly brave, mostly because the alternative is explaining themselves again.`, fx: { troops: 3, loyalty: 3 } },
        { p: 0.35, text: `One pardoned deserter has left a postern gate unlatched and a tower's bowstrings in the stew.`,
          fx: { loyalty: -3 }, betrayal: true, night: { towerMult: 0.5 } }
      ]
    },
    // ---------- the bell ----------
    silentBell: {
      label: 'The alarm bell has been silenced', due: [1, 3],
      outcomes: [
        { p: 1, text: `The alarm bell stays politely silent as raiders approach. The gatehouse learns of them by their arrival.`, fx: { loyalty: 2 }, night: { keepHp: -30 } }
      ]
    },
    // ---------- Harrowgate ----------
    harrowgateRaid: {
      label: 'Lady Harrowgate insulted', due: [3, 5],
      outcomes: [
        { p: 1, text: `Lady Cecily Harrowgate sends her answer by horse: several horses, in fact, with riders attached.`,
          fx: { loyalty: -2 }, betrayal: true, night: { raid: [{ type: 'rider', n: 6 }] } }
      ]
    },
    harrowgateTruce: {
      label: 'A small tribute paid to Lady Harrowgate', due: [4, 7],
      outcomes: [
        { p: 0.5, text: `Lady Harrowgate's riders arrive "to inspect the road". They inspect it with great violence, in your favour, when the raiders show.`, night: { ally: 6 } },
        { p: 0.5, text: `Lady Harrowgate announces that "a start" has become "a series". Her bailiffs bring a list.`, fx: { gold: -12, loyalty: -2 } }
      ]
    },
    // ---------- the prophecy ----------
    cheeseProphecy: {
      label: 'The hermit\'s storm approaches', due: [4, 7],
      outcomes: [
        { p: 0.5, text: `A tall man arrives in a storm, soaked, carrying a wheel of cheese the size of a cartwheel. The hermit was right. The man is a cheesemonger and, unexpectedly, a fine shot.`, fx: { food: 12, loyalty: 3 }, night: { ally: 4 } },
        { p: 0.5, text: `The storm arrives on schedule. The tall man, it turns out, was the lightning. The gatehouse takes a bruise.`, fx: { loyalty: -1 }, night: { keepHp: -25 } }
      ]
    },
    // ---------- the rumour ----------
    rumourPrepared: {
      label: 'A rumour of raiders, taken seriously', due: [2, 4],
      outcomes: [
        { p: 0.75, text: `The rumour was true. The raiders arrive from the east in boots they stole from an angel, and find a wall already thinking about them.`, fx: { loyalty: 2 }, night: { raid: [{ type: 'foot', n: 4 }], towerMult: 1.3 } },
        { p: 0.25, text: `There are no raiders. The rumour began with a goose. The goose is promoted to the high table.`, fx: { food: 3, loyalty: -1 } }
      ]
    },
    rumourIgnored: {
      label: 'A rumour of raiders, waved away', due: [2, 4],
      outcomes: [
        { p: 0.7, text: `The rumour was true. Raiders arrive from the east, and Goody Fenwick arrives with them, to be insufferable.`, fx: { loyalty: -2 }, night: { raid: [{ type: 'foot', n: 5 }, { type: 'rider', n: 2 }] } },
        { p: 0.3, text: `The rumour was a goose. You are quietly pleased with yourself for four hours.`, fx: { loyalty: 1 } }
      ]
    },
    // ---------- the sickness ----------
    plagueSeed: {
      label: 'A cough left unchecked', due: [3, 6],
      outcomes: [
        { p: 0.55, text: `The cough you declined to quarantine has done its rounds. Soldiers, cooks and one hen are in the infirmary.`, fx: { troops: -3, food: -4, loyalty: -3 } },
        { p: 0.45, text: `The cough fizzles out in the stable and is never spoken of again. A donkey is given the credit.`, fx: { loyalty: 1 } }
      ]
    },
    // ---------- the widow, the ghost ----------
    widowKitchen: {
      label: 'Widow Brisk runs the kitchens', due: [3, 6],
      outcomes: [
        { p: 0.6, text: `Widow Brisk's reorganised kitchens produce a stew nobody dares call small. The old cook has not left his room.`, fx: { food: 10, loyalty: 2 } },
        { p: 0.4, text: `Widow Brisk has found the cook's hidden stores, and the cook's other hidden things. Rations rise; so does the cook's temper.`, fx: { food: 6, troops: -1 } }
      ]
    },
    ghostAccount: {
      label: 'An apology on account with the ghost', due: [4, 7],
      outcomes: [
        { p: 0.55, text: `The ghost returns with the interest, itemised, in a ledger made of frost.`, fx: { gold: -12, loyalty: -2 } },
        { p: 0.45, text: `The ghost, satisfied, points out a loose stone in the cellar. Behind it: coin, and a note reading "told you".`, fx: { gold: 18 } }
      ]
    },
    // ---------- the claimant ----------
    claimantPlot: {
      label: 'Lord Cuthbert\'s claim, unanswered', due: [3, 5],
      outcomes: [
        { p: 0.55, text: `Lord Cuthbert's "servant" is found in the chapel holding a dagger and a very thin excuse. The dagger had been busy before the excuse arrived.`, fx: { loyalty: -3 }, night: { keepHp: -20 } },
        { p: 0.45, text: `Lord Cuthbert's claim collapses when the parish records are found to have been used as kindling in a previous siege.`, fx: { loyalty: 2 } }
      ]
    },
    // ---------- standalone promises ----------
    ransomPrisoner: {
      label: 'A prisoner held for ransom', due: [3, 6],
      outcomes: [
        { p: 0.5, text: `The prisoner's family sends coin, a cheese, and a note reading "keep him". You keep the coin.`, fx: { gold: 22 } },
        { p: 0.5, text: `The prisoner's cousins arrive with ropes and grievances, and are not, strictly, here for the ransom.`, fx: { loyalty: -2 }, night: { raid: [{ type: 'rider', n: 4 }] } }
      ]
    },
    weakWall: {
      label: 'A crack in the curtain wall', due: [2, 5],
      outcomes: [
        { p: 0.6, text: `The crack in the curtain wall has been quietly getting bigger. A section lets go during dinner. The wall, to its credit, apologises in dust.`, fx: { loyalty: -2 }, night: { keepHp: -30 } },
        { p: 0.4, text: `The crack holds. Mason Garrow says so loudly and often, and with some pride.`, fx: { loyalty: 1 } }
      ]
    },
    crankCatapult: {
      label: `Fennimore Crank's catapult`, due: [2, 4],
      outcomes: [
        { p: 0.5, text: `Fennimore Crank's catapult fires. It hits something. It is, mostly, the right something.`, fx: { loyalty: 2 }, night: { towerMult: 1.35 } },
        { p: 0.5, text: `The catapult fires once, in a direction nobody had agreed on, then folds up like a deckchair. The stable is now kindling.`, fx: { gold: -8, troops: -1 }, night: { keepHp: -15 } }
      ]
    },
    outlawPledge: {
      label: 'Red Alys has pledged to behave', due: [3, 6],
      outcomes: [
        { p: 0.6, text: `Red Alys keeps her word and brings her band to the walls, still wearing the stolen tabards of three counties.`, fx: { loyalty: -1 }, night: { ally: 6 } },
        { p: 0.4, text: `Red Alys keeps her word right up until a tax cart passes. The tax-men come looking for the cart, and then for you.`, fx: { gold: -15, loyalty: -3 } }
      ]
    },
    refugeeFarm: {
      label: 'Refugees given the east field', due: [3, 5],
      outcomes: [
        { p: 0.6, text: `The refugees have replanted the east field and renamed it. It grows, which is the main thing.`, fx: { food: 12, loyalty: 3 } },
        { p: 0.4, text: `A fever arrived with the refugees' cart. It leaves again with a sentry and a sack of stores.`, fx: { troops: -2, food: -4, loyalty: -1 } }
      ]
    },
    bishopBlessing: {
      label: 'The bishop has promised a blessing', due: [3, 6],
      outcomes: [
        { p: 0.65, text: `The bishop's blessing arrives in the form of a sermon. It is long enough to be a siege in its own right, and everyone feels better afterwards.`, fx: { loyalty: 7 } },
        { p: 0.35, text: `The bishop forgot who you were and blessed the keep next door by mistake. Their morale is excellent.`, fx: { loyalty: -1 } }
      ]
    },
    mercPay: {
      label: 'The Seven Sorry Axes, on tick', due: [2, 4],
      outcomes: [
        { p: 0.55, text: `The Seven Sorry Axes fight as though they are being paid, which is to say in proportion to when.`, fx: { gold: -8 }, night: { ally: 7 } },
        { p: 0.45, text: `The Seven Sorry Axes fight as though they are being paid by someone else. They are: the enemy outbid you at breakfast.`, fx: { loyalty: -3 }, betrayal: true, night: { towerMult: 0.75, raid: [{ type: 'foot', n: 3 }] } }
      ]
    },
    secretPath: {
      label: 'A secret path, mapped', due: [2, 5],
      outcomes: [
        { p: 0.5, text: `Raiders discover the secret path. You discover it a few minutes later, when they come out of the pantry.`, fx: { food: -3 }, night: { raid: [{ type: 'foot', n: 4 }, { type: 'rider', n: 2 }] } },
        { p: 0.5, text: `Your own scouts use the secret path to relieve a raiding party of its baggage, and some of its dignity.`, fx: { gold: 15 } }
      ]
    },
    moatBeast: {
      label: 'Something in the moat is being fed', due: [3, 6],
      outcomes: [
        { p: 0.5, text: `Something in the moat eats the first rank of the night's raiders and then, politely, belches.`, night: { ally: 7 } },
        { p: 0.5, text: `The moat-thing mistakes a sentry for a snack. The sentry is not pleased and is in no position to say so.`, fx: { troops: -2, loyalty: -2 } }
      ]
    },
    beeSwarm: {
      label: 'Bees in the armoury', due: [2, 4],
      outcomes: [
        { p: 0.5, text: `The bees, having been allowed to stay, take against the raiders. Several raiders take against the bees, then against the whole concept of siege.`, fx: { food: 3 }, night: { ally: 3 } },
        { p: 0.5, text: `The bees, having been evicted, have chosen the barracks. Five soldiers are stung and one proposes to the queen.`, fx: { troops: -1, loyalty: -1 } }
      ]
    },
    sleepySentry: {
      label: 'A sentry let off', due: [2, 4],
      outcomes: [
        { p: 0.5, text: `The sentry, grateful and over-rested, stays awake for a whole night and spots the raiders early. He tells everyone about it for a week.`, fx: { loyalty: 1 }, night: { ally: 3 } },
        { p: 0.5, text: `The sentry sleeps through the horns, the shouting and, finally, the gate. The gate does not sleep through him.`, fx: { loyalty: -1 }, night: { keepHp: -20 } }
      ]
    },
    gutterTax: {
      label: 'A tithe sold to the Beggar King', due: [3, 5],
      outcomes: [
        { p: 0.6, text: `The Beggar King's subjects pay their dues in rumours, and one of the rumours is a good one: a merchant with a fat purse and a thin guard.`, fx: { gold: 14 } },
        { p: 0.4, text: `The Beggar King's subjects, on reflection, have not enjoyed paying. Several have decided to take their grievances out of your larder.`, fx: { food: -8, loyalty: -2 } }
      ]
    },
    levyPromise: {
      label: 'The levy promised a rest', due: [2, 4],
      outcomes: [
        { p: 0.6, text: `The levy, rested and mutinous in a gentle way, returns to the walls in excellent spirits and with new songs.`, fx: { loyalty: 3, troops: 1 } },
        { p: 0.4, text: `The levy, rested, has noticed it can be rested more. A small committee forms.`, fx: { troops: -2, loyalty: -2 } }
      ]
    },
    siegeEnvoyDread: {
      label: 'The Ram-Lord\'s herald snubbed', due: [2, 4],
      outcomes: [
        { p: 1, text: `The Ashen Ram-Lord's herald, snubbed, reports the matter in full. The Ram-Lord sends a few of his friends ahead to say hello at the wall.`, fx: { loyalty: -1 }, night: { raid: [{ type: 'foot', n: 4 }, { type: 'brute', n: 1 }] } }
      ]
    }
  };

  // ---------- builders (keep the data below readable) ----------
  const c = (kind, label, fx, res, x) => Object.assign({ kind, label, fx, res }, x);
  const yes = (label, fx, res, x) => c('yes', label, fx, res, x);
  const no = (label, fx, res, x) => c('no', label, fx, res, x);
  const mid = (label, fx, res, x) => c('counter', label, fx, res, x);
  const pet = (id, who, title, look, tint, minDay, maxDay, text, choices, x) =>
    Object.assign({ id, who, title, look, tint, minDay, maxDay, text, choices }, x);

  const PETITIONS = [
    // =========================================================== THE EVERYDAY COURT
    pet('hens', 'Dame Hesper Quillfeather', 'Keeper of the Hens', 'wimple', 2, 1, 20,
      `The hens have organised. Their demands are grain, shade, and not being described as "dinner". Dame Hesper reads them out in a tone of professional shame.`, [
        yes('Yes, feed the hens', { food: -6, loyalty: 3 }, `The hens are pleased. The eggs are, regrettably, still small.`),
        no('No, hens do not set policy', { food: 3, loyalty: -3 }, `A hen is eaten on principle. The remaining hens take note, and a vote.`),
        mid('Half rations, full dignity', { food: -2, loyalty: 1 }, `The hens accept, in the way hens accept things: by pecking someone.`)
      ], { again: `The hens are back with a second list. It is longer and mostly feathers.` }),

    pet('friar', 'Brother Mabbit Orrel', 'Wandering Friar', 'hood', 1, 1, 14,
      `He asks for a bed and offers, in thanks, the left shin of Saint Orrin the Mildly Unlucky. "It is only a little cursed."`, [
        yes('Yes, take the relic', { gold: -5, loyalty: 2 }, `The shin is installed in the chapel. Candles gutter nervously.`, { set: 'blessedBones' }),
        no('No, take the road', { loyalty: -3, food: 2 }, `The friar leaves, praying quietly and specifically at you.`),
        mid('A bed, but keep the shin', { food: -3, loyalty: 2 }, `He sleeps in the stable and blesses the horses, who do not need it.`)
      ], { unless: 'blessedBones' }),

    pet('brackenwick', 'Lord Odo Brackenwick', 'Lord of Fennick Marsh', 'crown', 4, 1, 12,
      `He wants six of your soldiers for a boundary dispute with his cousin. "A few days. They will be returned. Probably dry."`, [
        yes('Yes, lend him six soldiers', { troops: -6, gold: 10 }, `Six soldiers march into the fog. A purse is left behind as a deposit on them.`, { set: 'lentSpears' }),
        no('No, you need every spear', { loyalty: -1 }, `He leaves, offended in a damp, marshy way.`),
        mid('Two soldiers and a stern letter', { troops: -2, gold: 6 }, `The soldiers return in two days, bored, with the letter unopened.`)
      ], { unless: 'lentSpears' }),

    pet('miller', 'Gudrun Applewick', 'The Miller', 'cap', 3, 1, 20,
      `Her millstone has cracked. "It was an old stone. It had opinions. Now it has pieces."`, [
        yes('Yes, buy a new stone', { gold: -20, food: 10, loyalty: 3 }, `Flour returns to the keep. Bread is briefly a topic of joy.`),
        no('No, grind it by hand', { food: -8, loyalty: -2 }, `Grinding by hand yields little flour and many blisters.`),
        mid('Garrison grinds it, for a ration', { food: 3, troops: -1 }, `A soldier is injured by a stone, an oath, or both.`)
      ], { again: `The new millstone has cracked as well. She suspects the old one is haunting it.` }),

    pet('boots', 'Sergeant Pim Haldane', 'Keeper of the Garrison', 'helm', 0, 1, 20,
      `The garrison would like boots. Several of them have been fighting in socks, and the socks are filing a complaint.`, [
        yes('Yes, boots for everyone', { gold: -15, troops: 2, loyalty: 1 }, `Two soldiers re-enlist, mostly for the boots.`),
        no('No, socks are tradition', { troops: -2, loyalty: -2 }, `Two soldiers go home, taking their feet.`),
        mid('Boots for the front rank only', { gold: -8, loyalty: -1 }, `The back rank is told it is "a position of honour".`)
      ], { again: `Boots have become a recurring theme. The sergeant says this with a straight face.` }),

    pet('chandler', 'Mistress Ottilie Gaunt', 'Guildmistress of the Chandlers', 'veil', 5, 2, 13,
      `She offers twenty-five measures of grain on credit. "Repayment terms are standard. Which is to say, they are ours."`, [
        yes('Yes, sign the ledger', { food: 25 }, `You sign. The ink is a shade too red, and dries too quickly.`, { set: 'grainLoan' }),
        no('No, you distrust ink', { loyalty: -1 }, `She leaves, taking her pleasantness with her.`),
        mid('Pay a deposit for ten measures', { food: 10, gold: -10 }, `A small, honest, deeply boring transaction.`)
      ], { unless: 'grainLoan' }),

    pet('ferry', 'Wynne Tarn', 'The Ferrywoman', 'hat', 2, 1, 20,
      `The keep taxes her crossing. "I carry people over the river. You carry the money over to your side. We both know who is doing the work."`, [
        yes('Yes, suspend the toll', { gold: -12, loyalty: 5 }, `Traffic on the river improves. So does your reputation, a little.`),
        no('No, tolls are tolls', { gold: 8, loyalty: -4 }, `She pays, loudly, in small coins, one at a time.`),
        mid('Halve the toll', { gold: 2, loyalty: -1 }, `Both sides feel slightly cheated, which is how you know it is fair.`)
      ], { again: `The toll has gone up again, she claims. You have no memory of raising it. This is how it begins.` }),

    pet('knight', 'Ser Aldric Threefold', 'A Knight (Singular)', 'helm', 3, 1, 18,
      `Three boys in one large coat ask to be knighted. They insist they are one man. The coat has three hoods.`, [
        yes('Yes, knight the coat', { gold: -10, troops: 3, loyalty: 2 }, `The coat is knighted. Three recruits are discovered inside and kept on.`),
        no('No, go home, boys', { loyalty: -1 }, `They are knighted by a different keep two days later.`),
        mid('Make them squires, all three', { gold: -2, troops: 1, food: -2 }, `They polish a lot of armour and trip over most of it.`)
      ], { again: `The coat is back. It has grown a fourth hood and no explanation.` }),

    pet('smuggler', 'Hobb Skelly', 'Merchant, Allegedly', 'cap', 4, 1, 15,
      `He needs to store "some barrels, mostly empty". He would pay well for a cellar and for your not looking at it.`, [
        yes('Yes, and do not look', { gold: 10 }, `The barrels roll in. They are definitely not empty.`, { set: 'smugglerCargo' }),
        no('No, this is a respectable keep', { loyalty: 1, gold: -3 }, `He leaves, looking at the cellar door as he goes.`),
        mid('Inspect first, then talk', { gold: 4, food: 5, loyalty: -2 }, `Two barrels turn out to be salted fish. You keep them, formally as evidence.`)
      ], { unless: 'smugglerCargo' }),

    pet('widow', 'Widow Annet Brisk', 'Mother of Three Soldiers', 'wimple', 1, 1, 20,
      `Her sons died holding your northern gate. She asks for a pension, a candle in the chapel, and for you to say their names.`, [
        yes('Yes, a pension and their names', { gold: -18, loyalty: 7 }, `You say their names. The hall is quiet, and for once not for strategic reasons.`),
        no('No, the treasury is thin', { loyalty: -6, gold: 4 }, `The hall remembers this. The hall has a long memory and nothing else to do.`),
        mid('Offer a room in the keep', { food: -3, loyalty: 2 }, `She accepts and immediately begins to reorganise the kitchens.`, { set: 'widowKitchen' })
      ], { again: `She has come again, not to ask for anything. She has brought a cake. It is surprisingly good.`, unless: 'widowKitchen' }),

    pet('deserters', 'Corporal Fenn Ashby', 'Captured Deserter', 'hood', 0, 2, 14,
      `Four deserters were found hiding in a haystack. "It was a very comfortable haystack," says the corporal, who is the spokesman.`, [
        yes('Yes, pardon them all', { troops: 4, loyalty: -3 }, `The four return to duty. Their haystack is formally decommissioned.`, { set: 'deserterPardon' }),
        no('No, lock them in the stables', { loyalty: 2, food: -2 }, `The horses judge them silently for a week. It is punishment enough.`),
        mid('Wall duty, no pardon', { troops: 1, loyalty: -2, gold: -3 }, `They stand on the wall with the look of men reading their own epitaphs.`)
      ], { unless: 'deserterPardon' }),

    pet('warden', 'Warden Ysolde Crowe', 'Warden of the Pass', 'helm', 5, 2, 14,
      `She offers her archers for one night of your choosing. In return she asks for your cousin's hand for her nephew. You have a cousin. You think.`, [
        yes('Yes, the cousin will be delighted', { loyalty: -2, gold: -5 }, `A betrothal is announced. The cousin, wherever they are, is not consulted.`, { set: 'wardenPact' }),
        no('No, the cousin is busy', { loyalty: -1 }, `She nods, as one who expected the answer and prepared the disappointment.`),
        mid('Pay her in coin instead', { gold: -25, troops: 3 }, `Three of her archers stay on. They like the coin and do not like the soup.`)
      ], { unless: 'wardenPact' }),

    pet('ratcatcher', 'Pip Nettlebane', 'Rat-Catcher', 'cap', 3, 1, 12,
      `Pip offers to clear the granary of rats for a fee. He also offers a rat-free guarantee, which he admits is "more of a mood".`, [
        yes('Yes, hire him', { gold: -12, food: 8 }, `The rats leave in a sullen line. One returns later to complain.`),
        no('No, the rats were here first', { food: -6, loyalty: 1 }, `The rats take this as a lease. They begin redecorating.`),
        mid('Pay him in rat stew', { gold: -4, food: 3, loyalty: -2 }, `Pip accepts the stew, then asks what is in it. The answer ends the conversation.`)
      ], { again: `Pip is back. The rats have unionised, and he is frightened of their representative.` }),

    pet('pigdispute', 'Goodwife Marl and Goodman Dunk', 'Neighbours, Formerly', 'wimple', 1, 1, 18,
      `Two villagers claim the same pig. The pig, asked, declines to comment.`, [
        yes('Give it to Goodwife Marl', { loyalty: 2, food: -2 }, `Marl is delighted. Dunk is composing a ballad about you, and it rhymes "keep" with "cheap".`),
        no('Give it to Goodman Dunk', { loyalty: -2, food: 2 }, `Dunk takes the pig. Marl takes offence. Both take a long time leaving.`),
        mid('Roast it, split the ham', { food: 8, loyalty: -5 }, `The keep eats well. The pig, to be fair, had no stake in the matter.`)
      ], { again: `The pig is dead, but the dispute has outlived it and acquired a goat.` }),

    pet('feastday', 'Steward Alderic Pym', 'Keeper of the Calendar', 'hat', 2, 2, 16,
      `It is the Feast of Saint Wendle the Moderately Hungry. Tradition demands a banquet. Tradition has not seen the pantry.`, [
        yes('Yes, hold the feast', { food: -12, loyalty: 6 }, `Everyone eats and sings. Several sing while eating, which the chapel frowns upon.`),
        no('No, saints can fast', { food: 4, loyalty: -5 }, `The feast is cancelled. Saint Wendle files a quiet complaint in the weather.`),
        mid('A modest feast: soup, mostly', { food: -4, loyalty: 1, gold: -2 }, `The soup is declared "festive" by decree. Morale rises one spoonful.`)
      ], { again: `Saint Wendle's cousin, Saint Wendle the Lesser, also has a feast. The calendar is unapologetic.` }),

    pet('hedgewitch', 'Old Maud Thistlewick', 'Hedge-Witch', 'hood', 5, 2, 17,
      `Maud will ward the walls with charms and bundled twigs. She will also, she warns, be billing you for the twigs.`, [
        yes('Yes, ward the walls', { gold: -15, loyalty: 4, troops: 1 }, `The soldiers feel oddly brave. It might be the charms. It might be the twigs in their boots.`),
        no('No, send her off', { loyalty: -2, food: 1 }, `Maud leaves muttering. A crow follows, taking notes.`),
        mid('Charms on credit', { gold: -5, loyalty: 1, food: -2 }, `Maud agrees, then hangs one small charm over the treasury. It is the shape of a debt collector.`)
      ], { again: `Maud returns with a bill for the twigs. It is itemised by twig.` }),

    pet('taxsteward', 'Reeve Corbin Ledgewell', 'Royal Tax Steward', 'hat', 4, 3, 20,
      `The Crown wants its due. Reeve Ledgewell brings a ledger, a quill, and the face of a man who has never once been invited anywhere.`, [
        yes('Yes, pay in full', { gold: -22, loyalty: 1 }, `The Reeve counts twice, sighs, and leaves a receipt. It is the only warm thing he owns.`),
        no('No, the keep is destitute', { loyalty: -4, troops: -1, gold: 6 }, `The Reeve notes your "destitution" down. A soldier quits, citing the paperwork.`),
        mid('Pay half, feed him lunch', { gold: -11, food: -3 }, `A good lunch lowers any man's arithmetic. The Reeve writes "approximately" in the margin.`)
      ], { again: `The Reeve is back. The ledger has grown a second volume, and so has his sense of purpose.` }),

    pet('captain', 'Captain Roderick Vance', 'Crown Conscription Captain', 'helm', 0, 4, 18,
      `The Captain is collecting recruits for a war that is, he says, "off to the east, probably". He would like four of yours.`, [
        yes('Yes, send four soldiers', { troops: -4, gold: 20, loyalty: 2 }, `Four soldiers march east. The purse he leaves is heavier than the farewell.`),
        no('No, mine are staying', { loyalty: -3, gold: -5, troops: 1 }, `The Captain fines you for "obstructing a probable war". Your soldiers, touched, stay.`),
        mid('Offer him four goats', { troops: 1, loyalty: -2, food: -3 }, `The Captain accepts the goats, then somehow also recruits one of your cooks.`)
      ], { again: `The war is "a little closer, in a general way". The Captain would like five this time.` }),

    pet('choir', 'Sister Pell and the Orphans', `The Orphans' Choir`, 'wimple', 3, 1, 15,
      `Eleven orphans have prepared a hymn for the keep. They are also, quietly, extremely hungry.`, [
        yes('Yes, feed the choir', { food: -8, loyalty: 6 }, `The hymn is lovely. The eleven orphans eat like the hymn is a rumour about food.`),
        no('No, there is no room', { loyalty: -5, food: 1 }, `The choir sings anyway, outside the gate, very pointedly, in harmony.`),
        mid('They may sing for scraps', { food: -3, loyalty: 2, gold: -2 }, `The choir performs in the yard. A passing merchant tips in sympathy and confusion.`)
      ], { again: `The choir has grown to thirteen. Nobody will say where the new two came from.` }),

    pet('hunter', 'Wat Greyloe', 'Hunter of the Wolds', 'hood', 1, 2, 14,
      `Wat has a stag over his shoulder and an opinion about who gets it. He would like coin or a bed. Preferably both, he adds.`, [
        yes('Yes, buy the stag', { gold: -9, food: 14 }, `The stag feeds the keep for days. Wat takes his coin and the credit.`),
        no('No, decline politely', { loyalty: -2 }, `Wat sells it to someone slightly worse. You see the antlers on a rival's wall within the week.`),
        mid('Trade a bed for half', { food: 7, loyalty: -1, gold: -3 }, `Wat sleeps in the stable and leaves at dawn, cheerfully short a stag.`)
      ], { again: `Wat has a boar this time, and an even more detailed opinion.` }),

    pet('blacksmith', 'Brenna Ironhand', 'Village Blacksmith', 'bald', 5, 3, 17,
      `Brenna can forge new arrowheads, if you can afford them. She can also forge your signature, but is volunteering that unprompted.`, [
        yes('Yes, commission arrowheads', { gold: -18, troops: 2, loyalty: 1 }, `The archers cheer at the shiny points. Brenna invoices in what looks suspiciously like your own handwriting.`),
        no('No, rust is a policy', { loyalty: -2, gold: 3 }, `The old arrowheads stay in service. Some are, honestly, nails.`),
        mid('Melt down the spare pots', { gold: -6, food: -4, troops: 1 }, `The soup is now eaten by hand. The arrows, at least, are sharp.`)
      ], { again: `Brenna is back. She has reproduced your signature on something you do not remember buying.` }),

    pet('ladytribute', 'Lady Cecily Harrowgate', 'Lady of Harrowgate', 'crown', 4, 2, 10,
      `Lady Harrowgate would like a "friendly tribute", the kind that is friendly as long as it is paid. She has brought ten riders to emphasise the word.`, [
        yes('Yes, pay the tribute', { gold: -20, loyalty: -2 }, `She accepts the coin and your bow. She forgets neither.`),
        no('No, she can ride home', { loyalty: 3, gold: -3 }, `The riders turn away. Lady Harrowgate's smile stays behind, which is worse.`, { set: 'harrowgateRaid' }),
        mid('Offer her a smaller tribute', { gold: -10, food: -3, loyalty: -1 }, `She calls it "a start". The word "start" lingers.`, { set: 'harrowgateTruce' })
      ], { unless: 'harrowgateRaid' }),

    pet('mysterioussack', 'Nobody in Particular', 'A Sack, Left at the Gate', 'hood', 0, 1, 20,
      `A sack has been left at the gate. It is warm, faintly humming, and has a note reading only "sorry".`, [
        yes('Yes, open it', { gold: 14, loyalty: -4 }, `Inside: coin, a ferret, and the distinct feeling of having been chosen.`),
        no('No, drop it in the moat', { loyalty: 2, food: -2 }, `The sack sinks. The humming does not stop, it only becomes muffled and resentful.`),
        mid('Poke it with a spear first', { troops: -1, gold: 6 }, `The sack is fine. The spearman is not. You do get the coin.`)
      ], { again: `Another sack. The note reads "sorry again". The humming has changed key.` }),

    pet('tanner', 'Dunstan Hide', 'Master Tanner', 'cap', 2, 3, 16,
      `The tanner's vats smell so bad that the wind is requesting a transfer. He wants permission to work upwind of the keep, which is wherever the keep is.`, [
        yes('Yes, let him work', { gold: 10, loyalty: -4 }, `The leather is excellent. Three people faint, and a priest is quietly relocated.`),
        no('No, take it downriver', { gold: -4, loyalty: 2 }, `Dunstan moves downriver and starts a feud with the fish.`),
        mid('Only on Thursdays', { gold: 4, loyalty: -2, food: -1 }, `Thursday becomes a day of mourning, for noses. Everyone plans around it.`)
      ]),

    pet('bellringer', 'Tobias Clapper', 'Bellringer', 'bald', 1, 1, 8,
      `Tobias has rung the alarm bell every dawn for forty years and is, he says, a changed man, which is to say, deaf and cross. He begs for a quiet life.`, [
        yes('Yes, silence the bell', { loyalty: 5 }, `The keep sleeps in. The bell-rope is tied up with a ribbon. What could possibly go wrong?`, { set: 'silentBell' }),
        no('No, the bell rings on', { loyalty: -3, troops: 1 }, `Tobias rings it harder, out of spite. The cows have started to flinch. The sentries are, at least, awake.`),
        mid('Ring it only when needed', { gold: -3, loyalty: 1 }, `Tobias agrees, then asks what "needed" means. You both stare at the sky for a while.`)
      ], { unless: 'silentBell' }),

    pet('bard', 'Lazlo Reedpipe', 'Travelling Bard', 'hat', 3, 2, 19,
      `Lazlo promises a ballad of your keep's victories. When pressed, he admits he will write them as he goes.`, [
        yes('Yes, pay for the ballad', { gold: -10, loyalty: 6 }, `The ballad is stirring and mostly invented. Soldiers weep over a battle that never happened.`),
        no('No, mind your own lute', { loyalty: -2, gold: 2 }, `Lazlo composes a different ballad, on the road, about your hospitality. It rhymes with "stingy".`),
        mid('Free supper for one verse', { food: -3, loyalty: 2 }, `The verse is only four lines. It is, annoyingly, quite good.`)
      ], { again: `Lazlo returns with a sequel. In it, you are taller and the siege is wetter.` }),

    pet('hermitprophecy', 'Hermit Ambrose of the Drip', 'Hermit of the Wet Cave', 'hood', 5, 5, 20,
      `The hermit has a prophecy. It involves a storm, a tall man, and a particular kind of cheese. He will explain, but only for a donation.`, [
        yes('Yes, hear the prophecy', { gold: -8, loyalty: 3 }, `The prophecy is vague, damp, and entirely about cheese. The soldiers nod gravely anyway.`, { set: 'cheeseProphecy' }),
        no('No, prophecies are free', { loyalty: -2 }, `The hermit leaves, saying you will regret this. He is vague about when, but specific about the cheese.`),
        mid('Offer a loaf for a short one', { food: -3, troops: 1, gold: -2 }, `The short prophecy is "run". A cautious recruit takes the hint and stays on guard instead.`)
      ], { unless: 'cheeseProphecy' }),

    pet('healer', 'Physician Ysolt Marrow', 'Travelling Healer', 'veil', 2, 4, 18,
      `Ysolt warns of sweating sickness in the lower village and proposes quarantine. The villagers propose that she be quarantined instead.`, [
        yes('Yes, seal the lower village', { food: -10, loyalty: -3, troops: 1 }, `The sickness stops at the gate, along with the milk deliveries. The soldiers are grateful for the headcount.`),
        no('No, let it run its course', { troops: -1, loyalty: -1, gold: 6 }, `The sickness runs its course through two sentries and the cook. The course is long.`, { set: 'plagueSeed' }),
        mid('Isolate only the coughers', { gold: -7, loyalty: 1 }, `The coughers are moved to the stable. Their grumbling is rightly regarded as a symptom.`)
      ], { unless: 'plagueSeed' }),

    pet('goat', 'Young Wyn Tolliver', 'Shepherd Boy, Distraught', 'cap', 0, 1, 13,
      `Wyn has lost a goat called Duchess. She has, he says, "a look about her". Half the garrison has seen her. None will say where.`, [
        yes('Yes, mount a search', { troops: -1, loyalty: 4, food: 3 }, `Duchess is found in the cellar, wearing a barrel. Wyn weeps with joy. The barrel is another matter.`),
        no('No, goats find their own way', { loyalty: -2 }, `Wyn leaves, small and wet-eyed. Duchess turns up the next week, smug.`),
        mid('Offer him a different goat', { gold: -5, food: -2, loyalty: 1 }, `The new goat is accepted. It is the wrong goat, and everyone knows it, including the goat.`)
      ], { again: `Duchess is lost again. Wyn suspects she is doing it on purpose. So do you.` }),

    pet('ghosttax', 'The Late Lord Wexcombe', 'Tax-Collecting Ghost', 'veil', 3, 6, 20,
      `The ghost of a former steward drifts into the hall, demanding his centuries of unpaid "ghost tithe". He accepts silver, salt, or an apology for the draughts.`, [
        yes('Yes, pay the tithe', { gold: -14, loyalty: 3 }, `The ghost counts the coin, nods, and fades. Somewhere a cold wind sighs, satisfied.`),
        no('No, he is dead, tax-exempt', { loyalty: -5, food: -3 }, `The ghost haunts the larder out of principle. The bread comes back looking like it saw something.`),
        mid('Offer an apology and some salt', { food: -2, loyalty: 1 }, `The ghost accepts, then adds the apology to your account, with interest.`, { set: 'ghostAccount' })
      ], { again: `The ghost returns. He has found a second ledger, and a taste for it.`, unless: 'ghostAccount' }),

    // =========================================================== STORY CHAINS (follow-ups)
    pet('skelly2', 'Hobb Skelly', 'Merchant, Formerly Allegedly', 'cap', 4, 4, 17,
      `Hobb is back, thinner of purse and thicker of friends. He has "associates, strictly for hire, no questions, several knives". He would like them kept somewhere you will not look.`, [
        yes('Yes, hire his associates', { gold: -12, troops: 3 }, `Three men with no surnames and excellent posture join the garrison. Hobb takes a finder's fee from both sides.`, { set: 'skellyOwes', clear: 'skellyBack' }),
        no('No, not under my roof', { loyalty: 2, gold: -3 }, `Hobb tips his hat to the cellar door, like a man leaving a lover.`, { clear: 'skellyBack' }),
        mid('Take a cut of the cellar instead', { gold: 14, loyalty: -4 }, `Hobb pays rent. The cellar is no longer yours in any way a priest would recognise.`, { clear: 'skellyBack', set: 'skellyCaught' })
      ], { requires: 'skellyBack' }),

    pet('skellygallows', 'Hobb Skelly', 'Prisoner of the Crown', 'cap', 4, 3, 16,
      `Hobb Skelly, in chains, politely demands to be vouched for. The Crown's man says a word from you would be "very helpful, to the Crown".`, [
        yes('Vouch and pay his bail', { gold: -15, loyalty: -2 }, `Hobb walks free and says he will not forget you, which is exactly what you were afraid of.`, { clear: 'skellyCaught', set: 'skellyBack' }),
        no('Let the Crown have him', { loyalty: 2, gold: 3 }, `Hobb is led away, whistling. He is the sort of man who has an exit planned.`, { clear: 'skellyCaught' }),
        mid('Testify, selectively', { gold: 8, loyalty: -4 }, `You remember the things that help the Crown and forget the things that help you.`, { clear: 'skellyCaught' })
      ], { requires: 'skellyCaught' }),

    pet('brackenwick2', 'Reeve Pomfrey Dill', `Envoy of Lord Brackenwick`, 'hat', 4, 4, 14,
      `Lord Brackenwick regrets the misunderstanding and will cancel the invasion for a "handling charge". The envoy has a clipboard. He also has, you notice, your soldiers' good boots.`, [
        yes('Yes, pay the handling charge', { gold: -22, loyalty: -2 }, `Brackenwick acknowledges receipt with a short, grateful, deeply insincere letter.`, { clear: 'brackenTurns' }),
        no('No, tell him to come and get it', { loyalty: 3, troops: 1, gold: -4 }, `The envoy leaves, cheered by nobody. Your garrison polishes its spears with new enthusiasm.`),
        mid('Pay half and send a hostage', { gold: -12, loyalty: -4 }, `The hostage is a junior clerk. He is returned within a day, with a complaint.`, { clear: 'brackenTurns' })
      ], { requires: 'brackenTurns' }),

    pet('brackenwick3', 'Lord Odo Brackenwick', 'Lord of Fennick Marsh, Returned', 'crown', 4, 5, 16,
      `Lord Brackenwick has come in person, damp and cheerful. His cousin has "acquired cousins". He would like to borrow your soldiers a second time, and he would like to talk about "the ham".`, [
        yes('Yes, lend him five soldiers', { troops: -5, gold: 14 }, `Five soldiers march into the fog. Brackenwick sends a ham, ahead of schedule, as an apology in advance.`, { set: 'lentSpears2', clear: 'brackenAsk' }),
        no('No, the ham was enough', { loyalty: -1, troops: 1 }, `He leaves, saying nothing, which for a man of his moisture is rude.`, { clear: 'brackenAsk' }),
        mid('Lend him a surveyor instead', { gold: -4, loyalty: 1 }, `The surveyor measures the marsh, finds it to be marsh, and is sent home with a bill.`, { clear: 'brackenAsk' })
      ], { requires: 'brackenAsk' }),

    pet('harrowgate2', 'Herald Edmund Pyke', 'Herald of Harrowgate', 'hat', 4, 4, 13,
      `Her Ladyship's horses are saddled. She will unsaddle them for an apology, written, signed, and humble. The herald has brought paper. The paper has been pre-folded.`, [
        yes('Yes, sign the apology', { loyalty: -4, gold: -6 }, `The herald reads it back and weeps, not from emotion but from how badly you spell "regret".`, { clear: 'harrowgateRaid' }),
        no('No, let her ride', { loyalty: 3, troops: 1 }, `The herald bows with the precision of a man who expects to be at the wall.`),
        mid('Send a gift of two goats', { food: -4, gold: -8, loyalty: 1 }, `The goats arrive. One of them bites the Lady. Relations are, impressively, unchanged.`, { clear: 'harrowgateRaid' })
      ], { requires: 'harrowgateRaid' }),

    pet('tallman', 'A Very Tall Stranger', 'Seller of Cheese, or an Omen', 'hood', 5, 5, 20,
      `He is eight feet of damp. He is carrying, in both arms, a cheese. "I was told you would be expecting me," he says, and does not smile, because the cheese is heavy.`, [
        yes('Yes, buy the cheese', { gold: -8, food: 12 }, `The prophecy is satisfied by trade, which the hermit later describes as "cheating, but within rules".`, { clear: 'cheeseProphecy' }),
        no('No, the storm can have him', { loyalty: -2, food: 2 }, `The tall man leaves, and the sky leans a little closer.`),
        mid('Shelter him in the stable', { food: 5, loyalty: 1, gold: -3 }, `The horses accept him as a fixture. The cheese is stored with ceremony. The storm does not care.`)
      ], { requires: 'cheeseProphecy' }),

    pet('plaguedoctor', 'Physician Ysolt Marrow', 'Told You So', 'veil', 2, 4, 18,
      `Ysolt has returned with a handkerchief over her face and the tone of someone who has been right all week. "The cough is no longer in the lower village," she says. "It is in your barracks."`, [
        yes('Yes, fund a pesthouse', { gold: -16, loyalty: 1 }, `A shed is converted. It is full by dusk and empty by Thursday, for reasons nobody wants to say.`, { clear: 'plagueSeed' }),
        no('No, we will cough on', { loyalty: -2, gold: 4 }, `The coughing continues, now with the dignity of a decision.`),
        mid('Burn the worst bedding', { food: -3, gold: -4 }, `A large bonfire of mattresses warms the courtyard and several rumours.`, { clear: 'plagueSeed' })
      ], { requires: 'plagueSeed' }),

    pet('chandlerbailiff', 'Clerk Wilmot Pry', `Chandlers' Guild Collections`, 'hat', 5, 3, 16,
      `The Guild would like to remind you that the debt exists. "This is a courtesy," says the clerk. His quill is already wet, which suggests it is not.`, [
        yes('Yes, settle early at a discount', { gold: -20, loyalty: 1 }, `The clerk gives you a receipt and a look that says he will see you at the funeral.`, { clear: 'grainLoan' }),
        no('No, the ink was wrong', { loyalty: -1, troops: -1 }, `The clerk records "refusal, spirited". Two guards develop bad knees, to be near the exits.`),
        mid('Pay in grain deliveries', { food: -10, gold: -6 }, `The Guild accepts its own grain back. It is, in fairness, a little rained on.`, { clear: 'grainLoan' })
      ], { requires: 'grainLoan' }),

    pet('deserterspy', 'Corporal Fenn Ashby', 'Pardoned, Anxious', 'hood', 0, 3, 14,
      `The corporal, newly pardoned, wrings his helmet. One of his four has been seen with a file, a candle and a map. "Could be a hobby," he says. "Hobbies are how it starts."`, [
        yes('Yes, have the man questioned', { troops: -1, loyalty: -2 }, `The man is questioned. His hobby turns out to be, mostly, knitting. The map was a pattern.`, { clear: 'deserterPardon' }),
        no('No, trust the pardon', { loyalty: 2 }, `The corporal salutes, then un-salutes, unsure which of you has made a mistake.`),
        mid('Seat all four at the high table', { food: -3, loyalty: -1 }, `They are watched, fed and bored into honesty. The soup is considered hostile.`, { clear: 'deserterPardon' })
      ], { requires: 'deserterPardon' }),

    pet('wardennephew', 'Ser Piers Crowe', `Warden's Nephew, Betrothed`, 'crown', 5, 3, 12,
      `He arrives with a lute, a pet stoat and a poem. The poem is to your cousin. You still cannot find your cousin. "Her absence is exquisite," says Ser Piers.`, [
        yes('Yes, host him lavishly', { food: -6, gold: -6, loyalty: 1 }, `The stoat is given its own chair. Ser Piers recites. The kitchens call a meeting.`),
        no('No, the betrothal is off', { loyalty: -2, gold: 3 }, `Ser Piers storms out of the hall in a way that has clearly been rehearsed. The Warden will hear of it.`, { clear: 'wardenPact' }),
        mid('Produce a cousin, any cousin', { loyalty: -3, food: -2, troops: 1 }, `A scullion is presented as the cousin. Ser Piers is charmed. The scullion has been promoted and is, frankly, terrified.`)
      ], { requires: 'wardenPact' }),

    pet('pilgrims', 'Gammer Ottoline Fry', 'Pilgrim Elder', 'wimple', 1, 2, 14,
      `Forty pilgrims have arrived to kiss the shin of Saint Orrin. They have brought candles, blankets and a very specific hope. They are also, by their own admission, slightly contagious.`, [
        yes('Yes, admit them all', { food: -8, gold: 6, loyalty: 3 }, `The pilgrims kiss the shin, drop a coin, and eat everything not nailed down. The shin is, by morning, polished.`),
        no('No, close the chapel doors', { loyalty: -3, food: 3 }, `The pilgrims light candles outside, in a ring. The effect is festive and accusatory.`),
        mid('Charge for candles', { gold: 10, loyalty: -3 }, `Business is brisk. The relic acquires, regrettably, a shop.`)
      ], { requires: 'blessedBones' }),

    pet('bellringer2', 'Tobias Clapper', 'Bellringer, Slightly Rested', 'bald', 1, 2, 10,
      `Tobias has slept for eleven days and says he now hears things. "Nothing, mostly," he says. "Which is suspicious. A bell should tell you what's coming."`, [
        yes('Yes, unsilence the bell', { loyalty: -3, gold: -3 }, `The bell rings. Half the keep falls out of bed. The other half had never been in one.`, { clear: 'silentBell' }),
        no('No, let the bell sleep', { loyalty: 2 }, `Tobias nods, then looks at the horizon with a sad, bell-shaped face.`),
        mid('Post a lad with a horn', { troops: -1, gold: -4 }, `The lad is given a horn and a deadline. He blows the horn at dusk, at dawn, and at a passing cat.`, { clear: 'silentBell' })
      ], { requires: 'silentBell' }),

    pet('claimant', 'Lord Cuthbert Mallowby', 'Claimant by Paperwork', 'crown', 2, 9, 16,
      `He has a deed, a seal and a nephew, all suspiciously fresh. By his reading you have been occupying his keep for several generations. "A clerical oversight," he says, smiling like a locksmith.`, [
        yes('Yes, settle with him', { gold: -14, loyalty: -2 }, `Cuthbert signs a release in a hand that shakes only slightly with joy.`),
        no('No, throw out the deed', { loyalty: 3, gold: -3 }, `The deed is thrown out. Lord Cuthbert goes with it, as though they were one thing, as indeed they were.`, { set: 'claimantPlot' }),
        mid('Make him steward of the privy', { gold: 5, loyalty: -3 }, `He accepts the post with a bow so shallow it is a threat.`)
      ], { unless: 'claimantPlot' }),

    pet('claimant2', 'Mouse', `Servant of Lord Cuthbert, Conscience Attached`, 'cap', 2, 10, 18,
      `A scullion with a limp and a clean conscience whispers that Lord Cuthbert's men are in the keep's own kitchens. "I would not say, but he never gives me a day off."`, [
        yes('Yes, pay for the confession', { gold: -8, loyalty: 2 }, `Mouse tells all. Three kitchen staff are revealed to be knife-owners. The soup, for once, is accountable.`, { clear: 'claimantPlot' }),
        no('No, hang the loose tongue', { loyalty: -4, troops: 1 }, `Mouse is hanged for being the only honest man in the room. The room takes note.`),
        mid('Double the night guard', { troops: -1, food: -3 }, `The guard is doubled. So, almost, is the grumbling.`, { clear: 'claimantPlot' })
      ], { requires: 'claimantPlot' }),

    // =========================================================== NEW FACES, EARLY TO MID
    pet('beekeeper', 'Dorothea Wax', 'Beekeeper', 'wimple', 2, 1, 11,
      `Dorothea's bees have swarmed into the armoury. "They like the iron," she says. "They think it is a very large, very cold bee."`, [
        yes('Yes, let the bees stay', { food: 3, troops: -1 }, `The armoury hums. Two soldiers become experts on honey, which is not on the training list.`, { set: 'beeSwarm' }),
        no('No, smoke them out', { gold: -4, loyalty: -2 }, `The smoking-out takes all afternoon. The bees go to the barracks, as a protest.`),
        mid('Pay her to move them', { gold: -8, food: 4, loyalty: 1 }, `The bees are moved, ceremonially, to the orchard. They settle at once in the pig.`)
      ], { unless: 'beeSwarm' }),

    pet('pardoner', 'Mistress Ivy Cobb', 'Pardoner (Unlicensed)', 'veil', 1, 1, 17,
      `Ivy sells pardons for sins not yet committed. "Forward-looking absolution. A bargain." She offers the keep a bulk rate.`, [
        yes('Yes, buy a bulk lot', { gold: -14, loyalty: 5 }, `The garrison is pardoned for next week. Several sins are committed at once, out of efficiency.`),
        no('No, a pardon should be earned', { loyalty: -2, gold: 3 }, `Ivy sells her wares outside the gate. Your sentries are, at once, her best customers.`),
        mid('Buy one, for yourself', { gold: -4, loyalty: 1 }, `The pardon is a lovely certificate. You are not told for what.`)
      ], { again: `Ivy is back with a refund policy that is, if anything, a threat.` }),

    pet('cartwright', 'Hal Spokeman', 'Cartwright', 'cap', 3, 1, 13,
      `Hal's best cart has lost a wheel on your road. He says the road "had it in for him". He wants compensation, or at least a witness.`, [
        yes('Yes, pay for the wheel', { gold: -10, loyalty: 3 }, `Hal is delighted. The road remains, deeply, at fault.`),
        no('No, the road is the road', { loyalty: -3, gold: 2 }, `Hal leaves with a long, specific curse that hits one of your cooks on the way out.`),
        mid('Fill the pothole, with soldiers', { troops: -1, loyalty: 1, food: -2 }, `The pothole is filled. A soldier is, briefly, filled with it.`)
      ]),

    pet('wellwarden', 'Old Berrick Dunmoor', 'Warden of the Well', 'bald', 1, 2, 15,
      `The east well has gone bad. Berrick says it is poison. The cook says it is "character". Three people have vomited, and each of them has an opinion.`, [
        yes('Yes, drain and rebuild', { gold: -14, food: -3, loyalty: 3 }, `The well is drained. At the bottom: a boot, a bell and a surprise tax receipt from the previous reign.`),
        no('No, boil the water', { food: -5, troops: -1 }, `The boiling is thorough. Several people mistake it for soup.`),
        mid('Blame the Chandlers', { loyalty: -3, gold: 4 }, `The Chandlers deny it, with feeling. Your luck, meanwhile, drinks from the west well.`)
      ], { again: `The west well has gone bad, too. Berrick is calm in the manner of a man who warned you.` }),

    pet('prisoner', 'Jailer Hob Sallow', 'Keeper of the Single Cell', 'bald', 0, 3, 17,
      `Hob's only prisoner is a knight of House Dunwiddy, who claims his family will pay ransom. His family, asked, said "who?" and, later, "oh, him".`, [
        yes('Yes, ransom him', { food: -4, loyalty: -1 }, `A letter is sent. The knight is moved to a nicer cell, with a window, to be fed into hope.`, { set: 'ransomPrisoner' }),
        no('No, let him go with an apology', { loyalty: 2, gold: -3 }, `The knight leaves, gracious. Hob feels the cell, very slightly, grieve.`),
        mid('Put him to work on the wall', { gold: 4, loyalty: -3 }, `The knight proves a fine mason. He writes a letter. It is addressed to a different family.`)
      ], { unless: 'ransomPrisoner' }),

    pet('jester', 'Fumbleton Pratt', 'Court Jester, Between Courts', 'hat', 3, 1, 20,
      `Fumbleton offers to make the hall laugh in a time of fear. His last employer had him hanged. "Not for the jokes," he says. "For the timing."`, [
        yes('Yes, hire the jester', { gold: -9, loyalty: 5 }, `The hall roars. A soldier laughs so hard he falls off the wall, though he is on the lower one.`),
        no('No, the keep is sombre enough', { loyalty: -1, gold: 2 }, `Fumbleton leaves. Behind him, the hall notices the quiet, and does not like it.`),
        mid('Let him juggle for supper', { food: -3, loyalty: 2 }, `He juggles eggs. He is a poor juggler. Supper is, in the end, scrambled.`)
      ], { again: `Fumbleton is back. He claims the trouble was the timing again.` }),

    pet('stablemaster', 'Edda Fetlock', 'Stablemaster', 'wimple', 1, 1, 10,
      `Her best destrier has a cough, a limp and a grudge. "If he dies," says Edda, "he will do it slowly, to make a point."`, [
        yes('Yes, send for a horse-leech', { gold: -12, loyalty: 2 }, `The leech applies a poultice. The horse applies a hoof. Both are, ultimately, satisfied.`),
        no('No, put him down', { loyalty: -3, food: 6 }, `The stable is quiet. The kitchens, less so. The stew is dedicated, very briefly, to the horse.`),
        mid('Rest him, feed him oats', { food: -4, loyalty: 1 }, `The horse recovers by the weekend, and eats everything he has been denied.`)
      ]),

    pet('cooksstrike', 'Master Cook Brannoch Pott', 'Head of the Kitchens', 'hat', 3, 3, 16,
      `The kitchen staff have downed ladles. They demand a "tasting wage", four spare days, and the right to refuse the cabbage.`, [
        yes('Yes, meet their demands', { gold: -10, food: -4, loyalty: 4 }, `The ladles go back up. The cabbage is, with ceremony, declined.`),
        no('No, the kitchens obey', { loyalty: -4, food: 3 }, `The soup is cold, thin and political. You learn what the soldiers think of you from its temperature.`),
        mid('Meet half, with a pie', { gold: -5, loyalty: 1, food: -2 }, `The cooks accept, and the pie is of a quality that changes minds, slowly.`)
      ], { again: `The cooks have downed ladles again. They have been to a meeting, and the meeting had a banner.` }),

    pet('mason', 'Garrow Stonebrook', 'Journeyman Mason', 'bald', 5, 2, 14,
      `Garrow has found a crack in the north curtain wall the width of a thumb, and says it was "a finger yesterday". He would like to fix it, with money you do not have.`, [
        yes('Yes, pay for repairs', { gold: -16, loyalty: 1 }, `Garrow grouts the crack. He is so proud he names it, and visits it on weekends.`),
        no('No, cracks are character', { gold: 3, loyalty: -1 }, `The crack spreads, at its own pace, in its own direction. Garrow bites his lip.`, { set: 'weakWall' }),
        mid('Patch it with soldiers and mud', { troops: -1, gold: -4 }, `The patch is mud, hope and a flag. The flag is, impressively, load-bearing.`)
      ], { unless: 'weakWall' }),

    pet('brewer', 'Mother Perpetua Ale-Wen', 'Brewer of the Lower Village', 'wimple', 2, 2, 18,
      `Mother Perpetua offers a barrel of "strong ale, for morale". She has also brought, discreetly, a second barrel marked "for morale, but worse".`, [
        yes('Yes, buy both barrels', { gold: -12, loyalty: 5, troops: -1 }, `The garrison is merry. The wall is, briefly, unguarded by anything but song.`),
        no('No, a sober keep is a safe keep', { loyalty: -3, food: 2 }, `The soldiers drink the dry air, with an expression of grievance.`),
        mid('Buy just the first barrel', { gold: -6, loyalty: 2 }, `The ale is excellent. The second barrel is rolled away, with obvious hurt.`)
      ], { again: `Mother Perpetua returns with a third barrel. It is labelled "for glory." You suspect it is vinegar.` }),

    pet('poacher', 'Tam Greenwood', 'Poacher, Caught', 'hood', 1, 1, 14,
      `Tam was caught with a royal deer, a bow, and, curiously, a tiny crown. "It was a very small deer," he says. "Barely royalty."`, [
        yes('Yes, pardon him for the venison', { food: 8, loyalty: -3 }, `The deer feeds the keep. The Crown's forester feeds, on the matter, his sorrows.`),
        no('No, hang him on principle', { loyalty: -4, gold: 4 }, `Tam is hanged. The hunters of the wolds lose a little of their enthusiasm, and a lot of their good opinion.`),
        mid('Make him your huntsman', { gold: -5, food: 4, troops: -1 }, `Tam is given a tabard and a stern talking-to. He wears the first and loses the second.`)
      ]),

    pet('tourney', 'Ser Gilbert Hightower-Low', 'Knight of the Tourney Circuit', 'helm', 3, 5, 18,
      `Ser Gilbert proposes a tournament, in the keep's honour, with prizes. He will do the jousting himself. He has "all the injuries a keep could want".`, [
        yes('Yes, hold the tournament', { gold: -14, food: -6, loyalty: 7 }, `The tournament is glorious. Two knights are unhorsed, one is un-horsed and un-armoured, and a lance ends up in the privy.`),
        no('No, we have a war on', { loyalty: -3, troops: 1 }, `Ser Gilbert leaves, wounded in the one place he had not previously been.`),
        mid('A modest one, with wooden swords', { gold: -5, troops: -1, loyalty: 3 }, `The wooden swords are enthusiastic. The splinters are, regrettably, historical.`)
      ]),

    pet('inventor', 'Fennimore Crank', 'Engineer of Doubtful Repute', 'hat', 2, 6, 20,
      `Fennimore proposes a catapult of his own design, with a throwing arm of "unprecedented ambition". He has not tested it. He has, however, named it.`, [
        yes('Yes, build the catapult', { gold: -20, troops: -1, loyalty: 2 }, `The catapult is built. It is called "Mother Mercy". It is, structurally, mostly an argument.`, { set: 'crankCatapult' }),
        no('No, we have enough danger', { loyalty: -1, gold: 2 }, `Fennimore takes the catapult to a rival. It is the last you hear of him, and then, a week later, of the rival.`),
        mid('Build a small one first', { gold: -9, troops: -1 }, `The small catapult hurls a pumpkin with great authority at nothing at all.`)
      ], { unless: 'crankCatapult' }),

    pet('outlaw', 'Red Alys Marrow', 'Outlaw of the King\'s Road', 'hood', 5, 4, 18,
      `Red Alys offers to stop robbing your roads in return for a pardon and a place on the wall. Her band has opinions about the wall, and the pardon.`, [
        yes('Yes, pardon the band', { loyalty: -3, troops: 2 }, `The band takes the oath. The oath is, technically, in three of their names, and one of them was a cow.`, { set: 'outlawPledge' }),
        no('No, outlaws stay outlaws', { loyalty: 2, gold: -5 }, `Red Alys melts into the woods. Nobody is certain how, but the woods look newly smug.`),
        mid('Pay her to look away', { gold: -8, loyalty: -2, food: 3 }, `She looks away, and a cart arrives, and later there is cheese. You do not ask.`)
      ], { unless: 'outlawPledge' }),

    pet('undertaker', 'Gravedigger Ned Mattock', 'Keeper of the Graveyard', 'hood', 1, 5, 20,
      `The graveyard is full, and the dead keep arriving. Ned requests a new field, a new spade and, if possible, a smaller number of dead.`, [
        yes('Yes, open a new field', { gold: -12, loyalty: 4 }, `The new field is dedicated. It is also, Ned notes, under-subscribed. He says it with some wistfulness.`),
        no('No, bury them lighter', { loyalty: -4, gold: 3 }, `Ned stacks them, and the stack looks, from the gate, like a message.`),
        mid('Cremate the unnamed', { food: -3, loyalty: -1, gold: -2 }, `The smoke is long and low. It is a sad, savoury smell the soldiers do not discuss.`)
      ], { again: `Ned has another field, and the same sad spade. He is sorry to be a statistic.` }),

    pet('wolves', 'Huntsman Rorik Pell', 'Master of the Hounds', 'hood', 0, 4, 15,
      `A wolf pack has taken to circling the keep, politely, at dusk. Rorik wants to hunt them. The wolves, if asked, would like to hunt Rorik.`, [
        yes('Yes, hunt them down', { troops: -2, food: 6, loyalty: 2 }, `The hunt is long. The pelts are fine. Rorik returns one boot short and a good deal quieter.`),
        no('No, leave the wolves', { loyalty: -2, food: -3 }, `The wolves howl, apparently in thanks. The hounds sulk.`),
        mid('Set traps and hope', { gold: -6, food: 3 }, `The traps catch a fox, a goat, and one unlucky wheelwright, who is released with an apology.`)
      ]),

    pet('refugees', 'Goodman Ellis Fayr', 'Head of a Burned Village', 'cap', 1, 3, 20,
      `Thirty villagers stand at the gate, smelling of smoke. Their village is ash. They ask for shelter, a field and, if it is not too much trouble, a roof.`, [
        yes('Yes, give them the east field', { food: -8, loyalty: 4, troops: 1 }, `The villagers settle. Three of the young men offer to fight, and two of them are good at it.`, { set: 'refugeeFarm' }),
        no('No, the keep cannot feed them', { loyalty: -6, food: 2 }, `The villagers camp outside the walls. At night, their campfires make the keep look besieged.`),
        mid('Shelter the children only', { food: -4, loyalty: -1, troops: 1 }, `The children are warm and sticky. The parents are outside, and loud about it.`)
      ], { again: `More villagers arrive. This village also burned. The odds on a third are shortening.`, unless: 'refugeeFarm' }),

    pet('bishop', 'Bishop Cyprian Wetherby', 'Bishop of the Reeds', 'crown', 4, 5, 20,
      `The bishop is touring his diocese and has stopped to collect the Tithe of Souls, a fee which he calls "voluntary" and the Church calls "overdue".`, [
        yes('Yes, pay the tithe', { gold: -18, loyalty: 2 }, `The bishop writes you a blessing, in his own hand. It is mostly an invoice.`, { set: 'bishopBlessing' }),
        no('No, the keep is heathen enough', { loyalty: -5, gold: 4 }, `The bishop excommunicates the cellar, the moat and, by accident, the cook.`),
        mid('Offer a feast in lieu', { food: -8, loyalty: 3 }, `The bishop eats. For a man of God, he does so with the focus of a siege engine.`)
      ], { again: `The bishop is back. He has come to bless the keep, which is how he refers to collecting.`, unless: 'bishopBlessing' }),

    pet('mercenary', 'Captain Rudge Fenwater', 'Company of the Seven Sorry Axes', 'helm', 0, 6, 20,
      `Captain Rudge leads the Seven Sorry Axes, who number nine. They offer to fight for the keep on credit. "We are reliable," he says. "We are rarely paid, and always reliable."`, [
        yes('Yes, hire them on tick', { gold: -10, troops: 3, loyalty: -2 }, `Nine mercenaries move into the barracks. By midnight, the barracks is theirs, and so is the good soup.`, { set: 'mercPay' }),
        no('No, mercenaries are a loan from a bad god', { loyalty: 1, gold: 3 }, `The Axes leave, grumbling. A passing army hires them by dinner.`),
        mid('Hire two, to watch the others', { gold: -9, troops: 2, food: -3 }, `Two of the Axes join. They drink, sing, and offer very specific advice on defence, mostly "do not stand there".`)
      ], { unless: 'mercPay' }),

    pet('astrologer', 'Madame Orla Starling', 'Court Astrologer, Uninvited', 'veil', 3, 3, 19,
      `Madame Orla has read the stars. They say the keep faces "a long night, a stranger, and a stew". She will elaborate, for coin or for dignity.`, [
        yes('Yes, pay for the chart', { gold: -9, loyalty: 3 }, `The chart is large, vivid and wrong in at least two places. The soldiers adore it.`),
        no('No, the stars can wait', { loyalty: -2, gold: 2 }, `Orla leaves, tracing a constellation shaped like your head, upside down.`),
        mid('A single reading, no extras', { gold: -4, troops: 1, loyalty: -1 }, `The reading is "good luck for the brave". A sentry takes this personally.`)
      ], { again: `Madame Orla's stars have changed their minds. She declines to apologise on their behalf.` }),

    pet('penitents', 'Brother Hallam the Loud', 'Leader of the Penitents', 'hood', 1, 5, 18,
      `Forty penitents want to march about the walls, flagellating, until the keep is purified. They have brought their own whips and, thoughtfully, their own opinions.`, [
        yes('Yes, let them march', { food: -5, loyalty: 4, troops: -1 }, `The penitents march. A sentry is knocked off the wall by a whip, and is, for a while, extremely devout.`),
        no('No, penance is private', { loyalty: -3, gold: 2 }, `The penitents march anyway, outside the walls. The noise is spiritual and also very loud.`),
        mid('Let them clean the keep instead', { food: -3, gold: -2, loyalty: 2 }, `The keep is cleaner than at any time since the conquest. A forgotten room is discovered, and then lost again.`)
      ]),

    pet('thief', 'Nan Quickfingers', 'Candle Thief, Caught', 'cap', 0, 1, 16,
      `Nan was caught with thirty candles in her sleeves. "It is dark," she says. "I did not steal them. I liberated them from the idea of being unlit."`, [
        yes('Yes, forgive her', { loyalty: 2, gold: -3, food: -2 }, `The candles are returned. Seven are, by now, a different shape.`),
        no('No, take her hand', { loyalty: -4, troops: 1 }, `The sentence is carried out. The garrison admires the firmness and fears, deeply, the firmness.`),
        mid('Make her the candle-keeper', { gold: -4, loyalty: 1 }, `The keep has never been so well lit. The cost of wax, you note, has risen alarmingly.`)
      ]),

    pet('duelists', 'Ser Wystan Hale and Ser Odric Pell', 'Knights, in Disagreement', 'helm', 0, 4, 18,
      `Two knights wish to duel over a point of honour. The point has been lost, but they are very fond of it. They ask you to referee and, if possible, to bet.`, [
        yes('Yes, host the duel', { troops: -1, gold: 8, loyalty: 3 }, `The duel is brisk. One knight yields, the other collapses, and the crowd, enormously, applauds both.`),
        no('No, put swords down', { troops: 1, loyalty: -3 }, `The knights shake hands, glaring. A rumour begins that you are afraid of swords.`),
        mid('Make them fight the night raiders instead', { loyalty: -2, troops: -1, food: -2, gold: 3 }, `The knights accept, because at least the raiders will not argue back.`)
      ], { again: `The knights are at it again. The point of honour is now, in its way, a family.` }),

    pet('wedding', 'Goodwife Thessaly Brand', 'Mother of the Bride', 'wimple', 2, 3, 14,
      `A village wedding is planned. The bride's mother asks for the keep's blessing, a feast and, with great embarrassment, a loan of the good tablecloth.`, [
        yes('Yes, host the wedding', { food: -8, gold: -6, loyalty: 6 }, `The wedding is joyful. The groom, in his speech, thanks you and the pig. The pig is uninvited, and sits at the head table.`),
        no('No, there is a war on', { loyalty: -4, food: 2 }, `The wedding takes place in the village, in a barn. It is, by all accounts, better than yours.`),
        mid('Lend the tablecloth, no feast', { gold: -2, loyalty: 1 }, `The tablecloth returns, stained with something that was either wine, or victory.`)
      ], { again: `The newlyweds return, to complain, politely, that the tablecloth is theirs now.` }),

    pet('cartographer', 'Odalys Quill-Mapper', 'Cartographer', 'veil', 3, 5, 18,
      `Odalys has drawn a map showing a path under the north hill, which she says only she knows. She is selling the information, and, unfortunately, so is her cousin.`, [
        yes('Yes, buy the map', { gold: -12, loyalty: 1 }, `The map shows a path nobody can find. Several soldiers get lost looking for it, which is, arguably, its own victory.`, { set: 'secretPath' }),
        no('No, we know our own hill', { loyalty: -1, gold: 3 }, `Odalys sells it to the next keep. The next keep, thus warned, builds a larger hill.`),
        mid('Pay for a copy, burn the original', { gold: -8, troops: -1, loyalty: 1 }, `A copy is made. The original is burned. The copy, seen later, has been burned also, for symmetry.`)
      ], { unless: 'secretPath' }),

    pet('beggarking', 'The Beggar King', 'Sovereign of the Gutter Court', 'hood', 5, 2, 20,
      `He wears a crown of bottle-caps and a cloak of what was once a flag. He demands "tribute, in keeping with the dignity of the poor".`, [
        yes('Yes, pay the tribute', { gold: -10, loyalty: 3 }, `The Beggar King accepts, graciously. His court cheers. A small boy bows, and picks your pocket in the same motion.`, { set: 'gutterTax' }),
        no('No, taxes are for kings', { loyalty: -3, food: -2 }, `The Beggar King withdraws, with great regal sorrow, and his subjects sit outside the gate, being dignified.`),
        mid('Give a loaf and a title', { food: -5, loyalty: 2, gold: -2 }, `The loaf is eaten. The title, "Duke of Alms", is received in the style of a man who expected more.`)
      ], { again: `The Beggar King returns. He has been promoted, apparently, by acclamation, and a cat.`, unless: 'gutterTax' }),

    pet('moatkeeper', 'Pettigrew Bogg', 'Keeper of the Moat', 'cap', 2, 6, 20,
      `Something lives in the moat. Pettigrew says it is "friendly, or at least not vocal about it". He proposes feeding it, regularly, from the keep's meagre larder.`, [
        yes('Yes, feed the moat', { food: -8, loyalty: 1 }, `The moat is fed. It burbles. A sentry, reading its tone, says it sounds grateful, or hungry, or both.`, { set: 'moatBeast' }),
        no('No, drain the moat', { gold: -10, loyalty: -2 }, `The moat is drained. At the bottom: bones, a very large shell, and a note, in a clumsy hand, reading "oh."`),
        mid('Feed it scraps and see', { food: -3, gold: -2 }, `The thing eats the scraps, then the plate, then, thoughtfully, the spoon.`)
      ], { unless: 'moatBeast' }),

    pet('sleepysentry', 'Sentry Alwyn Doze', 'Soldier, Asleep at his Post', 'helm', 0, 1, 14,
      `Alwyn was found asleep on the wall, with a pillow, and a note reading "do not wake, thinking". The sergeant wants him flogged. Alwyn wants a bed.`, [
        yes('Yes, let him off', { loyalty: 2, troops: -1 }, `Alwyn is delighted and sleeps, that night, with a certain flair.`, { set: 'sleepySentry' }),
        no('No, flog him', { loyalty: -3, troops: 1 }, `The flogging is brisk. The garrison, thereafter, sleeps standing up, in a disciplined way.`),
        mid('Double his watches', { food: -2, gold: -2 }, `Alwyn takes the extra shifts and becomes, spectacularly, a morning person, which is worse.`)
      ], { unless: 'sleepySentry' }),

    pet('rumourmonger', 'Goody Tilda Fenwick', 'Fishwife of Rumours', 'wimple', 3, 3, 16,
      `Goody Fenwick has heard from a man, who heard from a fish, that raiders are marching from the east in boots stolen from an angel. She will share the details, for a fee, a drink, or a captive audience.`, [
        yes('Yes, pay her and fortify', { gold: -12, food: -3 }, `Goody Fenwick delivers the details in great, fishy depth. The walls are, in accordance, braced.`, { set: 'rumourPrepared' }),
        no('No, rumours are wind', { loyalty: 1 }, `Goody Fenwick leaves in a huff that smells of herring, and a prophecy that you will regret.`, { set: 'rumourIgnored' }),
        mid('Send a scout to check', { troops: -1, gold: -4, loyalty: 1 }, `The scout returns, saying the rumour is "partly true, partly fish". You are not sure which part is which.`)
      ], { again: `Goody Fenwick has another rumour. This one involves a duke, a bridge and an eel.`, unless: 'rumourPrepared' }),

    pet('levy', 'Elder Wat Hobbs', 'Spokesman for the Village Levy', 'cap', 0, 2, 16,
      `The village levy has been on the walls for six days straight. Elder Hobbs asks for "a rest, a hot meal, and a chair which is not stone".`, [
        yes('Yes, give them a day off', { food: -4, loyalty: 3, troops: -1 }, `The levy rests. The wall is, for a day, a lonely thing, and the sentries feel it.`, { set: 'levyPromise' }),
        no('No, the levy stands', { loyalty: -4, troops: 1 }, `The levy stands. Several are discovered, upright, asleep, in a manner the sergeant admires.`),
        mid('Rotate them, half at a time', { gold: -3, food: -2, loyalty: 1 }, `The rotation works. The sergeant says so with surprise, as if announcing a miracle.`)
      ], { unless: 'levyPromise' }),

    // =========================================================== MID TO LATE COURT
    pet('flood', 'Bailiff Osmund Reed', 'Warden of the River Meadows', 'hat', 2, 6, 18,
      `The river is rising, and with it the bailiff's voice. The lower meadows will flood by morning unless somebody builds a bank. Somebody means you.`, [
        yes('Yes, raise a bank with soldiers', { troops: -2, food: 8, loyalty: 3 }, `The bank holds, mostly. The soldiers are wet, and silent, and they look at the river like it owes them money.`),
        no('No, let the meadow drown', { food: -8, loyalty: -2, gold: 3 }, `The meadow floods. A heron moves in. The heron is, by general agreement, more useful than most.`),
        mid('Pay villagers to dig', { gold: -10, loyalty: 2, food: 2 }, `The villagers dig, and are paid, and sing about the paying. The bank holds, and the songs do not.`)
      ], { again: `The river is up again. The bailiff says the river has "a plan", and he is not smiling.` }),

    pet('quartermaster', 'Quartermaster Dulcie Pennywise', 'Keeper of the Stores', 'wimple', 1, 7, 20,
      `Dulcie has counted the stores and found them "enthusiastically short". She proposes three remedies, each worse than the last, and rates them by smell.`, [
        yes('Yes, ration the keep harder', { food: 8, loyalty: -5 }, `The rations are cut. The soldiers do the maths aloud, then stop, because the maths is rude.`),
        no('No, we eat as we are', { food: -6, loyalty: 3 }, `The keep eats well for a day. The next day, it does not, and it learns about arithmetic.`),
        mid('Sell the spare candlesticks', { gold: 8, loyalty: -2, food: -2 }, `The candlesticks go to market. The market notes they are not, strictly, silver.`)
      ], { again: `Dulcie is back with a count. The count has gone down since last time, which she says is "a trend".` }),

    pet('scarecrowmayor', 'Alderman Wickham Strawe', 'Mayor of the Lower Fields', 'hat', 3, 2, 16,
      `The villagers have elected a scarecrow mayor. It won by a landslide, the vote having been cast by crows. Alderman Wickham asks you to recognise it. The scarecrow is silent, as is its custom.`, [
        yes('Yes, recognise the scarecrow', { loyalty: 4, gold: -3 }, `The scarecrow is sworn in. It is, in fairness, the most diplomatic official the village has produced.`),
        no('No, the crows have no vote', { loyalty: -3, food: 2 }, `The crows take offence. The harvest takes offence, less visibly.`),
        mid('Appoint it deputy to the mayor', { food: -2, loyalty: 1 }, `The scarecrow is made deputy. It has no official duties but is, you gather, fiercely respected.`)
      ], { again: `The scarecrow mayor has proposed a bill. It has no words, only a very clear stance.` }),

    pet('headsman', 'Master Gregor Axe-Wain', 'Royal Executioner, Between Commissions', 'bald', 0, 3, 19,
      `Master Gregor has no one to hang. He is, he says, "a craftsman in a slow season". He offers his services to the keep, and a rate which he calls "reasonable, even to the condemned".`, [
        yes('Yes, keep him on retainer', { gold: -9, loyalty: -3, troops: 1 }, `Gregor takes the post. Morale rises in the barracks and falls in the kitchens, sharply.`),
        no('No, we have no executions', { loyalty: 1, gold: 2 }, `Gregor leaves, sharpening something just out of courtesy.`),
        mid('Have him teach the guard to be scary', { gold: -4, troops: 1, loyalty: -1 }, `The guard learns the art of the long silence. A prisoner confesses to things he has not even considered.`)
      ]),

    pet('cider', 'Mistress Perrin Pippin', 'Orchardwoman', 'wimple', 1, 1, 18,
      `Mistress Pippin offers three barrels of her best cider. "For the troops," she says. "And for the troops' feelings about being troops."`, [
        yes('Yes, buy all three', { gold: -13, loyalty: 4, food: 3 }, `The garrison is warm, and sticky, and sentimental. Two soldiers swear to marry the cook, who has not been consulted.`),
        no('No, keep the troops dry', { loyalty: -2, gold: 2 }, `The cider goes to the next keep, whose walls are, since, noticeably more cheerful.`),
        mid('One barrel, for the officers', { gold: -5, loyalty: -1, troops: 1 }, `The officers are happy. The rest of the garrison drafts a short, rhyming resolution.`)
      ], { again: `Mistress Pippin has a new batch, "much improved, and slightly flammable".` }),

    pet('veteran', 'Old Bertram Oxley', 'Veteran, One Eye Remaining', 'helm', 0, 6, 20,
      `Bertram has been in eleven wars and lost, at last count, three limbs, two wives and the original meaning of "retreat". He offers to train the garrison, at a price, in a style he calls "ugly, but alive".`, [
        yes('Yes, hire him as drillmaster', { gold: -14, troops: 3, loyalty: -1 }, `Bertram drills the garrison. They emerge bruised, angrier and, regrettably, competent.`),
        no('No, we know how to fight', { loyalty: -1, gold: 2 }, `Bertram leaves, with the specific fatigue of a man who is right and cannot say so.`),
        mid('Let him tell stories at supper', { food: -3, loyalty: 3, troops: 1 }, `The stories are long, gory and cheerful. One soldier faints. Two others take notes.`)
      ], { again: `Bertram is back. He has lost another body part and found another lesson, in that order.` }),

    pet('hungryvillage', 'Reeve Wilf Haymarch', 'Delegate of the Hungry Hamlets', 'cap', 1, 8, 20,
      `The hamlets are hungry. Reeve Haymarch stands in the hall holding his hat, and the hat is, in a literal way, empty. He asks for a dole of grain, "until the harvest, or the heavens".`, [
        yes('Yes, open the granary', { food: -14, loyalty: 8 }, `The grain goes out in sacks. The cheering is real. So is the sound of the pantry, afterward, being quiet.`),
        no('No, the keep comes first', { loyalty: -7, food: 4 }, `The Reeve leaves. The hamlets, as one, learn the shape of your gate from the outside.`),
        mid('A dole for those who dig the trench', { food: -6, loyalty: 2, troops: 1 }, `The trench is dug. It is deeper than strictly needed. Hunger, it turns out, has thoroughness.`)
      ], { again: `The hungry hamlets return. They have, since last time, learned to queue, and it is worse.` }),

    pet('oathtaker', 'Ser Lucan Heron', 'Landless Knight', 'helm', 3, 8, 20,
      `Ser Lucan kneels in the hall and offers his sword, his horse and his loyalty. The horse, behind him, is chewing a tapestry. "It is a good horse," says Ser Lucan, "in the sense of loyalty."`, [
        yes('Yes, accept his oath', { troops: 2, gold: -8, food: -3 }, `Ser Lucan swears, in a voice that carries, and the horse eats the hem of your curtains.`),
        no('No, we have enough knights', { loyalty: -1, gold: 2 }, `Ser Lucan rises, bows, and walks straight into a pillar. The horse leaves with more dignity.`),
        mid('Make him captain of the gate', { troops: 1, loyalty: 2, food: -2, gold: -5 }, `The gate is manned by a man who speaks about it as if it were a religion. The gate seems to like it.`)
      ]),

    pet('kingsletter', 'Herald Anselm Court', 'Royal Courier', 'hat', 4, 9, 20,
      `The Crown writes. The letter says: "Send soldiers, send gold, or send us a sincere, well-argued excuse." The courier is waiting, on one leg, to hear which.`, [
        yes('Yes, send men and coin', { troops: -3, gold: -12, loyalty: 2 }, `The Crown is pleased, in the way a river is pleased by a bridge it has not yet burned.`),
        no('No, the Crown is far away', { loyalty: -3, gold: 6, troops: 1 }, `The courier rides off, taking the news and, apparently, the kitchen's last good ham.`),
        mid('Send the sincere, well-argued excuse', { gold: -4, loyalty: 1, food: -2 }, `The excuse is a masterpiece. It is also, you suspect, too good, and will be investigated.`)
      ], { again: `The Crown has written again. It has misplaced the first letter, and so has its patience.` }),

    pet('omen', 'Brother Yarrow Thin', 'Reader of Omens', 'hood', 5, 7, 20,
      `A two-headed calf has been born in the lower byre. The heads disagree on its name. Brother Yarrow is certain it signifies something. He cannot say what, but he is, he says, "worried, in a general sense".`, [
        yes('Yes, hold a vigil', { food: -5, loyalty: 4, gold: -3 }, `The vigil lasts all night. At dawn, both heads of the calf are asleep, and the monks claim a victory.`),
        no('No, a calf is a calf', { loyalty: -3, food: 4 }, `The calf is, eventually, put in a pot. The heads have, in the end, the same opinion.`),
        mid('Make the heads chaplains', { gold: -4, loyalty: 2, food: -2 }, `The calf joins the chapel as an assistant. It is quiet, and both its heads bless, in unison.`)
      ], { again: `A three-headed lamb has been born. Brother Yarrow is, understandably, in a crisis of exaggeration.` }),

    pet('traitorwhisper', 'Lord Everard Quill', 'A Concerned Nobleman', 'crown', 5, 11, 19,
      `Lord Everard is deeply concerned. He has, he says, a secret postern, a boat, and an offer: "Should things turn... difficult... there are those who would see the keep's leaders safely abroad."`, [
        yes('Yes, take the postern key', { gold: -12, loyalty: -6 }, `The key is accepted. A servant sees it, and by supper the whole kitchen knows, and the kitchen's face is a long one.`),
        no('No, the keep stands', { loyalty: 5, gold: -2, troops: 1 }, `Lord Everard is shown out. The soldiers, informed by a very fast servant, stand a little taller, and a little closer.`),
        mid('Take the key, and tell no one', { gold: 6, loyalty: -3 }, `You keep the key. It sits in your pocket like a small, quiet cheese.`)
      ]),

    pet('ramenvoy', 'Herald Sable Marrowgate', `Envoy of the Ashen Ram-Lord`, 'helm', 0, 12, 19,
      `The Ram-Lord's herald is polite in the manner of a siege engine. He offers terms: open the gates, kneel, and receive "a modest, permanent rest". He has brought a scroll and, helpfully, a funeral wreath.`, [
        yes('Yes, send tribute to delay him', { gold: -22, food: -5, loyalty: -4 }, `The herald accepts the tribute, as one accepts a fine, and says the Ram-Lord "will consider this a start".`),
        no('No, send back his own wreath', { loyalty: 5, troops: 1, gold: -3 }, `The herald is sent off, wreath in hand. The soldiers cheer. The herald, over his shoulder, mentions friends.`, { set: 'siegeEnvoyDread' }),
        mid('Stall with a very long reply', { food: -4, loyalty: 1, gold: -4 }, `The reply is eleven pages long and says nothing, beautifully. The herald is too polite to stop reading it.`)
      ], { again: `The herald returns, with an even more polite scroll. This one has a diagram.` }),

    pet('siegeengineer', 'Master Odo Whitlock', 'Siege Engineer (Retired)', 'hat', 2, 13, 20,
      `Master Odo, retired, offers to show you "every way a keep falls, in chronological order". He has diagrams and a bad leg. He offers to reinforce the walls, for a donation to his leg.`, [
        yes('Yes, hire him to reinforce', { gold: -20, troops: -1, loyalty: 3 }, `Master Odo marks the weak points in red chalk. The walls are covered in red. The soldiers decline to look up.`),
        no('No, we know how a keep falls', { loyalty: -1, gold: 3 }, `Master Odo limps off, muttering the order in which the keep will, in time, fall.`),
        mid('Buy a single diagram', { gold: -8, troops: 1 }, `The diagram is one page. It says "do not let them in" and has a picture of a door.`)
      ]),

    pet('graveyardshift', 'Sergeant Pim Haldane', 'Keeper of the Garrison, Tired', 'helm', 0, 12, 20,
      `The sergeant has not slept in three days. He asks, with great formality, for the garrison to be allowed one night off the walls. "Not for rest," he says. "For the look of it."`, [
        yes('Yes, give them a night', { troops: -2, loyalty: 5, food: -3 }, `The night is a quiet one, and no raid comes. It is, in fairness, a good night, and a rare one, and nobody questions it.`),
        no('No, the wall stays manned', { loyalty: -5, troops: 1 }, `The sergeant salutes, stiffly. He will say nothing. He has a long face for it.`),
        mid('Half a night, by lot', { gold: -3, loyalty: 1 }, `The lots are drawn. The lucky half sleep. The other half watch the lucky half.`)
      ], { again: `The sergeant has asked again. This time, he has fallen asleep mid-sentence, and the request is on the floor.` }),

    pet('lastmerchant', 'Marchmont Oakes', 'Arms Merchant, At a Price', 'hat', 4, 9, 20,
      `Marchmont is the last merchant on the road, and knows it. He sells arrows at three times the price. "A man in my position," he says, "has a duty to his profit, and to his dignity, in that order."`, [
        yes('Yes, buy arrows at his price', { gold: -24, troops: 2, loyalty: 1 }, `The arrows are fine. The price, afterwards, is the thing that hurts.`),
        no('No, he can keep his arrows', { loyalty: -1, gold: 3 }, `Marchmont leaves, taking the arrows and, a short while later, the road.`),
        mid('Barter, with the dead man\'s armour', { gold: -6, food: -3, troops: 1 }, `The armour is traded. It is the wrong size, but it has the right smell, and that appears to count.`)
      ], { again: `Marchmont has raised the price. He says that, in these times, it is the only honest thing left to do.` }),

    pet('chaplain', 'Chaplain Aldous Verger', 'Chaplain of the Keep', 'hood', 1, 11, 20,
      `The chaplain asks leave to hold a vigil on the walls before the night raids. "The soldiers need a word," he says. "I would like it to be a good one, and for it to arrive before the arrows."`, [
        yes('Yes, a vigil on the walls', { loyalty: 6, troops: -1, food: -3 }, `The vigil is moving. A soldier is quietly sick. The word is "hold", and it holds.`),
        no('No, the walls are for fighting', { loyalty: -4, troops: 1 }, `The chaplain bows. He hands out small, unofficial prayers, tucked into the soldiers' belts.`),
        mid('Short blessing, at the gate', { gold: -3, loyalty: 3 }, `The blessing is brief, warm and about nineteen words long. It feels, strangely, like more.`)
      ], { again: `The chaplain asks again. He says there is "more to say, and less time to say it in."` }),

    // =========================================================== SET PIECES
    pet('harvestmoot', 'Elder Margery Haywain', 'Speaker of the Harvest Moot', 'wimple', 1, 7, 7,
      `It is the Harvest Moot, a gathering which every keep holds and none enjoys. The Elder asks for a feast, a tax holiday, or "at the very least, a lie they can believe in".`, [
        yes('Yes, a proper feast', { food: -14, loyalty: 8, gold: -6 }, `The Moot feasts. A rumour starts that you are generous. It is, for once, true, and the keep is dizzy with it.`),
        no('No, the moot may fast', { loyalty: -7, food: 5 }, `The Moot is dissolved by eleven votes. All eleven are your own soldiers, and they look nervous.`),
        mid('A tax holiday, no feast', { gold: -10, loyalty: 4 }, `The holiday is announced. The Treasurer, hearing it, develops a twitch.`)
      ], { weight: 6 }),

    pet('auditor', 'Lord Auditor Pelham Strake', 'Auditor of the Crown', 'hat', 4, 10, 10,
      `Lord Auditor Strake has come to tally the keep, its debts, and its sins. He has a ledger, a lantern and a smile like a draught. "I will be fair," he says. "In the sense of thorough."`, [
        yes('Yes, open the books', { gold: -18, loyalty: 3 }, `The Auditor finds, to his visible disappointment, that you are poor but honest. He writes "irritating" in the margin.`),
        no('No, the books are private', { loyalty: -4, gold: -8 }, `The Auditor fines you for the privacy. The fine is itemised, and the itemisation is a small work of art.`),
        mid('Show him the good books only', { gold: -8, loyalty: -2, food: -3 }, `The good books are shown. The bad ones are in the larder, being used as a doorstop for the cook.`)
      ], { weight: 7 }),

    pet('moonfair', 'Marta Windlass', 'Mistress of the Moonfair', 'veil', 2, 14, 14,
      `The Moonfair has arrived in the lower village: fiddlers, fire-eaters, a goose in a hat. The villagers are asking the keep to contribute, "for the spirit, and for the goose".`, [
        yes('Yes, fund the Moonfair', { gold: -14, food: -6, loyalty: 8 }, `The fair is wondrous. A soldier proposes to the goose, which accepts. The wedding is the following morning.`),
        no('No, there is a war on', { loyalty: -6, gold: 3 }, `The fair is smaller, quieter and more resentful. The goose is not present, having made other plans.`),
        mid('Let the garrison attend, in shifts', { loyalty: 3, troops: -1, food: -2 }, `The soldiers attend, in shifts, and return with a ribbon, a hat and, in one case, a new religion.`)
      ], { weight: 7 }),

    pet('deputation', 'Elder Margery Haywain', 'Voice of the Whole Village', 'wimple', 1, 15, 15,
      `The whole village has come to the gates, in a column, carrying their goods and children. They want to know if the keep will fall. "Please do not say what you think," says the Elder. "Say something kind."`, [
        yes('Yes, let them in', { food: -12, loyalty: 8, troops: -1 }, `The keep fills with villagers. The hall becomes a small, loud, warm town, and the soup, a long-term problem.`),
        no('No, the walls are for soldiers', { loyalty: -8, food: 3, troops: 1 }, `The village retreats. Their silence, in a column, is the loudest sound the keep has heard.`),
        mid('Let in the children and the old', { food: -6, loyalty: 3, gold: -2 }, `The gate opens, a crack. A grandmother takes up a place by the stair, and she is, plainly, not leaving.`)
      ], { weight: 8 }),

    pet('lastpleading', 'Ottoline Grist', 'Speaker for the Whole Keep', 'veil', 5, 19, 19,
      `The night before the Ram-Lord comes, Ottoline Grist stands at the foot of the dais. "We have come to ask you for nothing," she says. "We would like it written down, in case it matters."`, [
        yes('Yes, a double ration, for all', { food: -16, loyalty: 8, troops: 1 }, `The keep eats. The cheering is soft, as befits a night before the end of something.`),
        no('No, the stores must hold', { loyalty: -6, food: 6, troops: 2 }, `The Speaker nods, once. The keep, for a moment, is exactly as quiet as the day it was founded.`),
        mid('Ale and a story, no more', { food: -5, gold: -6, loyalty: 4 }, `The story is a good one, and the ale is, as ever, a better liar.`)
      ], { weight: 9 }),

    pet('lastwatch', 'Old Bertram Oxley', 'Veteran, Volunteering', 'helm', 0, 19, 19,
      `Bertram stands before you with one eye, three limbs and an astonishing smile. "Put me at the gate tomorrow," he says. "I will stand where the boss comes in. It is, I think, my favourite place to stand."`, [
        yes('Yes, give him the gate', { troops: -2, loyalty: 6, gold: -4 }, `The old man salutes. The garrison salutes him back, then each other, then, strangely, the gate.`),
        no('No, he is too valuable', { loyalty: -3, troops: 2 }, `Bertram grumbles, and returns to the bench he has occupied for twenty years, to the exact angle of a cannon.`),
        mid('Let him pick a few to join him', { troops: -1, loyalty: 3, food: -3 }, `Four soldiers step forward, grim and glad. Bertram picks the worst of them and smiles, proudly.`)
      ], { weight: 9 })
  ];

  HK.petitionData = { FLAGS, PETITIONS };
  if (typeof module !== 'undefined') module.exports = HK.petitionData;
})(typeof window !== 'undefined' ? window : globalThis);
