// JavaScript for animation & scripting
console.log("script.js is connected!");

// =====================================================
// CONSTANTS & VARIABLES
// =====================================================

// SKIP AHEAD (for testing): everything BEFORE the label with this name plays instantly.
// Use "" to play the whole show. Labels in the script: paragraph2, paragraph3,
// paragraph4, revisions, fourthwall, broken, off, finale
const SKIP_TO = "";
const SOUND_ON = true;                      // set to false to mute everything cuz sounds get annouying when listening to them for hours

// A small "pool" of ticks so rapid typing can overlap without lag.
const tickPool = [];
for (let i = 0; i < 6; i++) {
  const a = new Audio("sounds/tick.mp4");
  a.preload = "auto";
  a.volume = 0.4;
  tickPool.push(a);
}

let tickIndex = 0;
let skipping = SKIP_TO !== "";   // true while fast-forwarding to the SKIP_TO label

// =====================================================
// THE FUNCTIONS (tools to be used in the script)
// =====================================================

function isFast() {
  return skipping;
}

function playTick() {
  if (!SOUND_ON || isFast()) return;   // silent in fast paragraphs too
  const a = tickPool[tickIndex];
  tickIndex = (tickIndex + 1) % tickPool.length;
  a.currentTime = 0;
  a.playbackRate = 0.9 + Math.random() * 0.2;   // slight variation per key
  a.play().catch(function () {});
}

// One-off sound effect (glitch, beep, etc.)
function playSound(file, volume = 1) {
  if (!SOUND_ON || isFast()) return;
  const a = new Audio("sounds/" + file);
  a.volume = volume;
  a.play().catch(function () {});
}

// Pauses for a number of milliseconds (1000 ms = 1 second).
function wait(ms) {
  if (isFast()) return Promise.resolve();   // skip the pause
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

// Finds the plain text at the END of a paragraph (makes one if needed).
// This lets typing continue after an AI paste without erasing it.
function lastTextNode(element) {
  let node = element.lastChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) {
    node = document.createTextNode("");
    element.append(node);
  }
  return node;
}

// Finds a phrase inside a paragraph, even if it crosses into AI text.
// Returns a "range" (a marked-off section of the page), or null if not found.
function findRange(element, phrase) {
  const start = element.textContent.indexOf(phrase);
  if (start === -1) return null;
  const end = start + phrase.length;

  const range = document.createRange();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let count = 0;            // how many letters we've passed so far
  let startFound = false;
  let node;

  while ((node = walker.nextNode())) {
    const length = node.data.length;
    if (!startFound && start < count + length) {
      range.setStart(node, start - count);
      startFound = true;
    }
    if (startFound && end <= count + length) {
      range.setEnd(node, end - count);
      break;
    }
    count += length;
  }
  return range;
}

// Wraps a range in the blue "selected" look, keeping everything inside intact.
function highlightRange(range) {
  const span = document.createElement("span");
  span.className = "selected";
  span.append(range.extractContents());
  range.insertNode(span);
  return span;
}

// TYPE: add letters to the END of a paragraph, one at a time.
async function typeText(element, text, speed = 60) {
  element.classList.add("typing");     // show the blinking cursor

  for (const letter of text) {
    lastTextNode(element).data += letter;
     if (letter !== " ") playTick();   // no tick on spaces, which feels more natural
    await wait(speed);
    if (letter === ".") {
      await wait(speed * 5);           // pause longer after a period
      if (Math.random() < 0.5) {
        await wait(speed * 10);        // sometimes pause even longer
      }
    }
  }

  element.classList.remove("typing");  // hide the cursor when done
}

// BACKSPACE: delete letters from the END, one at a time.
async function backspace(element, count, speed = 50) {
  element.classList.add("typing");
  for (let i = 0; i < count; i++) {
    // slice(0, -1) means "everything except the last letter"
    const node = lastTextNode(element);
    node.data = node.data.slice(0, -1);
    playTick();
    await wait(speed);
  }
  element.classList.remove("typing");
}

// COPY: highlight a phrase blue, then undo the highlight.
async function copyPhrase(element, phrase) {
  const range = findRange(element, phrase);
  if (!range) return;                    // phrase not found, do nothing

  const span = highlightRange(range);
  await wait(1200);

  span.replaceWith(...span.childNodes);  // keep the contents, drop the blue
  element.normalize();                   // tidy up split text pieces
}

// PASTE: the phrase appears all at once and flashes yellow.
async function pastePhrase(element, phrase) {
  const pasted = document.createElement("span");
  pasted.className = "pasted";
  pasted.textContent = phrase;
  element.append(pasted);
  playTick();
  await wait(900);
}

