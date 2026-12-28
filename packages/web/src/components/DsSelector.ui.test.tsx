import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { DsDivision } from '../types';
import * as api from '../api';
import DsSelector from './DsSelector';

vi.mock('../api', () => ({
  listDistricts: vi.fn(),
  listDsDivisions: vi.fn(),
  listProvinces: vi.fn(),
}));

const divisions: DsDivision[] = [
  {
    id: 'ds_galle',
    official_code: '3103',
    district_id: 'district_galle',
    name_en: 'Galle Four Gravets',
    name_si: null,
    name_ta: null,
    centroid_lat: 6.03,
    centroid_lng: 80.22,
  },
  {
    id: 'ds_colombo',
    official_code: '1103',
    district_id: 'district_colombo',
    name_en: 'Colombo',
    name_si: null,
    name_ta: null,
    centroid_lat: 6.93,
    centroid_lng: 79.85,
  },
];

const geometry = {
  bounds: { minLng: 79, minLat: 5, maxLng: 82, maxLat: 10 },
  features: [
    {
      id: 'ds_galle',
      name_en: 'Galle Four Gravets',
      district_id: 'district_galle',
      district_name: 'Galle',
      centroid_lat: 6.03,
      centroid_lng: 80.22,
      rings: [
        [
          [80.1, 5.9],
          [80.3, 5.9],
          [80.3, 6.1],
          [80.1, 6.1],
          [80.1, 5.9],
        ],
      ],
    },
  ],
};

class TestPointerEvent extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly isPrimary: boolean;

  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
    this.pointerType = init.pointerType ?? '';
    this.isPrimary = init.isPrimary ?? false;
  }
}

function SelectorHarness() {
  const [value, setValue] = useState<{ ds_ids: string[] }>({ ds_ids: [] });
  return (
    <DsSelector
      mode="marketplace"
      value={value}
      onChange={(nextValue) => setValue({ ds_ids: nextValue.ds_ids ?? [] })}
    />
  );
}

