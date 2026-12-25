const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const React = require('react');
const ts = require('typescript');

function loadModule(relativePath, imports = {}) {
  const filename = path.resolve(__dirname, '..', relativePath);
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const module = { exports: {} };
  const requireModule = (name) => Object.hasOwn(imports, name) ? imports[name] : require(name);
  new Function('require', 'module', 'exports', outputText)(requireModule, module, module.exports);
  return module.exports;
}

const { indexNetwork, getNetworkPath, usesDarkNetworkLogoTile } = loadModule('src/utils/network-roadmap.ts');

const payroll = { id: 'payroll', parentId: null };
const bills = { id: 'bills', parentId: payroll.id };
const utilities = { id: 'utilities', parentId: bills.id };
const savings = { id: 'savings', parentId: bills.id };
const wallet = { id: 'wallet', parentId: bills.id };
const buffer = { id: 'buffer', parentId: utilities.id };
const otherSource = { id: 'other-source', parentId: null };
const detached = { id: 'detached', parentId: 'unavailable' };

test('opens a single source and exposes only the focused node’s direct recipients', () => {
  const roadmap = indexNetwork([payroll, bills, utilities, savings, wallet, buffer]);

  assert.deepEqual(getNetworkPath(roadmap, []), [payroll]);
  assert.deepEqual(roadmap.childrenByParent.get(payroll.id), [bills]);
  assert.deepEqual(getNetworkPath(roadmap, [payroll.id, bills.id]), [payroll, bills]);
  assert.deepEqual(roadmap.childrenByParent.get(bills.id), [utilities, savings, wallet]);
  assert.deepEqual(getNetworkPath(roadmap, [buffer.id]), [payroll, bills, utilities, buffer]);
  assert.equal(roadmap.childrenByParent.has(buffer.id), false);
});

test('shows the picker for multiple sources and keeps detached nodes selectable', () => {
  const roadmap = indexNetwork([payroll, detached, otherSource, bills]);

  assert.deepEqual(roadmap.sources, [payroll, otherSource, detached]);
  assert.deepEqual(getNetworkPath(roadmap, []), []);
  assert.deepEqual(getNetworkPath(roadmap, [detached.id]), [detached]);
  assert.deepEqual(getNetworkPath(indexNetwork([detached]), []), []);
});

test('recovers to the nearest surviving ancestor or the entry view after refresh', () => {
  const previousPath = [payroll.id, bills.id, utilities.id, buffer.id];

  assert.deepEqual(getNetworkPath(indexNetwork([payroll, bills, otherSource]), previousPath), [payroll, bills]);
  assert.deepEqual(getNetworkPath(indexNetwork([otherSource, detached]), previousPath), []);
  assert.deepEqual(getNetworkPath(indexNetwork([otherSource]), previousPath), [otherSource]);
  assert.deepEqual(getNetworkPath(indexNetwork([]), previousPath), []);
  assert.deepEqual(getNetworkPath(indexNetwork([payroll, utilities, otherSource]), previousPath), [utilities]);
});

test('rebuilds the breadcrumb after an ancestor moves and keeps the selected descendant', () => {
  const moved = { ...bills, parentId: otherSource.id };
  const roadmap = indexNetwork([payroll, otherSource, moved, utilities, buffer]);

  assert.deepEqual(getNetworkPath(roadmap, [payroll.id, bills.id, utilities.id, buffer.id]), [
    otherSource, moved, utilities, buffer,
  ]);
  assert.deepEqual(roadmap.childrenByParent.get(bills.id), [utilities]);
  assert.equal(roadmap.childrenByParent.has(payroll.id), false);
});

