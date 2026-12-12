// One source for control bounds, UI values and repeatable presets.
export const CONTROL_GROUPS = {
  shape: [
    ['pinch','Inner pinch / concavity',0,1,.01,.12,'Cups the broad faces into a hollow channel.'],
    ['bulge','Outer bulge / convexity',0,1,.01,.12,'Inflates the broad faces into fuller shoulders.'],
    ['roundness','Ribbon edge roundness',0,1,.01,.85,'Low values sharpen the edge; high values soften it.'],
    ['thickness','Ribbon thickness',.07,.34,.01,.14],
    ['width','Ribbon width',.45,1.15,.01,.78],
    ['twist','Twist amount',0,1.8,.05,.8],
    ['fold','Fold depth',.35,1.8,.01,1,'Separates the folds in depth.'],
    ['bias','Cross-section bias',-1,1,.01,0,'Shifts fullness toward either shoulder.'],
    ['spread','Loop spread / opening',.78,1.4,.01,1.06,'Spreads the curve without increasing ribbon width.'],
  ],
  film: [
    ['iridescence','Iridescence intensity',0,1,.01,1],
    ['filmIOR','Iridescence IOR',1,2.33,.01,1.8],
    ['filmMin','Film thickness min',0,1200,10,180,'Film thickness in nanometres.'],
    ['filmMax','Film thickness max',0,1200,10,720],
    ['saturation','Colour saturation',0,3,.05,2.05,'Artistic saturation of the thin-film reflection.'],
    ['contrast','Colour contrast',.6,1.8,.01,1.2,'Contrast of the thin-film reflection.'],
    ['tintMix','Base tint amount',0,1,.01,.22,'Zero uses neutral silver; one uses the chosen tint.'],
    ['roughness','Roughness',.08,.6,.01,.18],
    ['clearcoat','Clearcoat',0,1,.01,.65],
    ['specular','Specular intensity',0,2,.01,1,'Reflection gain, including the metallic layer.'],
  ],
  lighting: [
    ['rim','Rim light intensity',0,12,.1,4.5],
    ['environment','Environment intensity',0,2,.01,.85],
    ['environmentRotation','Environment rotation',-180,180,1,20],
    ['bloom','Bloom strength',0,.8,.01,.16],
    ['bloomThreshold','Bloom threshold',.2,3,.01,1.15],
  ],
  motion: [['speed','Scroll / rotation speed',0,1.5,.05,.6]],
};
export const CONTROLS=Object.values(CONTROL_GROUPS).flat();
export const SHAPE_KEYS=new Set(CONTROL_GROUPS.shape.map(control=>control[0]));
export const DEFAULTS={...Object.fromEntries(CONTROLS.map(([key,,,,,value])=>[key,value])),baseTint:'#9876cf'};
export const SHAPE_PRESETS={
  balanced:{pinch:.12,bulge:.12,roundness:.85,thickness:.14,fold:1,bias:0,spread:1.06},
  inflated:{pinch:0,bulge:.65,roundness:1,thickness:.2,fold:1.5,bias:.15,spread:1.25},
  hollow:{pinch:.94,bulge:.08,roundness:.7,thickness:.11,fold:1.3,bias:-.2,spread:1.16},
  folded:{pinch:.45,bulge:0,roundness:.12,thickness:.09,fold:1.7,bias:.5,spread:1.12},
};
export const MATERIAL_PRESETS={
  oil:{iridescence:1,filmIOR:1.8,filmMin:180,filmMax:720,saturation:2.05,contrast:1.2,tintMix:.22,baseTint:'#9876cf',roughness:.18,clearcoat:.65,specular:1,rim:4.5,environment:.85,environmentRotation:20,bloom:.16,bloomThreshold:1.15},
  pearl:{iridescence:.7,filmIOR:1.34,filmMin:180,filmMax:780,saturation:1,contrast:1,tintMix:.65,baseTint:'#bda9df',roughness:.26,clearcoat:.9,specular:1,rim:3,environment:1.1,environmentRotation:0,bloom:.18,bloomThreshold:1.1},
  neutral:{iridescence:0,filmIOR:1.8,filmMin:180,filmMax:720,saturation:1,contrast:1,tintMix:0,baseTint:'#9876cf',roughness:.2,clearcoat:.5,specular:1,rim:2,environment:.9,environmentRotation:20,bloom:.08,bloomThreshold:1.3},
};