beforeEach(() => {
  vi.stubGlobal('PointerEvent', TestPointerEvent);
  vi.mocked(api.listDsDivisions).mockImplementation(async (query) => {
    const normalized = query?.trim().toLocaleLowerCase();
    const data = normalized
      ? divisions.filter((division) => division.name_en.toLocaleLowerCase().includes(normalized))
      : divisions;
    return {
      data,
      meta: { page: 1, page_size: data.length, total: data.length, has_next: false },
    };
  });
  vi.mocked(api.listProvinces).mockResolvedValue({
    data: [],
    meta: { page: 1, page_size: 0, total: 0, has_next: false },
  });
  vi.mocked(api.listDistricts).mockResolvedValue({
    data: [],
    meta: { page: 1, page_size: 0, total: 0, has_next: false },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(geometry), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.style.overflow = '';
});

test('location dialog contains focus, isolates its background, and restores its trigger', async () => {
  const { container } = render(<SelectorHarness />);
  const trigger = screen.getByRole('button', { name: /filter by location/i });
  trigger.focus();

  fireEvent.click(trigger);

  const dialog = await screen.findByRole('dialog', { name: /choose locations/i });
  const search = within(dialog).getByRole('searchbox', { name: /search ds divisions/i });
  const close = within(dialog).getByRole('button', { name: /close location selector/i });
  const confirm = within(dialog).getByRole('button', { name: /confirm selection/i });

  await waitFor(() => expect(search).toHaveFocus());
  expect(container).toHaveAttribute('inert');
  expect(container).toHaveAttribute('aria-hidden', 'true');
  expect(document.body.style.overflow).toBe('hidden');

  confirm.focus();
  fireEvent.keyDown(confirm, { key: 'Tab' });
  expect(close).toHaveFocus();

  close.focus();
  fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
  expect(confirm).toHaveFocus();

  fireEvent.keyDown(search, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await waitFor(() => expect(trigger).toHaveFocus());
  expect(container).not.toHaveAttribute('inert');
  expect(container).not.toHaveAttribute('aria-hidden');
  expect(document.body.style.overflow).toBe('');
});

test('typing a DS name opens a keyboard-selectable list fallback', async () => {
  render(<SelectorHarness />);
  fireEvent.click(screen.getByRole('button', { name: /filter by location/i }));

  const dialog = await screen.findByRole('dialog', { name: /choose locations/i });
  const mapView = within(dialog).getByRole('button', { name: /^map$/i });
  const listView = within(dialog).getByRole('button', { name: /^list$/i });
  expect(mapView).toHaveAttribute('aria-pressed', 'true');
  expect(listView).toHaveAttribute('aria-pressed', 'false');

  fireEvent.change(within(dialog).getByRole('searchbox', { name: /search ds divisions/i }), {
    target: { value: 'Galle' },
  });

  await waitFor(() => expect(listView).toHaveAttribute('aria-pressed', 'true'));
  const option = await within(dialog).findByRole('button', { name: /galle four gravets/i });
  expect(option).toHaveAttribute('aria-pressed', 'false');

  fireEvent.click(option);
  expect(option).toHaveAttribute('aria-pressed', 'true');
  expect(within(dialog).getByText(/selected: 1 ds division/i)).toBeInTheDocument();
});

test('touch dragging pans the map without selecting the polygon underneath', async () => {
  render(<SelectorHarness />);
  fireEvent.click(screen.getByRole('button', { name: /filter by location/i }));

  const dialog = await screen.findByRole('dialog', { name: /choose locations/i });
  const map = within(dialog).getByRole('img', { name: /sri lanka ds division map/i });
  const polygon = await within(dialog).findByTestId('map-polygon-ds_galle');
  vi.spyOn(map, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 240,
    bottom: 360,
    width: 240,
    height: 360,
    toJSON: () => ({}),
  });
  const setPointerCapture = vi.fn();
  Object.defineProperty(map, 'setPointerCapture', {
    configurable: true,
    value: setPointerCapture,
  });

  const initialViewBox = map.getAttribute('viewBox');
  fireEvent.click(within(dialog).getByRole('button', { name: /zoom in/i }));
  await waitFor(() => expect(map.getAttribute('viewBox')).not.toBe(initialViewBox));
  const zoomedViewBox = map.getAttribute('viewBox');

  fireEvent.pointerDown(polygon, {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    button: 0,
    clientX: 120,
    clientY: 180,
  });
  expect(setPointerCapture).not.toHaveBeenCalled();
  fireEvent.pointerMove(map, {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    clientX: 160,
    clientY: 200,
  });
  expect(setPointerCapture).toHaveBeenCalledWith(1);
  fireEvent.lostPointerCapture(map, {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    clientX: 160,
    clientY: 200,
  });
  fireEvent.click(polygon);

  expect(map.getAttribute('viewBox')).not.toBe(zoomedViewBox);
  expect(within(dialog).getByText(/selected: 0 ds divisions/i)).toBeInTheDocument();
});

test('two-finger touch gestures pinch-zoom the map while taps still select divisions', async () => {
  render(<SelectorHarness />);
  fireEvent.click(screen.getByRole('button', { name: /filter by location/i }));

  const dialog = await screen.findByRole('dialog', { name: /choose locations/i });
  const map = within(dialog).getByRole('img', { name: /sri lanka ds division map/i });
  const polygon = await within(dialog).findByTestId('map-polygon-ds_galle');
  vi.spyOn(map, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 240,
    bottom: 360,
    width: 240,
    height: 360,
    toJSON: () => ({}),
  });

  const initialWidth = Number(map.getAttribute('viewBox')?.split(' ')[2]);
  fireEvent.pointerDown(map, {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    button: 0,
    clientX: 80,
    clientY: 180,
  });
  fireEvent.pointerDown(map, {
    pointerId: 2,
    pointerType: 'touch',
    isPrimary: false,
    button: 0,
    clientX: 160,
    clientY: 180,
  });
  fireEvent.pointerMove(map, {
    pointerId: 2,
    pointerType: 'touch',
    isPrimary: false,
    clientX: 220,
    clientY: 180,
  });

  const pinchedWidth = Number(map.getAttribute('viewBox')?.split(' ')[2]);
  expect(pinchedWidth).toBeLessThan(initialWidth);

  const pinchedViewBox = map.getAttribute('viewBox');
  fireEvent.pointerMove(map, {
    pointerId: 2,
    pointerType: 'touch',
    isPrimary: false,
    clientX: 80,
    clientY: 180,
  });
  expect(map.getAttribute('viewBox')).toBe(pinchedViewBox);

  fireEvent.pointerUp(map, { pointerId: 2, pointerType: 'touch' });
  fireEvent.pointerUp(map, { pointerId: 1, pointerType: 'touch' });

  fireEvent.pointerDown(polygon, {
    pointerId: 3,
    pointerType: 'touch',
    isPrimary: true,
    button: 0,
    clientX: 120,
    clientY: 180,
  });
  fireEvent.pointerUp(polygon, {
    pointerId: 3,
    pointerType: 'touch',
    isPrimary: true,
    clientX: 120,
    clientY: 180,
  });
  fireEvent.click(polygon);

  expect(within(dialog).getByText(/selected: 1 ds division/i)).toBeInTheDocument();
});