test('Edit Network selects the current bank and parent and saves a different bank and route', async () => {
  const bank = { id: 'bank', bankName: 'Bank A', purpose: 'Payroll' };
  const otherBank = { id: 'new-bank', bankName: 'Bank B', purpose: 'Bills' };
  const parent = { ...payroll, name: 'Payroll', percentage: 80, macroAssetId: bank.id };
  const edited = { ...bills, name: 'Bills', percentage: 20, macroAssetId: bank.id, type: null };
  const destination = { ...savings, parentId: parent.id, name: 'Savings', percentage: 30, macroAssetId: bank.id };
  const child = { ...utilities, name: 'Utilities', percentage: 10, macroAssetId: bank.id };
  const grandchild = { ...buffer, name: 'Buffer', percentage: 5, macroAssetId: bank.id };
  const effects = [];
  const state = [];
  const refs = [];
  const requests = [];
  let stateIndex = 0;
  let refIndex = 0;
  let initialized = false;
  let refreshed = false;

  const { default: Modal } = loadModule('src/components/core-network-modal.tsx', {
    react: {
      ...React,
      useEffect(effect) { if (!initialized) effects.push(effect); },
      useRef(initial) { return refs[refIndex++] ??= { current: initial }; },
      useState(initial) {
        const index = stateIndex++;
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
        return [state[index], (value) => {
          state[index] = typeof value === 'function' ? value(state[index]) : value;
        }];
      },
    },
    'react-native': Object.fromEntries(
      ['View', 'Text', 'TextInput', 'TouchableOpacity', 'ActivityIndicator', 'ScrollView']
        .map((name) => [name, name]),
    ),
    'react-native-reanimated': {
      default: { View: 'AnimatedView' }, useSharedValue: () => ({ value: 0 }), useAnimatedStyle: () => ({}),
    },
    'lucide-react-native': { ChartNetwork: 'ChartNetwork', AlertTriangle: 'AlertTriangle' },
    './flat-modal': { default: 'FlatModal' },
    'expo-haptics': { notificationAsync: async () => {}, NotificationFeedbackType: {} },
    '../store/ui-store': {
      useUIStore: () => ({
        isCoreNetworkModalOpen: true, editingCoreNetwork: edited, networkUpdateTrigger: 0,
        triggerNetworkUpdate: () => { refreshed = true; }, closeCoreNetworkModal() {},
      }),
    },
    '../store/toast-store': { useToastStore: () => ({ show() {} }) },
    '../services/api/endpoints/core-networks': {
      fetchCoreNetworks: async () => ({ ok: true, value: [parent, edited, destination, child, grandchild] }),
      updateCoreNetwork: async (id, changes) => {
        requests.push({ id, changes: JSON.parse(JSON.stringify(changes)) });
        return { ok: true };
      },
    },
    '../services/api/endpoints/macro-assets': {
      fetchMacroAssets: async () => ({ ok: true, value: [bank, otherBank] }),
    },
    '../../constants/colors': { Colors: {} },
    '../../constants/design': loadModule('constants/design.ts'),
    '../../constants/sizes': loadModule('constants/sizes.ts'),
    '../../constants/string': loadModule('constants/string.ts'),
    '../utils/uuid': { generateUUID: () => 'request-id' },
    '../utils/network-roadmap': loadModule('src/utils/network-roadmap.ts'),
  });

  function render() {
    stateIndex = 0;
    refIndex = 0;
    return Modal();
  }
  function elements(element = render()) {
    if (!React.isValidElement(element)) return [];
    return [element, ...React.Children.toArray(element.props.children).flatMap(elements)];
  }
  function button(label) {
    return elements().find(({ type, props }) => type === 'TouchableOpacity' && props.accessibilityLabel === label);
  }

  render();
  initialized = true;
  effects.forEach((effect) => effect());
  await new Promise(setImmediate);

  assert.equal(button('Bank A - Payroll')?.props.accessibilityState.selected, true);
  assert.equal(button('Bank A • Payroll')?.props.accessibilityState.selected, true);
  assert.ok(elements().some(({ props }) => props.children === 'Allocated: 30% / 80% (Avail: 50%)'));
  assert.equal(button('Bank A • Bills'), undefined);
  assert.equal(button('Bank A • Utilities'), undefined);
  assert.equal(button('Bank A • Buffer'), undefined);

  button('Bank B - Bills').props.onPress();
  button('Bank A • Savings').props.onPress();
  assert.ok(elements().some(({ props }) => props.children === 'Payroll › Savings'));
  assert.ok(elements().some(({ props }) => props.children === 'Allocated: 0% / 30% (Avail: 30%)'));

  await button('Update Node').props.onPress();
  assert.deepEqual(requests, [{ id: edited.id, changes: { macroAssetId: otherBank.id, parentId: destination.id } }]);
  assert.equal(refreshed, true);
});

