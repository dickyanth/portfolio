# Dicky Anthony, portfolio

The source of **[portfolio-ruby-five-32.vercel.app](https://portfolio-ruby-five-32.vercel.app/)**. Five projects, and each one has something to try.

[![The top of the site. The headline says: I build software people run every day. Below it stand five 3D toys, one for each project, and a blue dragon flies through the letters.](images/og.jpg)](https://portfolio-ruby-five-32.vercel.app/)

## What to try

- **Haermes HRIS**, HR and payroll. Clear a manager's inbox, then replay one request on my rewrite of an API and on the version it replaced, at real speed.
- **The Angels Studio**, photo studio system. Type a code, step into the photo booth and keep the print. Camera photos stay in your browser.
- **Pet Inn: Wanderers**, Roblox game. Hatch an egg, send a pet on a trip, or set the dragon free over the whole page.
- **Ghosts of Java**, Roblox horror game in development. Look for four ghosts in a dark hospital, with your cursor as the flashlight.
- **Reel factory**, videos made in React. Drag the timeline of a real reel through its 12 scenes and 42 sound cues.

## How it is built

HTML, CSS and JavaScript, with [three.js](https://threejs.org/) for the 3D. There is no framework and no build step: the browser runs these files as they are.

| File | What it does |
| --- | --- |
| [`index.html`](index.html) | All the content: every text, link and picture |
| [`style.css`](style.css) | The whole look, with one typeface and one colour for each project |
| [`cast.js`](cast.js) | The stage at the top: five toys to poke, pick up and throw, and the dragon that threads through the headline |
| [`play.js`](play.js) | The headline that gives way to the cursor, the curved seams between sections, the inbox |
| [`race.js`](race.js) | One request on two versions of the same API |
| [`booth.js`](booth.js) | The photo booth, from the code to the print |
| [`pets.js`](pets.js) | The moon, its pets, and the dragon's flight over the page |
| [`ghosts.js`](ghosts.js) | The haunted ward, where each ghost follows its own rule from the game |
| [`app.js`](app.js) | The top bar, the reel and its timeline, and loading each 3D scene when you get close to it |

The pets and the ghosts come from the games' own Blender files. With reduced motion, data saver or no graphics card, the toys at the top are pictures with the same links.

## Run it

```sh
npx serve
```

Then open http://localhost:3000. three.js and the typeface load from the web, so stay online.
