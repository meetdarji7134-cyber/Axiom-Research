# Motion research

Axiom's landing page walks through an optimizer decision using one instrument panel. Its four bars move from a return ruler through estimated risk to separately scaled historical volatility and return. The exact values stay in HTML. In the app, the active marker travels between navigation buttons and the next heading gets a short reveal. Both use the reader's motion preference.

The reviews started from [Ethan's list](https://x.com/Ethanm876/status/2135724066581684550) and checked the projects' own documentation.

| Project | What fits Axiom |
| --- | --- |
| [affectUI](https://github.com/flohoeller/affectui) | Show real work as a sequence of readable states. Apply the pattern to inputs, weights, and replay in the notebook. |
| [Anime.js](https://animejs.com/documentation/scope/scope-parameters/mediaqueries/) | Axiom uses the official Anime.js browser bundle to transform the 10% equal-weight reference into each selected rebalance’s actual targets. The table and exact labels update immediately. |
| [Blender](https://docs.blender.org/manual/en/5.0/editors/graph_editor/fcurves/editing.html) | Set clear endpoints and ease the small move between them. Useful as a motion reference for the browser. |
| [Lottie Web](https://github.com/airbnb/lottie-web#usage) | Give each step a readable rest state. Authored animation playback fits illustrations better than changing evidence. |
| [Konva](https://konvajs.org/docs/performance/Layer_Management.html) | Separate the plotting grid from the moving bands. Keep native HTML for the numbers and buttons. |
| [Motion](https://motion.dev/docs/react-layout-animations) | Carry one selected marker between states. CSS moves Axiom's main navigation marker and the notebook's tab underline. |
| [Lume](https://docs.lume.io/guide/scene-graph/) | Keep a cutoff mark and its date visually attached. The example needs a flat chart, so no 3D scene is necessary. |
| [Manim](https://docs.manim.community/en/stable/reference/manim.animation.transform_matching_parts.TransformMatchingTex.html) | Keep the same geometry and portfolio colors while the instrument moves from estimates to outcomes. |
| [gifenc](https://github.com/mattdesl/gifenc) | A short palette and a settled final frame make flat diagrams readable. Use a static preview on GitHub and keep the real walkthrough interactive. |
| [Remotion Agent Skills](https://github.com/remotion-dev/skills) | Make step boundaries explicit. Axiom's individual steps can be reached directly with a click or key. |
| [Ola](https://github.com/franciscop/ola) | The original Ola browser code smoothly retargets the instrument bands when the reader changes steps mid-motion. |
| [Two.js](https://two.js.org/docs/group/) | Move related labels and markers as a group. The evidence reveal can stay within one browser element. |
| [Motion Canvas](https://motioncanvas.io/docs/time-events/) | Name the evidence beats. Let the reader pace the handoffs instead of tying results to a timed sequence. |
| [Shifty](https://jeremyckahn.github.io/shifty/doc/classes/Tweenable.html) | Keep tween timing out of the calculation. Rapid changes immediately show the latest stage and exact values. |
| [TweenJS](https://createjs.com/docs/tweenjs/classes/Timeline.html) | Use named stages that can be entered in any order. Scope movement to the selection indicator and evidence reveal. |

The notebook uses HTML, CSS, and the pinned [Ola 1.2.2 browser bundle](https://github.com/franciscop/ola/tree/v1.2.2) under its [MIT license](../vendor/ola/LICENSE). Validation also bundles [Anime.js 5.1.0](https://github.com/juliangarnier/anime/releases/tag/v5.1.0) for the target-weight replay. The unmodified browser bundle and [MIT license](../vendor/animejs/LICENSE.md) come from the pinned npm release, so the app can use the library offline. The notebook displays the selected rebalance's estimates and the separately dated full historical replay. Browser checks compare both with results from the synthetic optimizer, exercise key and pointer input, and check offline loading and reduced motion.
