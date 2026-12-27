import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, meshopt, textureCompress, flatten, join, instance } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready;
const [inp,out]=process.argv.slice(2);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const doc=await io.read(inp);
await doc.transform(dedup(),prune(),weld(),
  textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024],quality:80}),
  quantize(),
  meshopt({encoder:MeshoptEncoder,level:'high'}));
await io.write(out,doc);
