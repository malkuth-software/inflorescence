# Inflorescence

A browser-grown wallpaper garden. Drag to explore or use the arrow keys. Right-click or long-press a tile to collect its standalone SVG or a 3,204-pixel PNG. Enter selects the tile in the middle of the window. Click a tile to highlight it in gold. Click the glowing flower to prepare a seamless repeat. Save while viewing it to keep that arrangement. Pan or zoom in the preview. Click the flower again to restore the previous view with the tile marked, or click the canvas to return and clear the mark. With no mark, the flower takes you home. The grid control changes magnification and toggles the boundary overlay.

## How the garden works

A tile has two integer coordinates. The address goes into the URL fragment when you copy a link. The camera keeps a small pixel offset relative to an arbitrary-precision origin. The same address produces the same artwork regardless of the route taken.

The live garden is assembled from overlapping, independently seeded populations. A branch can cross a grid line in any direction. Each square receives the overhanging stems, leaves and flowers of its eight neighbours. They are assembled in the same spatial order on both sides. No border flower, row pattern or fixed attachment schedule is copied from one seam to the next.

Saving directly from the garden keeps all selected growth. Its outermost neighbours change to the opposite side of the selection, so its fringe can look different from the live view. Internal joins do not change.

The flower opens a separate self-repeat view. Its worker redistributes connected plants and compatible blades, gives conspicuous blooms counterparts and grows short leafy shoots across connected openings. It checks for nearly straight runs of matching blooms at every angle, including across seams. The last pass exchanges front-facing flower materials at similar sizes while retaining the positions and number of flowers. Both downloads in this view use the same SVG geometry as the preview. The print still repeats exactly. Browsers can pick slightly different shoots because growth uses the rendered canopy. Save the SVG to retain an exact arrangement.

The WebAssembly kernel builds a 128-square locally anisotropic cellular field from 256 jittered sites, convolves the field and tracks stems, occupied space and flower clearance. The worker integrates variable-stiffness shoots and relaxes their interiors. It alternates child leaf nodes, permits pairs along the main arms, checks fork proximity and carries a reduced occupancy field across three planes per depth group. Flower reservations persist within each three-plane population. Deeper populations have their own light and wood fields. Soft projected cover from above biases their starting positions toward the openings. This allows flowers to show through without treating an overhead blossom as a full-depth obstacle. Occlusion is intentional. The browser algorithm is an approximation of the offline Bay solver. Growth is bounded and not every plane needs to emit a shoot.

Each SVG contains the scene graph, including the dark understory. The opening word follows the centerlines of Great Vibes lettering. Each stem is a ribbon path. A local SVG filter maps the word’s leaves to gold while preserving vein relief. Bay's precomputed pigment and vein studies are transparent PNG materials embedded in SVG definitions and reused by reference at independent positions, rotations and scales. The SVG is self-contained but its textures have finite resolution. During movement the browser reuses a decoded texture atlas and draws the twelve planes in a worker when offscreen canvas filters are available. The opening lettering and fallback previews use SVG. The print atlas loads on demand. Once the view settles above preview resolution it renders the visible SVG geometry at device resolution, using higher-resolution materials.

## Size and scale

Zoom controls the view. Tile size controls which squares make up a single repeat. A 2 × 2 print contains four independently solved sections and a 3 × 3 contains nine. At 3,204 pixels per side per section, the largest PNG is 9,612 pixels square. The encoder compresses scanline bands to avoid allocating a canvas at that full size. The SVG embeds the materials once and places every section in its own viewport.

Shared links use #x,y/n for an n-by-n print and #x,y/n/repeat for the flower preview. A link without the size uses the original layout generator. This retains existing shared addresses when the layout changes.

## Build

The checked-in site is ready for static hosting at a project subpath. No install is needed. To build from a clean checkout use a Clang toolchain with wasm32 support and wasm-ld on PATH, plus Node.js.

    sh tools/build.sh
    node tools/pack.mjs
    node tools/check.mjs
    node tools/test-repeat.mjs
    node tools/offline.mjs

Set CXX to the path to clang++ if necessary. Rebuild bundle.js after changing the worker, garden, art, letters or field kernel. The preview and close-up materials are in materials.js and detail.js. After replacing detail.js, regenerate moments.js and coverage.js with python3 tools/measure_ink.py and python3 tools/coverage.py before packing. This optional step uses Pillow and NumPy. The source typeface for the climbing script is Great Vibes, distributed under the SIL Open Font License in great-vibes-OFL.txt.

Run `node tools/benchmark.mjs` for worker timings. Supply a trusted previous build directory as the argument to check that the same views and repeats produce identical SVG bodies.
