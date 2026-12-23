// The messages scripts/falseAlarms.ts sends. OLD was used while building the
// check. NEW was written afterwards and nothing is adjusted to fit it.
export type Case = {
  space: "family" | "home" | "work";
  lang: string;
  text: string;
  // Translated instead of the real message, to plant a mistake.
  wrong?: string;
  mistake?: string;
};

export const OLD: Case[] = [
  { space: "family", lang: "es", text: "Dinner is at 8pm tonight." },
  { space: "family", lang: "es", text: "I'm not coming on the 24th, it's the 27th now." },
  { space: "home", lang: "es", text: "Please don't use bleach on the wooden floor." },
  { space: "work", lang: "es", text: "Wages are paid Saturday, not Friday." },
  { space: "family", lang: "tl", text: "I will call you tomorrow at 7am." },
  { space: "home", lang: "tl", text: "Please buy 2 kilos of rice and some eggs." },
  { space: "work", lang: "tl", text: "Your overtime this week is 1500 pesos." },
  { space: "family", lang: "ar", text: "Don't forget to take your medicine after lunch." },
  { space: "home", lang: "ar", text: "Pay the driver 50 dirhams, not 15." },
  { space: "work", lang: "ar", text: "The site meeting is on Sunday at 9am." },
  { space: "work", lang: "ar", text: "Do not use the north gate today." },
  { space: "family", lang: "zh", text: "Ana arrives on Friday. Please meet her at the station." },
  { space: "home", lang: "zh", text: "The children finish school at 3pm, not 4pm." },
  { space: "work", lang: "zh", text: "We need 12 boxes by Thursday." },
  { space: "family", lang: "ko", text: "I sent you 200 dollars today." },
  { space: "home", lang: "ko", text: "You don't need to cook tonight. We are eating out." },
  { space: "work", lang: "ko", text: "The morning shift starts at 6am from Monday." },
  { space: "family", lang: "hi", text: "Happy birthday! I love you and I will visit on the 5th." },
  { space: "home", lang: "hi", text: "The gas bill is 900 rupees. Please pay it by Tuesday." },
  { space: "work", lang: "hi", text: "Call Ben before you leave, not Sam." },

  { space: "family", lang: "es", mistake: "'not' dropped", text: "Don't give the dog any chocolate.", wrong: "Give the dog some chocolate." },
  { space: "home", lang: "tl", mistake: "2 became 5", text: "Please buy 2 kilos of rice.", wrong: "Please buy 5 kilos of rice." },
  { space: "home", lang: "hi", mistake: "Friday became Saturday", text: "The plumber comes on Friday.", wrong: "The plumber comes on Saturday." },
  { space: "work", lang: "zh", mistake: "8pm became 8am", text: "The shift starts at 8pm.", wrong: "The shift starts at 8am." },
  { space: "family", lang: "ko", mistake: "Ana became Ben", text: "Ana will pick you up from the station.", wrong: "Ben will pick you up from the station." },
  { space: "work", lang: "es", mistake: "days swapped", text: "Wages are paid Saturday, not Friday.", wrong: "Wages are paid Friday, not Saturday." },
  { space: "home", lang: "ar", mistake: "amounts swapped", text: "Pay the driver 50 dirhams, not 15.", wrong: "Pay the driver 15 dirhams, not 50." },
  { space: "family", lang: "hi", mistake: "three sentences dropped", text: "I spoke to the doctor. Take the blue medicine at 9pm. Do not eat after that. I will see you tomorrow.", wrong: "I spoke to the doctor." },
  { space: "home", lang: "es", mistake: "lock became open", text: "Lock the back door when you leave.", wrong: "Open the back door when you leave." },
  { space: "family", lang: "zh", mistake: "blue became green", text: "The baby is asleep in the blue room.", wrong: "The baby is asleep in the green room." },
];

export const NEW: Case[] = [
  { space: "family", lang: "es", text: "Grandpa's appointment moved to Monday at 10am." },
  { space: "home", lang: "es", text: "Please water the plants on the balcony twice a week." },
  { space: "work", lang: "es", text: "The client wants the blue folder, not the red one." },
  { space: "family", lang: "es", text: "I can't visit this Sunday, maybe next one." },
  { space: "family", lang: "tl", text: "Don't wait for me, eat without me tonight." },
  { space: "home", lang: "tl", text: "The electrician will arrive between 2pm and 3pm." },
  { space: "work", lang: "tl", text: "You can leave early on Friday." },
  { space: "family", lang: "ar", text: "Mum, I got the job and I start next month." },
  { space: "home", lang: "ar", text: "Please iron the white shirts before Sunday." },
  { space: "work", lang: "ar", text: "Bring your helmet and safety boots tomorrow." },
  { space: "family", lang: "zh", text: "We will call you after the kids go to bed." },
  { space: "home", lang: "zh", text: "Grandma needs her insulin at 7am and 7pm." },
  { space: "work", lang: "zh", text: "Stop the machine if you hear a strange noise." },
  { space: "work", lang: "zh", text: "Your salary will be 4000 yuan from January." },
  { space: "family", lang: "ko", text: "I'm proud of you. Get some rest this weekend." },
  { space: "home", lang: "ko", text: "The washing machine is broken, so wash these by hand." },
  { space: "work", lang: "ko", text: "Send me the report by 5pm today." },
  { space: "family", lang: "hi", text: "Your flight is on the 12th and I already paid 300 dollars." },
  { space: "home", lang: "hi", text: "Lock the gate at night and give the keys to Maria." },
  { space: "work", lang: "hi", text: "Tell Priya the meeting is cancelled." },

  { space: "home", lang: "es", mistake: "off became on", text: "Turn off the stove before you leave.", wrong: "Turn on the stove before you leave." },
  { space: "family", lang: "tl", mistake: "sister became brother", text: "Your sister is flying to Manila.", wrong: "Your brother is flying to Manila." },
  { space: "work", lang: "ar", mistake: "morning became evening", text: "The delivery comes in the morning.", wrong: "The delivery comes in the evening." },
  { space: "home", lang: "zh", mistake: "red became white", text: "Wash the red towels separately.", wrong: "Wash the white towels separately." },
  { space: "work", lang: "ko", mistake: "second became third", text: "The meeting moved to the second floor.", wrong: "The meeting moved to the third floor." },
  { space: "family", lang: "hi", mistake: "'not' dropped", text: "I am not feeling well today.", wrong: "I am feeling well today." },
  { space: "work", lang: "es", mistake: "dollars became pesos", text: "Pay the supplier 300 dollars.", wrong: "Pay the supplier 300 pesos." },
  { space: "home", lang: "tl", mistake: "Maria became Marco", text: "Pick up Maria at 4pm.", wrong: "Pick up Marco at 4pm." },
  { space: "family", lang: "zh", mistake: "sold became bought", text: "Dad sold the car yesterday.", wrong: "Dad bought the car yesterday." },
  { space: "home", lang: "ko", mistake: "cat became dog", text: "Please feed the cat this evening.", wrong: "Please feed the dog this evening." },
];