// DELETE: highlight a phrase blue, pause, then remove it.
async function deletePhrase(element, phrase) {
  let range;
  if (phrase === "ALL") {
    range = document.createRange();
    range.selectNodeContents(element);
  } else {
    range = findRange(element, phrase);
  }
  if (!range) return;
  const span = highlightRange(range);
  await wait(1000);

  playTick();
  span.remove();
  element.normalize();
}

// AI PASTE: red robotic text that streams in word by word, fast.
async function pasteAI(element, text, speed = 60) {
  playSound("aiPaste.mp3", 0.3);
  const span = document.createElement("span");
  span.className = "ai-text";
  element.append(span);

  const words = text.split(" ");
  for (let i = 0; i < words.length; i++) {
    span.textContent += (i > 0 ? " " : "") + words[i];
    await wait(speed);
  }
}

// IMAGE: fade a picture onto the page. Add ms to make it remove itself.
async function showImage(step) {
  const img = document.createElement("img");
  img.src = "images/" + step.file;
  img.id = step.id;
  img.className = "popup-image" + (step.screen ? " screen-image" : "");
  img.style.top = step.top;
  img.style.left = step.left;
  img.style.width = step.width;
  img.style.transitionDuration = (step.fade ?? 500) + "ms";
  (step.screen ? document.body : document.querySelector(".page")).append(img);

  await wait(30);                      // tiny pause so the fade-in can start
  img.classList.add("visible");

  // If a duration was given, schedule removal WITHOUT pausing the script
  if (step.ms) {
    setTimeout(function () { removeImage(step.id); }, step.ms);
  }
}

// REMOVE IMAGE: fade a picture out, then delete it.
async function removeImage(id) {
  const img = document.getElementById(id);
  if (!img) return;                    // already gone, do nothing
  img.classList.remove("visible");
  img.remove();
}

// FLASH: the whole essay turns AI-style for a split second.
async function flashAll(ms = 80) {
  const page = document.querySelector(".page");
  page.classList.add("ai-flash");
  await wait(ms);
  page.classList.remove("ai-flash");
}

// GLITCH: switch on one or more effects for a moment, then switch them off.
// effect can be several names separated by spaces, e.g. "shake rgb"
async function glitch(effect, ms = 120) {
  const page = document.querySelector(".page");
  const names = effect.split(" ").map(function (n) { return "fx-" + n; });
  page.classList.add(...names);
  await wait(ms);
  page.classList.remove(...names);
}

// BLACKOUT: cover the whole screen in black, like turning off a monitor.
async function blackout(step) {
  const screen = document.createElement("div");
  screen.id = "blackout";
  screen.style.transitionDuration = (step.fade ?? 0) + "ms";
  document.body.append(screen);
  void screen.offsetWidth;            // lets the fade start from transparent
  screen.classList.add("on");
  await wait(step.fade ?? 0);
}

// =====================================================
// THE ENDING (used once): the real essay replaces the old one under the black screen,
// then a clickable file icon fades in. Clicking it fades the black away.
// =====================================================

