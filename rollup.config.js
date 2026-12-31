import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import { terser } from 'rollup-plugin-terser';
import typescript from 'rollup-plugin-typescript2';

const tsDecl = typescript({
  useTsconfigDeclarationDir: true,
});

const tsNoDecl = typescript({
  tsconfigOverride: { compilerOptions: { declaration: false } },
});

// Type entry for ESM consumers. Node decides the module kind from the file extension.
const esmTypes = {
  name: 'esm-types',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'types/index.d.mts',
      source: "export * from './index.js';\n",
    });
  },
};

const base = [resolve(), commonjs()];

export default [
  // ESM — generates .d.ts declarations in dist/types/
  {
    input: 'src/index.ts',
    // .mjs is what Node's ESM loader needs; .esm.js stays for bundlers and existing CDN links.
    output: [
      { file: 'dist/liquid-glass.mjs', format: 'esm', sourcemap: true },
      { file: 'dist/liquid-glass.esm.js', format: 'esm', sourcemap: false },
    ],
    plugins: [...base, tsDecl, esmTypes],
  },
  // CJS — for Node / require()
  {
    input: 'src/index.ts',
    output: { file: 'dist/liquid-glass.cjs.js', format: 'cjs', exports: 'named', sourcemap: true },
    plugins: [...base, tsNoDecl],
  },
  // UMD — dev CDN / <script>
  {
    input: 'src/index.ts',
    output: {
      file: 'dist/liquid-glass.umd.js',
      format: 'umd',
      name: 'LiquidGlass',
      exports: 'named',
      sourcemap: true,
    },
    plugins: [...base, tsNoDecl],
  },
  // UMD min — production CDN
  {
    input: 'src/index.ts',
    output: {
      file: 'dist/liquid-glass.umd.min.js',
      format: 'umd',
      name: 'LiquidGlass',
      exports: 'named',
      sourcemap: false,
    },
    plugins: [...base, tsNoDecl, terser()],
  },
];
