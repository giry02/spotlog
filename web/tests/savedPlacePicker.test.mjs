import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import * as interestCollections from '../src/interestCollectionStore.ts';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(new URL('../src/SavedPlacePicker.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

const children = value => Array.isArray(value) ? value.flatMap(children) : value?.props ? [value, ...children(value.props.children)] : [];
const text = value => Array.isArray(value) ? value.map(text).join('') : value?.props ? text(value.props.children) : String(value ?? '');
const place = (id, kind, name, area) => ({ id, kind, name, area, address: area });

function picker(places, visiblePlaces = places) {
  const jsx = (type, props) => ({ type, props });
  const state = [];
  const used = [];
  let cursor = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], update => { state[index] = typeof update === 'function' ? update(state[index]) : update; }];
    },
  };
  const dependencies = {
    'react': hooks,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'lucide-react': new Proxy({}, { get: (_, name) => name }),
    './BottomSheet': { BottomSheet: 'BottomSheet' },
    './interestCollectionStore': interestCollections,
    './PhotoPlaceCard': { getPlacePhotos: place => place.photos ?? [] },
    './saved-place-use.css': {},
  };
  const module = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${compiled}\n})`)(name => {
    assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
    return dependencies[name];
  }, module, module.exports);
  const render = () => {
    cursor = 0;
    return children(module.exports.default({ places, visiblePlaces, onClose() {}, onUse: items => used.push(...items) }));
  };
  return {
    used,
    groups: () => render().filter(node => node.type === 'section').map(node => node.props['aria-label']),
    rows: () => render().filter(node => node.type === 'label' && node.props.className === 'saved-use-picker-place'),
    chooseRegion(value) {
      render().find(node => node.type === 'select').props.onChange({ currentTarget: { value } });
    },
    chooseKind(label) {
      const filter = this.button(label);
      assert.ok(filter, `${label} should be shown as a filter`);
      filter.props.onClick();
    },
    toggle(name, checked) {
      const row = this.rows().find(node => text(node.props.children[1]).endsWith(name));
      assert.ok(row, `${name} should be visible`);
      row.props.children[2].props.onChange({ currentTarget: { checked } });
    },
    button(label) { return render().find(node => node.type === 'button' && text(node).trim() === label); },
  };
}

test('groups saved places by type, intersects with region and preserves picks when filters hide them', () => {
  const food = place('food', 'FOOD', '가야 식당', '부산 해운대');
  const landmark = place('spot', 'LANDMARK', '해운대', '부산광역시 해운대구');
  const cafe = place('cafe', 'CAFE', '차 한잔', '경기 수원');
  const view = picker([cafe, food, landmark]);
  assert.deepEqual(view.groups(), ['랜드마크', '음식점', '카페']);
  assert.equal(view.button('장소를 선택해 주세요').props.disabled, true);
  view.chooseRegion('부산');
  assert.deepEqual(view.groups(), ['랜드마크', '음식점']);
  view.chooseKind('음식점');
  view.toggle(food.name, true);
  view.chooseRegion('경기');
  assert.deepEqual(view.groups(), []);
  assert.ok(view.button('필터 초기화'));
  view.chooseKind('카페');
  view.toggle(cafe.name, true);
  view.button('선택한 장소 2곳').props.onClick();
  assert.deepEqual(view.groups(), ['음식점', '카페']);
  assert.ok(view.rows().every(row => row.props.children[2].props.checked));
  view.button('2곳 사용하기').props.onClick();
  assert.deepEqual(view.used.map(item => item.id), ['food', 'cafe']);
});

test('each row displays its kind and receives the first identified photo or a matching category fallback', () => {
  const realPhoto = { image: '/hwaseong.jpg', objectPosition: '50% 45%' };
  const land = { ...place('land', 'LANDMARK', '수원화성', '경기 수원'), photos: [realPhoto] };
  const food = { ...place('food', 'FOOD', '가야 식당', '부산 수영'), image: '/unrelated-cover.jpg' };
  const [landRow, foodRow] = picker([land, food]).rows();
  assert.equal(landRow.props.children[0].props.photo, realPhoto);
  assert.match(text(landRow.props.children[1]), /^랜드마크·경기 수원수원화성$/);
  assert.equal(foodRow.props.children[0].props.kind, 'FOOD');
  assert.equal(foodRow.props.children[0].props.photo, undefined);
  assert.match(text(foodRow.props.children[1]), /^음식점·부산 수영가야 식당$/);
});

test('opens within the active saved scope and lets people add places from the rest of the library', () => {
  const nearby = place('nearby', 'LANDMARK', '해운대', '부산 해운대');
  const elsewhere = place('elsewhere', 'STAY', '하룻밤', '경기 수원');
  const view = picker([nearby, elsewhere], [nearby]);
  assert.deepEqual(view.groups(), ['랜드마크']);
  view.toggle(nearby.name, true);
  view.button('보관함 전체에서 고르기').props.onClick();
  assert.deepEqual(view.groups(), ['랜드마크', '숙소']);
  view.toggle(elsewhere.name, true);
  view.button('현재 목록만 보기').props.onClick();
  assert.deepEqual(view.groups(), ['랜드마크']);
  view.button('2곳 사용하기').props.onClick();
  assert.deepEqual(view.used.map(item => item.id), ['nearby', 'elsewhere']);
});
