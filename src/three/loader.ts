/**
 * Načtení .glb. Loader a dekodér Meshopt se stahují až tady (dynamický import),
 * takže stránka bez modelu je vůbec nenačte. Draco dekodér nepřibalujeme – modely
 * komprimujte Meshoptem (viz docs/3d-modely.md); Draco soubor skončí chybou → zástupný objekt.
 */
import type { Object3D } from 'three';
import type { LoadedModel } from './types';

export async function loadModel(url: string): Promise<LoadedModel> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);

  // světla a kamery z exportu ignorujeme – scénu svítí společné studio
  const strip: Object3D[] = [];
  gltf.scene.traverse((obj) => {
    const o = obj as Object3D & { isLight?: boolean; isCamera?: boolean };
    if (o.isLight || o.isCamera) strip.push(obj);
  });
  strip.forEach((obj) => obj.removeFromParent());

  return { scene: gltf.scene, animations: gltf.animations };
}
