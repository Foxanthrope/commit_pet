# Commit Pet

**A little pixel pet that lives on your GitHub activity. Your commits feed it, new stars or followers make it dance, and an issue forgotten for weeks makes it sad.**

<p align="center">
  <img src="screenshots/front-eat@8x.png" alt="Front: a green pet eating a commit, Yum! +2 commits" width="576"><br>
  <img src="screenshots/back-eat@8x.png" alt="Back: Pixel, foxanthrope/commit-pet, the pet, Adult 1235 commits, food, joy and energy gauges, last commit 0 min ago, Eaten today 1/4, 5-day streak, Give the pet a tiny party hat" width="640">
</p>

Category: Dev & Monitoring · Five languages · GitHub public API, no account needed

## At a glance

- 👤 **A user or a repository**: type your GitHub name and it eats all your public commits, whatever the project; type `owner/name` and it lives on one repository.
- 🍪 **Commits are its food**: each new commit is eaten on the front ("Yum! +3 commits"). On the back, the wheel goes through what it ate today.
- ⭐ **Stars (a repository) or followers (a user) make it dance.**
- 🌧️ **Forgotten issues make it sad**: an open issue waiting for weeks lowers its joy.
- 💤 **No commit for 3 days, it sleeps; 7 days, it is sick; 14 days, it faints.** It never dies: the next commit brings it back.
- 🥚 **It grows with your commits**: egg, baby, kid, teen, adult, and a crowned legend past 10,000.
- 🔥 **Days in a row**: the back counts your streak of days with a commit.
- 💗 **Pat it** with OK: a heart, and a little joy (three times an hour: GitHub decides, not the button).
- 🔊 **Little sounds** when it eats, dances, comes back or is patted (can be turned off).
- 🏷️ **Its name** on the back, accents included (a pixel font of its own).
- 🧪 **A demo pet** shows every mood until you set a user or a repository.
- 🌍 **Five languages**: English, French, Spanish, German, Italian.

## Why it works on a BUSY Bar

Dashboards show numbers, and numbers are easy to stop reading. A pet is not: the BUSY Bar sits on the desk all day, and a sleepy or sick little creature is a gentle nudge to ship something, while a dancing one is a small celebration.

## The screens

| Screen | Front | Back |
| --- | --- | --- |
| **A new commit.** It eats it. | ![Front: the pet eating a commit, Yum! +2 commits](screenshots/front-eat@8x.png) | ![Back: last commit 0 min ago, Eaten today 1/4, 5-day streak, Give the pet a tiny party hat](screenshots/back-eat@8x.png) |
| **A new star.** It dances, music notes around its crown. | ![Front: a crowned pet dancing, New star! +1 star](screenshots/front-dance@8x.png) | ![Back: Legend 12.3k commits, the pet dancing](screenshots/back-dance@8x.png) |
| **A pat.** A heart over its head. | ![Front: a small pet with a heart, Purr...](screenshots/front-pat@8x.png) | ![Back: Baby 8 commits, the pet with a heart](screenshots/back-pat@8x.png) |
| **Hungry.** No commit since yesterday: the food gauge is almost empty. | ![Front: the pet with its mouth open, Hungry, a low orange gauge](screenshots/front-hungry@8x.png) | ![Back: Kid 64 commits, little food, last commit 30 h ago, Nothing yet: waiting for a commit](screenshots/back-hungry@8x.png) |
| **Fainted.** Two weeks without a commit. The next one brings it back. | ![Front: the pet lying flat with crossed eyes and stars, K.O.](screenshots/front-fainted@8x.png) | ![Back: Adult 1236 commits, empty food and energy, last commit 15 d ago](screenshots/back-fainted@8x.png) |

## How to use it

1. In the app's settings, type your GitHub name (all your public commits) or a repository, `owner/name` (a GitHub link works too). Give the pet a name if you like.
2. Start the app and leave it on: every 10 minutes it asks GitHub what happened, and the pet reacts.
3. Turn the wheel to read what it ate today; press OK to pat it; START asks GitHub now.

## Controls

- **OK**: pat the pet.
- **START**: ask GitHub now (in the demo: the next scene).
- **Wheel**: the commits it ate today.
- **BACK**: back to the newest meal; then quit.

## Settings

| Setting | |
| --- | --- |
| Language | English, French, Spanish, German, Italian. |
| What the pet lives on | A GitHub name (all their public commits), or `owner/name` (one repository), or a link. `demo` (default): a demo pet showing every mood. |
| The pet's name | Shown on the back, accents included. `Pixel` by default. |
| GitHub key | Optional, for a private repository or fresher news (every 3 minutes instead of 10). A read-only fine-grained key is enough. `none` (default): no key. The key is never shown on the bar. |
| Little sounds | On (default) or off. |

## How it reads GitHub

GitHub's answers are big (5 to 9 KB of JSON per commit) and the BUSY Bar's memory is small, so the app asks for little at a time and lets each answer go before the next.

- **A repository**: the newest commit only, and the number of commits from the `Link` header of that one-commit list. When several commits came, it reads at most four, for their messages. Then the stars, and every 30 minutes the open issue left alone the longest.
- **A user**: GitHub's commit search (newest first, all public repositories, default branches), at most two commits at a time; once an hour the count of the user's commits in their own repositories (counting every repository would count each fork's copies again); the followers; and the open issue left alone the longest in the user's repositories. Searches are spaced a few seconds apart, and commits dated in the future (a wrong clock somewhere) are left out.

About 20 requests an hour, well under GitHub's limits without a key. When the network is down or a limit is reached, the pet keeps the last news, says so, and asks again later, less and less often.

## Privacy

The app talks to GitHub's API only. Your key, if you set one, stays in the bar's settings and is sent to GitHub only. The pet (its gauges, streak and today's meals) is saved on the bar.

## Build

Made with the BUSY Bar Emulator and its official TypeScript template. Source in [`src/`](src): the app in `main.ts`, the pet's rules in `pet.ts`, its pictures (drawn by code) in `sprites.ts`, GitHub in `github.ts`, the demo in `demo.ts`, the texts in `texts.ts`, the pixel font for the pet's name in `pixfont.ts`, the sounds in `src/sounds/` (made by [`tools/make_sounds.py`](tools/make_sounds.py)); settings in [`src/appmeta/settings.json`](src/appmeta/settings.json). [`tools/build.py`](tools/build.py) joins the sources for the automated tests, which run the app on a simulated BUSY Bar and a simulated GitHub.