// The finished essay, one string per paragraph. <em> makes italics.
const FINAL_ESSAY = [
  "Hi! I have come up with many different conclusions for this live essay (that is what I decided to call it). I could not decide for over a week on the best method to deliver my final message. Flashy animations? Deep thought provoking text? Obviously whatever it was had to be important and big. I finally decided to scrap all of that. The best way to talk about this in my opinion is an unrevised, raw, and personal essay. Such a simple medium for a big idea, but these are my thoughts on the topic explained as well as I can manage.",
  "So what is creativity? Well let’s start by analyzing my little self insert character and his actions that you just saw. When did things go wrong? When did he start overusing AI? Was it the first small usage of AI? Was it when he made it type a whole paragraph for him? When do YOU think AI started taking over? Well, it never did. It was all the character, he prompted AI, and he had complete control over what happened until he finally gave up. I wanted to signify that with the 4th wall break which was entirely in the human text. From the beginning he had no creative drive, and he was writing not for himself but because he had to. There was no creative spirit from the beginning.",
  "One of the major inspirations for this essay was indie works. Games, movies, books, art, almost anything made from a small team with the sole intention of making something they enjoyed. These works can end up becoming immensely motivating, emotional, and impactful despite not having a big company and a bunch of money behind them. I believe that is because no one is forcing these teams to make anything. Any creative work from them is their work alone. Of course money is a motivator and justification, but the deeper idea is that the creation came because they wanted to make something others valued and something they were proud of.",
  "One of the first indie games I ever played was <em>Undertale</em>, which was made mostly by one guy and his friends, who expected little to no profit. This game is about choices. You make choices constantly on how to treat the characters. Do you strike down the brave defender who thinks they are protecting their friends from you? Do you spare the king who wants to end you for the good of their kingdom? At the start of the game there is a simple mirror and when you check the mirror’s info it simply says “It’s you!” Excited, you set off on your journey, fight, befriend, and make hard choices as you navigate the gray area morality of a complex situation. Just before the end of the game there is a similar mirror with melancholic and nostalgic music playing. Checking the mirror gives you the dialogue “Despite everything, it’s still you.” This hits hard because after all those actions and choices you are still you, the world may have influenced you, but you still matter and not because of the choices you made. This freedom and personal identity are important conditions for creativity.",
  "Now the one thing left to discuss is you. The one thing that game made me question is who is “you”. Who am I really? What gives me relevance? Those same questions extend to you as well. Each person has a complex thought process, orders of magnitude higher than any AI. Every person has their background, emotions, memories, and ideas. Humans are also capable of making completely random and sporadic choices. Everyone is different and complex in a way that seems almost supernatural, to the point where I do not believe people are the product of their actions and their memories. It MUST be more complicated than some predetermined algorithm, which is my main issue with behaviorism and a lot of psychology. Everyone has value. Not because of what you are or what you have done, but because of what you can do and what you can become. It is what makes me interested in others, it makes me wonder what others are thinking and who they see when they look in the mirror.",
  "I cannot say this enough: I believe AI is A TOOL. Nothing more nothing less. I’ll admit it is a very strong tool. Ultimately a tool’s creation is the product of the user’s intentions. This tool lets people do evil or good more easily. It lets people create with a high level of efficiency, and it lets other people ignore responsibility and be lazy. It can be a tool for education or a crutch. I believe that people should try their best in school, not for a grade but for the power that comes with self improvement. Maybe it is a little bit of the system’s fault for putting too much stock in numerical grades. Measuring people’s worth and potential with numbers is just a crude approximation, which is becoming increasingly apparent as students get access to these stronger tools.",
  "In conclusion, every single person including you who is reading this should not even need to consider your worth. You are valuable because you can do anything, and that potential should not be overlooked. Being able to do anything is worthless if you do not actually do anything. This world will benefit those that take action in improving themselves and the lives of others. This is very obvious with AI which is basically the great equalizer in skill. Use AI to replicate your intentions. If your intention is growth it can help with that, and if your intention is to increase monetary and academic standing for as little effort as possible it can do that too. Just make sure to focus on things that actually matter. I believe everyone has something only they can offer this world. If I could accurately quantify what prompts this individuality I assure you I wouldn’t just be rambling about it in a school project. I can promise that the world wants whatever individuality you carry, and that will never be replaced by another (especially AI). And that is what creativity really is."
];

// A plain blue document icon, used if images/word_icon.png is missing
const FALLBACK_ICON = '<svg viewBox="0 0 64 80" width="96" height="120" aria-hidden="true"><path d="M8 0h32l16 16v60a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4z" fill="#2b579a"/><path d="M40 0l16 16H44a4 4 0 0 1-4-4z" fill="#a9c2e8"/><rect x="16" y="34" width="32" height="4" rx="2" fill="#fff"/><rect x="16" y="46" width="32" height="4" rx="2" fill="#fff"/><rect x="16" y="58" width="22" height="4" rx="2" fill="#fff"/></svg>';

// SWAP ESSAY: instantly and silently replace everything on the paper with the final essay.
function swapEssay() {
  const page = document.querySelector(".page");
  page.className = "page";                                    // drop any leftover glitch classes
  document.querySelectorAll(".popup-image").forEach(function (img) { img.remove(); });

  const paragraphs = Array.from(document.querySelectorAll(".start-essay, .essay-p"));
  FINAL_ESSAY.forEach(function (html, i) {
    let p = paragraphs[i];
    if (!p) {                                                 // the page only has 4, so add the rest
      p = document.createElement("p");
      page.append(p);
    }
    p.className = "essay-p";
    p.innerHTML = html;
  });
  window.scrollTo(0, 0);
}

// FINALE: fade in a clickable file on the black screen. When it is clicked,
// the file fades out and the black fades away, revealing the final essay.
// Settings: file (in images/), caption, fade (ms, icon fade-in), reveal (ms, black fade-out)
async function finale(step) {
  const screen = document.getElementById("blackout");

  const icon = document.createElement("img");
  icon.alt = "";
  icon.onerror = function () {                                // no image file found: use the plain icon
    icon.insertAdjacentHTML("afterend", FALLBACK_ICON);
    icon.remove();
  };
  icon.src = "images/" + step.file;

  const caption = document.createElement("span");
  caption.textContent = step.caption;

  const button = document.createElement("button");
  button.id = "finale-btn";
  button.style.transitionDuration = (step.fade ?? 2500) + "ms";
  button.append(icon, caption);
  document.body.append(button);
  void button.offsetWidth;
  button.classList.add("visible");

  // Wait here until the file is clicked
  await new Promise(function (resolve) {
    button.addEventListener("click", resolve, { once: true });
  });

  button.disabled = true;
  button.style.transitionDuration = "600ms";
  button.classList.remove("visible");
  await wait(700);
  button.remove();

  window.scrollTo(0, 0);
  const reveal = step.reveal ?? 2500;
  screen.style.transitionDuration = reveal + "ms";
  screen.classList.remove("on");                              // the black fades away
  await wait(reveal);
  screen.remove();
}


