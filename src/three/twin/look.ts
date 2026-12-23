/**
 * Vzhled dvojníka: světla, odlesky a úpravy materiálů. Všechno je napsané pro tento web.
 *
 * Teplé boční světlo zprava jako na renderu v úvodu, tmavá stínová strana (schová
 * zjednodušení modelu) a zezadu modrá obrysová linka v barvě webu.
 * Kůže: levná náhrada podpovrchového rozptylu – na přechodu do stínu světlo „přeteče“ hlavně
 * v červené. Oči: hladký povrch, ve kterém se zrcadlí boční světlo. Vlasy a vousy na kartách:
 * průhlednost přes práh (bez řazení vrstev), s vyhlazením hran, kde ho prohlížeč umí.
 */
import {
  BackSide,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  type Material,
  type Object3D,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { PALETTE } from '../kit';
import { surfaceOf } from './contract';

const WARM = '#ffb27c';

/** Tmavý prostor se dvěma panely: teplý vpravo (odlesk v očích a na kůži) a modrý vlevo vzadu. */
export function createTwinEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const scene = new Scene();
  const dome = new Mesh(new SphereGeometry(20, 24, 12), new MeshBasicMaterial({ color: '#0b0d14', side: BackSide }));
  scene.add(dome);
  const meshes: Mesh[] = [dome as Mesh];
  const panel = (w: number, h: number, x: number, y: number, z: number, color: string, power: number) => {
    const mesh = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power), side: DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
    meshes.push(mesh as Mesh);
  };
  panel(6, 8, 11, 4, 8, WARM, 7);
  panel(1.6, 1.6, 4, 7, 13, '#ffffff', 10);
  panel(5, 12, -12, 2, -9, PALETTE.blue, 5);
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.02, 0.1, 60);
  pmrem.dispose();
  for (const m of meshes) {
    m.geometry.dispose();
    (m.material as Material).dispose();
  }
  return target;
}

/** @param size výška hlavy a ramen v jednotkách modelu (dosah stínu) */
export function createTwinLights(size: number, shadows: boolean): Group {
  const group = new Group();
  const key = new DirectionalLight(WARM, 3.4);
  key.position.set(2.4, 0.9, 1.5).multiplyScalar(size);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const c = key.shadow.camera;
    c.left = c.bottom = -size;
    c.right = c.top = size;
    c.near = size * 0.5;
    c.far = size * 6;
    key.shadow.normalBias = size * 0.006;
    key.shadow.radius = 5;
  }
  const rim = new DirectionalLight(PALETTE.blue, 5);
  rim.position.set(-1.8, 0.7, -1.9).multiplyScalar(size);
  const rimTop = new DirectionalLight(PALETTE.blue, 1.6);
  rimTop.position.set(1.2, 1.6, -2.2).multiplyScalar(size);
  group.add(key, rim, rimTop, new HemisphereLight('#3a4a6b', '#120c0a', 0.35));
  return group;
}

/**
 * Přídavek k difúznímu světlu: rozdíl mezi „obaleným“ a obyčejným úhlem dopadu, pro každou
 * barvu jinak široký. Na plně osvětlené ani odvrácené ploše nedělá nic.
 */
const SKIN_BLEED = /* glsl */ `
#include <lights_fragment_end>
#if ( NUM_DIR_LIGHTS > 0 )
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		{
			float twinNL = dot( geometryNormal, directionalLights[ i ].direction );
			vec3 twinWrap = vec3( 0.40, 0.15, 0.07 );
			vec3 twinBleed = max( ( twinNL + twinWrap ) / ( 1.0 + twinWrap ), 0.0 ) - vec3( max( twinNL, 0.0 ) );
			reflectedLight.directDiffuse += max( twinBleed, 0.0 ) * directionalLights[ i ].color * BRDF_Lambert( material.diffuseContribution );
		}
	}
	#pragma unroll_loop_end
#endif
`;

export function applyLook(model: Object3D, shadows: boolean): void {
  const done = new Set<Material>();
  model.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    // kosti a tvary hýbou vrcholy; obálka spočítaná v klidu by mohla hlavu oříznout
    mesh.frustumCulled = false;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const kinds = list.map((m) => surfaceOf(m.name));
    mesh.castShadow = shadows && !kinds.includes('eye');
    mesh.receiveShadow = shadows;
    list.forEach((m, i) => {
      if (done.has(m) || !(m instanceof MeshStandardMaterial)) return;
      done.add(m);
      if (kinds[i] === 'skin') {
        m.metalness = 0;
        m.envMapIntensity = 0.7;
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', SKIN_BLEED);
        };
        m.customProgramCacheKey = () => 'twin-skin';
      } else if (kinds[i] === 'eye') {
        m.metalness = 0;
        m.metalnessMap = null;
        m.roughness = 0.06;
        m.roughnessMap = null;
        m.envMapIntensity = 1.5;
        if (m.transparent) m.depthWrite = false;
      } else if (kinds[i] === 'hair') {
        m.metalness = 0;
        m.envMapIntensity = 0.5;
        // karty mají alfu v textuře; vousy a vlasy zapečené do kůže alfu nemají a zůstanou plné
        if (m.transparent || m.alphaTest > 0) {
          m.transparent = false;
          m.depthWrite = true;
          m.alphaTest = 0.4;
          m.alphaToCoverage = true;
          m.side = DoubleSide;
        }
      }
      m.needsUpdate = true;
    });
  });
}
