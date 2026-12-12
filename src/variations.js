// Original control polygons. These are closed sculptural splines, not a
// TorusKnotGeometry/TubeGeometry or a reconstruction of the reference image.
export const VARIATIONS = {
  aperture: {
    name: '01 / Aperture', note: 'A folded double orbit with a generous opening.',
    width: 0.78, twist: 0.8, phase: 0.35, turns: 1,
    pose: [0.1, -0.32, -0.12],
    points: [[2.0,.05,.85],[1.2,1.3,.6],[-.1,1.85,.32],[-1.4,1.15,-.15],[-1.85,-.1,-.4],[-1.1,-1.5,-.15],[.4,-1.65,.35],[1.7,-.85,-.6],[1.2,.65,-.8],[.15,1.35,-.8],[-1.05,.65,-.65],[-1.25,-.65,.25],[-.25,-1.25,.85],[1.5,-.85,.85]],
  },
  petal: {
    name: '02 / Petal', note: 'One open, three-fold loop with a quieter silhouette.',
    width: 1.0, twist: 1.15, phase: 1.4, turns: 1,
    pose: [0.25, -0.16, 0.12],
    points: [[1.7,0,.2],[1.2,1.2,.5],[.1,1.9,.15],[-1.1,1.3,-.5],[-1.8,.3,-.25],[-1.4,-.8,.4],[-.5,-1.6,.55],[.65,-1.5,-.35],[1.6,-.8,-.45]],
  },
  orbit: {
    name: '03 / Orbit', note: 'Two elongated loops passing over and under one another.',
    width: 0.68, twist: 0.55, phase: 2.1, turns: 1,
    pose: [0.18, 0.16, -0.25],
    points: [[2.05,.1,.3],[1.5,1.05,.6],[.2,1.45,.65],[-1.4,1.0,.35],[-2.05,-.15,-.15],[-1.3,-1.15,-.65],[.2,-1.45,-.55],[1.5,-.9,-.25],[1.65,.2,-.75],[.65,1.05,-.7],[-.65,.9,-.45],[-1.45,-.15,.7],[-.65,-1.05,.65],[1.25,-.85,.65]],
  },
};
