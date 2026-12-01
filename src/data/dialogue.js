// Every player-facing string of the NPCs and the journal lives here.
// Tokens: {next} = the problem Nok suggests next ("Name (grade)").
// States: none = no ticks yet, some = 1-2 ticks, all = all three.
export const NPCS = {
  nok: {
    name: 'Nok',
    idle: '...',
    lines: {
      none: [
        'Ah-choo! Sorry. Chalk. It is in my tea now.',
        'Sawasdee ka! I am Nok. I live here. Mostly in chalk.',
        'Start with Morning Papaya, the friendly slab. Stand tall, trust your feet.',
        'Then Tufa Noodle. Squeeze the noodles, do not strangle them. Sabai sabai!',
        'Your journal is the book button. Go go! สู้ๆ นะ!',
      ],
      some: [
        'You sent one! Your hands look so happy.',
        'Next up: {next}. Hips close to the wall, then reach.',
        'Rest on the big jug. Even papayas rest. Mai pen rai.',
        'Uncle Daeng has opinions about the hard one. He is by the sea, being busy.',
      ],
      all: [
        'ALL THREE?! Okay, I am telling the whole beach.',
        'I would high-five you, but then you get chalk. Too late, hehe.',
        'Long Tail is a monster and you petted it. Aroi mak!',
        'Coconut ice cream is on me. เก่งมาก!',
      ],
    },
  },
  daeng: {
    name: 'Uncle Daeng',
    idle: '...',
    lines: {
      none: [
        'Oh! A visitor. Do not mind me. I am working very hard. At resting.',
        'Uncle Daeng. My knees retired in 1998. The rest of me is still negotiating.',
        'A little quest: send any problem, just one. Then come back and tell me.',
        'The hard one is Long Tail, behind the camp. Roof! Feet up, be a gecko.',
        'I will be here. The hammock is not going anywhere. Neither am I. Hehe.',
      ],
      some: [
        'You came back! No need to tell me. I can see chalk on your smile.',
        'Quest done. You may sit in my shade. Sabai sabai.',
        'Now Long Tail. It looks like a monster, but it is a lazy monster.',
        'On the roof, breathe out before the crimps. Gravity hates smiling.',
      ],
      all: [
        'Three ticks! My knees are crying with joy.',
        'I will tell everyone I taught you. I did not. But I will.',
        'If you fall, mai pen rai. The pad is soft, the sea is warm.',
        'Now sit. Coconut? Ask Nok. She is hiding them. ฮ่าๆ',
      ],
    },
  },
};

export const JOURNAL = {
  title: 'Crag Journal',
  subtitle: 'สมุดจดปีนผา',
  close: 'Close',
  open: 'Journal',
  tries: n => (n === 1 ? '1 try' : `${n} tries`),
  noTries: 'No tries yet',
  sent: d => `Sent ${d}`,
  notSent: 'Not sent yet',
  stamp: 'SENT!',
  tally: (n, total) => `${n} of ${total} sent`,
  quest: {
    title: "Daeng's errand",
    open: 'Send any problem, then tell Uncle Daeng.',
    done: 'Done. Uncle Daeng approves.',
  },
};