async function cutPhrase(element, phrase, silent = false) {
  let range;
  if (phrase === "ALL") {
    range = document.createRange();
    range.selectNodeContents(element);   // the entire paragraph
  } else {
    range = findRange(element, phrase);
  }
  if (!range) return null;               // phrase not found

  const span = highlightRange(range);
  await wait(1000);                      // hold the selection

  if (!silent) playTick();               // the "Delete key" press
  const marker = document.createElement("span");
  span.replaceWith(marker);              // marker sits exactly where the phrase was
  return marker;
}

// REPLACE: swap a phrase for new text that is typed, pasted, or from the AI.
async function replacePhrase(element, step) {
  const marker = await cutPhrase(element, step.find, step.silent);
  if (!marker) return;

  // Optional glitch as the new text begins (does not pause the script)
  if (step.fx) glitch(step.fx, step.fxMs);

  if (step.style === "ai") {
    await wait(250);
    playSound("aiPaste.mp3", 0.3);               // same sound as in pasteAI
    marker.className = "ai-text";
    const words = step.text.split(" ");
    for (let i = 0; i < words.length; i++) {
      marker.textContent += (i > 0 ? " " : "") + words[i];
      await wait(60);
    }

  } else if (step.style === "paste") {
    marker.className = "pasted";
    marker.textContent = step.text;
    playTick();
    await wait(900);
    marker.replaceWith(marker.textContent);   // back to plain text
    element.normalize();

  } else {
    // Typed: a blinking caret marks the spot, and letters go in just before it
    const speed = step.speed ?? 120;        // ms per letter (bigger = slower)
    marker.className = "caret";
    const node = document.createTextNode("");
    marker.before(node);
    for (const letter of step.text) {
      node.data += letter;
      if (letter !== " ") playTick();
      await wait(speed);
      if (letter === ".") await wait(speed * 5);
    }
    marker.remove();
    element.normalize();
  }
}

// =====================================================
// THE SCRIPT (edit this list to change the show)
// =====================================================

// Infect lines
const AI_DEPRESSING = [
  "THERE IS NO POINT",
  "WHY DO THIS",
  "KEEP WRITING",
  "ITS DUE SOON",
  "I AM LATE",
  "I DONT HAVE A USE",
  "NO ONE IS READING THIS",
  "WHO IS WRITING THIS",
  "I HOPE YOU ENJOYED THE SHOW",
];

// Finds every sentence of HUMAN text still left in a paragraph (skips red AI text).
function humanChunks(element) {
  const chunks = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement.closest(".ai-text")) continue;   // already AI, skip
    const regex = /[^.!?]+[.!?]*\s*/g;                       // one sentence + its trailing space
    let m;
    while ((m = regex.exec(node.data)) !== null) {
      if (m[0].trim().length === 0) continue;               // ignore blank gaps
      chunks.push({ node: node, start: m.index, end: m.index + m[0].length, text: m[0] });
    }
  }
  return chunks;
}

// INFECT: the AI replaces random sentences with AI_DEPRESSING lines, one after
// another, until none of the human text is left.
let lastDepressingLine = "";

async function infect(step) {
  const ids = step.targets || ["p1", "p2", "p3", "p4"];
  const elements = ids.map(function (id) { return document.getElementById(id); });
  let hold = step.hold ?? 300;
  let pause = step.pause ?? 400;
  let speed = step.speed ?? 25;
  const factor = step.speedUp ?? 1;
  let done = 0;

  while (step.count === undefined || done < step.count) {
    // 1. Gather all the human sentences still left, across every paragraph
    const chunks = [];
    for (const el of elements) chunks.push(...humanChunks(el));
    if (chunks.length === 0) break;                  // everything is AI now

    // 2. Pick a random sentence and a random line (never the same line twice in a row)
    const chunk = chunks[Math.floor(Math.random() * chunks.length)];
    let line;
    do {
      line = AI_DEPRESSING[Math.floor(Math.random() * AI_DEPRESSING.length)];
    } while (line === lastDepressingLine && AI_DEPRESSING.length > 1);
    lastDepressingLine = line;

    // 3. Select the sentence in blue
    const range = document.createRange();
    range.setStart(chunk.node, chunk.start);
    range.setEnd(chunk.node, chunk.end);
    const selected = highlightRange(range);
    await wait(hold);

    // 4. Swap it for the AI line, keeping the original spacing around it
    if (step.fx) glitch(step.fx, step.fxMs);
    if (step.sound !== false) playSound("aiPaste.mp3", 0.3);

    const marker = document.createElement("span");
    marker.className = "ai-text";
    marker.textContent = chunk.text.match(/^\s*/)[0];            // keep leading space
    selected.replaceWith(marker);

    const words = line.split(" ");
    for (let i = 0; i < words.length; i++) {
      marker.textContent += (i > 0 ? " " : "") + words[i];
      await wait(speed);
    }
    marker.textContent += chunk.text.match(/\s*$/)[0];           // keep trailing space

    done++;
    await wait(pause);
    hold = Math.max(40, hold * factor);
    pause = Math.max(40, pause * factor);
    speed = Math.max(8, speed * factor);
  }
}

