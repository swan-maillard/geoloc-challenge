export interface Option {
  id: string;
  label: string;
}

export interface Question {
  id: string;
  text: string;
  // How the question is listed in the results.
  short: string;
  options: Option[];
  answer: string;
  hints: [string, string];
  explanation: string;
}

// Sorted roughly from easy to hard, as in the original challenge.
export const QUESTIONS: Question[] = [
  {
    id: "camille-home",
    text: "Where does Camille live?",
    short: "Camille's home",
    options: [
      { id: "La Guillotière, Lyon 7th", label: "La Guillotière" },
      { id: "Villeurbanne, near Gratte-Ciel", label: "Villeurbanne, near Gratte-Ciel" },
      { id: "Croix-Rousse, Lyon 4th", label: "Croix-Rousse" },
      { id: "Bron", label: "Bron" },
    ],
    answer: "Croix-Rousse, Lyon 4th",
    hints: [
      "Move the time to 3 in the morning, on any day.",
      "She spends every night at the same stop. Select it on the map to see its area.",
    ],
    explanation:
      "Where a phone spends the night is almost always home. Add a workplace and finding a name is often easy.",
  },
  {
    id: "hugo-sport",
    text: "Which sport does Hugo do?",
    short: "Hugo's sport",
    options: [
      { id: "swimming", label: "Swimming" },
      { id: "climbing", label: "Climbing" },
      { id: "football", label: "Football" },
      { id: "tennis", label: "Tennis" },
    ],
    answer: "climbing",
    hints: [
      "Go through Hugo's week and look for stops that aren't home or work.",
      "He goes to the same place in Gerland on Wednesday evening and Sunday morning.",
    ],
    explanation:
      "Going to the same place at the same times usually means a hobby. It also says when the flat is empty.",
  },
  {
    id: "camille-friday",
    text: "What did Camille do on Friday evening?",
    short: "Camille's Friday evening",
    options: [
      { id: "cinema", label: "She went to the cinema" },
      { id: "concert hall", label: "She went to a concert" },
      { id: "restaurant", label: "She had dinner out" },
      { id: "theatre", label: "She went to the theatre" },
    ],
    answer: "theatre",
    hints: ["Pick Friday and move the time to 21:00.", "She walked a few minutes from home and stayed close to three hours."],
    explanation:
      "One evening out doesn't say much, but a few months of them show someone's tastes. With the theatre's programme you can even find the play.",
  },
  {
    id: "same-building",
    text: "Two of them live in the same building. Who?",
    short: "Same building",
    options: [
      { id: "ines+lea", label: "Inès and Léa" },
      { id: "camille+malik", label: "Camille and Malik" },
      { id: "hugo+tom", label: "Tom and Hugo" },
      { id: "ines+tom", label: "Inès and Tom" },
    ],
    answer: "hugo+tom",
    hints: [
      "Find where each person spends the night.",
      "Show all six people at 3 in the morning and look for two in the same spot.",
    ],
    explanation:
      "Two homes at the same point usually means flatmates, a couple or neighbours.",
  },
  {
    id: "bike-commute",
    text: "Who cycles to work?",
    short: "Cycles to work",
    options: [
      { id: "tom", label: "Tom" },
      { id: "ines", label: "Inès" },
      { id: "malik", label: "Malik" },
      { id: "hugo", label: "Hugo" },
    ],
    answer: "ines",
    hints: [
      "Compare how fast each of them moves between home and work on a weekday morning.",
      "One route goes through Parc de la Tête d'Or, where no car, bus or tram can go.",
    ],
    explanation:
      "In town a bike and a car go about as fast. The route through the park is what gives Inès away.",
  },
  {
    id: "lea-paris",
    text: "How did Léa get to Paris on Thursday?",
    short: "Léa's trip to Paris",
    options: [
      { id: "car", label: "By car" },
      { id: "train", label: "By train" },
      { id: "plane", label: "By plane" },
      { id: "coach", label: "By coach" },
    ],
    answer: "train",
    hints: [
      "Pick Thursday and look at where her trip starts.",
      "She waits at a station, then her phone reports close to 300 km/h for more than an hour.",
    ],
    explanation:
      "It starts at a station and nothing else on the ground goes that fast.",
  },
  {
    id: "saint-jean-photo",
    text: "A lost phone has a photo of Place Saint-Jean taken on Saturday at 15:10. Whose phone is it?",
    short: "Photo on Place Saint-Jean",
    options: [
      { id: "camille", label: "Camille" },
      { id: "ines", label: "Inès" },
      { id: "hugo", label: "Hugo" },
      { id: "lea", label: "Léa" },
    ],
    answer: "lea",
    hints: [
      "Pick Saturday and set the time to 15:10.",
      "Someone else was on Place Saint-Jean that week, but on Wednesday. Only one person was there on Saturday afternoon.",
    ],
    explanation:
      "A photo has a time and often a position. Comparing it with location traces is enough to find who took it.",
  },
  {
    id: "speed-camera",
    text: "A speed camera on the boulevard Laurent-Bonnevay (limit 70 km/h) flashed a car at over 90 km/h on Tuesday, around 8:05. Who was driving?",
    short: "Speed camera",
    options: [
      { id: "tom", label: "Tom" },
      { id: "hugo", label: "Hugo" },
      { id: "malik", label: "Malik" },
      { id: "ines", label: "Inès" },
    ],
    answer: "malik",
    hints: [
      "Only one of them drives to work. Which way does that car go?",
      "Pick Tuesday, then the driver, and move from 8:00 to 8:10. The speed is next to the time.",
    ],
    explanation:
      "If a phone logs where you are, it also logs how fast you go. Some car insurers already use this kind of data.",
  },
];
