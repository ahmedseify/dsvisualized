# DS Visualized

A browser-based data structures lab built with React, TypeScript, Vite, Tailwind CSS, Framer Motion, SVG, Lucide React and Zustand. The app includes local Inter and JetBrains Mono fonts. It needs no account, external service or application server.

## Run locally

Use Node.js 22.12 or later on the 22.x line, or Node.js 24 or later, with npm. From the project directory run

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. The first lesson is Introduction to Arrays under Arrays & Templates. Click the logo to return to it.

## Use the lab

1. Open **Guide** for a definition, analogy, implementation details and a common mistake. Pick another lesson from the course outline. The filter button beside the current lesson lists its operations.
2. Choose an operation and enter the arguments. The diagram previews the input. **Run** starts the operation. **Play** continues a paused trace. Drag the timeline or use the step buttons to inspect individual changes. A successful operation changes the working structure once, on reaching its last step.
3. Use **C++ Code** to switch between the operation and a complete C++17 program with the current example. Copy either view. In **Memory**, hover over a pointer or focus it with the keyboard to find its target. **Complexity** shows analytical bounds and live counters.
4. Open **Playground** to edit starting data, generate a random example, clear, restore or switch on predictions. Use **Create** to animate building a structure. **Edit data** replaces the starting example immediately and starts a new undo history. Blank starting values give an empty structure. For a priority queue enter pairs such as `10@2, 20@1, 30@2` in arrival order.
5. **Compare** runs two traces on one timeline. The shorter trace holds its final frame while the other finishes. **Practice** offers six live challenges and a stack prediction quiz. **Operation history** replays earlier attempts without changing the current example.

### Keyboard

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right | Step backward / forward |
| R | Replay from the first step |
| F | Toggle fullscreen visualization |
| Ctrl + K | Find lessons or operations |
| Escape | Close a dialog or sidebar, or exit fullscreen |
| Ctrl + Z / Ctrl + Y | Undo / redo an operation |

Text and select controls retain their normal keyboard behavior. The timeline also accepts the native range input keys. In browsers without fullscreen support, focus mode still expands the canvas to the app window.

## Lesson coverage

- Static and dynamically resized arrays, contiguous storage, indexing, shifts, linear search, and function and class templates with `int`, `float`, `double`, `char` and `string`.
- Singly, doubly, circular singly and circular doubly linked lists. Follow node allocation, link changes, reversal, detachment and release.
- Bounded array stacks and linked stacks, including LIFO queries, overflow and underflow.
- Simple linear queues, circular queues with synchronized array and ring views, and stable sorted priority queues with changeable priority direction.
- Binary trees, recursive traversals, breadth-first and depth-first search, binary search trees (BSTs), insertion, deletion, clearing, height, degree, node count and leaf count.

- Undirected, directed and weighted graphs, adjacency matrices and linked lists, editing, vertex degree, neighbor queries, edge counts, reachability, BFS and DFS.

### Graphs from Lecture 7

The Graphs chapter uses the five vertices from slides 24–26. **Undirected Graph** (`#/graph`) stores both directions. **Directed Graph** (`#/digraph`) follows arrows. **Weighted Graph** (`#/weighted`) adds positive integer costs. **Adjacency Lists** (`#/adjacency`) starts with the print operation. Open **Memory** to compare both representations at any step.

In **Create** or **Playground → Edit data**, list single-letter or digit labels, then endpoint pairs. Use up to 16 distinct vertices and 64 edges. For example, `A, B, C, D, AB, BC` leaves D isolated. For the weighted matrix on slide 26, use `A, B, C, D, E, AB:4, BC:2, BD:1, CE:8, DA:5, ED:10`. Weights range from 1 to 999. An empty field creates an empty graph.

Loops count twice toward degree. Parallel edges are separate records. Delete edge removes the first match. Unweighted matrix entries count connections and weighted entries show the lowest cost for each ordered pair. Zero means no edge. BFS and DFS visit only reachable vertices in list order. Reachability uses BFS to find a path with the fewest edges regardless of cost.

### Trees from Lecture 6