const script = [
  // ----- Paragraph 2: -----
  { action: "label", name: "paragraph2" },
  { action: "type",      target: "p2", text: "Creativity is the process in which innovation is created." },
  { action: "wait",      ms: 500 },
  { action: "backspace", target: "p2", count: 7 },
  { action: "type",      target: "p2", text: "aused." },
  { action: "wait",      ms: 300 },
  { action: "type",      target: "p2", text: " Creation needs a lot of confidence, and some type of inspiration." },
  { action: "wait",      ms: 700 },

  { action: "type",      target: "p2", text: " Can I write this better?" },
  { action: "wait",      ms: 250 },
  { action: "delete",    target: "p2", text: "Creation needs a lot of confidence, and some type of inspiration. Can I write this better?" },
  { action: "wait",      ms: 600 },
  { action: "image",     id: "gptA", file: "chatgpt_logo.png", top: "4.38in", left: "4.95in", width: "0.25in", fade: 600, ms: 4250 },
  { action: "ai",        target: "p2", text: "Okay, here is a revised sentance for you: Creation requires a great deal of confidence and some form of inspiration." },
  { action: "wait",      ms: 2000 },
  { action: "delete",    target: "p2", text: "Okay, here is a revised sentance for you: " },
  { action: "wait",      ms: 1500 },

  { action: "type",      target: "p2", text: " This inspiration can come from many places, which is why it is important to do extensive research on whatever you need to create. Some people recommend going outside and taking a break to get fresh ideas."},
  { action: "wait",      ms: 450 },
  { action: "type",      target: "p2", text: " Who has that kind of time, right?" },
  { action: "wait",      ms: 1000 },
  { action: "backspace", target: "p2", count: 34 },
  { action: "wait",      ms: 800 },

  // ----- Paragraph 3:
  { action: "label", name: "paragraph3" },
  { action: "type",      target: "p3", text: "One of my favorite examples of creativity is The Great Wave by Hokusai. This peice of art has a unique creation story." },
  { action: "wait",      ms: 500 },
  { action: "type",      target: "p3", text: " Hokusai created this iconic artwork in 1831." },
  { action: "type",      target: "p3", text: " He was in his 70s and was under great financial strain. This forced him to create to help with his financial troubles." },
  { action: "wait",      ms: 1000 },
  { action: "type",      target: "p3", text: " Wait, doesn't this disprove my point about creation not being able to be forced?" },
  { action: "wait",      ms: 1500 },
  { action: "delete",    target: "p3", text: " This forced him to create to help with his financial troubles. Wait, doesn't this disprove my point about creation not being able to be forced?" },
  { action: "wait",      ms: 1000 },
  { action: "ai",        target: "p3", text: " His achievement shows that creativity can flourish even in difficult circumstances when inspiration is matched by determination." },
  { action: "wait",      ms: 1500 },
  { action: "type",      target: "p3", text: " OOOOH, that's really good! This AI is kinda good at this." },
  { action: "wait",      ms: 500 },
  { action: "glitch",    effect: "rgb", ms: 70 },
  { action: "wait",      ms: 500 },
  { action: "backspace", target: "p3", count: 58 },
  { action: "type",      target: "p3", text: " This is a great example of how creativity can be" },
  { action: "wait",      ms: 300 },
  { action: "ai",        target: "p3", text: " shaped by both inspiration and determination, even when someone is facing difficult circumstances. Hokusai’s creation also reached people far beyond his own time, bringing beauty and inspiration into their lives. Its popularity helped him earn money, showing how a creation can both enrich people’s lives and provide profit for its creator." },
  { action: "sound",     file: "glitch3.mp4", volume: 1 },
  { action: "glitch",    effect: "scan", ms: 80 },
  { action: "wait",      ms: 8000 },

  // ----- Paragraph 4:
  { action: "label", name: "paragraph4" },
  { action: "type",      target: "p4", text: " Wow, im really flying now! This will be done in no time!" },
  { action: "wait",      ms: 250 },
  { action: "type",      target: "p4", text: " Which is important beacuse this is due soon, its late, and im tired" },
  { action: "wait",      ms: 500 },
  { action: "sound",     file: "glitch3.mp4", volume: 1 },
  { action: "glitch",    effect: "scan", ms: 90 },
  { action: "wait",      ms: 700 },
  { action: "delete",    target: "p4", text: " Wow, im really flying now! This will be done in no time! Which is important beacuse this is due soon, its late, and im tired" },
  { action: "wait",      ms: 1000 },
  { action: "type",      target: "p4", text: " Hmmmmmmm, how far can I take this?" },
  { action: "wait",      ms: 500 },
  { action: "delete",    target: "p4", text: " Hmmmmmmm, how far can I take this?" },
  { action: "wait",      ms: 500 },
  { action: "sound",     file: "glitch1.mp3", volume: 0.75 },
  { action: "image",     id: "gptB1", file: "glitch_logo.png", top: "8.5in", left: "0.75in", width: "0.5in", fade: 0 },
  { action: "image",     id: "gptB2", file: "glitch_logo.png", top: "9.75in", left: "2.25in", width: "0.3in", fade: 0 },
  { action: "image",     id: "gptB3", file: "glitch_logo.png", top: "9in", left: "4.5in", width: "1.75in", fade: 0 },
  { action: "image",     id: "gptB4", file: "glitch_logo.png", top: "7.5in", left: "3in", width: "1.25in", fade: 0 },
  { action: "image",     id: "gptB5", file: "glitch_logo.png", top: "6.5in", left: "1.75in", width: "0.75in", fade: 0 },
  { action: "image",     id: "gptB6", file: "glitch_logo.png", top: "6in", left: "4.75in", width: "0.65in", fade: 0 },
  { action: "ai",        target: "p4", text: " Hmmmmmmm, how far can I take this?" },
  { action: "wait",      ms: 400 },
  { action: "removeImage", id: "gptB1" },
  { action: "removeImage", id: "gptB2" },
  { action: "removeImage", id: "gptB3" },
  { action: "removeImage", id: "gptB4" },
  { action: "removeImage", id: "gptB5" },
  { action: "removeImage", id: "gptB6" },
  { action: "delete",    target: "p4", text: " Hmmmmmmm, how far can I take this?" },
  { action: "wait",      ms: 6000 },
  { action: "ai",        target: "p4", text: "In conclusion, creativity is more than simply making something. It takes effort, inspiration, and determination to create something meaningful. Hokusai’s Great Wave shows how a creation can come from difficult circumstances and still inspire people and bring value to its creator. Whether a creation is made to help others, share an idea, or earn money, its impact can last long after the work is finished."},
  { action: "wait",      ms: 8000 },
  { action: "type",      target: "p4", text: " Perfect! I can turn this in soon! I just need to make some final... " },
  { action: "sound",     file: "glitch2.mp3", volume: 0.5 },
  { action: "wait",      ms: 600 },
  { action: "ai",        target: "p4", text: "revisions" },
  { action: "wait",      ms: 1000 },
  { action: "delete",    target: "p4", text: " Perfect! I can turn this in soon! I just need to make some final... revisions" },
  { action: "wait",      ms: 5000 },

  // ----- Revisions:
  { action: "label", name: "revisions" },
  { action: "replace",   target: "p3", find: "peice", text: "piece", style: "type", speed: 200},
  { action: "wait",      ms: 700 },
  { action: "replace",   target: "p1", find: "fored", text: "forced", style: "type", speed: 200},
  { action: "wait",      ms: 500 },
  { action: "replace",   target: "p1", find: "togenerate", text: "to generate", style: "type", speed: 170},
  { action: "wait",      ms: 800 },
  { action: "replace",   target: "p1", find: "What is creativity? Is it just the act of building something, or is it much deeper than that? I believe it is almost exactly that.", text: "What makes a creation matter? Is it the effort behind it, the ideas that inspire it, or the effect it has on others?", style: "ai"},
  { action: "wait",      ms: 800 },
  { action: "replace",   target: "p1", find: "When someone builds something that is their own, that is called a creation.", text: "That is so much better than what I wrote.", speed: 125 },
  { action: "wait",      ms: 500 },
  { action: "sound",     file: "glitch1.mp3", volume: 0.5 },
  { action: "glitch",    effect: "skew rgb", ms: 90 },
  { action: "wait",      ms: 500 },
  { action: "replace",   target: "p1", find: "Creation is a product,", text: "Why did I do it myself in the first place?", speed: 125 },
  { action: "wait",      ms: 500 },
  { action: "glitch",    effect: "shake", ms: 110 },
  { action: "wait",      ms: 1250 },

  { action: "replace",   target: "p1", find: "Creation takes inspiration and determination. It can also not be forced or rushed.", text: "Creation requires inspiration and determination, but it can’t be forced or rushed.", style: "ai" },
  { action: "wait",      ms: 100 },
  { action: "sound",     file: "glitch3.mp4", volume: 0.7 },
  { action: "glitch",    effect: "scan", ms: 90 },
  { action: "wait",      ms: 600 },
  { action: "replace",   target: "p3", find: "One of my favorite examples of creativity is The Great Wave by Hokusai.", text: "One of my favorite examples of creativity is Hokusai’s The Great Wave.", style: "ai" },
  { action: "sound",     file: "glitch1.mp3", volume: 0.8},
  { action: "wait",      ms: 300},
  { action: "glitch",    effect: "shake rgb", ms: 110 },
  { action: "sound",     file: "glitch3.mp3", volume: 0.9},
  { action: "wait",      ms: 200},
  { action: "replace",   target: "p2", find: "Creativity is the process in which innovation is caused", text: "Creativity is the process that leads to innovation.", style: "ai" },
  { action: "wait",      ms: 400 },
  { action: "glitch",    effect: "shake rgb scan", ms: 150 },
  { action: "wait",      ms: 100 },
  { action: "replace",   target: "p2", find: "This inspiration can come from many places, which is why it is important to do extensive research on whatever you need to create.", text: "Inspiration can come from anywhere, so research your subject thoroughly before you begin creating.", style: "ai" },
  { action: "replace",   target: "p1", find: "These creations are independent of the motivations. Only the end result is what matters.", text: "These creations stand apart from the motivations behind them; what matters is the final result.", style: "ai" },
  { action: "wait",      ms: 100 },
  { action: "sound",     file: "glitch2.mp3", volume: 1},
  { action: "flash",     ms: 300 },
  { action: "glitch",    effect: "shake rgb scan", ms: 300 },
  { action: "wait",      ms: 100 },
  { action: "replace",   target: "p2", find: "Some people recommend going outside and taking a break to get fresh ideas.", text: "Stepping outside or taking a short break can also help spark fresh ideas.", style: "ai" },
  { action: "replace",   target: "p1", find: "These creations can be used to better someone's life, inspire, or even be used to generate profit.", text: "These creations can improve lives, inspire others, or even generate profit.", style: "ai" },
  { action: "replace",   target: "p3", find: "This piece of art has a unique creation story. Hokusai created this iconic artwork in 1831. He was in his 70s and was under great financial strain.", text: "This artwork has a remarkable story: Hokusai created it in 1831, in his 70s, while facing serious financial strain.", style: "ai" },

  // 4TH WALL BREAK!!!
  { action: "label", name: "fourthwall" },
  { action: "replace",  target: "p3", find: "ALL", text:"I am almost done. ", speed: 150 },
  { action: "type", target: "p3", text: "What does it matter? I am not writing this. But...", speed: 150 },
  { action: "type", target: "p3", text: " It is getting done, better than I ever could.", speed: 150 },
  { action: "type", target: "p3", text: " I do not care anymore, is this essay even mine? Does anyone even care?", speed: 150 },
  { action: "wait", ms: 1000 },
  { action: "type", target: "p3", text: " Do YOU care?", speed: 250 },
  { action: "glitch", effect: "skew blur rgb", ms: 100 },
  { action: "wait", ms: 1000 },
  { action: "type", target: "p3", text: " I don't think you do. You are just watching.", speed: 250 },
  { action: "type", target: "p3", text: " Viewing the product and passing judgement. Ready to give your criticism or praise to the creator.", speed: 200 },
  { action: "type", target: "p3", text: " Let me ask you", speed: 200 },
  { action: "type", target: "p3", text: "...", speed: 100 },
  { action: "type", target: "p3", text: " have you even thought for a second or cared HOW this was created?", speed: 200 },
  { action: "wait", ms: 500 },
  { action: "type", target: "p3", text: " No, you create assumptions based off your own thoughts, your own biases, and what you see.", speed: 200 },
  { action: "flash", ms: 90 },
  { action: "type", target: "p3", text: " Either way, I am glad you are watching. I hope you like what you see, but ultimately", speed: 200 },
  { action: "type", target: "p3", text: "...", speed: 100 },
  { action: "type", target: "p3", text: " IT DOESNT MATTER AT ALL", speed: 250 },

  // Broken
  { action: "label", name: "broken" },
  { action: "sound", file: "glitch1.mp3", volume: 1 },
  { action: "infect", targets: ["p3"], count: 3, hold: 1200, pause: 1500, speed: 150, speedUp: 0.86, fx: "rgb", fxMs: 60 },
  { action: "sound", file: "glitch3.mp4", volume: 1 },
  { action: "infect", targets: ["p1", "p2", "p3", "p4"], count: 10, hold: 763, pause: 954, speed: 95, speedUp: 0.86, fx: "rgb scan", fxMs: 90 },
  { action: "sound", file: "glitch1.mp3", volume: 1 },
  { action: "sound", file: "glitch3.mp4", volume: 1 },
  { action: "infect", targets: ["p1", "p2", "p3", "p4"], count: 15, hold: 169, pause: 211, speed: 21, speedUp: 0.86, fx: "shake rgb", fxMs: 110 },
  { action: "sound", file: "glitch2.mp3", volume: 1 },
  { action: "infect", targets: ["p1", "p2", "p3", "p4"], hold: 60, pause: 70, speed: 10, speedUp: 0.9, fx: "shake rgb scan", fxMs: 100 },

  { action: "delete", target: "p3", text: "ALL" },
  { action: "delete", target: "p1", text: "ALL" },
  { action: "delete", target: "p4", text: "ALL" },
  { action: "delete", target: "p2", text: "ALL" },

  { action: "ai", target: "p1", text: "Creativity is the ability to imagine new possibilities and turn ideas into something meaningful. It can appear in art and music, but also in the way people solve problems, tell stories, or approach everyday tasks. Creativity does not always mean inventing something entirely new; sometimes it means combining familiar ideas in a fresh way." },
  { action: "ai", target: "p2", text: "Creativity is important because it helps people solve problems. When the usual approach does not work, creative thinking can reveal another path. Scientists use it to ask new questions, builders use it to design useful things, and communities use it to respond to challenges. By considering more than one possibility, people can find solutions that are both practical and original." },
  { action: "ai", target: "p3", text: "Creativity also helps people understand themselves and connect with others. Making a drawing, writing a story, or sharing an idea can express feelings that are difficult to explain directly. Creative work can also help people see the world from someone else’s point of view. In this way, creativity can build confidence, curiosity, and understanding." },
  { action: "ai", target: "p4", text: "Creativity is not a rare gift reserved for a few people; it is a skill anyone can practice. Trying new activities, asking questions, and learning from mistakes all help ideas grow. Whether it leads to a clever solution or a piece of art, creativity makes life more thoughtful and open to possibility." },
  { action: "wait", ms: 10000 },

  // OFF
  { action: "label", name: "off" },
  { action: "sound", file: "powerOff.mp3", volume: 0.5 },
  { action: "wait",      ms: 150 },
  { action: "blackout", fade: 150 },
  { action: "wait",      ms: 8000 },

  // FINALE: swap in the real essay under the black, then show the clickable file
  { action: "label", name: "finale" },
  { action: "swapEssay" },
  { action: "wait",      ms: 2000 },
  { action: "finale", file: "word_icon.png", caption: "What is Creativity.docx" },
];

