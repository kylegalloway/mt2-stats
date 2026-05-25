// Mirror of packages/server/src/reference/classes.json
export interface ClassRef {
  class_id: string;
  name: string;
  type: 'class' | 'pyre';
}

export const CLASSES: ClassRef[] = [
  { class_id: '5be08e27-c1e6-4b9d-b506-e4781e111dc8', name: 'Banished',            type: 'class' },
  { class_id: 'ab9c9f6f-2543-4ca5-b7e5-e2eb125445b8', name: 'Pyreborn',            type: 'class' },
  { class_id: '0df83271-5359-48df-9365-e73b7b2d0130', name: 'Luna Coven',           type: 'class' },
  { class_id: '3c98c8eb-fc7c-4b35-925e-6b5ab0f69896', name: 'Underlegion',          type: 'class' },
  { class_id: '9aaf1009-3fbe-4ac5-9f99-a3a702ff7f27', name: 'Lazarus League',       type: 'class' },
  { class_id: '9d1f0ee1-3e81-4b65-8438-aecd6db91929', name: 'Railforged',           type: 'class' },
  { class_id: 'c595c344-d323-4cf1-9ad6-41edc2aebbd0', name: 'Hellhorned',           type: 'class' },
  { class_id: 'fd119fcf-c2cf-469e-8a5a-e9b0f265560d', name: 'Awoken',              type: 'class' },
  { class_id: '9317cf9a-04ec-49da-be29-0e4ed61eb8ba', name: 'Stygian Guard',        type: 'class' },
  { class_id: '4fe56363-b1d9-46b7-9a09-bd2df1a5329f', name: 'Umbra',               type: 'class' },
  { class_id: 'fda62ada-520e-42f3-aa88-e4a78549c4a2', name: 'Melting Remnant',      type: 'class' },
  { class_id: '46ae87db-d92e-4fcb-a3bc-67c723d7bebd', name: 'Wurmkin',              type: 'class' },
  { class_id: 'e9dc7827-5178-4189-9849-3d4e8cc1f093', name: 'Proto Heartcage',      type: 'pyre' },
  { class_id: '707491d7-0dde-4670-b129-d0356c641829', name: 'Heart of the Pact',    type: 'pyre' },
  { class_id: '59c7dc06-d355-47c6-b1f9-5a54341d54ee', name: "Wyngh's Spirit",       type: 'pyre' },
  { class_id: 'de172717-46cc-4df9-909a-77b29d2c9d50', name: "Herzal's Horde",       type: 'pyre' },
  { class_id: '8ae001f4-bab2-4c48-b2fb-f0f656e2bae3', name: "Malicka's Shifting Pyre", type: 'pyre' },
  { class_id: 'e713df73-c8e7-4866-87d5-6249a1f7fc26', name: "Lifemother's Pyre",    type: 'pyre' },
  { class_id: '69d7a5ad-8d6e-4fa6-897f-e152931a009a', name: "Aquath's Reservation", type: 'pyre' },
  { class_id: 'c2636669-3937-40a2-8cdc-278e4ff76d87', name: "Bogwurm's Growth",     type: 'pyre' },
  { class_id: '6cccb808-8af1-4ca9-b7ba-7ffafb06abc4', name: "Fyrha's Greed",        type: 'pyre' },
  { class_id: '0ff61363-ab58-4873-9a26-18db51eacd46', name: 'Echo of the Time Father', type: 'pyre' },
  { class_id: '8a2c1770-3e45-46e3-a969-c876c1012be4', name: 'Pyre of Savagery',     type: 'pyre' },
  { class_id: '67334210-4b49-4e71-8cbe-2479aada2407', name: 'Pyre of Dominion',     type: 'pyre' },
  { class_id: 'cd00b31d-d15a-4871-ae5f-6d9451f121f8', name: 'Pyre of Entropy',      type: 'pyre' },
];

export const PLAYABLE_CLASSES = CLASSES.filter((c) => c.type === 'class');
export const PYRE_CHARACTERS  = CLASSES.filter((c) => c.type === 'pyre');

// Color palette per class name
export const CLASS_COLORS: Record<string, string> = {
  'Banished':         '#9b7a50',
  'Pyreborn':         '#e05830',
  'Luna Coven':       '#9b72cf',
  'Underlegion':      '#4a9970',
  'Lazarus League':   '#5ba3c9',
  'Railforged':       '#7e9bb5',
  'Hellhorned':       '#cc4444',
  'Awoken':           '#c8a030',
  'Stygian Guard':    '#5566aa',
  'Umbra':            '#8844cc',
  'Melting Remnant':  '#c06040',
  'Wurmkin':          '#447755',
};

export function classColor(name: string | null | undefined): string {
  return CLASS_COLORS[name ?? ''] ?? '#7a7890';
}
