import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      // Off on purpose. Pages are prerendered, so anything only the browser
      // knows — ?q=, whether there is a hover — has to be read after hydration
      // and set from an effect. That is the case this rule flags here.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  { ignores: ['.next/**', 'node_modules/**', '.omc/**'] },
];

export default config;
