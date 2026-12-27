# Inflorescence

A browser-grown wallpaper garden. Drag to explore or use the arrow keys. Right-click or long-press a tile to collect its standalone SVG or a 3,204-pixel PNG. Enter selects the tile in the middle of the window. The flower takes you home. The grid control changes magnification and toggles the boundary overlay.

## How the garden works

A tile has two integer coordinates. The address goes into the URL fragment when you copy a link. The camera keeps a small pixel offset relative to an arbitrary-precision origin. The same address produces the same artwork regardless of the route taken.

A vertical edge is seeded by the row alone, a horizontal edge by the column alone. This makes each pair of opposing edges interchangeable. A short connecting stem and a shaded leafy spur agree on both sides. Flowers, shoot lengths and bends use the two-dimensional seed. The two arms can have very different lives further inside their respective squares. Some dive into a bud almost immediately. Other arms continue toward open space. There are no requests for neighbouring tile data.

The WebAssembly kernel builds a 128-square locally anisotropic cellular field from 256 jittered sites, convolves the field and tracks stems, occupied space and flower clearance. The worker integrates variable-stiffness shoots and relaxes their interiors. It alternates child leaf nodes, permits pairs along the main arms, checks fork proximity and carries a reduced occupancy field across three planes per depth group. Flower reservations persist. Occlusion is intentional. The browser algorithm is an approximation of the offline Bay solver. Growth is bounded and not every plane needs to emit a shoot.

Each SVG contains the scene graph, including the dark understory. The opening word follows the centerlines of Great Vibes lettering. Each stem is a ribbon path. A local SVG filter maps the word’s leaves to gold while preserving vein relief. Bay's precomputed pigment and vein studies are transparent PNG materials embedded in SVG definitions and reused by reference at independent positions, rotations and scales. The SVG is self-contained but its textures have finite resolution. The camera uses cached SVG previews during movement. Once the view settles above preview resolution it renders the visible SVG geometry at device resolution, using higher-resolution materials. The texture maps still have a finite resolution.

## Size and scale

Zoom controls the view. Tile size controls which squares make up a single repeat. A 2 × 2 print contains four independently solved sections and a 3 × 3 contains nine. At 3,204 pixels per side per section, the largest PNG is 9,612 pixels square. The encoder compresses scanline bands to avoid allocating a canvas at that full size. The SVG embeds the materials once and places every section in its own viewport.

New shared links use #x,y/n for an n-by-n print. A link without the size uses the original layout generator. This retains existing shared addresses when the layout changes.

## Build

The checked-in site is ready for static hosting at a project subpath. No install is needed. To build from a clean checkout use a Clang toolchain with wasm32 support and wasm-ld on PATH, plus Node.js.

    sh tools/build.sh
    node tools/pack.mjs
    node tools/check.mjs

Set CXX to the path to clang++ if necessary. Rebuild bundle.js after changing the worker, garden, art, letters or field kernel. The material library is in materials.js. The source typeface for the climbing script is Great Vibes, distributed under the SIL Open Font License in great-vibes-OFL.txt.