test('uses dark logo tiles for white Maya and GoTyme wordmarks', () => {
  for (const bank of ['Maya', 'Maya Bank', 'GoTyme', ' GoTyme Bank ', 'Go Tyme']) {
    assert.equal(usesDarkNetworkLogoTile(bank), true, bank);
  }
  for (const bank of ['BPI', 'GCash', 'Maya Savings Club', undefined]) {
    assert.equal(usesDarkNetworkLogoTile(bank), false, bank);
  }
});

function loadNetworkNodeCard() {
  return loadModule('src/components/network-node-card.tsx', {
    'react-native': {
      Image: 'Image', Pressable: 'Pressable', Text: 'Text', View: 'View',
      TouchableOpacity: 'TouchableOpacity', StyleSheet: { create: (styles) => styles },
    },
    'lucide-react-native': { ChevronRight: 'ChevronRight', Landmark: 'Landmark' },
    '../../constants/colors': loadModule('constants/colors.ts'),
    '../utils/network-roadmap': { usesDarkNetworkLogoTile },
  }).NetworkNodeCard;
}

test('network cards keep their content inset and action targets with NativeWind', () => {
  const NetworkNodeCard = loadNetworkNodeCard();
  const node = { ...bills, name: 'Rent Vault', type: 'RENT', percentage: 0.3, balance: 2500000 };
  const actions = [];
  const card = NetworkNodeCard({
    node,
    expectedBalanceCents: null,
    onOpen: () => actions.push(['open']),
    onEdit: (editedNode) => actions.push(['edit', editedNode]),
    onDelete: (id) => actions.push(['delete', id]),
  });
  const [body, footer] = React.Children.toArray(card.props.children);
  const [edit, remove] = React.Children.toArray(footer.props.children);

  // NativeWind collects style objects before rendering. It drops style callbacks.
  const nativeWindStyle = (style) => Object.assign({}, ...[style].flat(Infinity));
  assert.ok(nativeWindStyle(body.props.style).padding >= 12, 'card content needs a visible inset');
  for (const button of [edit, remove]) {
    const style = nativeWindStyle(button.props.style);
    assert.ok(style.minHeight >= 44 && style.minWidth >= 44, 'card actions need a usable touch target');
  }

  body.props.onPress();
  edit.props.onPress();
  remove.props.onPress();
  assert.deepEqual(actions, [['open'], ['edit', node], ['delete', node.id]]);
});

test('uses only the route name as the visible card title and retains the bank name for accessibility', () => {
  const NetworkNodeCard = loadNetworkNodeCard();
  const node = { ...bills, name: 'Rent Vault', type: 'RENT', percentage: 0.3, balance: 2500000 };
  const bankName = 'Bank of the Philippine Islands';

  function textElements(element) {
    if (!React.isValidElement(element)) return [];
    if (element.type === 'Text') return [element.props];
    return React.Children.toArray(element.props.children).flatMap(textElements);
  }

  for (const asset of [{ bankName, iconUrl: 'https://example.com/bank.png' }, { bankName, iconUrl: null }, undefined]) {
    const card = NetworkNodeCard({ node, asset, expectedBalanceCents: null, onEdit() {}, onDelete() {} });
    const text = textElements(card);
    assert.ok(!text.some(({ children }) => children === bankName || children === 'Bank unavailable'));
    assert.equal(
      text.find(({ children }) => children === node.name)?.accessibilityLabel,
      `${node.name}, ${asset?.bankName ?? 'Bank unavailable'}`,
    );
  }
});

test('configures single-line fitting for all three Network card figures', () => {
  const NetworkNodeCard = loadNetworkNodeCard();
  const node = { ...bills, name: 'Rent Vault', percentage: 12.5, balance: -123456789012 };
  const card = NetworkNodeCard({ node, expectedBalanceCents: 98765432109, onEdit() {}, onDelete() {} });
  const [body] = React.Children.toArray(card.props.children);
  const figures = React.Children.toArray(body.props.children.props.children).at(-1);
  const columns = React.Children.toArray(figures.props.children);
  const [allocation, balance, expected] = columns.map((column) => React.Children.toArray(column.props.children));

  assert.equal(figures.props.style.flexDirection, 'row');
  assert.notEqual(figures.props.style.flexWrap, 'wrap');
  assert.deepEqual([allocation, balance, expected].map((column) => column.map(({ props }) => props.children)), [
    ['12.5%', 'of original inflow'],
    ['-₱1,234,567,890.12', 'Balance'],
    ['₱987,654,321.09', 'Expected balance'],
  ]);
  for (const column of columns) {
    assert.equal(column.props.style.flex, 1);
    assert.equal(column.props.style.minWidth, 0);
    for (const { props } of React.Children.toArray(column.props.children)) {
      assert.equal(props.numberOfLines, 1);
      assert.equal(props.adjustsFontSizeToFit, true);
    }
  }
});

