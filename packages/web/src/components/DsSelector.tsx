import { useState, useEffect, useCallback, useRef, useMemo, useId } from 'react';
import { createPortal } from 'react-dom';
import {
  List as ListIcon,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import type { DsDivision, Province, District } from '../types';
import { listDsDivisions, listProvinces, listDistricts } from '../api';
import { resolveDsName } from '../display';

type DsSelectorMode = 'seller_offer' | 'buyer_request' | 'transport_service' | 'marketplace';

type DsSelectorValue = {
  origin_ds_id?: string | null;
  delivery_ds_ids?: string[];
  collection_ds_ids?: string[];
  pickup_ds_ids?: string[];
  dropoff_ds_ids?: string[];
  via_ds_ids?: string[];
  ds_ids?: string[];
};

type Props = {
  mode: DsSelectorMode;
  value: DsSelectorValue;
  onChange: (nextValue: DsSelectorValue) => void;
  disabled?: boolean;
  transportPickerMode?: 'pickup' | 'dropoff' | 'via';
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  triggerId?: string;
};

const GEO_ID_TO_APP_ID: Record<string, string> = {
  ds_galle4gravets: 'ds_galle',
};

type DsGeometryFeature = {
  id: string;
  name_en: string;
  district_id: string;
  district_name: string;
  centroid_lat: number;
  centroid_lng: number;
  rings: number[][][];
};

type DsGeometryData = {
  bounds: {
    minLng: number;
    minLat: number;
    maxLng: number;
    maxLat: number;
  };
  features: DsGeometryFeature[];
};

let geometryCache: DsGeometryData | null = null;

function getAppId(geoId: string): string {
  return GEO_ID_TO_APP_ID[geoId] ?? geoId;
}

const VIEW_W = 1000;
const MIN_VIEW_W = 50;
const DRAG_THRESHOLD = 5;
type MapViewBox = { x: number; y: number; w: number; h: number };
type PointerPoint = { x: number; y: number };
type MapGesture =
  | { type: 'idle' }
  | {
      type: 'pan';
      pointerId: number;
      startPoint: PointerPoint;
      startViewBox: MapViewBox;
    }
  | {
      type: 'pinch';
      pointerIds: [number, number];
      startDistance: number;
      startMidpoint: PointerPoint;
      startViewBox: MapViewBox;
    };
const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

async function loadGeometry(): Promise<DsGeometryData> {
  if (geometryCache) return geometryCache;
  const res = await fetch('/data/sri-lanka-ds-geometry.json');
  if (!res.ok) throw new Error('Failed to load Sri Lanka DS geometry');
  geometryCache = (await res.json()) as DsGeometryData;
  return geometryCache;
}

function getViewHeight(bounds: DsGeometryData['bounds']) {
  return ((bounds.maxLat - bounds.minLat) / (bounds.maxLng - bounds.minLng)) * VIEW_W;
}

function lngToX(lng: number, bounds: DsGeometryData['bounds']) {
  return ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * VIEW_W;
}

function latToY(lat: number, bounds: DsGeometryData['bounds']) {
  return (1 - (lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * getViewHeight(bounds);
}

function ringsToPath(rings: number[][][], bounds: DsGeometryData['bounds']): string {
  return rings
    .map((ring) => {
      const pts = ring.map(
        ([lng, lat]) => `${lngToX(lng, bounds).toFixed(2)},${latToY(lat, bounds).toFixed(2)}`
      );
      return `M ${pts.join(' L ')} Z`;
    })
    .join(' ');
}

function dsFromGeoFeature(feat: DsGeometryFeature, appId: string): DsDivision {
  return {
    id: appId,
    official_code: null,
    district_id: feat.district_id,
    name_en: feat.name_en,
    name_si: null,
    name_ta: null,
    centroid_lat: feat.centroid_lat,
    centroid_lng: feat.centroid_lng,
  };
}

export default function DsSelector({
  mode,
  value,
  onChange,
  disabled,
  transportPickerMode,
  ariaDescribedBy,
  ariaInvalid,
  triggerId,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [dsList, setDsList] = useState<DsDivision[]>([]);
  const [allDsList, setAllDsList] = useState<DsDivision[]>([]);
  const [loading, setLoading] = useState(false);
  const [pickerMode, setPickerMode] = useState<string>('origin');
  const [hoveredDs, setHoveredDs] = useState<DsDivision | null>(null);
  const [levelTab, setLevelTab] = useState<'province' | 'district' | 'ds'>('ds');
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [geometry, setGeometry] = useState<DsGeometryData | null>(geometryCache);
  const [geometryLoading, setGeometryLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const titleId = `${useId()}-title`;
  const subtitleId = `${useId()}-subtitle`;

  // viewBox-based zoom & pan (zooms to a point, not origin)
  const [viewBox, setViewBox] = useState<MapViewBox>({ x: 0, y: 0, w: VIEW_W, h: 500 });
  const viewBoxRef = useRef(viewBox);
  const [isPanning, setIsPanning] = useState(false);
  const pointersRef = useRef(new Map<number, PointerPoint>());
  const gestureRef = useRef<MapGesture>({ type: 'idle' });
  const gestureMovedRef = useRef(false);
  const suppressClickRef = useRef(false);

  // Province & district data
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [geoLoading, setGeoLoading] = useState(false);

  const closeSelector = useCallback(() => {
    setOpen(false);
    window.setTimeout(() => returnFocusRef.current?.focus(), 0);
  }, []);

  const openSelector = useCallback(() => {
    if (disabled) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    setSearch('');
    setLevelTab('ds');
    setViewMode('map');
    setOpen(true);
  }, [disabled]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const isolatedSiblings = Array.from(document.body.children)
      .filter((element) => element !== overlayRef.current)
      .map((element) => ({
        element,
        hadInert: element.hasAttribute('inert'),
        previousAriaHidden: element.getAttribute('aria-hidden'),
      }));

    document.body.style.overflow = 'hidden';
    isolatedSiblings.forEach(({ element }) => {
      element.setAttribute('inert', '');
      element.setAttribute('aria-hidden', 'true');
    });
    inputRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeSelector();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      isolatedSiblings.forEach(({ element, hadInert, previousAriaHidden }) => {
        if (!hadInert) element.removeAttribute('inert');
        if (previousAriaHidden === null) element.removeAttribute('aria-hidden');
        else element.setAttribute('aria-hidden', previousAriaHidden);
      });
    };
  }, [closeSelector, open]);

  // Mappings built from all DS divisions
  const districtToDsIds = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const ds of allDsList) {
      const arr = map.get(ds.district_id) ?? [];
      arr.push(ds.id);
      map.set(ds.district_id, arr);
    }
    return map;
  }, [allDsList]);

  const provinceToDsIds = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const d of districts) {
      const dsIds = districtToDsIds.get(d.id) ?? [];
      const arr = map.get(d.province_id) ?? [];
      arr.push(...dsIds);
      map.set(d.province_id, arr);
    }
    return map;
  }, [districts, districtToDsIds]);

  const districtToProvince = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of districts) {
      map.set(d.id, d.province_id);
    }
    return map;
  }, [districts]);

  const loadDs = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const res = await listDsDivisions(q);
      setDsList(res.data);
      if (!q) setAllDsList(res.data);
    } catch {
      setDsList([]);
      if (!q) setAllDsList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadProvinces = useCallback(async () => {
    try {
      const res = await listProvinces();
      setProvinces(res.data);
    } catch {
      setProvinces([]);
    }
  }, []);

  const loadDistricts = useCallback(async () => {
    try {
      const res = await listDistricts();
      setDistricts(res.data);
    } catch {
      setDistricts([]);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setGeoLoading(true);
      loadDs();
      loadProvinces();
      loadDistricts();
      if (geometryCache) {
        setGeometry(geometryCache);
        const h = getViewHeight(geometryCache.bounds);
        const initialViewBox = { x: 0, y: 0, w: VIEW_W, h };
        viewBoxRef.current = initialViewBox;
        setViewBox(initialViewBox);
      } else {
        setGeometryLoading(true);
        loadGeometry()
          .then((g) => {
            setGeometry(g);
            const h = getViewHeight(g.bounds);
            const initialViewBox = { x: 0, y: 0, w: VIEW_W, h };
            viewBoxRef.current = initialViewBox;
            setViewBox(initialViewBox);
          })
          .catch(() => setGeometry(null))
          .finally(() => setGeometryLoading(false));
      }
      if (mode === 'seller_offer') setPickerMode('origin');
      if (mode === 'buyer_request') setPickerMode('collection');
      if (mode === 'transport_service') setPickerMode(transportPickerMode ?? 'pickup');
      setGeoLoading(false);
    }
  }, [open, loadDs, loadProvinces, loadDistricts, mode, transportPickerMode]);

  useEffect(() => {
    if (open && mode === 'transport_service' && transportPickerMode) {
      setPickerMode(transportPickerMode);
    }
  }, [open, mode, transportPickerMode]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (open && levelTab === 'ds') loadDs(search || undefined);
    }, 200);
    return () => clearTimeout(t);
  }, [search, open, levelTab, loadDs]);

  const selectedIds = (() => {
    if (mode === 'seller_offer') {
      if (pickerMode === 'origin') return value.origin_ds_id ? [value.origin_ds_id] : [];
      return value.delivery_ds_ids ?? [];
    }
    if (mode === 'buyer_request') return value.collection_ds_ids ?? [];
    if (mode === 'transport_service') {
      if (pickerMode === 'pickup') return value.pickup_ds_ids ?? [];
      if (pickerMode === 'dropoff') return value.dropoff_ds_ids ?? [];
      return value.via_ds_ids ?? [];
    }
    if (mode === 'marketplace') return value.ds_ids ?? [];
    return [];
  })();

  const isMulti = (() => {
    if (mode === 'seller_offer' && pickerMode === 'origin') return false;
    return true;
  })();

  function setSelectedIds(nextIds: string[]) {
    const unique = [...new Set(nextIds)];
    if (mode === 'seller_offer') {
      if (pickerMode === 'origin') onChange({ ...value, origin_ds_id: unique[0] ?? null });
      else onChange({ ...value, delivery_ds_ids: unique });
    } else if (mode === 'buyer_request') {
      onChange({ ...value, collection_ds_ids: unique });
    } else if (mode === 'transport_service') {
      if (pickerMode === 'pickup') onChange({ ...value, pickup_ds_ids: unique });
      else if (pickerMode === 'dropoff') onChange({ ...value, dropoff_ds_ids: unique });
      else onChange({ ...value, via_ds_ids: unique });
    } else if (mode === 'marketplace') {
      onChange({ ...value, ds_ids: unique });
    }
  }

  function toggleDs(dsId: string) {
    if (disabled) return;
    const has = selectedIds.includes(dsId);
    let next: string[];
    if (isMulti) {
      next = has ? selectedIds.filter((id) => id !== dsId) : [...selectedIds, dsId];
    } else {
      next = has ? [] : [dsId];
    }
    setSelectedIds(next);
  }

  function toggleDsBulk(dsIds: string[]) {
    if (disabled) return;
    if (!isMulti) {
      const firstNew = dsIds.find((id) => !selectedIds.includes(id));
      setSelectedIds(firstNew ? [firstNew] : []);
      return;
    }
    const allSelected = dsIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds(selectedIds.filter((id) => !dsIds.includes(id)));
    } else {
      const combined = [...new Set([...selectedIds, ...dsIds])];
      setSelectedIds(combined);
    }
  }

  function getProvinceState(provinceId: string): 'none' | 'partial' | 'full' {
    const dsIds = provinceToDsIds.get(provinceId) ?? [];
    if (dsIds.length === 0) return 'none';
    const selectedCount = dsIds.filter((id) => selectedIds.includes(id)).length;
    if (selectedCount === 0) return 'none';
    if (selectedCount === dsIds.length) return 'full';
    return 'partial';
  }

  function getDistrictState(districtId: string): 'none' | 'partial' | 'full' {
    const dsIds = districtToDsIds.get(districtId) ?? [];
    if (dsIds.length === 0) return 'none';
    const selectedCount = dsIds.filter((id) => selectedIds.includes(id)).length;
    if (selectedCount === 0) return 'none';
    if (selectedCount === dsIds.length) return 'full';
    return 'partial';
  }

  function getSvgRect() {
    const el = svgRef.current;
    if (!el) return { left: 0, top: 0, w: VIEW_W, h: 260 };
    const rect = el.getBoundingClientRect();
    return {
      left: rect.left,
      top: rect.top,
      w: rect.width || VIEW_W,
      h: rect.height || 260,
    };
  }

  function getSvgProjection(targetViewBox: MapViewBox) {
    const rect = getSvgRect();
    const scale = Math.min(rect.w / targetViewBox.w, rect.h / targetViewBox.h);
    return {
      ...rect,
      scale,
      offsetX: (rect.w - targetViewBox.w * scale) / 2,
      offsetY: (rect.h - targetViewBox.h * scale) / 2,
    };
  }

  function clampViewBox(next: MapViewBox): MapViewBox {
    if (!geometry) return next;
    const fullHeight = getViewHeight(geometry.bounds);
    const width = Math.min(Math.max(next.w, MIN_VIEW_W), VIEW_W);
    const height = width * (fullHeight / VIEW_W);
    return {
      x: Math.min(Math.max(next.x, 0), VIEW_W - width),
      y: Math.min(Math.max(next.y, 0), fullHeight - height),
      w: width,
      h: height,
    };
  }

  function applyViewBox(next: MapViewBox) {
    const clamped = clampViewBox(next);
    viewBoxRef.current = clamped;
    setViewBox(clamped);
  }

  function zoomToPoint(factor: number, screenX: number, screenY: number) {
    const current = viewBoxRef.current;
    const currentProjection = getSvgProjection(current);
    const svgX = current.x + (screenX - currentProjection.offsetX) / currentProjection.scale;
    const svgY = current.y + (screenY - currentProjection.offsetY) / currentProjection.scale;
    const newW = current.w * factor;
    const newH = current.h * factor;
    const nextProjection = getSvgProjection({ x: 0, y: 0, w: newW, h: newH });
    applyViewBox({
      x: svgX - (screenX - nextProjection.offsetX) / nextProjection.scale,
      y: svgY - (screenY - nextProjection.offsetY) / nextProjection.scale,
      w: newW,
      h: newH,
    });
  }

  function handleZoomIn() {
    const svg = getSvgRect();
    zoomToPoint(0.7, svg.w / 2, svg.h / 2);
  }

  function handleZoomOut() {
    const svg = getSvgRect();
    zoomToPoint(1.3, svg.w / 2, svg.h / 2);
  }

  function handleResetZoom() {
    if (!geometry) return;
    const h = getViewHeight(geometry.bounds);
    applyViewBox({ x: 0, y: 0, w: VIEW_W, h });
  }

  function handleWheel(e: React.WheelEvent) {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.15 : 0.85;
    zoomToPoint(factor, e.nativeEvent.offsetX, e.nativeEvent.offsetY);
  }

  function pointerDistance(a: PointerPoint, b: PointerPoint) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function pointerMidpoint(a: PointerPoint, b: PointerPoint): PointerPoint {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function startPan(pointerId: number, point: PointerPoint) {
    gestureRef.current = {
      type: 'pan',
      pointerId,
      startPoint: point,
      startViewBox: { ...viewBoxRef.current },
    };
  }

  function startPinch() {
    const pointers = Array.from(pointersRef.current.entries()).slice(0, 2);
    if (pointers.length < 2) return;
    const [[firstId, first], [secondId, second]] = pointers;
    gestureRef.current = {
      type: 'pinch',
      pointerIds: [firstId, secondId],
      startDistance: pointerDistance(first, second),
      startMidpoint: pointerMidpoint(first, second),
      startViewBox: { ...viewBoxRef.current },
    };
  }

  function beginDirectManipulation(target: SVGSVGElement) {
    gestureMovedRef.current = true;
    suppressClickRef.current = true;
    setIsPanning(true);
    for (const pointerId of pointersRef.current.keys()) {
      try {
        if (typeof target.setPointerCapture === 'function') {
          target.setPointerCapture(pointerId);
        }
      } catch {
        // Synthetic pointer events do not always represent an active browser pointer.
      }
    }
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const startsGesture = pointersRef.current.size === 0;
    const point = { x: e.clientX, y: e.clientY };
    pointersRef.current.set(e.pointerId, point);
    if (startsGesture) {
      suppressClickRef.current = false;
      gestureMovedRef.current = false;
    }

    if (pointersRef.current.size === 1) {
      startPan(e.pointerId, point);
    } else if (pointersRef.current.size === 2) {
      startPinch();
    }
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!pointersRef.current.has(e.pointerId)) return;
    const point = { x: e.clientX, y: e.clientY };
    pointersRef.current.set(e.pointerId, point);
    const gesture = gestureRef.current;

    if (gesture.type === 'pan' && gesture.pointerId === e.pointerId) {
      const dx = point.x - gesture.startPoint.x;
      const dy = point.y - gesture.startPoint.y;
      if (!gestureMovedRef.current) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        beginDirectManipulation(e.currentTarget);
      }
      const projection = getSvgProjection(gesture.startViewBox);
      applyViewBox({
        x: gesture.startViewBox.x - dx / projection.scale,
        y: gesture.startViewBox.y - dy / projection.scale,
        w: gesture.startViewBox.w,
        h: gesture.startViewBox.h,
      });
      return;
    }

    if (gesture.type === 'pinch') {
      const first = pointersRef.current.get(gesture.pointerIds[0]);
      const second = pointersRef.current.get(gesture.pointerIds[1]);
      if (!first || !second || gesture.startDistance === 0) return;
      const distance = pointerDistance(first, second);
      if (distance === 0) return;
      const midpoint = pointerMidpoint(first, second);
      const distanceDelta = Math.abs(distance - gesture.startDistance);
      const midpointDelta = pointerDistance(midpoint, gesture.startMidpoint);
      if (!gestureMovedRef.current) {
        if (Math.max(distanceDelta, midpointDelta) < DRAG_THRESHOLD) return;
        beginDirectManipulation(e.currentTarget);
      }

      const scale = gesture.startDistance / distance;
      const newW = gesture.startViewBox.w * scale;
      const newH = gesture.startViewBox.h * scale;
      const startProjection = getSvgProjection(gesture.startViewBox);
      const nextProjection = getSvgProjection({ x: 0, y: 0, w: newW, h: newH });
      const startX = gesture.startMidpoint.x - startProjection.left;
      const startY = gesture.startMidpoint.y - startProjection.top;
      const currentX = midpoint.x - startProjection.left;
      const currentY = midpoint.y - startProjection.top;
      const anchorX =
        gesture.startViewBox.x + (startX - startProjection.offsetX) / startProjection.scale;
      const anchorY =
        gesture.startViewBox.y + (startY - startProjection.offsetY) / startProjection.scale;
      applyViewBox({
        x: anchorX - (currentX - nextProjection.offsetX) / nextProjection.scale,
        y: anchorY - (currentY - nextProjection.offsetY) / nextProjection.scale,
        w: newW,
        h: newH,
      });
    }
  }

  function handlePointerEnd(e: React.PointerEvent<SVGSVGElement>) {
    const target = e.currentTarget;
    const wasTracked = pointersRef.current.delete(e.pointerId);
    if (!wasTracked) return;
    try {
      if (typeof target.hasPointerCapture === 'function' && target.hasPointerCapture(e.pointerId)) {
        target.releasePointerCapture(e.pointerId);
      }
    } catch {
      // The pointer may already have been cancelled by the browser.
    }

    if (gestureMovedRef.current) suppressClickRef.current = true;

    if (pointersRef.current.size >= 2) {
      startPinch();
      gestureMovedRef.current = false;
      setIsPanning(false);
    } else if (pointersRef.current.size === 1) {
      const [[pointerId, remaining]] = Array.from(pointersRef.current.entries());
      startPan(pointerId, remaining);
      gestureMovedRef.current = false;
      setIsPanning(false);
    } else if (pointersRef.current.size === 0) {
      gestureRef.current = { type: 'idle' };
      gestureMovedRef.current = false;
      setIsPanning(false);
    }
  }

  function clearAll() {
    if (disabled) return;
    setSelectedIds([]);
  }

  const modeButtons = (() => {
    if (mode === 'marketplace') {
      return [];
    }
    if (mode === 'seller_offer') {
      return [
        { key: 'origin', label: 'Origin Area' },
        { key: 'delivery', label: 'Delivery Range' },
      ];
    }
    if (mode === 'buyer_request') {
      return [{ key: 'collection', label: 'Collection Areas' }];
    }
    const transportButtons = [
      { key: 'pickup', label: 'Pickup Locations' },
      { key: 'dropoff', label: 'Drop-off Locations' },
      { key: 'via', label: 'Route Via' },
    ];
    return transportPickerMode
      ? transportButtons.filter((button) => button.key === transportPickerMode)
      : transportButtons;
  })();

  const summaryLabels = (() => {
    const labels: string[] = [];
    if (mode === 'marketplace') {
      const count = value.ds_ids?.length ?? 0;
      labels.push(count > 0 ? `Filter: ${count} area(s) selected` : 'All locations');
    } else if (mode === 'seller_offer') {
      if (value.origin_ds_id) {
        const originDs = allDsList.find((d) => d.id === value.origin_ds_id);
        labels.push(
          `Origin: ${originDs ? originDs.name_en : resolveDsName(value.origin_ds_id, {})}`
        );
      }
      if ((value.delivery_ds_ids ?? []).length)
        labels.push(`Delivery: ${(value.delivery_ds_ids ?? []).length} DS`);
    } else if (mode === 'buyer_request') {
      if ((value.collection_ds_ids ?? []).length)
        labels.push(`Collection: ${(value.collection_ds_ids ?? []).length} DS`);
    } else if (mode === 'transport_service') {
      if (
        (!transportPickerMode || transportPickerMode === 'pickup') &&
        (value.pickup_ds_ids ?? []).length
      )
        labels.push(`Pickup: ${(value.pickup_ds_ids ?? []).length} DS`);
      if (
        (!transportPickerMode || transportPickerMode === 'dropoff') &&
        (value.dropoff_ds_ids ?? []).length
      )
        labels.push(`Drop-off: ${(value.dropoff_ds_ids ?? []).length} DS`);
      if (
        (!transportPickerMode || transportPickerMode === 'via') &&
        (value.via_ds_ids ?? []).length
      )
        labels.push(`Via: ${(value.via_ds_ids ?? []).length} DS`);
    }
    return labels;
  })();

  const selectableIds = useMemo(() => new Set(dsList.map((d) => d.id)), [dsList]);
  const triggerLabel =
    mode === 'marketplace'
      ? 'Filter by location'
      : mode === 'transport_service' && transportPickerMode
        ? `Select ${transportPickerMode === 'dropoff' ? 'drop-off' : transportPickerMode} locations`
        : `Select ${mode.replace('_', ' ')} location`;

  // Districts grouped by province for the district tab
  const districtsByProvince = useMemo(() => {
    const map = new Map<string, District[]>();
    for (const d of districts) {
      const arr = map.get(d.province_id) ?? [];
      arr.push(d);
      map.set(d.province_id, arr);
    }
    return map;
  }, [districts]);

  // Province names lookup
  const provinceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of provinces) {
      map.set(p.id, p.name_en);
    }
    return map;
  }, [provinces]);

  // District names lookup
  const districtNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of districts) {
      map.set(d.id, d.name_en);
    }
    return map;
  }, [districts]);

  // ===== Shared Map Rendering =====
  function getPolygonClass(feat: DsGeometryFeature): string {
    const appId = getAppId(feat.id);
    if (levelTab === 'ds') {
      const selectable = selectableIds.has(appId);
      const selected = selectedIds.includes(appId);
      return `map-polygon ${selectable ? 'selectable' : 'disabled'} ${selected ? 'selected' : ''}`;
    }

    if (levelTab === 'district') {
      const state = getDistrictState(feat.district_id);
      if (state === 'full') return 'map-polygon district-full';
      if (state === 'partial') return 'map-polygon district-partial';
      return 'map-polygon selectable';
    }

    // levelTab === 'province'
    const provId = districtToProvince.get(feat.district_id);
    if (!provId) return 'map-polygon selectable';
    const state = getProvinceState(provId);
    if (state === 'full') return 'map-polygon province-full';
    if (state === 'partial') return 'map-polygon province-partial';
    return 'map-polygon selectable';
  }

  function handlePolygonClick(feat: DsGeometryFeature) {
    if (disabled) return;
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    if (levelTab === 'ds') {
      const appId = getAppId(feat.id);
      if (selectableIds.has(appId)) toggleDs(appId);
      return;
    }

    if (levelTab === 'district') {
      const dsIds = districtToDsIds.get(feat.district_id) ?? [];
      toggleDsBulk(dsIds);
      return;
    }

    // levelTab === 'province'
    const provId = districtToProvince.get(feat.district_id);
    if (provId) {
      const dsIds = provinceToDsIds.get(provId) ?? [];
      toggleDsBulk(dsIds);
    }
  }

  function handlePolygonHover(feat: DsGeometryFeature) {
    const appId = getAppId(feat.id);

    if (levelTab === 'ds') {
      const ds = dsList.find((d) => d.id === appId);
      setHoveredDs(ds ?? dsFromGeoFeature(feat, appId));
      return;
    }

    if (levelTab === 'district') {
      const districtName = districtNameMap.get(feat.district_id) ?? feat.district_name;
      setHoveredDs({
        id: feat.district_id,
        official_code: null,
        district_id: feat.district_id,
        name_en: districtName,
        name_si: null,
        name_ta: null,
        centroid_lat: feat.centroid_lat,
        centroid_lng: feat.centroid_lng,
      });
      return;
    }

    // levelTab === 'province'
    const provId = districtToProvince.get(feat.district_id);
    const provinceName = provId
      ? (provinceNameMap.get(provId) ?? 'Unknown Province')
      : 'Unknown Province';
    setHoveredDs({
      id: provId ?? 'unknown',
      official_code: null,
      district_id: feat.district_id,
      name_en: provinceName,
      name_si: null,
      name_ta: null,
      centroid_lat: feat.centroid_lat,
      centroid_lng: feat.centroid_lng,
    });
  }

  function renderMap() {
    if (geometryLoading || !geometry) {
      return (
        <div className="map-placeholder">
          {geometryLoading
            ? 'Loading Sri Lanka DS boundaries...'
            : 'Map boundary data is unavailable. Use list view to select locations.'}
        </div>
      );
    }

    return (
      <div className="map-wrapper">
        {/* Zoom Controls */}
        <div className="map-zoom-controls">
          <button
            type="button"
            className="map-zoom-btn"
            onClick={handleZoomIn}
            aria-label="Zoom in"
          >
            <Plus size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="map-zoom-btn"
            onClick={handleResetZoom}
            aria-label="Reset zoom"
          >
            <LocateFixed size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="map-zoom-btn"
            onClick={handleZoomOut}
            aria-label="Zoom out"
          >
            <Minus size={18} aria-hidden="true" />
          </button>
        </div>

        <svg
          ref={svgRef}
          viewBox={`${viewBox.x.toFixed(2)} ${viewBox.y.toFixed(2)} ${viewBox.w.toFixed(2)} ${viewBox.h.toFixed(2)}`}
          className={`sri-lanka-svg-map ${isPanning ? 'panning' : ''}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Sri Lanka DS division map"
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
        >
          {geometry.features.map((feat) => {
            const appId = getAppId(feat.id);
            return (
              <path
                key={feat.id}
                d={ringsToPath(feat.rings, geometry.bounds)}
                className={getPolygonClass(feat)}
                fillRule="evenodd"
                onClick={() => handlePolygonClick(feat)}
                onMouseEnter={() => handlePolygonHover(feat)}
                onMouseLeave={() => setHoveredDs(null)}
                data-testid={`map-polygon-${appId}`}
              />
            );
          })}
        </svg>

        {/* Tooltip Overlay */}
        {hoveredDs && (
          <div className="map-tooltip">
            <span className="tooltip-title">{hoveredDs.name_en}</span>
            {levelTab === 'ds' && (
              <>
                <span className="tooltip-meta">
                  {districtNameMap.get(hoveredDs.district_id)
                    ? `${districtNameMap.get(hoveredDs.district_id)} District`
                    : 'DS Division'}
                </span>
                {hoveredDs.name_si && <span className="tooltip-lang">{hoveredDs.name_si}</span>}
                {hoveredDs.name_ta && <span className="tooltip-lang">{hoveredDs.name_ta}</span>}
              </>
            )}
            {(levelTab === 'district' || levelTab === 'province') && (
              <span className="tooltip-meta">
                {levelTab === 'district' ? 'District' : 'Province'}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // ===== List (card) views for Province & District =====
  function renderProvinceCards() {
    if (geoLoading) return <p className="status-text">Loading Provinces...</p>;
    if (provinces.length === 0) return <p className="status-text">No provinces found</p>;

    return (
      <div className="area-cards-grid">
        {provinces
          .filter((p) => (search ? p.name_en.toLowerCase().includes(search.toLowerCase()) : true))
          .map((province) => {
            const state = getProvinceState(province.id);
            return (
              <button
                key={province.id}
                type="button"
                className={`area-card ${state}`}
                onClick={() => toggleDsBulk(provinceToDsIds.get(province.id) ?? [])}
                aria-pressed={state === 'full'}
              >
                <span className="area-card-name">{province.name_en}</span>
                <span className="area-card-count">{province.ds_count} DS divisions</span>
                {state === 'partial' && (
                  <span className="area-card-partial">Partially selected</span>
                )}
                {state === 'full' && <span className="area-card-check">&#10003;</span>}
              </button>
            );
          })}
      </div>
    );
  }

  function renderDistrictCards() {
    if (geoLoading) return <p className="status-text">Loading Districts...</p>;
    if (districts.length === 0) return <p className="status-text">No districts found</p>;

    return (
      <div className="area-district-groups">
        {Array.from(districtsByProvince.entries()).map(([provId, dList]) => {
          const filtered = dList.filter((d) =>
            search ? d.name_en.toLowerCase().includes(search.toLowerCase()) : true
          );
          if (filtered.length === 0) return null;
          return (
            <div key={provId} className="district-group">
              <h4 className="district-group-title">{provinceNameMap.get(provId) ?? provId}</h4>
              <div className="area-cards-grid">
                {filtered.map((district) => {
                  const state = getDistrictState(district.id);
                  return (
                    <button
                      key={district.id}
                      type="button"
                      className={`area-card ${state}`}
                      onClick={() => toggleDsBulk(districtToDsIds.get(district.id) ?? [])}
                      aria-pressed={state === 'full'}
                    >
                      <span className="area-card-name">{district.name_en}</span>
                      <span className="area-card-count">{district.ds_count} DS divisions</span>
                      {state === 'partial' && (
                        <span className="area-card-partial">Partially selected</span>
                      )}
                      {state === 'full' && <span className="area-card-check">&#10003;</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // ===== Sub-view toggle (Map | List) =====
  function renderSubViewToggle() {
    return (
      <div className="sub-view-toggle-bar" role="group" aria-label="Location display">
        <button
          type="button"
          className={`sub-view-btn ${viewMode === 'map' ? 'active' : ''}`}
          onClick={() => setViewMode('map')}
          aria-pressed={viewMode === 'map'}
        >
          <MapIcon size={17} aria-hidden="true" />
          Map
        </button>
        <button
          type="button"
          className={`sub-view-btn ${viewMode === 'list' ? 'active' : ''}`}
          onClick={() => setViewMode('list')}
          aria-pressed={viewMode === 'list'}
        >
          <ListIcon size={17} aria-hidden="true" />
          List
        </button>
      </div>
    );
  }

  function renderDsList() {
    return (
      <div className="ds-selector-chips-container force-visible">
        <div className="ds-selector-list-status" aria-live="polite">
          {loading
            ? 'Loading divisions...'
            : `${dsList.length} ${dsList.length === 1 ? 'division' : 'divisions'}`}
        </div>
        <div className="ds-selector-chips">
          {loading ? (
            <p className="status-text">Loading divisions...</p>
          ) : dsList.length === 0 ? (
            <p className="status-text">No DS divisions found matching your search.</p>
          ) : (
            dsList.map((ds) => {
              const selected = selectedIds.includes(ds.id);
              return (
                <button
                  key={ds.id}
                  type="button"
                  className={`ds-chip ${selected ? 'selected' : ''}`}
                  onClick={() => toggleDs(ds.id)}
                  aria-pressed={selected}
                >
                  <span className="chip-indicator" aria-hidden="true" />
                  <span>{ds.name_en}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="ds-selector-component">
      <button
        id={triggerId}
        type="button"
        className="ds-selector-trigger"
        onClick={openSelector}
        disabled={disabled}
        aria-label={triggerLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid || undefined}
      >
        <span className="trigger-icon">
          <MapPin size={18} aria-hidden="true" />
        </span>
        <span className="trigger-text">
          {summaryLabels.length > 0 ? summaryLabels.join(' | ') : 'Select Locations...'}
        </span>
      </button>

      {open &&
        createPortal(
          <div ref={overlayRef} className="ds-selector-overlay">
            <div
              ref={panelRef}
              className="ds-selector-panel animate-fade-in"
              data-picker-mode={mode === 'marketplace' ? 'collection' : pickerMode}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={subtitleId}
            >
              <div className="ds-selector-header">
                <div>
                  <h3 id={titleId} className="panel-title">
                    Choose Locations
                  </h3>
                  <p id={subtitleId} className="panel-subtitle">
                    Select areas by Province, District, or individual DS Division
                  </p>
                </div>
                <button
                  type="button"
                  className="ds-selector-close"
                  onClick={closeSelector}
                  aria-label="Close location selector"
                >
                  <X size={22} aria-hidden="true" />
                </button>
              </div>

              {/* Mode selection (Origin / Delivery / Pickup / etc) */}
              {modeButtons.length > 0 && (
                <div className="ds-selector-modes" role="group" aria-label="Location purpose">
                  {modeButtons.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      aria-pressed={pickerMode === b.key}
                      className={pickerMode === b.key ? 'active' : ''}
                      onClick={() => setPickerMode(b.key)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Search Input Bar */}
              <div className="search-bar-container">
                <input
                  ref={inputRef}
                  type="search"
                  placeholder={
                    levelTab === 'province'
                      ? 'Search provinces...'
                      : levelTab === 'district'
                        ? 'Search districts...'
                        : 'Search DS divisions...'
                  }
                  aria-label={
                    levelTab === 'province'
                      ? 'Search provinces'
                      : levelTab === 'district'
                        ? 'Search districts'
                        : 'Search DS divisions'
                  }
                  value={search}
                  onChange={(event) => {
                    const nextSearch = event.target.value;
                    setSearch(nextSearch);
                    if (nextSearch.trim()) setViewMode('list');
                  }}
                  className="ds-selector-search"
                />
                {search && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => setSearch('')}
                    aria-label="Clear location search"
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Level selector: Province | District | DS Division */}
              <div className="level-toggle-bar" role="group" aria-label="Location level">
                <button
                  type="button"
                  className={`level-btn ${levelTab === 'province' ? 'active' : ''}`}
                  aria-pressed={levelTab === 'province'}
                  onClick={() => {
                    setLevelTab('province');
                    setViewMode('map');
                  }}
                >
                  Province
                </button>
                <button
                  type="button"
                  className={`level-btn ${levelTab === 'district' ? 'active' : ''}`}
                  aria-pressed={levelTab === 'district'}
                  onClick={() => {
                    setLevelTab('district');
                    setViewMode('map');
                  }}
                >
                  District
                </button>
                <button
                  type="button"
                  className={`level-btn ${levelTab === 'ds' ? 'active' : ''}`}
                  aria-pressed={levelTab === 'ds'}
                  onClick={() => {
                    setLevelTab('ds');
                    setViewMode('map');
                  }}
                >
                  DS Division
                </button>
              </div>

              {/* Selector Contents */}
              <div className="selector-content-body">
                {/* Province Tab */}
                {levelTab === 'province' && (
                  <div className={`area-cards-container ${viewMode === 'map' ? 'map-active' : ''}`}>
                    {renderSubViewToggle()}
                    {viewMode === 'map' ? (
                      <div className="map-view-container">{renderMap()}</div>
                    ) : (
                      renderProvinceCards()
                    )}
                  </div>
                )}

                {/* District Tab */}
                {levelTab === 'district' && (
                  <div className={`area-cards-container ${viewMode === 'map' ? 'map-active' : ''}`}>
                    {renderSubViewToggle()}
                    {viewMode === 'map' ? (
                      <div className="map-view-container">{renderMap()}</div>
                    ) : (
                      renderDistrictCards()
                    )}
                  </div>
                )}

                {/* DS Division Tab */}
                {levelTab === 'ds' && (
                  <div className={`area-cards-container ${viewMode === 'map' ? 'map-active' : ''}`}>
                    {renderSubViewToggle()}
                    {viewMode === 'map' ? (
                      <div className="map-view-container">{renderMap()}</div>
                    ) : (
                      renderDsList()
                    )}
                  </div>
                )}
              </div>

              {/* Selection summary bottom footer */}
              <div className="ds-selector-selected">
                <div className="ds-selector-selected-header">
                  <span className="selection-count">
                    Selected: {selectedIds.length} DS{' '}
                    {selectedIds.length === 1 ? 'division' : 'divisions'}
                  </span>
                  {selectedIds.length > 0 && (
                    <button type="button" className="ds-selector-clear" onClick={clearAll}>
                      Clear all selection
                    </button>
                  )}
                </div>
                <div className="ds-selector-selected-list">
                  {selectedIds.length === 0 ? (
                    <p className="ds-selected-empty">
                      Click areas on the map or search above to select divisions.
                    </p>
                  ) : (
                    selectedIds.map((id) => {
                      const ds = allDsList.find((d) => d.id === id);
                      const label = ds ? ds.name_en : resolveDsName(id, {});
                      return (
                        <span key={id} className="ds-selected-tag animate-pop-in">
                          {label}
                          <button
                            type="button"
                            onClick={() => toggleDs(id)}
                            aria-label={`Remove ${label}`}
                          >
                            <X size={14} aria-hidden="true" />
                          </button>
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="ds-selector-actions">
                <button type="button" className="btn btn-primary" onClick={closeSelector}>
                  Confirm Selection
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