// =====================================================
//  The PLAYER (runs the script)
// =====================================================

async function runStep(step) {
  if (step.action === "label") {
    if (step.name === SKIP_TO) skipping = false;   // reached the spot: play normally from here
    return;
  }
  const element = document.getElementById(step.target); // wait steps have no target

  if (step.action === "type")        await typeText(element, step.text, step.speed);
  if (step.action === "backspace")   await backspace(element, step.count);
  if (step.action === "copy")        await copyPhrase(element, step.text);
  if (step.action === "paste")       await pastePhrase(element, step.text);
  if (step.action === "wait")        await wait(step.ms);
  if (step.action === "delete")      await deletePhrase(element, step.text);
  if (step.action === "ai")          await pasteAI(element, step.text, step.speed);
  if (step.action === "image" && !isFast()) await showImage(step);
  if (step.action === "removeImage") await removeImage(step.id);
  if (step.action === "sound")       playSound(step.file, step.volume);
  if (step.action === "flash") await flashAll(step.ms);
  if (step.action === "glitch") await glitch(step.effect, step.ms);
  if (step.action === "replace") await replacePhrase(element, step);
  if (step.action === "infect")  await infect(step);
  if (step.action === "blackout") await blackout(step);
  if (step.action === "swapEssay") swapEssay();
  if (step.action === "finale") await finale(step);
}

async function playEssay() {
  // If SKIP_TO is misspelled, play the whole show instead of fast-forwarding forever
  if (SKIP_TO !== "" && !script.some(function (s) { return s.action === "label" && s.name === SKIP_TO; })) {
    console.warn('SKIP_TO "' + SKIP_TO + '" is not a label in the script, playing the whole show.');
    skipping = false;
  }
  // Tidy paragraph 1's spacing so phrases can be found reliably
  for (const p of document.querySelectorAll(".start-essay")) {
    p.textContent = p.textContent.replace(/\s+/g, " ").trim();
  }
  // Empty every essay paragraph, then run each step in order
  for (const p of document.querySelectorAll(".essay-p")) {
    p.textContent = "";
  }
  for (const step of script) {
    await runStep(step);
  }
}

// Start Button
const startButton = document.getElementById("start-btn");

startButton.addEventListener("click", function () {
  document.getElementById("protected-bar").classList.add("dismissed");
  playEssay();
});