test('an older refresh cannot reopen the focused recipient after deletion', async () => {
  const requests = [];
  const deleted = [];
  const state = [];
  const refs = [];
  let stateIndex;
  let refIndex;
  let netSalary = 4500001;
  const payrollNode = { ...payroll, percentage: 50 };
  const billsNode = { ...bills, percentage: 12.5 };

  const { default: NetworkScreen } = loadModule('app/(tabs)/network.tsx', {
    react: {
      ...React,
      useEffect() {},
      useRef(initial) {
        const index = refIndex++;
        return refs[index] ??= { current: initial };
      },
      useState(initial) {
        const index = stateIndex++;
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial;
        return [state[index], (value) => {
          state[index] = typeof value === 'function' ? value(state[index]) : value;
        }];
      },
    },
    'react-native': {
      View: 'View', Text: 'Text', ScrollView: 'ScrollView', RefreshControl: 'RefreshControl',
      ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: (styles) => styles },
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    'lucide-react-native': { ArrowDown: 'ArrowDown' },
    'expo-haptics': { notificationAsync: async () => {}, NotificationFeedbackType: {} },
    '../../constants/colors': { Colors: {} },
    '../../src/components/network-node-card': { NetworkNodeCard: 'NetworkNodeCard' },
    '../../src/services/api/endpoints/analytics': {
      getBudgetConfig: async () => ({ ok: true, value: netSalary === null ? null : { netSalary } }),
    },
    '../../src/services/api/endpoints/core-networks': {
      fetchCoreNetworks: () => new Promise((resolve) => requests.push(resolve)),
      deleteCoreNetwork: async (id) => {
        deleted.push(id);
        return { ok: true };
      },
    },
    '../../src/services/api/endpoints/macro-assets': {
      fetchMacroAssets: async () => ({ ok: true, value: [] }),
    },
    '../../src/store/auth-store': { useAuthStore: () => ({ isSessionLocked: false }) },
    '../../src/store/toast-store': { useToastStore: () => ({ show() {} }) },
    '../../src/store/ui-store': { useUIStore: () => ({ openCoreNetworkModal() {} }) },
    '../../src/utils/network-roadmap': { getNetworkPath, indexNetwork },
  });

  function render() {
    stateIndex = 0;
    refIndex = 0;
    return NetworkScreen().props.children;
  }
  function cards(element = render()) {
    if (!React.isValidElement(element)) return [];
    if (element.type === 'NetworkNodeCard') return [element.props];
    return React.Children.toArray(element.props.children).flatMap(cards);
  }

  const onRefresh = render().props.refreshControl.props.onRefresh;
  const initialLoad = onRefresh();
  requests.shift()({ ok: true, value: [payrollNode, billsNode] });
  await initialLoad;
  assert.deepEqual(cards().map(({ node }) => node.id), [payroll.id, bills.id]);
  assert.deepEqual(cards().map(({ expectedBalanceCents }) => expectedBalanceCents), [2250001, 562500]);
  cards()[1].onOpen();
  assert.deepEqual(cards().map(({ node }) => node.id), [bills.id]);

  const olderRefresh = onRefresh();
  netSalary = null;
  const deleting = cards()[0].onDelete(bills.id);
  const olderResponse = requests.shift();
  await new Promise(setImmediate);
  requests.shift()({ ok: true, value: [payrollNode] });
  await deleting;
  olderResponse({ ok: true, value: [payrollNode, billsNode] });
  await olderRefresh;

  assert.deepEqual(deleted, [bills.id]);
  assert.deepEqual(cards().map(({ node }) => node.id), [payroll.id]);
  assert.equal(cards()[0].expectedBalanceCents, null);
});