- **Binary Tree** (`#/binary`) takes comma-separated values in level order. Try `1, null, 2, 3` to put 2 on the right of 1 and 3 on the left of 2. Only present nodes take children. Insert fills the first open position. Delete replaces the first match with the deepest rightmost value and releases that last node.
- **Tree Traversals** (`#/traversals`) opens the lettered example from slides 37–43. Numbered badges show visit order. Compare pre-order, in-order, post-order and level-order. Dashed rings mark queued nodes. Depth and height count edges, so a leaf has height 0. The empty tree returns −1 for height.
- **Binary Search Tree** (`#/bst`) inserts unique keys in the supplied order. Try `43, 10, 79, 90, 12, 54, 11, 9, 50` from slide 50. Delete a leaf, promote an only child or replace a two-child node with its in-order successor. Editing a BST shows a level-order sequence that recreates its current shape.

All three lessons accept up to 16 integer or printable ASCII character keys. Commas separate entries. Use **Fit to screen** for a complete view of large trees. Use **Memory** to follow the root and child pointers.

### Simulation and storage

Addresses, type widths and the call stack are teaching models. Each simulated `std::string` object occupies 32 bytes. Character storage can be separate. Actual layouts vary by compiler and platform. The browser generates the trace using TypeScript and displays C++17 for study. It does not run a native compiler.

The visualizer accepts up to 16 starting items and manual capacities of 1–16. Dynamic growth can reserve a larger buffer. The display limits unbounded inputs to 16 live items. Integer entries use the signed 32-bit range. Character examples use single printable non-space ASCII characters. String entries can contain up to 24 characters. A comma separates entries in a list. Long labels are shortened on the diagram, with the complete value available in the memory view.

Theme, speed, address visibility, sidebar state, motion preference, prediction preference and lesson completion use browser-local storage. Operations and custom data stay in the current session. The lab keeps up to 60 recent attempts and 40 undo entries. Loading a different lesson starts its own example. Historical replay and scrubbing never duplicate committed writes.

## Build and verify

```sh
npm test
npm run test:watch
npm run build
npm run preview
```

`npm test` runs Vitest once. `test:watch` is the interactive alternative. The build checks TypeScript before writing the production site to `dist/`. Serve that directory over HTTP to test the release.

For an additional cross-check, install a C++17 compiler and run

```sh
npm run test:cpp
```

This optional check uses `g++` by default. Set `CXX` to another compatible compiler executable if needed. It builds the generated examples together in isolated namespaces in a temporary directory, runs them, and compares printed results with the lesson engine. No C++ compiler is needed to build or use the site.

## Deployment

**Vercel** — Import the project, select Vite, use `npm ci` as the install command, `npm run build` as the build command and `dist` as the output directory. No environment variables are needed.

**GitHub Pages** — Push the project to a repository. Under Settings → Pages, select GitHub Actions. Configure the static-site workflow to check out the repository, set up Node.js 24, run `npm ci` and `npm run build`, upload `dist/` with the Pages artifact action and deploy the artifact to Pages. Give the deployment job the Pages write and ID token write permissions. Relative assets and hash routes such as `#/ring` also work under a repository subpath.

## Source map

| Path | Responsibility |
| --- | --- |
| `src/engine/model.ts` | Stable identities, physical slots, pointer values, trace snapshots and counters |
| `src/engine/run.ts` | Structure dispatch and seeded examples |
| `src/engine/graphs.ts`, `graphData.ts`, `graphCode.ts` | Graph traces, input and representation helpers, and C++17 generation |
| `src/engine/*Code.ts` | C++17 source generation and active line markers |
| `src/engine/arrays.ts`, `lists.ts`, `stacks.ts`, `queues.ts` | Operations, validation, costs and per-step explanations |
| `src/store.ts` | Live state, playback, history, undo/redo, settings and predictions |
| `src/lessons.ts` | Curriculum, action lists and input parsing |
| `src/visuals/` | SVG layout and motion, including point interpolation for linked edges |
| `src/components/` | Navigation, controls, inspector, dialogs and activities |
| `PROGRESS.md` | Resume notes, outstanding work and verification results |
