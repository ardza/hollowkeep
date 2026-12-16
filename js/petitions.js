/* Hollowkeep: petitions and promise flags. Data only, easy to extend.

   PETITION  { id, who, title, look, tint, minDay, maxDay, weight?, requires?, unless?,
               text, again?, choices:[CHOICE, ...] }
     requires / unless : a flag id (petition only appears when that flag is / is not set)
     look : hood | crown | helm | cap | veil | bald | hat | wimple   (drawn portrait)
     again: optional text used when this petitioner returns
   CHOICE    { kind:'yes'|'no'|'counter', label, fx:{gold,food,troops,loyalty}, res, set?, clear? }
     set   : promise flag id; its consequence arrives on a later morning (see FLAGS)
     clear : cancels a pending flag (you honoured or dodged it)
   FLAG      { label, due:[minDays, maxDays], outcomes:[OUTCOME, ...] }
   OUTCOME   { p, text, fx?, set?, betrayal?, night?:{ raid:[{type,n,lane?}], ally?, towerMult?, keepHp? } }
     night effects apply to the night of the day the flag comes due. */
(function (root) {
  'use strict';
  const HK = (root.HK = root.HK || {});

  const FLAGS = {
    lentSpears: {
      label: 'Soldiers lent to Lord Brackenwick', due: [4, 6],
      outcomes: [
        { p: 0.6, text: 'Lord Brackenwick returns your soldiers, wounded but grateful, along with a ham of uncertain origin.', fx: { troops: 4, food: 5, loyalty: 1 } },
        { p: 0.4, text: 'Your lent soldiers do not come back. A letter arrives instead: "Borrowing is a kind of keeping. Regards, O. Brackenwick."', fx: { loyalty: -3 }, set: 'brackenTurns' }
      ]
    },
    brackenTurns: {
      label: 'Brackenwick has turned on you', due: [5, 7],
      outcomes: [
        { p: 1, text: 'Lord Brackenwick has come for his "ham money". He brings your own soldiers, now in his colours, and some siege brutes he borrowed from someone else.',
          fx: { loyalty: -2 }, betrayal: true, night: { raid: [{ type: 'foot', n: 5 }, { type: 'brute', n: 1 }] } }
      ]
    },
    grainLoan: {
      label: 'Grain borrowed from the Chandlers', due: [6, 8],
      outcomes: [
        { p: 1, text: 'The Chandlers\' Guild sends bailiffs to collect. They are polite the way a trap is polite.', fx: { gold: -30, loyalty: -3 } }
      ]
    },
    blessedBones: {
      label: 'Relic of Saint Orrin kept in the chapel', due: [3, 5],
      outcomes: [
        { p: 0.5, text: 'Saint Orrin\'s bones are declared miraculous after a chilblain mysteriously clears. Pilgrims arrive with offerings and opinions.', fx: { gold: 12, loyalty: 8 } },
        { p: 0.5, text: 'Saint Orrin, famously mildly unlucky, is blamed for a cough going round the barracks.', fx: { troops: -3, food: -5, loyalty: -2 } }
      ]
    },
    wardenPact: {
      label: 'Betrothal promised to the Warden of the Pass', due: [3, 5],
      outcomes: [
        { p: 1, text: 'Warden Ysolde Crowe\'s archers arrive for the wedding they were promised, and are told it will be "discussed after the raid". They stay for the raid anyway.',
          fx: { food: -4 }, night: { ally: 9 } }
      ]
    },
    smugglerCargo: {
      label: 'Smuggler\'s cargo hidden in the cellar', due: [3, 5],
      outcomes: [
        { p: 0.65, text: 'Hobb Skelly collects his barrels and leaves a purse. Nobody asks what was in them. The cellar smells of cinnamon for a week.', fx: { gold: 30 } },
        { p: 0.35, text: 'The Crown\'s tax-men trace the barrels to your cellar. They are apologetic, but they take things.', fx: { gold: -20, loyalty: -8 } }
      ]
    },
    deserterPardon: {
      label: 'Deserters pardoned', due: [5, 8],
      outcomes: [
        { p: 0.65, text: 'The pardoned deserters prove surprisingly brave, mostly because the alternative is explaining themselves again.', fx: { troops: 3, loyalty: 3 } },
        { p: 0.35, text: 'One pardoned deserter has left a postern gate unlatched and a tower\'s bowstrings in the stew.',
          fx: { loyalty: -3 }, betrayal: true, night: { towerMult: 0.5 } }
      ]
    },
    silentBell: {
      label: 'The alarm bell has been silenced', due: [1, 3],
      outcomes: [
        { p: 1, text: 'The alarm bell stays politely silent as raiders approach. The gatehouse learns of them by their arrival.', fx: { loyalty: 2 }, night: { keepHp: -30 } }
      ]
    },
    harrowgateRaid: {
      label: 'Lady Harrowgate insulted', due: [3, 5],
      outcomes: [
        { p: 1, text: 'Lady Cecily Harrowgate sends her answer by horse: several horses, in fact, with riders attached.',
          fx: { loyalty: -2 }, betrayal: true, night: { raid: [{ type: 'rider', n: 6 }] } }
      ]
    }
  };

  const PETITIONS = [
    {
      id: 'hens', who: 'Dame Hesper Quillfeather', title: 'Keeper of the Hens', look: 'wimple', tint: 2, minDay: 1, maxDay: 20,
      text: 'The hens have organised. Their demands are grain, shade, and not being described as "dinner".',
      again: 'The hens are back with a second list. It is longer and mostly feathers.',
      choices: [
        { kind: 'yes', label: 'Yes, feed the hens', fx: { food: -6, loyalty: 3 }, res: 'The hens are pleased. The eggs are, regrettably, still small.' },
        { kind: 'no', label: 'No, hens do not set policy', fx: { food: 3, loyalty: -3 }, res: 'A hen is eaten on principle. The remaining hens take note.' },
        { kind: 'counter', label: 'Half rations, full dignity', fx: { food: -2, loyalty: 1 }, res: 'The hens accept, in the way hens accept things.' }
      ]
    },
    {
      id: 'friar', who: 'Brother Mabbit Orrel', title: 'Wandering Friar', look: 'hood', tint: 1, minDay: 1, maxDay: 14, unless: 'blessedBones',
      text: 'He asks for a bed and offers, in thanks, the left shin of Saint Orrin the Mildly Unlucky. "It is only a little cursed."',
      choices: [
        { kind: 'yes', label: 'Yes, take the relic', fx: { gold: -5, loyalty: 2 }, res: 'The shin is installed in the chapel. Candles gutter nervously.', set: 'blessedBones' },
        { kind: 'no', label: 'No, take the road', fx: { loyalty: -3 }, res: 'The friar leaves, praying quietly and specifically at you.' },
        { kind: 'counter', label: 'A bed, but keep the shin', fx: { food: -3, loyalty: 2 }, res: 'He sleeps in the stable and blesses the horses, who do not need it.' }
      ]
    },
    {
      id: 'brackenwick', who: 'Lord Odo Brackenwick', title: 'Lord of Fennick Marsh', look: 'crown', tint: 4, minDay: 1, maxDay: 12, unless: 'lentSpears',
      text: 'He wants six of your soldiers for a boundary dispute with his cousin. "A few days. They will be returned. Probably dry."',
      choices: [
        { kind: 'yes', label: 'Yes, lend him six soldiers', fx: { troops: -6, gold: 10 }, res: 'Six soldiers march into the fog. A purse is left behind as a deposit on them.', set: 'lentSpears' },
        { kind: 'no', label: 'No, you need every spear', fx: {}, res: 'He leaves, offended in a damp, marshy way.' },
        { kind: 'counter', label: 'Two soldiers and a stern letter', fx: { troops: -2, gold: 6 }, res: 'The soldiers return in two days, bored, with the letter unopened.' }
      ]
    },
    {
      id: 'miller', who: 'Gudrun Applewick', title: 'The Miller', look: 'cap', tint: 3, minDay: 1, maxDay: 20,
      text: 'Her millstone has cracked. "It was an old stone. It had opinions. Now it has pieces."',
      again: 'The new millstone has cracked as well. She suspects the old one is haunting it.',
      choices: [
        { kind: 'yes', label: 'Yes, buy a new stone', fx: { gold: -20, food: 10, loyalty: 3 }, res: 'Flour returns to the keep. Bread is briefly a topic of joy.' },
        { kind: 'no', label: 'No, grind it by hand', fx: { food: -8, loyalty: -2 }, res: 'Grinding by hand yields little flour and many blisters.' },
        { kind: 'counter', label: 'Garrison grinds it, for a ration', fx: { food: 3, troops: -1 }, res: 'A soldier is injured by a stone, an oath, or both.' }
      ]
    },
    {
      id: 'boots', who: 'Sergeant Pim Haldane', title: 'Keeper of the Garrison', look: 'helm', tint: 0, minDay: 1, maxDay: 20,
      text: 'The garrison would like boots. Several of them have been fighting in socks, and the socks are filing a complaint.',
      again: 'Boots have become a recurring theme. The sergeant says this with a straight face.',
      choices: [
        { kind: 'yes', label: 'Yes, boots for everyone', fx: { gold: -15, troops: 2, loyalty: 1 }, res: 'Two soldiers re-enlist, mostly for the boots.' },
        { kind: 'no', label: 'No, socks are tradition', fx: { troops: -2, loyalty: -2 }, res: 'Two soldiers go home, taking their feet.' },
        { kind: 'counter', label: 'Boots for the front rank only', fx: { gold: -8 }, res: 'The back rank is told it is "a position of honour".' }
      ]
    },
    {
      id: 'chandler', who: 'Mistress Ottilie Gaunt', title: 'Guildmistress of the Chandlers', look: 'veil', tint: 5, minDay: 2, maxDay: 13, unless: 'grainLoan',
      text: 'She offers twenty-five measures of grain on credit. "Repayment terms are standard. Which is to say, they are ours."',
      choices: [
        { kind: 'yes', label: 'Yes, sign the ledger', fx: { food: 25 }, res: 'You sign. The ink is a shade too red, and dries too quickly.', set: 'grainLoan' },
        { kind: 'no', label: 'No, you distrust ink', fx: {}, res: 'She leaves, taking her pleasantness with her.' },
        { kind: 'counter', label: 'Pay a deposit for ten measures', fx: { food: 10, gold: -10 }, res: 'A small, honest, deeply boring transaction.' }
      ]
    },
    {
      id: 'ferry', who: 'Wynne Tarn', title: 'The Ferrywoman', look: 'hat', tint: 2, minDay: 1, maxDay: 20,
      text: 'The keep taxes her crossing. "I carry people over the river. You carry the money over to your side. We both know who is doing the work."',
      again: 'The toll has gone up again, she claims. You have no memory of raising it. This is how it begins.',
      choices: [
        { kind: 'yes', label: 'Yes, suspend the toll', fx: { gold: -12, loyalty: 5 }, res: 'Traffic on the river improves. So does your reputation, a little.' },
        { kind: 'no', label: 'No, tolls are tolls', fx: { gold: 8, loyalty: -4 }, res: 'She pays, loudly, in small coins, one at a time.' },
        { kind: 'counter', label: 'Halve the toll', fx: { gold: 2, loyalty: 1 }, res: 'Both sides feel slightly cheated, which is how you know it is fair.' }
      ]
    },
    {
      id: 'knight', who: 'Ser Aldric Threefold', title: 'A Knight (Singular)', look: 'helm', tint: 3, minDay: 1, maxDay: 18,
      text: 'Three boys in one large coat ask to be knighted. They insist they are one man. The coat has three hoods.',
      choices: [
        { kind: 'yes', label: 'Yes, knight the coat', fx: { gold: -10, troops: 3, loyalty: 2 }, res: 'The coat is knighted. Three recruits are discovered inside and kept on.' },
        { kind: 'no', label: 'No, go home, boys', fx: { loyalty: -1 }, res: 'They are knighted by a different keep two days later.' },
        { kind: 'counter', label: 'Make them squires, all three', fx: { gold: -2, troops: 1 }, res: 'They polish a lot of armour and trip over most of it.' }
      ]
    },
    {
      id: 'smuggler', who: 'Hobb Skelly', title: 'Merchant, Allegedly', look: 'cap', tint: 4, minDay: 1, maxDay: 15, unless: 'smugglerCargo',
      text: 'He needs to store "some barrels, mostly empty". He would pay well for a cellar and for your not looking at it.',
      choices: [
        { kind: 'yes', label: 'Yes, and do not look', fx: { gold: 10 }, res: 'The barrels roll in. They are definitely not empty.', set: 'smugglerCargo' },
        { kind: 'no', label: 'No, this is a respectable keep', fx: { loyalty: 1 }, res: 'He leaves, looking at the cellar door as he goes.' },
        { kind: 'counter', label: 'Inspect first, then talk', fx: { gold: 4, food: 5 }, res: 'Two barrels turn out to be salted fish. You keep them, formally as evidence.' }
      ]
    },
    {
      id: 'widow', who: 'Widow Annet Brisk', title: 'Mother of Three Soldiers', look: 'wimple', tint: 1, minDay: 1, maxDay: 20,
      text: 'Her sons died holding your northern gate. She asks for a pension, a candle in the chapel, and for you to say their names.',
      again: 'She has come again, not to ask for anything. She has brought a cake. It is surprisingly good.',
      choices: [
        { kind: 'yes', label: 'Yes, a pension and their names', fx: { gold: -18, loyalty: 7 }, res: 'You say their names. The hall is quiet, and for once not for strategic reasons.' },
        { kind: 'no', label: 'No, the treasury is thin', fx: { loyalty: -6 }, res: 'The hall remembers this. The hall has a long memory and nothing else to do.' },
        { kind: 'counter', label: 'Offer a room in the keep', fx: { food: -3, loyalty: 2 }, res: 'She accepts and immediately reorganises the kitchens.' }
      ]
    },
    {
      id: 'deserters', who: 'Corporal Fenn Ashby', title: 'Captured Deserter', look: 'hood', tint: 0, minDay: 2, maxDay: 14, unless: 'deserterPardon',
      text: 'Four deserters were found hiding in a haystack. "It was a very comfortable haystack," says the corporal, who is the spokesman.',
      choices: [
        { kind: 'yes', label: 'Yes, pardon them all', fx: { troops: 4, loyalty: -3 }, res: 'The four return to duty. Their haystack is formally decommissioned.', set: 'deserterPardon' },
        { kind: 'no', label: 'No, lock them in the stables', fx: { loyalty: 2 }, res: 'The horses judge them silently for a week. It is punishment enough.' },
        { kind: 'counter', label: 'Wall duty, no pardon', fx: { troops: 1, loyalty: -1 }, res: 'They stand on the wall with the look of men reading their own epitaphs.' }
      ]
    },
    {
      id: 'warden', who: 'Warden Ysolde Crowe', title: 'Warden of the Pass', look: 'helm', tint: 5, minDay: 2, maxDay: 14, unless: 'wardenPact',
      text: 'She offers her archers for one night of your choosing. In return she asks for your cousin\'s hand for her nephew. You have a cousin. You think.',
      choices: [
        { kind: 'yes', label: 'Yes, the cousin will be delighted', fx: { loyalty: -2, gold: -5 }, res: 'A betrothal is announced. The cousin, wherever they are, is not consulted.', set: 'wardenPact' },
        { kind: 'no', label: 'No, the cousin is busy', fx: {}, res: 'She nods, as one who expected the answer and prepared the disappointment.' },
        { kind: 'counter', label: 'Pay her in coin instead', fx: { gold: -25, troops: 3 }, res: 'Three of her archers stay on. They like the coin and do not like the soup.' }
      ]
    },
{
      id: 'ratcatcher', who: 'Pip Nettlebane', title: 'Rat-Catcher', look: 'cap', tint: 3, minDay: 1, maxDay: 12,
      text: 'Pip offers to clear the granary of rats for a fee. He also offers a rat-free guarantee, which he admits is "more of a mood".',
      choices: [
        { kind: 'yes', label: 'Yes, hire him', fx: { gold: -12, food: 8 }, res: 'The rats leave in a sullen line. One returns later to complain.' },
        { kind: 'no', label: 'No, the rats were here first', fx: { food: -6 }, res: 'The rats take this as a lease. They begin redecorating.' },
        { kind: 'counter', label: 'Pay him in rat stew', fx: { gold: -4, food: 3, loyalty: -2 }, res: 'Pip accepts the stew, then asks what is in it. The answer ends the conversation.' }
      ]
    },
    {
      id: 'pigdispute', who: 'Goodwife Marl and Goodman Dunk', title: 'Neighbours, Formerly', look: 'wimple', tint: 1, minDay: 1, maxDay: 18,
      text: 'Two villagers claim the same pig. The pig, asked, declines to comment.',
      choices: [
        { kind: 'yes', label: 'Give it to Goodwife Marl', fx: { loyalty: 2, food: -2 }, res: 'Marl is delighted. Dunk is composing a ballad about you, and it rhymes "keep" with "cheap".' },
        { kind: 'no', label: 'Give it to Goodman Dunk', fx: { loyalty: -2, food: 2 }, res: 'Dunk takes the pig. Marl takes offence. Both take a long time leaving.' },
        { kind: 'counter', label: 'Roast it, split the ham', fx: { food: 8, loyalty: -4 }, res: 'The keep eats well. The pig, to be fair, had no stake in the matter.' }
      ]
    },
    {
      id: 'feastday', who: 'Steward Alderic Pym', title: 'Keeper of the Calendar', look: 'hat', tint: 2, minDay: 2, maxDay: 16,
      text: 'It is the Feast of Saint Wendle the Moderately Hungry. Tradition demands a banquet. Tradition has not seen the pantry.',
      choices: [
        { kind: 'yes', label: 'Yes, hold the feast', fx: { food: -12, loyalty: 6 }, res: 'Everyone eats and sings. Several sing while eating, which the chapel frowns upon.' },
        { kind: 'no', label: 'No, saints can fast', fx: { food: 4, loyalty: -5 }, res: 'The feast is cancelled. Saint Wendle files a quiet complaint in the weather.' },
        { kind: 'counter', label: 'A modest feast: soup, mostly', fx: { food: -4, loyalty: 2 }, res: 'The soup is declared "festive" by decree. Morale rises one spoonful.' }
      ]
    },
    {
      id: 'hedgewitch', who: 'Old Maud Thistlewick', title: 'Hedge-Witch', look: 'hood', tint: 5, minDay: 2, maxDay: 17,
      text: 'Maud will ward the walls with charms and bundled twigs. She will also, she warns, be billing you for the twigs.',
      choices: [
        { kind: 'yes', label: 'Yes, ward the walls', fx: { gold: -15, loyalty: 4, troops: 1 }, res: 'The soldiers feel oddly brave. It might be the charms. It might be the twigs in their boots.' },
        { kind: 'no', label: 'No, send her off', fx: { loyalty: -2 }, res: 'Maud leaves muttering. A crow follows, taking notes.' },
        { kind: 'counter', label: 'Charms on credit', fx: { gold: -5, loyalty: 1 }, res: 'Maud agrees, then hangs one small charm over the treasury. It is the shape of a debt collector.' }
      ]
    },
    {
      id: 'taxsteward', who: 'Reeve Corbin Ledgewell', title: 'Royal Tax Steward', look: 'hat', tint: 4, minDay: 3, maxDay: 20,
      text: 'The Crown wants its due. Reeve Ledgewell brings a ledger, a quill, and the face of a man who has never once been invited anywhere.',
      choices: [
        { kind: 'yes', label: 'Yes, pay in full', fx: { gold: -22, loyalty: 1 }, res: 'The Reeve counts twice, sighs, and leaves a receipt. It is the only warm thing he owns.' },
        { kind: 'no', label: 'No, the keep is destitute', fx: { loyalty: -4, troops: -1 }, res: 'The Reeve notes your "destitution" down. A soldier quits, citing the paperwork.' },
        { kind: 'counter', label: 'Pay half, feed him lunch', fx: { gold: -11, food: -3 }, res: 'A good lunch lowers any man\'s arithmetic. The Reeve writes "approximately" in the margin.' }
      ]
    },
    {
      id: 'captain', who: 'Captain Roderick Vance', title: 'Crown Conscription Captain', look: 'helm', tint: 0, minDay: 4, maxDay: 18,
      text: 'The Captain is collecting recruits for a war that is, he says, "off to the east, probably". He would like four of yours.',
      choices: [
        { kind: 'yes', label: 'Yes, send four soldiers', fx: { troops: -4, gold: 20, loyalty: 2 }, res: 'Four soldiers march east. The purse he leaves is heavier than the farewell.' },
        { kind: 'no', label: 'No, mine are staying', fx: { loyalty: -3, gold: -5 }, res: 'The Captain fines you for "obstructing a probable war".' },
        { kind: 'counter', label: 'Offer him four goats', fx: { troops: 1, loyalty: -2, food: -3 }, res: 'The Captain accepts the goats, then somehow also recruits one of your cooks.' }
      ]
    },
    {
      id: 'choir', who: 'Sister Pell and the Orphans', title: 'The Orphans\' Choir', look: 'wimple', tint: 3, minDay: 1, maxDay: 15,
      text: 'Eleven orphans have prepared a hymn for the keep. They are also, quietly, extremely hungry.',
      choices: [
        { kind: 'yes', label: 'Yes, feed the choir', fx: { food: -8, loyalty: 6 }, res: 'The hymn is lovely. The eleven orphans eat like the hymn is a rumour about food.' },
        { kind: 'no', label: 'No, there is no room', fx: { loyalty: -5 }, res: 'The choir sings anyway, outside the gate, very pointedly, in harmony.' },
        { kind: 'counter', label: 'They may sing for scraps', fx: { food: -3, loyalty: 2, gold: 3 }, res: 'The choir performs in the yard. A passing merchant tips in sympathy and confusion.' }
      ]
    },
    {
      id: 'hunter', who: 'Wat Greyloe', title: 'Hunter of the Wolds', look: 'hood', tint: 1, minDay: 2, maxDay: 14,
      text: 'Wat has a stag over his shoulder and an opinion about who gets it. He would like coin or a bed. Preferably both, he adds.',
      choices: [
        { kind: 'yes', label: 'Yes, buy the stag', fx: { gold: -9, food: 14 }, res: 'The stag feeds the keep for days. Wat takes his coin and the credit.' },
        { kind: 'no', label: 'No, decline politely', fx: { loyalty: -1 }, res: 'Wat shrugs and sells it to someone slightly worse. You see the antlers on a rival\'s wall within the week.' },
        { kind: 'counter', label: 'Trade a bed for half', fx: { food: 7, loyalty: 1 }, res: 'Wat sleeps in the stable and leaves at dawn, cheerfully short a stag.' }
      ]
    },
    {
      id: 'blacksmith', who: 'Brenna Ironhand', title: 'Village Blacksmith', look: 'bald', tint: 5, minDay: 3, maxDay: 17,
      text: 'Brenna can forge new arrowheads, if you can afford them. She can also forge your signature, but is volunteering that unprompted.',
      choices: [
        { kind: 'yes', label: 'Yes, commission arrowheads', fx: { gold: -18, troops: 2, loyalty: 1 }, res: 'The archers cheer at the shiny points. Brenna invoices in what looks suspiciously like your own handwriting.' },
        { kind: 'no', label: 'No, rust is a policy', fx: { loyalty: -2 }, res: 'The old arrowheads stay in service. Some are, honestly, nails.' },
        { kind: 'counter', label: 'Melt down the spare pots', fx: { gold: -6, food: -4, troops: 1 }, res: 'The soup is now eaten by hand. The arrows, at least, are sharp.' }
      ]
    },
    {
      id: 'ladytribute', who: 'Lady Cecily Harrowgate', title: 'Lady of Harrowgate', look: 'crown', tint: 4, minDay: 2, maxDay: 10, unless: 'harrowgateRaid',
      text: 'Lady Harrowgate would like a "friendly tribute", the kind that is friendly as long as it is paid. She has brought ten riders to emphasise the word.',
      choices: [
        { kind: 'yes', label: 'Yes, pay the tribute', fx: { gold: -20, loyalty: -2 }, res: 'She accepts the coin and your bow. She forgets neither.' },
        { kind: 'no', label: 'No, she can ride home', fx: { loyalty: 3 }, res: 'The riders turn away. Lady Harrowgate\'s smile stays behind, which is worse.', set: 'harrowgateRaid' },
        { kind: 'counter', label: 'Offer her a smaller tribute', fx: { gold: -10, food: -3, loyalty: -1 }, res: 'She calls it "a start". The word "start" lingers.' }
      ]
    },
    {
      id: 'mysterioussack', who: 'Nobody in Particular', title: 'A Sack, Left at the Gate', look: 'hood', tint: 0, minDay: 1, maxDay: 20,
      text: 'A sack has been left at the gate. It is warm, faintly humming, and has a note reading only "sorry".',
      choices: [
        { kind: 'yes', label: 'Yes, open it', fx: { gold: 14, loyalty: -3 }, res: 'Inside: coin, a ferret, and the distinct feeling of having been chosen.' },
        { kind: 'no', label: 'No, drop it in the moat', fx: { loyalty: 2, food: -2 }, res: 'The sack sinks. The humming does not stop, it only becomes muffled and resentful.' },
        { kind: 'counter', label: 'Poke it with a spear first', fx: { troops: -1, gold: 6 }, res: 'The sack is fine. The spearman is not. You do get the coin.' }
      ]
    },
    {
      id: 'tanner', who: 'Dunstan Hide', title: 'Master Tanner', look: 'cap', tint: 2, minDay: 3, maxDay: 16,
      text: 'The tanner\'s vats smell so bad that the wind is requesting a transfer. He wants permission to work upwind of the keep, which is wherever the keep is.',
      choices: [
        { kind: 'yes', label: 'Yes, let him work', fx: { gold: 10, loyalty: -4 }, res: 'The leather is excellent. Three people faint, and a priest is quietly relocated.' },
        { kind: 'no', label: 'No, take it downriver', fx: { gold: -4, loyalty: 2 }, res: 'Dunstan moves downriver and starts a feud with the fish.' },
        { kind: 'counter', label: 'Only on Thursdays', fx: { gold: 4, loyalty: -1 }, res: 'Thursday becomes a day of mourning, for noses. Everyone plans around it.' }
      ]
    },
    {
      id: 'bellringer', who: 'Tobias Clapper', title: 'Bellringer', look: 'bald', tint: 1, minDay: 1, maxDay: 8, unless: 'silentBell',
      text: 'Tobias has rung the alarm bell every dawn for forty years and is, he says, a changed man, which is to say, deaf and cross. He begs for a quiet life.',
      choices: [
        { kind: 'yes', label: 'Yes, silence the bell', fx: { loyalty: 5 }, res: 'The keep sleeps in. The bell-rope is tied up with a ribbon. What could possibly go wrong?', set: 'silentBell' },
        { kind: 'no', label: 'No, the bell rings on', fx: { loyalty: -3 }, res: 'Tobias rings it harder, out of spite. The cows have started to flinch.' },
        { kind: 'counter', label: 'Ring it only when needed', fx: { gold: -3, loyalty: 1 }, res: 'Tobias agrees, then asks what "needed" means. You both stare at the sky for a while.' }
      ]
    },
    {
      id: 'bard', who: 'Lazlo Reedpipe', title: 'Travelling Bard', look: 'hat', tint: 3, minDay: 2, maxDay: 19,
      text: 'Lazlo promises a ballad of your keep\'s victories. When pressed, he admits he will write them as he goes.',
      choices: [
        { kind: 'yes', label: 'Yes, pay for the ballad', fx: { gold: -10, loyalty: 6 }, res: 'The ballad is stirring and mostly invented. Soldiers weep over a battle that never happened.' },
        { kind: 'no', label: 'No, mind your own lute', fx: { loyalty: -2 }, res: 'Lazlo composes a different ballad, on the road, about your hospitality. It rhymes with "stingy".' },
        { kind: 'counter', label: 'Free supper for one verse', fx: { food: -3, loyalty: 3 }, res: 'The verse is only four lines. It is, annoyingly, quite good.' }
      ]
    },
    {
      id: 'hermitprophecy', who: 'Hermit Ambrose of the Drip', title: 'Hermit of the Wet Cave', look: 'hood', tint: 5, minDay: 5, maxDay: 20,
      text: 'The hermit has a prophecy. It involves a storm, a tall man, and a particular kind of cheese. He will explain, but only for a donation.',
      choices: [
        { kind: 'yes', label: 'Yes, hear the prophecy', fx: { gold: -8, loyalty: 3 }, res: 'The prophecy is vague, damp, and entirely about cheese. The soldiers nod gravely anyway.' },
        { kind: 'no', label: 'No, prophecies are free', fx: { loyalty: -2 }, res: 'The hermit leaves, saying you will regret this. He is vague about when, but specific about the cheese.' },
        { kind: 'counter', label: 'Offer a loaf for a short one', fx: { food: -3, troops: 1 }, res: 'The short prophecy is "run". A cautious recruit takes the hint and stays on guard instead.' }
      ]
    },
    {
      id: 'healer', who: 'Physician Ysolt Marrow', title: 'Travelling Healer', look: 'veil', tint: 2, minDay: 4, maxDay: 18,
      text: 'Ysolt warns of sweating sickness in the lower village and proposes quarantine. The villagers propose that she be quarantined instead.',
      choices: [
        { kind: 'yes', label: 'Yes, seal the lower village', fx: { food: -10, loyalty: -3, troops: 1 }, res: 'The sickness stops at the gate, along with the milk deliveries. The soldiers are grateful for the headcount.' },
        { kind: 'no', label: 'No, let it run its course', fx: { troops: -2, loyalty: -4 }, res: 'The sickness runs its course through two sentries and the cook. The course is long.' },
        { kind: 'counter', label: 'Isolate only the coughers', fx: { gold: -7, loyalty: 1 }, res: 'The coughers are moved to the stable. Their grumbling is rightly regarded as a symptom.' }
      ]
    },
    {
      id: 'goat', who: 'Young Wyn Tolliver', title: 'Shepherd Boy, Distraught', look: 'cap', tint: 0, minDay: 1, maxDay: 13,
      text: 'Wyn has lost a goat called Duchess. She has, he says, "a look about her". Half the garrison has seen her. None will say where.',
      choices: [
        { kind: 'yes', label: 'Yes, mount a search', fx: { troops: -1, loyalty: 4, food: 5 }, res: 'Duchess is found in the cellar, wearing a barrel. Wyn weeps with joy. The barrel is another matter.' },
        { kind: 'no', label: 'No, goats find their own way', fx: { loyalty: -2 }, res: 'Wyn leaves, small and wet-eyed. Duchess turns up the next week, smug.' },
        { kind: 'counter', label: 'Offer him a different goat', fx: { gold: -5, food: -2, loyalty: 1 }, res: 'The new goat is accepted. It is the wrong goat, and everyone knows it, including the goat.' }
      ]
    },
    {
      id: 'ghosttax', who: 'The Late Lord Wexcombe', title: 'Tax-Collecting Ghost', look: 'veil', tint: 3, minDay: 6, maxDay: 20,
      text: 'The ghost of a former steward drifts into the hall, demanding his centuries of unpaid "ghost tithe". He accepts silver, salt, or an apology for the draughts.',
      choices: [
        { kind: 'yes', label: 'Yes, pay the tithe', fx: { gold: -14, loyalty: 3 }, res: 'The ghost counts the coin, nods, and fades. Somewhere a cold wind sighs, satisfied.' },
        { kind: 'no', label: 'No, he is dead, tax-exempt', fx: { loyalty: -5, food: -3 }, res: 'The ghost haunts the larder out of principle. The bread comes back looking like it saw something.' },
        { kind: 'counter', label: 'Offer an apology and some salt', fx: { food: -2, loyalty: 1 }, res: 'The ghost accepts, then adds the apology to your account, with interest.' }
      ]
    }
  ];

  HK.petitionData = { FLAGS, PETITIONS };
  if (typeof module !== 'undefined') module.exports = HK.petitionData;
})(typeof window !== 'undefined' ? window : globalThis);
