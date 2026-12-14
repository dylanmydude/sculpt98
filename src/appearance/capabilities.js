export function appearanceCapabilities(d){
 const material=d.sculpture.material,finish=d.sculpture.finish,extensions=[];
 const p=material.params;
 if(p.clearcoat>0)extensions.push('KHR_materials_clearcoat');
 if(p.iridescence>0)extensions.push('KHR_materials_iridescence');
 if(p.transmission>0)extensions.push('KHR_materials_transmission','KHR_materials_volume','KHR_materials_ior');
 if(p.anisotropy>0||(finish.type==='brushed'&&finish.params.intensity>0))extensions.push('KHR_materials_anisotropy');
 if(p.emissiveIntensity>1)extensions.push('KHR_materials_emissive_strength');
 if(p.specularIntensity!==undefined)extensions.push('KHR_materials_specular');
 if(finish.type!=='polished'&&finish.params.intensity>0)extensions.push('KHR_texture_transform');
 const warnings=[];
 if(d.background.type==='transparent'&&d.render.bloom.enabled&&d.render.bloom.strength>.001)warnings.push('Transparent (bloom-free): bloom is suspended; opaque backgrounds restore the saved bloom setting.');
 if(material.type==='glass')warnings.push('Raster glass uses configured optical thickness; no caustics or physically exact nested/intersecting refraction. Transparent glass cannot refract a future page backdrop.');
 if(material.type==='copper')warnings.push('Patina uses 256 px UV maps. Chart seams and changes of scale may show.');
 if(material.type==='holographic')warnings.push('View-dependent diffraction requires the shared runtime. GLB/glTF can retain only the physical base and finish.');
 if(finish.type!=='polished')warnings.push('UV finish: chart seams, scale changes and directional discontinuities may be visible. No silhouette displacement.');
 const reasons=['Rectangular studio lights and PMREM environment are not embedded in a model asset','Bloom, background and AgX/exposure require a companion viewer'];
 if(material.type==='legacy-film')reasons.unshift('Legacy film grading and reflection gain are custom shader effects');
 if(material.type==='holographic')reasons.unshift('Custom diffraction shading has no glTF equivalent. Physical substrate and UV finish only.');
 if(d.render.mode!=='lit')reasons.push('Diagnostic mode is presentation state; asset export uses the saved base material');
 const portable=!['legacy-film','holographic'].includes(material.type);
 return {warnings,material:{type:material.type,version:1,portable,extensions},finish:{type:finish.type,representation:finish.type==='polished'?'physical-fields':'baked-256px-uv-normal-roughness',seamlessAcrossCharts:false},gltf:{supported:false,meshMaterialSupported:portable,reasons},transparent:{bloom:'explicit-bloom-free-mode',glass:'captured-scene-only'}};
}
