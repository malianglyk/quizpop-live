# Classroom Commons

Use QuizPop to host or join a live quiz, or practice on your own. Use Idea Board to collect notes, links, and images on a shared board.

## Run locally

With Node.js 24 installed, run `node dev.mjs` from this directory and open [Classroom Commons on localhost](http://127.0.0.1:4173/). The local server uses an in-memory database and resets rooms and boards when it restarts. You can also open `dist/quiz.html` directly for solo quizzes and the quiz builder.

1. In one tab, choose **Host a quiz**, select a quiz, and create a room.
2. In a second tab, choose **Join a quiz** and enter the six-digit code and a nickname.
3. In the host tab, start the quiz. Each reveal shows the response counts and the host can see individual choices. **Next: leaderboard** shows the five highest-scoring participants and rank changes from the previous question.

Set each question’s time limit in the quiz builder. Limits range from 5 to 300 seconds and start at 20 seconds for new questions. Live games and timed solo practice use the saved limits. Sample questions and older questions without a saved limit use 20 seconds.

Use **Question image (optional)** to attach a JPG, PNG, or WebP file up to 12 MB. QuizPop resizes the image for play and saves it with the question. The host and participants see the image during the question.

Players can join while the lobby is open. A room supports up to 60 participants and its code expires after four hours. Use **Resume room** in the same tab after a refresh.

In **Idea Board**, create a board and use **Share board** to invite contributors. Use **New post** to add a separate card or **Reply** to add a card beneath an existing post. The creator can pause posting and remove any post. Contributors can remove their own posts from the browser where they published them.

## Deployment

GitHub Pages serves the static files in `dist/`. A separate Cloudflare Worker with a D1 database serves the quiz rooms and shared boards. The frontend origins are allowed in `room-service/worker.mjs`. The API URL is set in the `quizpop-room-api` meta tag in `dist/quiz.html` and the `commons-board-api` meta tag in `dist/board.html`.

To deploy the room service, apply the SQL migration in `room-service/drizzle/` to D1, bind the database as `DB`, and deploy `room-service/worker.mjs`. Run `node room-service/build.mjs` to produce the Worker entrypoint used by Sites.

Custom quizzes are saved in the browser. When one is hosted, the room service stores a copy for that session. Players join with a nickname and room code.

## Quiz Library and Question Bank

Use **Home** to return to the welcome page. **Quiz Library** lists complete quizzes. Play or host the 14-question set on 《得道多助，失道寡助》, or create and save a set of your own. Older quizzes saved in this browser can be added with **Sync saved quizzes**.

**Question Bank** contains individual presets for classical Chinese and math functions. Filter by category and enter a keyword such as 定义域 or quadratic. Select questions across searches, choose **Create quiz with selected**, and edit the set before saving it into the Quiz Library.

The 24 math presets are original Chinese multiple-choice exercises based on topics and exercise types in OpenStax's *Algebra and Trigonometry 2e*. See the [functions review](https://openstax.org/books/algebra-and-trigonometry-2e/pages/3-review-exercises), [linear functions review](https://openstax.org/books/algebra-and-trigonometry-2e/pages/4-review-exercises), and [quadratic functions lesson](https://openstax.org/books/algebra-and-trigonometry-2e/pages/5-1-quadratic-functions). Links appear on the corresponding questions.

Saved sets are private to the browser that saved them. Set QUIZPOP_DB_PATH to a SQLite file before running the local server to preserve sets across restarts.
